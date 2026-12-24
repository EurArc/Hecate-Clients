import { TestBed } from "@angular/core/testing";
import { mock, MockProxy } from "jest-mock-extended";
import { of } from "rxjs";

// eslint-disable-next-line no-restricted-imports
import { CollectionService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { PolicyService } from "@bitwarden/common/admin-console/abstractions/policy/policy.service.abstraction";
import { CollectionView } from "@bitwarden/common/admin-console/models/collections";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { LogService } from "@bitwarden/common/platform/abstractions/log.service";
import { CipherId, CollectionId, UserId } from "@bitwarden/common/types/guid";
import { CipherSdkService } from "@bitwarden/common/vault/abstractions/cipher-sdk.service";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherPermissionsApi } from "@bitwarden/common/vault/models/api/cipher-permissions.api";
import { Cipher } from "@bitwarden/common/vault/models/domain/cipher";
import { AttachmentView } from "@bitwarden/common/vault/models/view/attachment.view";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { Fido2CredentialView } from "@bitwarden/common/vault/models/view/fido2-credential.view";
import { PasswordHistoryView } from "@bitwarden/common/vault/models/view/password-history.view";
import {
  RestrictedCipherType,
  RestrictedItemTypesService,
} from "@bitwarden/common/vault/services/restricted-item-types.service";

import { AllAccountsItemsService, ListedAccount } from "./all-accounts-items.service";
import {
  CrossVaultService,
  OriginalNotDeletedError,
  TransferAction,
  vaultKey,
} from "./cross-vault.service";

const work = "11111111-1111-1111-1111-111111111111" as UserId;
const home = "22222222-2222-2222-2222-222222222222" as UserId;
const acme = "33333333-3333-3333-3333-333333333333";
const club = "44444444-4444-4444-4444-444444444444";
const acmeFolder = "55555555-5555-5555-5555-555555555555" as CollectionId;
const clubFolder = "66666666-6666-6666-6666-666666666666" as CollectionId;
const itemId = "77777777-7777-7777-7777-777777777777" as CipherId;
const createdId = "88888888-8888-8888-8888-888888888888";

describe("CrossVaultService", () => {
  let apiService: MockProxy<ApiService>;
  let cipherSdkService: MockProxy<CipherSdkService>;
  let cipherService: MockProxy<CipherService>;
  let organization: Organization;
  let collections: Record<UserId, CollectionView[]>;
  let ownershipEnforced: Record<UserId, boolean>;
  let restrictedTypes: Record<UserId, RestrictedCipherType[]>;
  let encrypted: CipherView;

  const account = (id: UserId) => ({ id, email: `${id[0]}@example.com` }) as ListedAccount;
  const org = (id: string, name: string, props: Partial<Organization> = {}) =>
    ({ id, name, enabled: true, canTransferItemsOut: true, ...props }) as Organization;
  const folder = (id: string, organizationId: string, props: Partial<CollectionView> = {}) =>
    ({ id, organizationId, name: id, readOnly: false, manage: true, ...props }) as CollectionView;

  const item = (props: Partial<CipherView> = {}) =>
    Object.assign(new CipherView(), {
      id: itemId,
      name: "GitHub",
      type: CipherType.Login,
      edit: true,
      viewPassword: true,
      ...props,
    });
  const acmeItem = (props: Partial<CipherView> = {}) =>
    item({
      organizationId: acme,
      collectionIds: [acmeFolder],
      permissions: Object.assign(new CipherPermissionsApi(), { delete: true }),
      ...props,
    });

  function setup(): CrossVaultService {
    const organizationService = mock<OrganizationService>();
    organizationService.memberOrganizations$.mockImplementation((id) =>
      of(id === work ? [organization] : [org(club, "Club")]),
    );
    const collectionService = mock<CollectionService>();
    collectionService.decryptedCollections$.mockImplementation((id) => of(collections[id]));
    const policyService = mock<PolicyService>();
    policyService.policyAppliesToUser$.mockImplementation((_, id) => of(ownershipEnforced[id]));
    const restrictedItemTypesService = mock<RestrictedItemTypesService>();
    restrictedItemTypesService.restrictedFor$.mockImplementation((id) => of(restrictedTypes[id]));
    const i18nService = mock<I18nService>();
    i18nService.t.mockImplementation((key) => key);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {
          provide: AllAccountsItemsService,
          useValue: { unlockedAccounts$: of([account(work), account(home)]) },
        },
        { provide: ApiService, useValue: apiService },
        { provide: CipherSdkService, useValue: cipherSdkService },
        { provide: CipherService, useValue: cipherService },
        { provide: CollectionService, useValue: collectionService },
        { provide: I18nService, useValue: i18nService },
        { provide: LogService, useValue: mock<LogService>() },
        { provide: OrganizationService, useValue: organizationService },
        { provide: PolicyService, useValue: policyService },
        { provide: RestrictedItemTypesService, useValue: restrictedItemTypesService },
      ],
    });
    return TestBed.inject(CrossVaultService);
  }

  beforeEach(() => {
    organization = org(acme, "Acme");
    collections = { [work]: [folder(acmeFolder, acme)], [home]: [folder(clubFolder, club)] };
    ownershipEnforced = { [work]: false, [home]: false };
    restrictedTypes = { [work]: [], [home]: [] };

    apiService = mock<ApiService>();
    apiService.send.mockResolvedValue({ Id: createdId, Type: CipherType.Login, Name: "2.x" });
    cipherSdkService = mock<CipherSdkService>();
    cipherService = mock<CipherService>();
    cipherService.encrypt.mockImplementation(async (view, userId) => {
      // The view changes later, so keep it as it was encrypted.
      encrypted = Object.assign(new CipherView(), view);
      return { cipher: new Cipher(), encryptedFor: userId };
    });
  });

  describe("targets", () => {
    const keys = (cipher: CipherView, action: TransferAction, userId = work) =>
      setup()
        .targets(cipher, userId, action)
        .map(({ key }) => key);

    const all = [vaultKey(work), vaultKey(work, acme), vaultKey(home), vaultKey(home, club)];

    it("offers every writable vault of all unlocked accounts for a copy", () => {
      expect(keys(item(), TransferAction.Copy)).toEqual(all);
    });

    it("leaves out the current vault for a move", () => {
      expect(keys(item(), TransferAction.Move)).toEqual(all.slice(1));
      expect(keys(acmeItem(), TransferAction.Move)).toEqual([all[0], all[2], all[3]]);
    });

    it("keeps items in an organization that forbids taking them out", () => {
      organization = org(acme, "Acme", { canTransferItemsOut: false });

      expect(keys(acmeItem(), TransferAction.Copy)).toEqual([vaultKey(work, acme)]);
      expect(keys(acmeItem(), TransferAction.Move)).toEqual([]);
      expect(keys(item(), TransferAction.Move)).toContain(vaultKey(work, acme));
    });

    it("offers nothing when the item's organization is unknown", () => {
      expect(keys(acmeItem({ organizationId: club }), TransferAction.Move)).toEqual([]);
    });

    it.each([
      ["has a hidden password", { viewPassword: false }],
      ["is in the trash", { deletedDate: new Date() }],
      ["could not be decrypted", { decryptionFailure: true }],
      ["is restricted", { partial: true }],
    ])("offers nothing when the item %s", (_, props) => {
      expect(keys(item(props), TransferAction.Copy)).toEqual([]);
      expect(keys(item(props), TransferAction.Move)).toEqual([]);
    });

    it("needs the right to delete for a move and to manage for a copy", () => {
      const cipher = acmeItem({ permissions: new CipherPermissionsApi() });
      expect(keys(cipher, TransferAction.Move)).toEqual([]);

      collections[work] = [folder(acmeFolder, acme, { manage: false })];
      expect(keys(acmeItem(), TransferAction.Copy)).toEqual([]);
    });

    it("leaves out vaults that can't take the item", () => {
      ownershipEnforced[home] = true;
      collections[work] = [folder(acmeFolder, acme, { readOnly: true })];
      restrictedTypes[home] = [{ cipherType: CipherType.Login, allowViewOrgIds: [] }];

      expect(keys(item(), TransferAction.Copy)).toEqual([vaultKey(work)]);
    });
  });

  describe("transfer", () => {
    const run = (
      cipher: CipherView,
      key: string,
      folders: CollectionId[],
      action: TransferAction,
    ) => {
      cipherService.getAllDecryptedForIds.mockResolvedValue([cipher]);
      const service = setup();
      const target = service.targets(item(), work, TransferAction.Copy).find((v) => v.key === key)!;
      return service.transfer(itemId, work, target, folders, action);
    };

    const rich = () => {
      const cipher = item({ folderId: "folder", passwordHistory: [new PasswordHistoryView()] });
      cipher.login.fido2Credentials = [new Fido2CredentialView()];
      return cipher;
    };

    it("moves an item to another account and puts the original into the trash", async () => {
      await run(rich(), vaultKey(home), [], TransferAction.Move);

      expect(cipherService.encrypt).toHaveBeenCalledWith(expect.anything(), home);
      expect(encrypted).toMatchObject({ id: "", name: "GitHub", folderId: undefined });
      expect(encrypted.passwordHistory).toHaveLength(1);
      expect(encrypted.login.fido2Credentials).toHaveLength(1);
      expect(apiService.send).toHaveBeenCalledWith(
        "POST",
        "/ciphers",
        expect.anything(),
        home,
        true,
      );
      expect(cipherService.upsert).toHaveBeenCalledWith(
        expect.objectContaining({ id: createdId }),
        home,
      );
      expect(cipherService.softDeleteWithServer).toHaveBeenCalledWith(itemId, work);
    });

    it("duplicates within the vault without passkeys, and keeps the original", async () => {
      await run(rich(), vaultKey(work), [], TransferAction.Copy);

      expect(encrypted).toMatchObject({ name: "GitHub - clone", folderId: "folder" });
      expect(encrypted.passwordHistory).toEqual([]);
      expect(encrypted.login.fido2Credentials).toEqual([]);
      expect(cipherService.softDeleteWithServer).not.toHaveBeenCalled();
    });

    it("creates an organization's item in its shared folders", async () => {
      await run(item(), vaultKey(home, club), [clubFolder], TransferAction.Copy);

      expect(encrypted).toMatchObject({ organizationId: club, collectionIds: [clubFolder] });
      expect(apiService.send).toHaveBeenCalledWith(
        "POST",
        "/ciphers/create",
        { cipher: expect.anything(), collectionIds: [clubFolder] },
        home,
        true,
      );
    });

    it("shares an item that moves into an organization of the same account", async () => {
      const cipher = item();
      await run(cipher, vaultKey(work, acme), [acmeFolder], TransferAction.Move);

      expect(cipherService.shareWithServer).toHaveBeenCalledWith(cipher, acme, [acmeFolder], work);
      expect(apiService.send).not.toHaveBeenCalled();
      expect(cipherService.softDeleteWithServer).not.toHaveBeenCalled();
    });

    it("refuses when the organization forbids it, even if the dialog offered it", async () => {
      organization = org(acme, "Acme", { canTransferItemsOut: false });

      await expect(run(acmeItem(), vaultKey(home), [], TransferAction.Copy)).rejects.toThrow(
        "crossVaultNotAllowed",
      );
      expect(apiService.send).not.toHaveBeenCalled();
    });

    it("keeps the original when the copy can't be created", async () => {
      apiService.send.mockRejectedValue(new Error("offline"));

      await expect(run(item(), vaultKey(home), [], TransferAction.Move)).rejects.toThrow("offline");
      expect(cipherService.softDeleteWithServer).not.toHaveBeenCalled();
    });

    it("tells when the original could not be deleted", async () => {
      cipherService.softDeleteWithServer.mockRejectedValue(new Error("offline"));

      await expect(run(item(), vaultKey(home), [], TransferAction.Move)).rejects.toBeInstanceOf(
        OriginalNotDeletedError,
      );
    });

    describe("with an attachment", () => {
      const withFile = () =>
        item({
          attachments: [Object.assign(new AttachmentView(), { id: "a", fileName: "key.txt" })],
        });

      beforeEach(() => {
        (globalThis as any).Request ??= class {};
        cipherSdkService.getAttachmentDownloadUrl.mockResolvedValue("https://files.test/a");
        apiService.nativeFetch.mockResolvedValue({ status: 200 } as Response);
        cipherService.getDecryptedAttachmentBuffer.mockResolvedValue(new Uint8Array([1]));
      });

      it("copies the file before it deletes the original", async () => {
        await run(withFile(), vaultKey(home), [], TransferAction.Move);

        expect(cipherSdkService.getAttachmentDownloadUrl).toHaveBeenCalledWith(itemId, "a", work);
        expect(cipherService.saveAttachmentRawWithServer).toHaveBeenCalledWith(
          undefined,
          "key.txt",
          new Uint8Array([1]),
          home,
        );
        expect(cipherService.softDeleteWithServer).toHaveBeenCalled();
      });

      it("creates nothing when the file can't be read", async () => {
        apiService.nativeFetch.mockResolvedValue({ status: 404 } as Response);

        await expect(run(withFile(), vaultKey(home), [], TransferAction.Move)).rejects.toThrow();
        expect(apiService.send).not.toHaveBeenCalled();
        expect(cipherService.softDeleteWithServer).not.toHaveBeenCalled();
      });

      it("removes the copy and keeps the original when the upload fails", async () => {
        cipherService.saveAttachmentRawWithServer.mockRejectedValue(new Error("too large"));

        await expect(run(withFile(), vaultKey(home), [], TransferAction.Move)).rejects.toThrow(
          "too large",
        );
        expect(cipherService.deleteWithServer).toHaveBeenCalledWith(createdId, home);
        expect(cipherService.softDeleteWithServer).not.toHaveBeenCalled();
      });
    });
  });
});
