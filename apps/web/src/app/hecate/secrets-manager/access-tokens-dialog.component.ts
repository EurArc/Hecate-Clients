import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { AccessTokenInfo, MachineAccount } from "./models";
import { SecretsManagerService } from "./secrets-manager.service";

interface AccessTokensDialogData {
  organizationId: OrganizationId;
  account: MachineAccount;
}

@Component({
  selector: "hecate-access-tokens-dialog",
  templateUrl: "access-tokens-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessTokensDialogComponent implements OnInit {
  protected readonly data = inject<AccessTokensDialogData>(DIALOG_DATA);
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly tokens = signal<AccessTokenInfo[]>([]);
  /** The complete new token. Gone when the dialog closes. */
  protected readonly created = signal<string | undefined>(undefined);
  protected readonly lifetimes = [30, 90, 365, 0].map((days) => ({
    days,
    label: days ? this.i18nService.t("hecateDays", days) : this.i18nService.t("neverExpires"),
  }));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ["", [Validators.required, Validators.maxLength(100)]],
    days: [90],
  });

  async ngOnInit() {
    await this.load();
  }

  protected isExpired(token: AccessTokenInfo) {
    return token.expireAt != null && new Date(token.expireAt) < new Date();
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { name, days } = this.form.getRawValue();
    const expireAt = days ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString() : null;
    this.created.set(
      await this.service.createAccessToken(
        this.data.organizationId,
        this.data.account.id,
        name.trim(),
        expireAt,
      ),
    );
    this.form.reset();
    await this.load();
  };

  protected async revoke(token: AccessTokenInfo) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "revokeAccessToken" },
      content: { key: "revokeAccessTokenDesc" },
      acceptButtonText: { key: "revokeAccessToken" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    await this.service.revokeAccessTokens(this.data.account.id, [token.id]);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("accessTokenRevoked"),
    });
    await this.load();
  }

  private async load() {
    this.tokens.set(
      await this.service.getAccessTokens(this.data.organizationId, this.data.account.id),
    );
    this.loading.set(false);
  }

  static open(dialogService: DialogService, data: AccessTokensDialogData) {
    return dialogService.open(AccessTokensDialogComponent, { data });
  }
}
