import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ValidatorFn, Validators } from "@angular/forms";

import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import {
  describeSchedule,
  ManagedCredential,
  parseSchedule,
  TargetMode,
  TargetSystem,
} from "./models";
import { NamedItem, PrivilegedControlsService } from "./privileged-controls.service";

interface CredentialDialogData {
  organizationId: OrganizationId;
  /** Logins that are not managed yet, plus the one of the edited credential. */
  logins: NamedItem[];
  targets: TargetSystem[];
  credential?: ManagedCredential;
}

const schedule: ValidatorFn = ({ value }) =>
  parseSchedule(value.choice, value.custom ?? "") == null ? { schedule: true } : null;

@Component({
  selector: "hecate-credential-dialog",
  templateUrl: "credential-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CredentialDialogComponent {
  protected readonly data = inject<CredentialDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly service = inject(PrivilegedControlsService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly credential = this.data.credential;
  private readonly storedSchedule = describeSchedule(
    this.credential?.schedule ?? { type: 0, value: null },
  );

  protected readonly schedules = [
    { value: "none", text: "pamRotationScheduleNone" },
    { value: "hourly", text: "pamRotationScheduleHourly" },
    { value: "6h", text: "pamRotationScheduleEvery6Hours" },
    { value: "daily", text: "pamRotationScheduleDaily" },
    { value: "weekly", text: "pamRotationScheduleWeekly" },
    { value: "monthly", text: "pamRotationScheduleMonthly" },
    { value: "interval", text: "hecateScheduleInterval" },
    { value: "cron", text: "hecateScheduleCron" },
  ];

  protected readonly form = this.formBuilder.nonNullable.group({
    cipherId: [
      { value: this.credential?.cipherId ?? "", disabled: this.credential != null },
      Validators.required,
    ],
    targetSystemId: [
      { value: this.credential?.targetSystemId ?? "", disabled: this.credential != null },
      Validators.required,
    ],
    account: [this.credential?.account ?? "", [Validators.required, Validators.maxLength(500)]],
    schedule: this.formBuilder.nonNullable.group(
      { choice: [this.storedSchedule.choice], custom: [this.storedSchedule.custom] },
      { validators: schedule },
    ),
    rotateAfterAccess: [this.credential?.rotateAfterAccess ?? true],
    terminateSessions: [this.credential?.terminateSessions ?? false],
  });

  protected get automatic() {
    const id = this.form.getRawValue().targetSystemId;
    return this.data.targets.find((t) => t.id === id)?.mode !== TargetMode.Manual;
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    await this.service.saveCredential(
      this.data.organizationId,
      {
        ...value,
        account: value.account.trim(),
        schedule: parseSchedule(value.schedule.choice, value.schedule.custom),
        terminateSessions: this.automatic && value.terminateSessions,
      },
      this.credential?.id,
    );
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: CredentialDialogData) {
    return dialogService.open<boolean, CredentialDialogData>(CredentialDialogComponent, { data });
  }
}
