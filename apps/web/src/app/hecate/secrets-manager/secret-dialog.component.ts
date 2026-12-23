import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { Project, SecretVersion } from "./models";
import { SecretsManagerService } from "./secrets-manager.service";

export interface SecretDialogData {
  organizationId: OrganizationId;
  /** Leave out to create a secret. */
  secretId?: string;
  projectId?: string;
}

@Component({
  selector: "hecate-secret-dialog",
  templateUrl: "secret-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecretDialogComponent implements OnInit {
  protected readonly data = inject<SecretDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef);
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);

  protected readonly loading = signal(true);
  protected readonly canWrite = signal(true);
  protected readonly projects = signal<Project[]>([]);
  protected readonly versions = signal<SecretVersion[]>([]);
  /** Versions whose value is currently readable. */
  protected readonly revealed = signal<ReadonlySet<string>>(new Set());
  private readonly storedValue = signal("");

  protected readonly form = inject(FormBuilder).group({
    name: ["", [Validators.required, Validators.maxLength(500)]],
    value: ["", [Validators.required, Validators.maxLength(25000)]],
    note: ["", Validators.maxLength(7000)],
    projectId: [this.data.projectId ?? null],
  });

  async ngOnInit() {
    const { organizationId, secretId } = this.data;
    const projects = await this.service.getProjects(organizationId);
    if (secretId == null) {
      this.projects.set(projects.filter((p) => p.write));
    } else {
      const [secret, versions] = await Promise.all([
        this.service.getSecret(organizationId, secretId),
        this.service.getVersions(organizationId, secretId),
      ]);
      const current = secret.projects[0]?.id;
      this.projects.set(projects.filter((p) => p.write || p.id === current));
      this.versions.set(versions);
      this.canWrite.set(secret.write);
      this.storedValue.set(secret.value);
      this.form.setValue({
        name: secret.name,
        value: secret.value,
        note: secret.note,
        projectId: current ?? null,
      });
      if (!secret.write) {
        this.form.disable();
      }
    }
    this.loading.set(false);
  }

  protected toggle(version: SecretVersion) {
    this.revealed.update((ids) => {
      const next = new Set(ids);
      if (!next.delete(version.id)) {
        next.add(version.id);
      }
      return next;
    });
  }

  protected async restore(version: SecretVersion) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateRestoreVersion" },
      content: { key: "hecateRestoreVersionDesc" },
      acceptButtonText: { key: "restore" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    await this.service.restoreVersion(this.data.secretId!, version.id);
    await this.finish("secretVersionRestored");
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const raw = this.form.getRawValue();
    const input = {
      name: raw.name!,
      value: raw.value!,
      note: raw.note ?? "",
      projectId: raw.projectId,
    };
    const { organizationId, secretId } = this.data;
    if (secretId == null) {
      await this.service.createSecret(organizationId, input);
      await this.finish("secretCreated");
    } else {
      await this.service.updateSecret(
        organizationId,
        secretId,
        input,
        input.value !== this.storedValue(),
      );
      await this.finish("secretEdited");
    }
  };

  private async finish(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
    await this.dialogRef.close();
  }

  static open(dialogService: DialogService, data: SecretDialogData) {
    return dialogService.open(SecretDialogComponent, { data });
  }
}
