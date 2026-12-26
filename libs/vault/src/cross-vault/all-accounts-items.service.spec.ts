import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, firstValueFrom, of, skipWhile } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AvatarService } from "@bitwarden/common/auth/abstractions/avatar.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { mockAccountServiceWith } from "@bitwarden/common/spec";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { FolderService } from "@bitwarden/common/vault/abstractions/folder/folder.service.abstraction";
import { CipherType } from "@bitwarden/common/vault/enums";
import { FolderView } from "@bitwarden/common/vault/models/view/folder.view";
import { RestrictedItemTypesService } from "@bitwarden/common/vault/services/restricted-item-types.service";
import { CipherListView } from "@bitwarden/sdk-internal";

import { AllAccountsItemsService } from "./all-accounts-items.service";

describe("AllAccountsItemsService", () => {
  const work = "11111111-1111-1111-1111-111111111111" as UserId;
  const home = "22222222-2222-2222-2222-222222222222" as UserId;
  const locked = "33333333-3333-3333-3333-333333333333" as UserId;

  const item = (name: string, props: Partial<CipherListView> = {}) =>
    ({
      id: name,
      name,
      type: { login: { hasFido2: false } },
      ...props,
    }) as unknown as CipherListView;

  let service: AllAccountsItemsService;
  let statuses$: BehaviorSubject<Record<UserId, AuthenticationStatus>>;
  let vaults: Record<UserId, BehaviorSubject<CipherListView[] | null>>;
  const cipherService = mock<CipherService>();
  const folderService = mock<FolderService>();
  const restrictedItemTypesService = mock<RestrictedItemTypesService>();

  const items = () => firstValueFrom(service.items$.pipe(skipWhile((value) => value == null)));

  beforeEach(() => {
    vaults = {
      [work]: new BehaviorSubject<CipherListView[] | null>([item("b"), item("d")]),
      [home]: new BehaviorSubject<CipherListView[] | null>([item("a"), item("c")]),
    };
    cipherService.cipherListViews$.mockReset();
    cipherService.cipherListViews$.mockImplementation((id) => vaults[id]);
    folderService.folderViews$.mockReturnValue(of([]));
    restrictedItemTypesService.restrictedFor$.mockReturnValue(of([]));
    restrictedItemTypesService.isCipherRestricted.mockReturnValue(false);

    statuses$ = new BehaviorSubject<Record<UserId, AuthenticationStatus>>({
      [work]: AuthenticationStatus.Unlocked,
      [home]: AuthenticationStatus.Unlocked,
      [locked]: AuthenticationStatus.Locked,
    });
    const authService = mock<AuthService>();
    authService.authStatuses$ = statuses$;
    const avatarService = mock<AvatarService>();
    avatarService.getUserAvatarColor$.mockReturnValue(of("#0b3b40"));
    const accountService = mockAccountServiceWith(work, { email: "work@example.com" });
    accountService.accounts$ = of({
      [home]: { email: "home@example.com", name: "" },
      [locked]: { email: "locked@example.com", name: "" },
      [work]: { email: "work@example.com", name: "Work" },
    }) as unknown as typeof accountService.accounts$;

    TestBed.configureTestingModule({
      providers: [
        { provide: AccountService, useValue: accountService },
        { provide: AuthService, useValue: authService },
        { provide: AvatarService, useValue: avatarService },
        { provide: CipherService, useValue: cipherService },
        { provide: FolderService, useValue: folderService },
        { provide: RestrictedItemTypesService, useValue: restrictedItemTypesService },
      ],
    });
    service = TestBed.inject(AllAccountsItemsService);
  });

  it("lists the unlocked accounts, the active one first", async () => {
    const accounts = await firstValueFrom(service.unlockedAccounts$);

    expect(accounts.map(({ id, name, isActive }) => ({ id, name, isActive }))).toEqual([
      { id: work, name: "Work", isActive: true },
      { id: home, name: "home@example.com", isActive: false },
    ]);
  });

  it("merges the vaults by name and keeps each item with its account", async () => {
    const result = await items();

    expect(result?.map(({ cipher, account }) => [cipher.name, account.id])).toEqual([
      ["a", home],
      ["b", work],
      ["c", home],
      ["d", work],
    ]);
  });

  it("never reads a locked account", async () => {
    await items();

    expect(cipherService.cipherListViews$).not.toHaveBeenCalledWith(locked);
  });

  it("drops the items of an account that gets locked", async () => {
    statuses$.next({ ...statuses$.value, [home]: AuthenticationStatus.Locked });

    expect((await items())?.map(({ cipher }) => cipher.name)).toEqual(["b", "d"]);
  });

  it("is not ready while a vault is still being decrypted", async () => {
    vaults[home].next(null);
    const emitted: unknown[] = [];
    const subscription = service.items$.subscribe((value) => emitted.push(value));

    expect(emitted.every((value) => value == null)).toBe(true);
    vaults[home].next([]);
    expect(emitted.at(-1)).toHaveLength(2);
    subscription.unsubscribe();
  });

  it("leaves out deleted and archived items and types the owner's organization restricts", async () => {
    const card = item("card", { type: { card: {} } as CipherListView["type"] });
    vaults[work].next([
      item("deleted", { deletedDate: "2026-01-01" as CipherListView["deletedDate"] }),
      item("archived", { archivedDate: "2026-01-01" as CipherListView["archivedDate"] }),
      card,
    ]);
    vaults[home].next([item("kept")]);
    const restriction = [{ cipherType: CipherType.Card, allowViewOrgIds: [] as string[] }];
    restrictedItemTypesService.restrictedFor$.mockImplementation((id) =>
      of(id === work ? restriction : []),
    );
    restrictedItemTypesService.isCipherRestricted.mockImplementation(
      (cipher, types) => types.length > 0 && (cipher as unknown) === card,
    );

    expect((await items())?.map(({ cipher }) => cipher.name)).toEqual(["kept"]);
  });

  it("names the folder an item is in", async () => {
    vaults[work].next([item("b", { folderId: "f" as unknown as CipherListView["folderId"] })]);
    vaults[home].next([]);
    folderService.folderViews$.mockImplementation((id) =>
      of(id === work ? [Object.assign(new FolderView(), { id: "f", name: "Servers" })] : []),
    );

    expect((await items())![0].folderName).toBe("Servers");
  });
});
