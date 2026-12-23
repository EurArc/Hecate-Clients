import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

export interface NameDialogData {
  /** Translation keys. */
  title: string;
  label: string;
  value?: string;
  maxLength?: number;
  /** Closes the dialog when it succeeds. Errors are shown and keep the dialog open. */
  save: (name: string) => Promise<void>;
}

/** Asks for one name. */
@Component({
  selector: "hecate-name-dialog",
  template: `
    <form bit-dialog [formGroup]="form" [bitSubmit]="submit" [title]="data.title | i18n">
      <div bitDialogContent>
        <bit-form-field>
          <bit-label>{{ data.label | i18n }}</bit-label>
          <input bitInput appAutofocus autocomplete="off" formControlName="name" />
        </bit-form-field>
      </div>
      <ng-container bitDialogFooter>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ "save" | i18n }}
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
export class NameDialogComponent {
  protected readonly data = inject<NameDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [
      this.data.value ?? "",
      [Validators.required, Validators.maxLength(this.data.maxLength ?? 500)],
    ],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    const name = this.form.getRawValue().name.trim();
    if (this.form.invalid || name === "") {
      return;
    }
    await this.data.save(name);
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: NameDialogData) {
    return dialogService.open<boolean, NameDialogData>(NameDialogComponent, { data });
  }
}
