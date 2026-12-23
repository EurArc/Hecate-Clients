import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, Validators } from "@angular/forms";

import {
  AsyncActionsModule,
  ButtonModule,
  DIALOG_DATA,
  DialogModule,
  DialogRef,
  DialogService,
  FormFieldModule,
  SelectModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { durationChoices, durationText } from "./access";

export interface AccessFormResult {
  durationMinutes: number;
  startDate: string | null;
  text: string;
}

export interface AccessFormData {
  /** Translation keys. */
  title: string;
  confirm: string;
  textLabel: string;
  textRequired: boolean;
  /** Leave out to ask only for the text. */
  duration?: { max: number | null; preferred: number; askStart: boolean };
  /** The dialog closes when it succeeds. Errors are shown and keep it open. */
  submit: (result: AccessFormResult) => Promise<unknown>;
}

/** Asks for a duration, a start and a text. Used to request, extend, decide on and end access. */
@Component({
  selector: "hecate-access-form-dialog",
  template: `
    <form bit-dialog [formGroup]="form" [bitSubmit]="submit" [title]="data.title | i18n">
      <div bitDialogContent>
        @if (data.duration; as duration) {
          <bit-form-field>
            <bit-label>{{ "hecateAccessDuration" | i18n }}</bit-label>
            <bit-select formControlName="durationMinutes">
              @for (choice of choices; track choice.minutes) {
                <bit-option
                  [value]="choice.minutes"
                  [label]="choice.key | i18n: choice.count"
                ></bit-option>
              }
            </bit-select>
          </bit-form-field>
          @if (duration.askStart) {
            <bit-form-field>
              <bit-label>{{ "hecateAccessStart" | i18n }}</bit-label>
              <input bitInput type="datetime-local" formControlName="startDate" />
              <bit-hint>{{ "hecateAccessStartHint" | i18n }}</bit-hint>
            </bit-form-field>
          }
        }
        <bit-form-field disableMargin>
          <bit-label>{{ data.textLabel | i18n }}</bit-label>
          <textarea bitInput rows="3" formControlName="text"></textarea>
        </bit-form-field>
      </div>
      <ng-container bitDialogFooter>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ data.confirm | i18n }}
        </button>
        <button type="button" bitButton bitFormButton buttonType="secondary" bitDialogClose>
          {{ "cancel" | i18n }}
        </button>
      </ng-container>
    </form>
  `,
  imports: [
    AsyncActionsModule,
    ButtonModule,
    DialogModule,
    FormFieldModule,
    I18nPipe,
    ReactiveFormsModule,
    SelectModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessFormDialogComponent {
  protected readonly data = inject<AccessFormData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);

  protected readonly choices = durationChoices(
    this.data.duration?.max ?? null,
    this.data.duration?.preferred,
  ).map((minutes) => ({ minutes, ...durationText(minutes) }));

  protected readonly form = inject(FormBuilder).nonNullable.group({
    durationMinutes: [this.data.duration?.preferred ?? 0],
    startDate: [""],
    text: [
      "",
      this.data.textRequired
        ? [Validators.required, Validators.maxLength(1000)]
        : [Validators.maxLength(1000)],
    ],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { durationMinutes, startDate, text } = this.form.getRawValue();
    await this.data.submit({
      durationMinutes,
      startDate: startDate === "" ? null : new Date(startDate).toISOString(),
      text: text.trim(),
    });
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: AccessFormData) {
    return dialogService.open<boolean, AccessFormData>(AccessFormDialogComponent, { data });
  }
}
