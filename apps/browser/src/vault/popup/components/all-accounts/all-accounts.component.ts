import { ScrollingModule } from "@angular/cdk/scrolling";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { combineLatest, map, of, switchMap } from "rxjs";

import { IconComponent as VaultIconComponent } from "@bitwarden/angular/vault/components/icon.component";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SearchService } from "@bitwarden/common/vault/abstractions/search.service";
import { CipherRepromptType, CipherType } from "@bitwarden/common/vault/enums";
import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import {
  AvatarModule,
  ButtonModule,
  CompactModeService,
  FilterMenuComponent,
  FilterMenuModule,
  IconButtonModule,
  IconModule,
  ItemModule,
  MenuModule,
  ScrollLayoutDirective,
  SearchModule,
  SkeletonComponent,
  ToggleGroupModule,
  TypographyModule,
} from "@bitwarden/components";
import { LogService } from "@bitwarden/logging";
import { I18nPipe } from "@bitwarden/ui-common";
import { CopyCipherFieldService, PasswordRepromptService } from "@bitwarden/vault";

import { AccountSwitcherService } from "../../../../auth/popup/account-switching/services/account-switcher.service";
import { PopOutComponent } from "../../../../platform/popup/components/pop-out.component";
import { PopupHeaderComponent } from "../../../../platform/popup/layout/popup-header.component";
import { PopupPageComponent } from "../../../../platform/popup/layout/popup-page.component";
import { VaultPopupAutofillService } from "../../services/vault-popup-autofill.service";

import { AccountItem, AllAccountsItemsService } from "./all-accounts-items.service";
import { findDuplicateItems } from "./duplicate-items";

const ItemView = Object.freeze({
  All: "all",
  ThisPage: "thisPage",
  Duplicates: "duplicates",
} as const);
type ItemView = (typeof ItemView)[keyof typeof ItemView];

type CopyableField = "username" | "password" | "totp";

/** Lists, searches and fills the items of every unlocked account without switching accounts. */
@Component({
  selector: "app-all-accounts",
  templateUrl: "./all-accounts.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AvatarModule,
    ButtonModule,
    FilterMenuModule,
    FormsModule,
    I18nPipe,
    IconButtonModule,
    IconModule,
    ItemModule,
    MenuModule,
    PopOutComponent,
    PopupHeaderComponent,
    PopupPageComponent,
    ScrollingModule,
    ScrollLayoutDirective,
    SearchModule,
    SkeletonComponent,
    ToggleGroupModule,
    TypographyModule,
    VaultIconComponent,
  ],
})
export class AllAccountsComponent {
  private readonly accountSwitcherService = inject(AccountSwitcherService);
  private readonly autofillService = inject(VaultPopupAutofillService);
  private readonly cipherService = inject(CipherService);
  private readonly compactModeService = inject(CompactModeService);
  private readonly copyCipherFieldService = inject(CopyCipherFieldService);
  private readonly itemsService = inject(AllAccountsItemsService);
  private readonly logService = inject(LogService);
  private readonly passwordRepromptService = inject(PasswordRepromptService);
  private readonly router = inject(Router);
  private readonly searchService = inject(SearchService);

  protected readonly ItemView = ItemView;

  protected readonly accounts = toSignal(this.itemsService.unlockedAccounts$, { initialValue: [] });
  protected readonly hasLockedAccounts = toSignal(this.itemsService.hasLockedAccounts$, {
    initialValue: false,
  });
  protected readonly items = toSignal(this.itemsService.items$, { initialValue: null });

  protected readonly searchText = signal("");
  protected readonly view = signal<ItemView>(ItemView.All);
  protected readonly busy = signal(false);

  private readonly accountMenu = viewChild<FilterMenuComponent>("accountMenu");

  protected readonly rowSize = toSignal(
    this.compactModeService.enabled$.pipe(map((compact) => (compact ? 53 : 61))),
    { initialValue: 61 },
  );

  /** False on a blocked site and in a window that has no page to fill. */
  protected readonly canFill = toSignal(
    combineLatest([
      this.autofillService.autofillAllowed$,
      this.autofillService.currentTabIsOnBlocklist$,
    ]).pipe(map(([allowed, blocked]) => allowed && !blocked)),
    { initialValue: false },
  );

  /** The ciphers that match the current page. */
  private readonly pageCiphers = toSignal(
    combineLatest([toObservable(this.items), this.autofillService.currentAutofillTab$]).pipe(
      switchMap(([items, tab]) =>
        items == null || !tab?.url
          ? of<CipherViewLike[]>([])
          : this.cipherService.filterCiphersForUrl(
              items.map((item) => item.cipher),
              tab.url,
            ),
      ),
      map((ciphers) => new Set(ciphers)),
    ),
    { initialValue: new Set<CipherViewLike>() },
  );

  protected readonly rows = computed<AccountItem[]>(() => {
    const accountId = this.accountMenu()?.value();
    let items = this.items() ?? [];
    if (accountId != null) {
      items = items.filter((item) => item.account.id === accountId);
    }

    if (this.view() === ItemView.ThisPage) {
      items = items.filter((item) => this.pageCiphers().has(item.cipher));
    } else if (this.view() === ItemView.Duplicates) {
      items = findDuplicateItems(items);
    }

    const query = this.searchText().trim();
    if (!query) {
      return items;
    }
    const found = new Set(
      this.searchService.searchCiphersBasic(
        items.map((item) => item.cipher),
        query,
      ),
    );
    return items.filter((item) => found.has(item.cipher));
  });

  protected readonly emptyKey = computed(() => {
    if (this.searchText().trim()) {
      return "noItemsMatchSearch";
    }
    switch (this.view()) {
      case ItemView.ThisPage:
        return "allAccountsNoPageItems";
      case ItemView.Duplicates:
        return "allAccountsNoDuplicates";
      default:
        return "noItemsInList";
    }
  });

  protected trackItem(_index: number, item: AccountItem): string {
    return `${item.account.id}${CipherViewLikeUtils.getId(item.cipher)}`;
  }

  protected subtitle(cipher: CipherViewLike): string {
    return CipherViewLikeUtils.subtitle(cipher) ?? "";
  }

  protected isFillable(cipher: CipherViewLike): boolean {
    const type = CipherViewLikeUtils.getType(cipher);
    return (
      this.canFill() &&
      (type === CipherType.Login || type === CipherType.Card || type === CipherType.Identity)
    );
  }

  protected canCopy(cipher: CipherViewLike, field: CopyableField): boolean {
    return (
      CipherViewLikeUtils.getType(cipher) === CipherType.Login &&
      (field !== "password" || cipher.viewPassword) &&
      CipherViewLikeUtils.hasCopyableValue(cipher, field)
    );
  }

  protected async fill(item: AccountItem): Promise<void> {
    const id = CipherViewLikeUtils.getId(item.cipher);
    if (id == null || this.needsSwitch(item)) {
      return this.open(item);
    }
    await this.autofillService.doAutofill(
      { id, reprompt: item.cipher.reprompt as CipherRepromptType },
      true,
      false,
      item.account.isActive ? undefined : item.account.id,
    );
  }

  protected async copy(item: AccountItem, field: CopyableField): Promise<void> {
    const id = CipherViewLikeUtils.getId(item.cipher);
    if (id == null || this.needsSwitch(item)) {
      return this.open(item);
    }
    const [cipher] = await this.cipherService.getAllDecryptedForIds(item.account.id, [id]);
    const value = cipher?.login?.[field];
    if (value) {
      await this.copyCipherFieldService.copy(
        value,
        field,
        cipher,
        false,
        item.account.isActive ? undefined : item.account.id,
      );
    }
  }

  /** Shows the item in the account that owns it, which becomes the active account. */
  protected async open(item: AccountItem): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      if (!item.account.isActive) {
        const result = await this.accountSwitcherService.selectAccount(item.account.id);
        if (result?.authenticationStatus !== AuthenticationStatus.Unlocked) {
          // The background routes to the lock or login page.
          return;
        }
      }
      if (await this.passwordRepromptService.passwordRepromptCheck(item.cipher)) {
        await this.router.navigate(["/view-cipher"], {
          queryParams: {
            cipherId: CipherViewLikeUtils.getId(item.cipher),
            type: CipherViewLikeUtils.getType(item.cipher),
          },
        });
      }
    } catch (e) {
      this.logService.error("[AllAccountsComponent] Could not open the item", e);
    } finally {
      this.busy.set(false);
    }
  }

  /** The master password prompt only checks the active account's password. */
  private needsSwitch({ account, cipher }: AccountItem): boolean {
    return !account.isActive && cipher.reprompt !== CipherRepromptType.None;
  }
}
