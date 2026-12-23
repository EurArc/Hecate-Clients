import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";

import { UserVerificationDialogComponent } from "@bitwarden/auth/angular";
import { FileDownloadService } from "@bitwarden/common/platform/abstractions/file-download/file-download.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { ExportFile, parseImport, SecretsManagerService } from "./secrets-manager.service";

@Component({
  selector: "hecate-sm-porting",
  templateUrl: "porting.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PortingComponent {
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly fileDownloadService = inject(FileDownloadService);
  private readonly organizationId = injectOrganizationId();

  protected readonly file = signal<ExportFile | undefined>(undefined);
  protected readonly invalid = signal(false);

  protected async read(input: HTMLInputElement) {
    this.file.set(undefined);
    this.invalid.set(false);
    const file = input.files?.[0];
    if (file == null) {
      return;
    }
    try {
      this.file.set(parseImport(await file.text()));
    } catch {
      this.invalid.set(true);
    }
  }

  protected readonly import = async () => {
    await this.service.import(this.organizationId(), this.file()!);
    this.file.set(undefined);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("importSuccess"),
    });
  };

  protected readonly export = async () => {
    const result = await UserVerificationDialogComponent.open(this.dialogService, {
      title: "hecateExportSecrets",
      calloutOptions: { text: "exportSecretsWarningDesc", type: "warning" },
      confirmButtonOptions: { text: "exportNoun", type: "primary" },
    });
    if (result.userAction === "cancel" || !result.verificationSuccess) {
      return;
    }
    this.fileDownloadService.download({
      fileName: `hecate-secrets-${new Date().toISOString().slice(0, 10)}.json`,
      blobData: JSON.stringify(await this.service.export(this.organizationId()), null, 2),
      blobOptions: { type: "application/json" },
    });
  };
}
