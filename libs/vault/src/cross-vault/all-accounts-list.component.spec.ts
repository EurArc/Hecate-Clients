import { ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, of } from "rxjs";

import { DomainSettingsService } from "@bitwarden/common/autofill/services/domain-settings.service";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { EnvironmentService } from "@bitwarden/common/platform/abstractions/environment.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { LogService } from "@bitwarden/common/platform/abstractions/log.service";
import { UserId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SearchService } from "@bitwarden/common/vault/abstractions/search.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { CompactModeService, FilterMenuComponent } from "@bitwarden/components";

import { CopyCipherFieldService } from "../services/copy-cipher-field.service";
import { PasswordRepromptService } from "../services/password-reprompt.service";

import { AccountItem, AllAccountsItemsService, ListedAccount } from "./all-accounts-items.service";
import { AllAccountsListComponent } from "./all-accounts-list.component";
import { CrossVaultActionsService } from "./cross-vault-actions.service";
import { CrossVaultService, vaultKey } from "./cross-vault.service";

const work = "11111111-1111-1111-1111-111111111111" as UserId;
const home = "22222222-2222-2222-2222-222222222222" as UserId;
const acme = "33333333-3333-3333-3333-333333333333";

describe("AllAccountsListComponent", () => {
  let fixture: ComponentFixture<AllAccountsListComponent>;
  let component: AllAccountsListComponent;
  let items$: BehaviorSubject<AccountItem[] | null>;
  const cipherService = mock<CipherService>();
  const copyCipherFieldService = mock<CopyCipherFieldService>();
  const passwordRepromptService = mock<PasswordRepromptService>();

  const account = (id: UserId, isActive: boolean) =>
    ({
      id,
      isActive,
      name: id[0],
      email: `${id[0]}@test`,
      avatarColor: "#0b3b40",
    }) as ListedAccount;
  const workAccount = account(work, true);
  const homeAccount = account(home, false);
  const item = (
    id: string,
    owner: ListedAccount,
    props: Partial<CipherView> = {},
    folderName?: string,
  ): AccountItem => ({
    cipher: Object.assign(new CipherView(), {
      id,
      name: id,
      type: CipherType.Login,
      viewPassword: true,
      ...props,
    }),
    account: owner,
    folderName,
  });

  const names = () => component["rows"]().map(({ cipher }) => cipher.name);
  const filter = (key: string, value: unknown) => {
    const menu = fixture.debugElement
      .queryAll(By.directive(FilterMenuComponent))
      .map((element) => element.componentInstance as FilterMenuComponent)
      .find((candidate) => candidate.key() === key)!;
    menu.setValue(value);
    fixture.detectChanges();
  };

  beforeEach(() => {
    jest.resetAllMocks();
    items$ = new BehaviorSubject<AccountItem[] | null>([
      item("bank", workAccount, { favorite: true }, "Money"),
      item("mail", homeAccount, {}, "Money"),
      item("note", workAccount, { type: CipherType.SecureNote }),
      item("wiki", workAccount, { organizationId: acme }),
    ]);
    cipherService.filterCiphersForUrl.mockImplementation(async (ciphers) =>
      ciphers.filter(({ name }) => name === "mail"),
    );
    passwordRepromptService.passwordRepromptCheck.mockResolvedValue(true);
    const searchService = mock<SearchService>();
    searchService.searchCiphersBasic.mockImplementation((ciphers, query) =>
      ciphers.filter(({ name }) => name!.includes(query)),
    );
    const i18nService = mock<I18nService>();
    i18nService.t.mockImplementation((key) => key);

    TestBed.configureTestingModule({
      imports: [AllAccountsListComponent],
      providers: [
        {
          provide: AllAccountsItemsService,
          useValue: { items$, hasLockedAccounts$: of(true) },
        },
        { provide: CipherService, useValue: cipherService },
        { provide: CompactModeService, useValue: { enabled$: of(false) } },
        { provide: ConfigService, useValue: { getFeatureFlag$: () => of(false) } },
        { provide: CopyCipherFieldService, useValue: copyCipherFieldService },
        { provide: CrossVaultActionsService, useValue: mock<CrossVaultActionsService>() },
        {
          provide: CrossVaultService,
          useValue: {
            vaults$: of([
              { key: vaultKey(work), account: workAccount, collections: [] },
              {
                key: vaultKey(work, acme),
                account: workAccount,
                organization: { id: acme, name: "Acme" },
                collections: [],
              },
              { key: vaultKey(home), account: homeAccount, collections: [] },
            ]),
          },
        },
        { provide: DomainSettingsService, useValue: { showFavicons$: of(false) } },
        { provide: EnvironmentService, useValue: { environment$: of({ getIconsUrl: () => "" }) } },
        { provide: I18nService, useValue: i18nService },
        { provide: LogService, useValue: mock<LogService>() },
        { provide: PasswordRepromptService, useValue: passwordRepromptService },
        { provide: SearchService, useValue: searchService },
      ],
    });
    fixture = TestBed.createComponent(AllAccountsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("lists the items of every account", () => {
    expect(names()).toEqual(["bank", "mail", "note", "wiki"]);
    expect(fixture.nativeElement.textContent).toContain("allAccountsLocked");
  });

  it("filters by vault, where an organization is a vault of its own", () => {
    filter("vault", [vaultKey(work)]);
    expect(names()).toEqual(["bank", "note"]);

    filter("vault", [vaultKey(work, acme), vaultKey(home)]);
    expect(names()).toEqual(["mail", "wiki"]);

    filter("vault", []);
    expect(names()).toHaveLength(4);
  });

  it("filters by type and by folder name across accounts", () => {
    filter("type", CipherType.SecureNote);
    expect(names()).toEqual(["note"]);

    filter("type", null);
    filter("folder", ["Money"]);
    expect(names()).toEqual(["bank", "mail"]);
  });

  it("puts matches for the page and favorites first, unless the user searches", async () => {
    fixture.componentRef.setInput("pageUrl", "https://mail.test");
    fixture.detectChanges();
    await fixture.whenStable();

    const groups = () =>
      component["groups"]().map(({ key, rows }) => [key, rows.map(({ cipher }) => cipher.name)]);
    expect(groups()).toEqual([
      ["autofillSuggestions", ["mail"]],
      ["favorites", ["bank"]],
    ]);

    component["searchText"].set("i");
    expect(groups()).toEqual([]);
    expect(names()).toEqual(["mail", "wiki"]);
  });

  it("asks for the owner's master password before it fills", async () => {
    const filled: AccountItem[] = [];
    component.fillItem.subscribe((row) => filled.push(row));
    const row = items$.value![1];

    passwordRepromptService.passwordRepromptCheck.mockResolvedValue(false);
    await component["fill"](row);
    expect(filled).toEqual([]);

    passwordRepromptService.passwordRepromptCheck.mockResolvedValue(true);
    await component["fill"](row);
    expect(passwordRepromptService.passwordRepromptCheck).toHaveBeenCalledWith(row.cipher, home);
    expect(filled).toEqual([row]);
  });

  it("copies from the account that owns the item", async () => {
    const row = items$.value![1];
    const decrypted = Object.assign(new CipherView(), { id: "mail" });
    decrypted.login.password = "secret";
    cipherService.getAllDecryptedForIds.mockResolvedValue([decrypted]);

    await component["copyField"](row, "password");

    expect(cipherService.getAllDecryptedForIds).toHaveBeenCalledWith(home, ["mail"]);
    expect(copyCipherFieldService.copy).toHaveBeenCalledWith(
      "secret",
      "password",
      decrypted,
      true,
      home,
    );
  });
});
