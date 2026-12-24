import { ScrollingModule } from "@angular/cdk/scrolling";
import { NgTemplateOutlet } from "@angular/common";
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { combineLatest, map, of, switchMap } from "rxjs";

import { IconComponent as VaultIconComponent } from "@bitwarden/angular/vault/components/icon.component";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SearchService } from "@bitwarden/common/vault/abstractions/search.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { DIALOG_CIPHER_MENU_ITEMS } from "@bitwarden/common/vault/types/cipher-menu-items";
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
  ScrollLayoutHostDirective,
  SearchModule,
  SkeletonComponent,
  TypographyModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { CopyCipherFieldService } from "../services/copy-cipher-field.service";
import { PasswordRepromptService } from "../services/password-reprompt.service";

import { AccountItem, AllAccountsItemsService } from "./all-accounts-items.service";
import { CrossVaultActionsService } from "./cross-vault-actions.service";
import { vaultIconTile, vaultLabel } from "./cross-vault-dialog.component";
import { CrossVaultService, vaultKey } from "./cross-vault.service";
import { findDuplicateItems } from "./duplicate-items";

type CopyableField = "username" | "password" | "totp";

/**
 * The items of every unlocked account in one list, with a filter by vault. The host opens and
 * fills items, since that differs between clients.
 */
@Component({
  selector: "vault-all-accounts-list",
  templateUrl: "./all-accounts-list.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "tw-flex tw-flex-col tw-min-h-0" },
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
    NgTemplateOutlet,
    ScrollingModule,
    ScrollLayoutDirective,
    ScrollLayoutHostDirective,
    SearchModule,
    SkeletonComponent,
    TypographyModule,
    VaultIconComponent,
  ],
})
export class AllAccountsListComponent {
  private readonly cipherService = inject(CipherService);
  /** Only the extension has a compact mode. */
  private readonly compactModeService = inject(CompactModeService, { optional: true });
  private readonly copyCipherFieldService = inject(CopyCipherFieldService);
  private readonly crossVaultActions = inject(CrossVaultActionsService);
  private readonly crossVaultService = inject(CrossVaultService);
  private readonly i18nService = inject(I18nService);
  private readonly itemsService = inject(AllAccountsItemsService);
  private readonly passwordRepromptService = inject(PasswordRepromptService);
  private readonly searchService = inject(SearchService);

  /** The page that items can be filled into. Its matching items are listed first. */
  readonly pageUrl = input<string | null>(null);
  /** False on a blocked site and in a window that has no page to fill. */
  readonly canFill = input(false, { transform: booleanAttribute });
  /** Blocks the list while the host switches accounts. */
  readonly busy = input(false, { transform: booleanAttribute });

  readonly openItem = output<AccountItem>();
  /** The user has already confirmed the master password of a protected item. */
  readonly fillItem = output<AccountItem>();

  protected readonly hasLockedAccounts = toSignal(this.itemsService.hasLockedAccounts$, {
    initialValue: false,
  });
  protected readonly items = toSignal(this.itemsService.items$, { initialValue: null });
  private readonly vaults = toSignal(this.crossVaultService.vaults$, { initialValue: [] });

  protected readonly searchText = signal("");

  private readonly vaultMenu = viewChild<FilterMenuComponent>("vaultMenu");
  private readonly typeMenu = viewChild<FilterMenuComponent>("typeMenu");
  private readonly folderMenu = viewChild<FilterMenuComponent>("folderMenu");
  private readonly showMenu = viewChild<FilterMenuComponent>("showMenu");

  protected readonly vaultOptions = computed(() =>
    this.vaults().map((vault) => ({
      key: vault.key,
      label: vaultLabel(vault, this.i18nService.t("myVault"), true),
      iconTile: vaultIconTile(vault),
    })),
  );

  protected readonly typeOptions = computed(() => {
    const present = new Set((this.items() ?? []).map(({ cipher }) => typeOf(cipher)));
    return DIALOG_CIPHER_MENU_ITEMS.filter(({ type }) => present.has(type));
  });

  /** Folders of the same name in several accounts are one option. */
  protected readonly folderOptions = computed(() => {
    const names = (this.items() ?? []).map(({ folderName }) => folderName).filter((name) => !!name);
    return [...new Set(names)].sort((a, b) => a!.localeCompare(b!));
  });

  protected readonly rowSize = toSignal(
    (this.compactModeService?.enabled$ ?? of(false)).pipe(map((compact) => (compact ? 53 : 61))),
    { initialValue: 61 },
  );

  private readonly pageCiphers = toSignal(
    combineLatest([toObservable(this.items), toObservable(this.pageUrl)]).pipe(
      switchMap(([items, url]) =>
        items == null || !url
          ? of<CipherViewLike[]>([])
          : this.cipherService.filterCiphersForUrl(
              items.map((item) => item.cipher),
              url,
            ),
      ),
      map((ciphers) => new Set(ciphers)),
    ),
    { initialValue: new Set<CipherViewLike>() },
  );

  protected readonly rows = computed<AccountItem[]>(() => {
    const vaults = asList(this.vaultMenu()?.value());
    const type = this.typeMenu()?.value();
    const folders = asList(this.folderMenu()?.value());

    let items = (this.items() ?? []).filter(
      ({ cipher, account, folderName }) =>
        (vaults.length === 0 ||
          vaults.includes(vaultKey(account.id, cipher.organizationId as string | undefined))) &&
        (type == null || typeOf(cipher) === type) &&
        (folders.length === 0 || folders.includes(folderName ?? "")),
    );
    if (this.showsDuplicates()) {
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

  protected readonly showsDuplicates = computed(() => this.showMenu()?.value() != null);

  /** The groups above the full list. Searching and the duplicates view show one list only. */
  protected readonly groups = computed(() => {
    if (this.searchText().trim() || this.showsDuplicates()) {
      return [];
    }
    const rows = this.rows();
    return [
      {
        key: "autofillSuggestions",
        rows: rows.filter(({ cipher }) => this.pageCiphers().has(cipher)),
      },
      { key: "favorites", rows: rows.filter(({ cipher }) => cipher.favorite) },
    ].filter((group) => group.rows.length > 0);
  });

  protected readonly emptyKey = computed(() => {
    if (this.searchText().trim()) {
      return "allAccountsNoMatch";
    }
    return this.showsDuplicates() ? "allAccountsNoDuplicates" : "noItemsInList";
  });

  protected trackItem(_index: number, item: AccountItem): string {
    return `${item.account.id}${CipherViewLikeUtils.getId(item.cipher)}`;
  }

  protected subtitle(cipher: CipherViewLike): string {
    return CipherViewLikeUtils.subtitle(cipher) ?? "";
  }

  /** The account and, for an organization's item, the organization. */
  protected origin({ cipher, account }: AccountItem): string {
    const key = vaultKey(account.id, cipher.organizationId as string | undefined);
    return this.vaultOptions().find((option) => option.key === key)?.label ?? account.email;
  }

  protected organizationTile({ cipher, account }: AccountItem) {
    return cipher.organizationId == null
      ? undefined
      : this.vaultOptions().find(
          ({ key }) => key === vaultKey(account.id, cipher.organizationId as unknown as string),
        )?.iconTile;
  }

  protected isFillable(cipher: CipherViewLike): boolean {
    const type = typeOf(cipher);
    return (
      this.canFill() &&
      (type === CipherType.Login || type === CipherType.Card || type === CipherType.Identity)
    );
  }

  protected canCopyField(cipher: CipherViewLike, field: CopyableField): boolean {
    return (
      typeOf(cipher) === CipherType.Login &&
      (field !== "password" || cipher.viewPassword) &&
      CipherViewLikeUtils.hasCopyableValue(cipher, field)
    );
  }

  protected canDuplicate({ cipher, account }: AccountItem): boolean {
    return this.crossVaultActions.canCopy(cipher, account.id);
  }

  protected canMove({ cipher, account }: AccountItem): boolean {
    return this.crossVaultActions.canMove(cipher, account.id);
  }

  protected async fill(item: AccountItem): Promise<void> {
    if (await this.confirmed(item)) {
      this.fillItem.emit(item);
    }
  }

  protected async copyField(item: AccountItem, field: CopyableField): Promise<void> {
    const id = CipherViewLikeUtils.getId(item.cipher);
    if (id == null || (field !== "username" && !(await this.confirmed(item)))) {
      return;
    }
    const [cipher] = await this.cipherService.getAllDecryptedForIds(item.account.id, [id]);
    const value = cipher?.login?.[field];
    if (value) {
      await this.copyCipherFieldService.copy(
        value,
        field,
        cipher,
        true,
        item.account.isActive ? undefined : item.account.id,
      );
    }
  }

  protected async duplicate({ cipher, account }: AccountItem): Promise<void> {
    await this.crossVaultActions.copy(cipher, account.id);
  }

  protected async move({ cipher, account }: AccountItem): Promise<void> {
    await this.crossVaultActions.move(cipher, account.id);
  }

  private confirmed({ cipher, account }: AccountItem): Promise<boolean> {
    return this.passwordRepromptService.passwordRepromptCheck(cipher, account.id);
  }
}

function typeOf(cipher: CipherViewLike): CipherType {
  return CipherViewLikeUtils.getType(cipher);
}

function asList(value: unknown): string[] {
  return Array.isArray(value) ? value : [];
}
