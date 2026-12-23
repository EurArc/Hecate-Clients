import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { SecretSummary } from "./models";
import { SecretsManagerService } from "./secrets-manager.service";

@Component({
  selector: "hecate-sm-trash",
  templateUrl: "trash.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrashComponent implements OnInit {
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  protected readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<SecretSummary>();

  async ngOnInit() {
    await this.load();
  }

  protected async restore(row: SecretSummary) {
    await this.service.restoreSecrets(this.organizationId(), [row.id]);
    this.toast("secretRestoredSuccessToast");
    await this.load();
  }

  protected async remove(row: SecretSummary) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "permanentlyDelete" },
      content: { key: "hecateDeleteForeverDesc", placeholders: [row.name] },
      acceptButtonText: { key: "permanentlyDelete" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.deleteSecretsForever(this.organizationId(), [row.id]);
      this.toast("hecateDeleted");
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
      this.dataSource.data = await this.service.getTrash(this.organizationId());
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
