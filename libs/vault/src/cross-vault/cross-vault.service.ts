import { inject, Injectable } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { combineLatest, map, Observable, of, shareReplay, startWith, switchMap } from "rxjs";

// This import has been flagged as unallowed for this class. It may be involved in a circular dependency loop.
// eslint-disable-next-line no-restricted-imports
import { CollectionService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { PolicyService } from "@bitwarden/common/admin-console/abstractions/policy/policy.service.abstraction";
import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { CollectionView } from "@bitwarden/common/admin-console/models/collections";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { LogService } from "@bitwarden/common/platform/abstractions/log.service";
import { CipherId, CollectionId, OrganizationId, UserId } from "@bitwarden/common/types/guid";
import { CipherSdkService } from "@bitwarden/common/vault/abstractions/cipher-sdk.service";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { CipherData } from "@bitwarden/common/vault/models/data/cipher.data";
import { CipherRequest } from "@bitwarden/common/vault/models/request/cipher.request";
import { CipherResponse } from "@bitwarden/common/vault/models/response/cipher.response";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import {
  RestrictedCipherType,
  RestrictedItemTypesService,
} from "@bitwarden/common/vault/services/restricted-item-types.service";
import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import {
  RestrictedCipherAction,
  RestrictedCipherPolicy,
} from "@bitwarden/common/vault/utils/restricted-cipher-policy";
import { isCipherGetAttachmentDownloadUrlError } from "@bitwarden/sdk-internal";

import { AllAccountsItemsService, ListedAccount } from "./all-accounts-items.service";

export const TransferAction = Object.freeze({
  Copy: "copy",
  Move: "move",
} as const);
export type TransferAction = (typeof TransferAction)[keyof typeof TransferAction];

/** A vault of an unlocked account: the account's own, or one of an organization. */
export type Vault = {
  /** Unique across accounts, because two accounts can belong to the same organization. */
  key: string;
  account: ListedAccount;
  organization?: Organization;
  /** The shared folders the account may put items into. Empty for the account's own vault. */
  collections: CollectionView[];
};

/** The original could not be deleted after its copy was created, so the item now exists twice. */
export class OriginalNotDeletedError extends Error {}

type AccountState = {
  account: ListedAccount;
  /** Whether the account may keep items in its own vault. */
  personalAllowed: boolean;
  organizations: Organization[];
  collections: CollectionView[];
  restrictedTypes: RestrictedCipherType[];
};

type Snapshot = { accounts: AccountState[]; targets: Vault[] };

export function vaultKey(accountId: UserId, organizationId?: string | null): string {
  return `${accountId}/${organizationId ?? ""}`;
}

/**
 * Duplicates and moves items between the vaults of all unlocked accounts. An item is decrypted with
 * the keys of the account that owns it and encrypted again with those of the target account.
 */
@Injectable({ providedIn: "root" })
export class CrossVaultService {
  private readonly allAccountsItemsService = inject(AllAccountsItemsService);
  private readonly apiService = inject(ApiService);
  private readonly cipherSdkService = inject(CipherSdkService);
  private readonly cipherService = inject(CipherService);
  private readonly collectionService = inject(CollectionService);
  private readonly i18nService = inject(I18nService);
  private readonly logService = inject(LogService);
  private readonly organizationService = inject(OrganizationService);
  private readonly policyService = inject(PolicyService);
  private readonly restrictedItemTypesService = inject(RestrictedItemTypesService);

  private readonly snapshot$: Observable<Snapshot> =
    this.allAccountsItemsService.unlockedAccounts$.pipe(
      switchMap((accounts) =>
        accounts.length === 0
          ? of([])
          : combineLatest(accounts.map((account) => this.accountState$(account))),
      ),
      map((accounts) => ({ accounts, targets: accounts.flatMap(writableVaults) })),
      startWith({ accounts: [], targets: [] }),
      shareReplay({ bufferSize: 1, refCount: true }),
    );

  /** Menus ask for every row on each change detection, so the answer comes from held data. */
  private readonly snapshot = toSignal(this.snapshot$, { requireSync: true });

  /** Every vault of the unlocked accounts, including those the user can only read. */
  readonly vaults$: Observable<Vault[]> = this.snapshot$.pipe(
    map(({ accounts }) =>
      accounts.flatMap(({ account, organizations }): Vault[] => [
        { key: vaultKey(account.id), account, collections: [] },
        ...organizations.map((organization): Vault => ({
          key: vaultKey(account.id, organization.id),
          account,
          organization,
          collections: [],
        })),
      ]),
    ),
  );

  /** The vaults the item may be duplicated or moved into. Empty when the action is not allowed. */
  targets(cipher: CipherViewLike, userId: UserId, action: TransferAction): Vault[] {
    const { accounts, targets } = this.snapshot();
    const source = accounts.find(({ account }) => account.id === userId);
    if (source == null || !mayTransfer(cipher, source, action)) {
      return [];
    }

    const sourceKey = vaultKey(userId, cipher.organizationId as string | undefined);
    const mayLeave = this.mayLeave(cipher, source);
    return targets.filter((target) => {
      if (target.key === sourceKey) {
        return action === TransferAction.Copy;
      }
      return mayLeave && !isTypeRestricted(cipher, target, accounts);
    });
  }

  /** Whether the item's organization forbids taking it into another vault. */
  isKeptInOrganization(cipher: CipherViewLike, userId: UserId): boolean {
    const source = this.snapshot().accounts.find(({ account }) => account.id === userId);
    return source != null && !this.mayLeave(cipher, source);
  }

  /**
   * Duplicates or moves the item. A move between accounts, or out of an organization, creates the
   * item in the target vault first and then puts the original into the trash.
   *
   * @throws {OriginalNotDeletedError} when the move left the original behind.
   */
  async transfer(
    cipherId: CipherId,
    userId: UserId,
    target: Vault,
    collectionIds: CollectionId[],
    action: TransferAction,
  ): Promise<void> {
    const [view] = await this.cipherService.getAllDecryptedForIds(userId, [cipherId]);
    if (view == null || view.decryptionFailure) {
      throw new Error("The item could not be decrypted.");
    }
    // The dialog may have been open while a sync changed the rules.
    const allowed = this.targets(view, userId, action).find(({ key }) => key === target.key);
    if (allowed == null) {
      throw new Error(this.i18nService.t("crossVaultNotAllowed"));
    }
    const organizationId = allowed.organization?.id as OrganizationId | undefined;
    if (organizationId != null && collectionIds.length === 0) {
      throw new Error("An item of an organization needs a shared folder.");
    }

    const sameAccount = allowed.account.id === userId;
    if (
      action === TransferAction.Move &&
      sameAccount &&
      view.organizationId == null &&
      organizationId != null
    ) {
      await this.cipherService.shareWithServer(view, organizationId, collectionIds, userId);
      return;
    }

    await this.createCopy(view, userId, allowed, collectionIds, action);

    if (action === TransferAction.Move) {
      try {
        await this.cipherService.softDeleteWithServer(cipherId, userId);
      } catch (e) {
        this.logService.error("[CrossVaultService] Could not delete the original", e);
        throw new OriginalNotDeletedError();
      }
    }
  }

  private async createCopy(
    view: CipherView,
    userId: UserId,
    target: Vault,
    collectionIds: CollectionId[],
    action: TransferAction,
  ): Promise<void> {
    const targetUserId = target.account.id;
    // Read the files first: nothing is created when one of them is not available.
    const files = await this.readAttachments(view, userId);

    if (action === TransferAction.Copy) {
      if (target.key === vaultKey(userId, view.organizationId)) {
        view.name = `${view.name} - ${this.i18nService.t("clone")}`;
      }
      view.passwordHistory = [];
      if (view.login != null) {
        // A passkey belongs to one item only.
        view.login.fido2Credentials = [];
      }
    }
    if (targetUserId !== userId) {
      // Folders belong to an account.
      view.folderId = undefined;
    }
    view.id = "";
    view.key = undefined;
    view.localData = undefined;
    view.archivedDate = undefined;
    view.attachments = [];
    view.organizationId = target.organization?.id;
    view.collectionIds = target.organization == null ? [] : collectionIds;

    const request = new CipherRequest(await this.cipherService.encrypt(view, targetUserId));
    delete (request as Partial<CipherRequest>).lastKnownRevisionDate;
    const response: unknown =
      target.organization == null
        ? await this.apiService.send("POST", "/ciphers", request, targetUserId, true)
        : await this.apiService.send(
            "POST",
            "/ciphers/create",
            { cipher: request, collectionIds },
            targetUserId,
            true,
          );
    const created = new CipherData(new CipherResponse(response), view.collectionIds);
    await this.cipherService.upsert(created, targetUserId);

    try {
      for (const file of files) {
        // Read again for each file, since adding one changes the revision date.
        const cipher = await this.cipherService.get(created.id, targetUserId);
        await this.cipherService.saveAttachmentRawWithServer(
          cipher,
          file.name,
          file.data,
          targetUserId,
        );
      }
    } catch (e) {
      // An item without its files is not a copy.
      await this.cipherService.deleteWithServer(created.id, targetUserId);
      throw e;
    }
  }

  private async readAttachments(
    view: CipherView,
    userId: UserId,
  ): Promise<{ name: string; data: Uint8Array }[]> {
    const files: { name: string; data: Uint8Array }[] = [];
    for (const attachment of view.attachments ?? []) {
      if (attachment.id == null || attachment.fileName == null) {
        throw new Error("An attachment could not be decrypted.");
      }
      let url: string | undefined;
      try {
        url = await this.cipherSdkService.getAttachmentDownloadUrl(
          view.id as CipherId,
          attachment.id,
          userId,
        );
      } catch (e) {
        if (!isCipherGetAttachmentDownloadUrlError(e) || e.variant !== "NotFound") {
          throw e;
        }
        url = attachment.url;
      }
      const response =
        url == null
          ? undefined
          : await this.apiService.nativeFetch(new Request(url, { cache: "no-store" }));
      if (response?.status !== 200) {
        throw new Error("An attachment could not be downloaded.");
      }
      files.push({
        name: attachment.fileName,
        data: await this.cipherService.getDecryptedAttachmentBuffer(
          view.id as CipherId,
          attachment,
          response,
          userId,
        ),
      });
    }
    return files;
  }

  private accountState$(account: ListedAccount): Observable<AccountState> {
    return combineLatest([
      this.policyService.policyAppliesToUser$(PolicyType.OrganizationDataOwnership, account.id),
      this.organizationService.memberOrganizations$(account.id),
      this.collectionService.decryptedCollections$(account.id).pipe(startWith([])),
      this.restrictedItemTypesService.restrictedFor$(account.id),
    ]).pipe(
      map(([ownershipEnforced, organizations, collections, restrictedTypes]) => ({
        account,
        personalAllowed: !ownershipEnforced,
        organizations: [...organizations].sort((a, b) => a.name.localeCompare(b.name)),
        collections: collections ?? [],
        restrictedTypes,
      })),
    );
  }

  private mayLeave(cipher: CipherViewLike, source: AccountState): boolean {
    if (cipher.organizationId == null) {
      return true;
    }
    const organization = source.organizations.find(({ id }) => id === cipher.organizationId);
    return organization?.canTransferItemsOut ?? false;
  }
}

function writableVaults(state: AccountState): Vault[] {
  const { account } = state;
  const vaults: Vault[] = state.personalAllowed
    ? [{ key: vaultKey(account.id), account, collections: [] }]
    : [];
  for (const organization of state.organizations) {
    const collections = state.collections.filter(
      (collection) => collection.organizationId === organization.id && !collection.readOnly,
    );
    if (organization.enabled && collections.length > 0) {
      vaults.push({
        key: vaultKey(account.id, organization.id),
        account,
        organization,
        collections,
      });
    }
  }
  return vaults;
}

/** What the vault that holds the item requires, regardless of the target. */
function mayTransfer(cipher: CipherViewLike, source: AccountState, action: TransferAction) {
  if (
    CipherViewLikeUtils.isDeleted(cipher) ||
    CipherViewLikeUtils.decryptionFailure(cipher) ||
    !cipher.viewPassword ||
    !RestrictedCipherPolicy.allows(cipher, RestrictedCipherAction.Clone)
  ) {
    return false;
  }
  if (cipher.organizationId == null) {
    return true;
  }
  if (action === TransferAction.Move) {
    return cipher.permissions?.delete === true;
  }
  // The same rule as for cloning
  const collectionIds = (cipher.collectionIds ?? []) as unknown as string[];
  return source.collections.some(({ id, manage }) => manage && collectionIds.includes(id));
}

function isTypeRestricted(cipher: CipherViewLike, target: Vault, accounts: AccountState[]) {
  const type = CipherViewLikeUtils.getType(cipher);
  const restriction = accounts
    .find(({ account }) => account.id === target.account.id)
    ?.restrictedTypes.find(({ cipherType }) => cipherType === type);
  return (
    restriction != null &&
    (target.organization == null || !restriction.allowViewOrgIds.includes(target.organization.id))
  );
}
