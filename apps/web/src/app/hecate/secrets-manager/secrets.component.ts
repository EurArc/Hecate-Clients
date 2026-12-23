import { ChangeDetectionStrategy, Component, effect, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute } from "@angular/router";
import { firstValueFrom, map } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { PlatformUtilsService } from "@bitwarden/common/platform/abstractions/platform-utils.service";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { SecretSummary } from "./models";
import { SecretDialogComponent } from "./secret-dialog.component";
import { SecretsManagerService } from "./secrets-manager.service";

@Component({
  selector: "hecate-sm-secrets",
  templateUrl: "secrets.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecretsComponent {
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly platformUtilsService = inject(PlatformUtilsService);
  protected readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<SecretSummary>();
  /** Set by the project list to show only the secrets of one project. */
  protected readonly projectId = toSignal(
    inject(ActivatedRoute).queryParamMap.pipe(map((params) => params.get("project") ?? undefined)),
  );

  constructor() {
    effect(() => {
      this.organizationId();
      this.projectId();
      void this.load();
    });
  }

  protected async open(row?: SecretSummary) {
    const dialog = SecretDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      secretId: row?.id,
      projectId: this.projectId(),
    });
    await firstValueFrom(dialog.closed);
    await this.load();
  }

  protected readonly copyValue = async (row: SecretSummary) => {
    const { value } = await this.service.getSecret(this.organizationId(), row.id);
    this.platformUtilsService.copyToClipboard(value);
    this.toast("secretValueCopied");
  };

  protected async remove(row: SecretSummary) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "deleteSecret" },
      content: { key: "hecateDeleteSecretDesc", placeholders: [row.name] },
      acceptButtonText: { key: "deleteSecret" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.deleteSecrets([row.id]);
      this.toast("softDeletesSuccessToast");
      await this.load();
    }
  }

  protected search(text: string) {
    const wanted = text.trim().toLowerCase();
    this.dataSource.filter = (row) => row.name.toLowerCase().includes(wanted);
  }

  private toast(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
  }

  private async load() {
    try {
      this.failed.set(false);
      this.dataSource.data = await this.service.getSecrets(this.organizationId(), this.projectId());
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
