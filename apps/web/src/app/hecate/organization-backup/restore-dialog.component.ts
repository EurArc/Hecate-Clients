import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

export interface RestoreDialogData {
  file: string;
  date: string;
  /** Closes the dialog when it returns true. Errors are shown and keep the dialog open. */
  restore: (key: string, overwrite: boolean) => Promise<boolean>;
}

/** Asks for the key of a backup and how to treat entries that changed since. */
@Component({
  selector: "hecate-restore-dialog",
  template: `
    <form
      bit-dialog
      [formGroup]="form"
      [bitSubmit]="submit"
      [title]="'hecateRestoreBackup' | i18n"
      [subtitle]="(data.date | date: 'medium') ?? data.file"
    >
      <div bitDialogContent>
        <p bitTypography="body1">{{ "hecateRestoreDesc" | i18n }}</p>
        <bit-form-field>
          <bit-label>{{ "hecateBackupKey" | i18n }}</bit-label>
          <input
            bitInput
            type="password"
            class="tw-font-mono"
            autocomplete="off"
            formControlName="key"
          />
          <button type="button" bitSuffix bitIconButton bitPasswordInputToggle></button>
          <bit-hint>{{ "hecateRestoreKeyHint" | i18n }}</bit-hint>
        </bit-form-field>
        <bit-form-control disableMargin>
          <input type="checkbox" bitCheckbox formControlName="overwrite" />
          <bit-label>{{ "hecateRestoreOverwrite" | i18n }}</bit-label>
          <bit-hint>{{ "hecateRestoreOverwriteHint" | i18n }}</bit-hint>
        </bit-form-control>
      </div>
      <ng-container bitDialogFooter>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ "restore" | i18n }}
        </button>
        <button type="button" bitButton bitFormButton buttonType="secondary" bitDialogClose>
          {{ "cancel" | i18n }}
        </button>
      </ng-container>
    </form>
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestoreDialogComponent {
  protected readonly data = inject<RestoreDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    key: ["", Validators.required],
    overwrite: [false],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    const { key, overwrite } = this.form.getRawValue();
    if (this.form.invalid || key.trim() === "") {
      return;
    }
    if (await this.data.restore(key.trim(), overwrite)) {
      await this.dialogRef.close();
    }
  };

  static open(dialogService: DialogService, data: RestoreDialogData) {
    return dialogService.open(RestoreDialogComponent, { data });
  }
}
