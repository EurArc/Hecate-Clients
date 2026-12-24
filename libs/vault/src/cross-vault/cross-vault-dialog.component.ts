import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { uuidAsString } from "@bitwarden/common/platform/abstractions/sdk/sdk.service";
import { CipherId, CollectionId, UserId } from "@bitwarden/common/types/guid";
import { CipherViewLike } from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import {
  AsyncActionsModule,
  ButtonModule,
  CalloutModule,
  DIALOG_DATA,
  DialogModule,
  DialogRef,
  DialogService,
  FormFieldModule,
  getAvatarDefaultColor,
  IconTileOptions,
  MultiSelectModule,
  SelectItemView,
  SelectModule,
  ToastService,
  TypographyModule,
} from "@bitwarden/components";
import { LogService } from "@bitwarden/logging";
import { I18nPipe } from "@bitwarden/ui-common";

import { orgIconTile, personalIconTile } from "../models/vault-icon-tile";

import {
  CrossVaultService,
  OriginalNotDeletedError,
  TransferAction,
  Vault,
  vaultKey,
} from "./cross-vault.service";

export type CrossVaultDialogData = {
  cipher: CipherViewLike;
  /** The account that owns the cipher. */
  userId: UserId;
  action: TransferAction;
};

/** The name of a vault, with its account when more than one account is involved. */
export function vaultLabel(vault: Vault, myVault: string, showAccount: boolean): string {
  const name = vault.organization?.name ?? myVault;
  return showAccount ? `${name} (${vault.account.email})` : name;
}

export function vaultIconTile(vault: Vault): IconTileOptions {
  return vault.organization == null
    ? personalIconTile(vault.account.avatarColor ?? getAvatarDefaultColor(vault.account.id))
    : orgIconTile(vault.organization.productTierType);
}

/** Asks for the vault an item is duplicated or moved into, and does it. */
@Component({
  selector: "vault-cross-vault-dialog",
  templateUrl: "./cross-vault-dialog.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    AsyncActionsModule,
    ButtonModule,
    CalloutModule,
    DialogModule,
    FormFieldModule,
    I18nPipe,
    MultiSelectModule,
    ReactiveFormsModule,
    SelectModule,
    TypographyModule,
  ],
})
export class CrossVaultDialogComponent {
  protected readonly data = inject<CrossVaultDialogData>(DIALOG_DATA);
  private readonly crossVaultService = inject(CrossVaultService);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly i18nService = inject(I18nService);
  private readonly logService = inject(LogService);
  private readonly toastService = inject(ToastService);

  protected readonly TransferAction = TransferAction;

  private readonly targets = this.crossVaultService.targets(
    this.data.cipher,
    this.data.userId,
    this.data.action,
  );

  protected readonly keptInOrganization = this.crossVaultService.isKeptInOrganization(
    this.data.cipher,
    this.data.userId,
  );

  protected readonly options = this.targets.map((vault) => ({
    key: vault.key,
    label: vaultLabel(
      vault,
      this.i18nService.t("myVault"),
      this.targets.some(({ account }) => account.id !== this.data.userId),
    ),
    iconTile: vaultIconTile(vault),
  }));

  protected readonly form = new FormGroup({
    vault: new FormControl(this.initialVault(), {
      nonNullable: true,
      validators: Validators.required,
    }),
    collections: new FormControl<SelectItemView[]>([], {
      nonNullable: true,
      validators: Validators.required,
    }),
  });

  private readonly selectedKey = toSignal(this.form.controls.vault.valueChanges, {
    initialValue: this.form.controls.vault.value,
  });
  private readonly selected = computed(() =>
    this.targets.find(({ key }) => key === this.selectedKey()),
  );

  protected readonly collections = computed(() => collectionOptions(this.selected()));
  protected readonly hasCollections = computed(() => this.selected()?.organization != null);

  /** A move from the own vault into an organization of the same account keeps the item itself. */
  protected readonly leavesOriginalInTrash = computed(() => {
    const target = this.selected();
    return (
      this.data.action === TransferAction.Move &&
      target != null &&
      (this.data.cipher.organizationId != null || target.account.id !== this.data.userId)
    );
  });

  constructor() {
    this.form.controls.vault.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((key) => this.preselectCollections(key));
    this.preselectCollections(this.form.controls.vault.value);
  }

  static open(dialogService: DialogService, data: CrossVaultDialogData) {
    return dialogService.open<boolean, CrossVaultDialogData>(CrossVaultDialogComponent, { data });
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    const target = this.selected();
    if (this.form.invalid || target == null) {
      return;
    }

    try {
      await this.crossVaultService.transfer(
        uuidAsString(this.data.cipher.id!) as CipherId,
        this.data.userId,
        target,
        target.organization == null
          ? []
          : this.form.controls.collections.value.map(({ id }) => id as CollectionId),
        this.data.action,
      );
    } catch (e) {
      if (!(e instanceof OriginalNotDeletedError)) {
        this.logService.error("[CrossVaultDialogComponent] Could not transfer the item", e);
        throw e;
      }
      this.toastService.showToast({
        variant: "warning",
        message: this.i18nService.t("crossVaultOriginalKept"),
      });
      await this.dialogRef.close(true);
      return;
    }

    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t(
        this.data.action === TransferAction.Move ? "crossVaultMoved" : "crossVaultCopied",
        target.organization?.name ?? target.account.email,
      ),
    });
    await this.dialogRef.close(true);
  };

  /** A copy stays in its vault unless the user picks another one. */
  private initialVault(): string {
    const own = vaultKey(this.data.userId, this.data.cipher.organizationId as string | undefined);
    return this.targets.some(({ key }) => key === own) ? own : (this.targets[0]?.key ?? "");
  }

  /** The item's own shared folders for a copy in its vault, or the only one there is. */
  private preselectCollections(key: string) {
    const target = this.targets.find((vault) => vault.key === key);
    const options = collectionOptions(target);
    const current = (this.data.cipher.collectionIds ?? []) as unknown as string[];
    const control = this.form.controls.collections;
    control.setValue(
      options.length === 1 ? options : options.filter(({ id }) => current.includes(id)),
    );
    if (target?.organization == null) {
      control.disable();
    } else {
      control.enable();
    }
  }
}

function collectionOptions(vault: Vault | undefined): SelectItemView[] {
  return (vault?.collections ?? [])
    .map(({ id, name }) => ({ id, listName: name, labelName: name, icon: "bwi-shared-folder" }))
    .sort((a, b) => a.listName.localeCompare(b.listName));
}
