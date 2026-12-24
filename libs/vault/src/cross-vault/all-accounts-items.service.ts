import { inject, Injectable } from "@angular/core";
import {
  combineLatest,
  distinctUntilChanged,
  map,
  Observable,
  of,
  startWith,
  switchMap,
} from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AvatarService } from "@bitwarden/common/auth/abstractions/avatar.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { FolderService } from "@bitwarden/common/vault/abstractions/folder/folder.service.abstraction";
import { RestrictedItemTypesService } from "@bitwarden/common/vault/services/restricted-item-types.service";
import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";

export type ListedAccount = {
  id: UserId;
  name: string;
  email: string;
  avatarColor: string | null;
  isActive: boolean;
};

export type AccountItem = {
  cipher: CipherViewLike;
  /** The account that owns the cipher. */
  account: ListedAccount;
  /** The name of the folder the account keeps the cipher in. */
  folderName?: string;
};

/**
 * Reads the vaults of every unlocked account side by side. Each vault is decrypted with its own
 * account's keys, and an item never leaves the account that owns it.
 */
@Injectable({ providedIn: "root" })
export class AllAccountsItemsService {
  private readonly accountService = inject(AccountService);
  private readonly authService = inject(AuthService);
  private readonly avatarService = inject(AvatarService);
  private readonly cipherService = inject(CipherService);
  private readonly folderService = inject(FolderService);
  private readonly restrictedItemTypesService = inject(RestrictedItemTypesService);

  /** The unlocked accounts, the active one first. */
  readonly unlockedAccounts$: Observable<ListedAccount[]> = combineLatest([
    this.accountService.accounts$,
    this.accountService.activeAccount$,
    this.authService.authStatuses$,
  ]).pipe(
    map(([accounts, activeAccount, statuses]) =>
      (Object.keys(accounts) as UserId[])
        .filter((id) => statuses[id] === AuthenticationStatus.Unlocked)
        .map((id) => ({
          id,
          name: accounts[id].name || accounts[id].email,
          email: accounts[id].email,
          isActive: id === activeAccount?.id,
        }))
        .sort((a, b) => Number(b.isActive) - Number(a.isActive) || a.email.localeCompare(b.email)),
    ),
    // Account activity is written every few seconds; it must not reload the vaults.
    distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
    switchMap((accounts) =>
      accounts.length === 0
        ? of([])
        : combineLatest(
            accounts.map((account) =>
              this.avatarService
                .getUserAvatarColor$(account.id)
                .pipe(map((avatarColor) => ({ ...account, avatarColor }))),
            ),
          ),
    ),
  );

  readonly hasLockedAccounts$: Observable<boolean> = this.authService.authStatuses$.pipe(
    map((statuses) => Object.values(statuses).includes(AuthenticationStatus.Locked)),
    distinctUntilChanged(),
  );

  /** The items of all unlocked accounts by name; `null` until every vault is decrypted. */
  readonly items$: Observable<AccountItem[] | null> = this.unlockedAccounts$.pipe(
    switchMap((accounts) =>
      accounts.length === 0
        ? of([])
        : combineLatest(accounts.map((account) => this.itemsOf$(account))).pipe(
            map((vaults) =>
              vaults.some((vault) => vault == null)
                ? null
                : vaults
                    .flatMap((vault) => vault ?? [])
                    .sort((a, b) => (a.cipher.name ?? "").localeCompare(b.cipher.name ?? "")),
            ),
          ),
    ),
    startWith<AccountItem[] | null>(null),
  );

  private itemsOf$(account: ListedAccount): Observable<AccountItem[] | null> {
    return combineLatest([
      this.cipherService.cipherListViews$(account.id) as Observable<CipherViewLike[] | null>,
      this.restrictedItemTypesService.restrictedFor$(account.id),
      this.folderService.folderViews$(account.id).pipe(startWith([])),
    ]).pipe(
      map(([ciphers, restrictedTypes, folders]) => {
        const folderNames = new Map((folders ?? []).map(({ id, name }) => [id, name]));
        return (
          ciphers
            ?.filter(
              (cipher) =>
                !CipherViewLikeUtils.isDeleted(cipher) &&
                !CipherViewLikeUtils.isArchived(cipher) &&
                !this.restrictedItemTypesService.isCipherRestricted(cipher, restrictedTypes),
            )
            .map((cipher) => ({
              cipher,
              account,
              folderName: cipher.folderId
                ? folderNames.get(cipher.folderId as unknown as string)
                : undefined,
            })) ?? null
        );
      }),
    );
  }
}
