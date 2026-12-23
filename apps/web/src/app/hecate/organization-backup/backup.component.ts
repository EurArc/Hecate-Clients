import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { FormBuilder } from "@angular/forms";
import { exhaustMap, firstValueFrom, interval, map, switchMap } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import { SecretVerificationRequest } from "@bitwarden/common/auth/models/request/secret-verification.request";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { getById } from "@bitwarden/common/platform/misc";
import { SyncService } from "@bitwarden/common/platform/sync";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { confirmIdentity } from "../shared/confirm-identity";
import { injectOrganizationId } from "../shared/route-organization";
import { ApprovalResponse } from "../two-person-rule/approvals";
import { TwoPersonRuleService } from "../two-person-rule/two-person-rule.service";

import {
  BackupFileResponse,
  BackupResponse,
  buildBackupForm,
  formatSize,
  keepsSecret,
  readSettings,
  TargetKind,
  targetMistake,
  writeSettings,
} from "./backup";
import { BackupKeyDialogComponent } from "./backup-key-dialog.component";
import { BackupService } from "./backup.service";
import { RestoreDialogComponent } from "./restore-dialog.component";

/** The server starts a backup within a minute and works on its own, so the page asks again. */
const REFRESH_MS = 10_000;

/** Encrypted backups of one organization: key, target, state and restoring. */
@Component({
  selector: "hecate-organization-backup",
  templateUrl: "backup.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrganizationBackupComponent implements OnInit {
  private readonly service = inject(BackupService);
  private readonly twoPersonRule = inject(TwoPersonRuleService);
  private readonly organizationService = inject(OrganizationService);
  private readonly accountService = inject(AccountService);
  private readonly userVerificationService = inject(UserVerificationService);
  private readonly syncService = inject(SyncService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly organizationId = injectOrganizationId();

  protected readonly Kind = TargetKind;
  protected readonly loading = signal(true);
  /** Translation key of the reason why there is nothing to show. */
  protected readonly failed = signal<string | undefined>(undefined);
  protected readonly backup = signal<BackupResponse | undefined>(undefined);
  protected readonly files = signal<BackupFileResponse[]>([]);
  protected readonly filesError = signal<string | undefined>(undefined);
  protected readonly filesLoading = signal(false);
  /** Own steps on this page that wait for a second owner or were approved by one. */
  protected readonly approvals = signal<ApprovalResponse[]>([]);

  protected readonly form = buildBackupForm(inject(FormBuilder));
  protected readonly mistake = signal<string | undefined>(undefined);
  private readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    {
      initialValue: this.form.getRawValue(),
    },
  );
  protected readonly kind = computed(() => this.value().kind);
  protected readonly secretStays = computed(() => {
    const backup = this.backup();
    return backup != null && keepsSecret(backup, this.value());
  });

  async ngOnInit() {
    try {
      const backup = await this.service.get(this.organizationId());
      this.form.setValue(readSettings(backup));
      this.show(backup);
    } catch (error) {
      const missing = error instanceof ErrorResponse && error.statusCode === 404;
      this.failed.set(missing ? "hecateServerTooOld" : "hecateLoadFailed");
      return;
    } finally {
      this.loading.set(false);
    }
    await this.loadApprovals();
    interval(REFRESH_MS)
      .pipe(
        exhaustMap(() => this.refresh()),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  protected readonly createKey = async () => {
    if (this.backup()!.hasKey) {
      const confirmed = await this.dialogService.openSimpleDialog({
        title: { key: "hecateBackupKeyReplace" },
        content: { key: "hecateBackupKeyReplaceDesc" },
        acceptButtonText: { key: "hecateBackupKeyReplace" },
        type: "warning",
      });
      if (!confirmed) {
        return;
      }
    }
    let key: string | undefined;
    await this.withProof("hecateBackupKeyCreate", async (proof) => {
      key = await this.service.createKey(this.organizationId(), proof);
    });
    if (key != null) {
      const organization = await firstValueFrom(
        this.accountService.activeAccount$.pipe(
          getUserId,
          switchMap((userId) => this.organizationService.organizations$(userId)),
          getById(this.organizationId()),
        ),
      );
      BackupKeyDialogComponent.open(this.dialogService, {
        key,
        organizationName: organization?.name ?? "",
      });
    }
  };

  protected readonly save = async () => {
    this.form.markAllAsTouched();
    const value = this.form.getRawValue();
    this.mistake.set(targetMistake(this.backup()!, value));
    if (this.form.invalid || this.mistake() != null) {
      return;
    }
    const saved = await this.withProof("save", (proof) =>
      this.service.save(this.organizationId(), writeSettings(value), proof),
    );
    if (saved) {
      this.form.controls.secretKey.reset();
      this.success("hecateBackupSaved");
    }
  };

  protected readonly run = async () => {
    await this.service.run(this.organizationId());
    this.success("hecateBackupStarts");
    await this.refresh();
  };

  protected readonly loadFiles = async () => {
    this.filesLoading.set(true);
    try {
      this.files.set(await this.service.files(this.organizationId()));
      this.filesError.set(undefined);
    } catch (error) {
      // The target can be out of reach. The server says why, and the rest of the page still works.
      this.filesError.set(
        (error instanceof ErrorResponse && error.getSingleMessage()) ||
          this.i18nService.t("hecateLoadFailed"),
      );
    } finally {
      this.filesLoading.set(false);
    }
  };

  protected restore(file: BackupFileResponse) {
    RestoreDialogComponent.open(this.dialogService, {
      file: file.name,
      date: file.creationDate,
      restore: async (key, overwrite) => {
        const started = await this.withProof("hecateRestoreBackup", (proof) =>
          this.service.restore(this.organizationId(), { file: file.name, key, overwrite }, proof),
        );
        if (started) {
          this.success("hecateRestoreStarts");
        }
        return started;
      },
    });
  }

  protected size(file: BackupFileResponse) {
    return formatSize(file.size, this.i18nService.translationLocale || "en");
  }

  /** Returns whether the step was done. Errors are passed on, so that the button shows them. */
  private async withProof(
    title: string,
    action: (proof: SecretVerificationRequest) => Promise<void>,
  ): Promise<boolean> {
    const proof = await confirmIdentity(this.dialogService, this.userVerificationService, {
      title,
    });
    if (proof == null) {
      return false;
    }
    try {
      await action(proof);
      return true;
    } finally {
      // Also after an error: the step may have become a request to a second owner.
      await this.refresh();
      await this.loadApprovals();
    }
  }

  /** Updates the state, but never what the person is typing. */
  private async refresh() {
    try {
      this.show(await this.service.get(this.organizationId()));
    } catch {
      // The next round tries again.
    }
  }

  private async loadApprovals() {
    try {
      const approvals = await this.twoPersonRule.getApprovals(this.organizationId());
      this.approvals.set(approvals.filter((a) => a.mine && a.action.startsWith("backup.")));
    } catch {
      this.approvals.set([]);
    }
  }

  private show(backup: BackupResponse) {
    const before = this.backup();
    this.backup.set(backup);
    if (
      backup.target !== "" &&
      (before?.target !== backup.target || before.lastBackupDate !== backup.lastBackupDate)
    ) {
      void this.loadFiles();
    }
    if (before?.running === "restore" && backup.running == null) {
      void this.syncService.fullSync(true);
    }
  }

  private success(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
  }
}
