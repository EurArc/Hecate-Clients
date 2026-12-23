import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ValidatorFn, Validators } from "@angular/forms";

import { ProviderUserType } from "@bitwarden/common/provider/enums";
import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { parseEmails } from "./provider.service";

interface InviteDialogData {
  /** Given: change the role of this person. */
  person?: { name: string; type: ProviderUserType };
  save: (emails: string[], type: ProviderUserType) => Promise<unknown>;
}

const emails: ValidatorFn = ({ value }) =>
  parseEmails(value).every((email) => /^[^@\s]+@[^@\s]+$/.test(email)) ? null : { email: true };

@Component({
  selector: "hecate-provider-invite-dialog",
  template: `
    <form
      bit-dialog
      [formGroup]="form"
      [bitSubmit]="submit"
      [title]="(data.person ? 'editMember' : 'inviteMember') | i18n"
      [subtitle]="data.person?.name"
    >
      <div bitDialogContent>
        @if (!data.person) {
          <bit-form-field>
            <bit-label>{{ "email" | i18n }}</bit-label>
            <textarea bitInput rows="2" formControlName="emails"></textarea>
            <bit-hint>{{ "hecateEmailsHint" | i18n }}</bit-hint>
          </bit-form-field>
        }
        <bit-radio-group formControlName="type">
          <bit-label>{{ "role" | i18n }}</bit-label>
          <bit-radio-button id="provider-admin" [value]="Type.ProviderAdmin">
            <bit-label>{{ "providerAdmin" | i18n }}</bit-label>
            <bit-hint>{{ "hecateProviderAdminDesc" | i18n }}</bit-hint>
          </bit-radio-button>
          <bit-radio-button id="provider-service" [value]="Type.ServiceUser">
            <bit-label>{{ "serviceUser" | i18n }}</bit-label>
            <bit-hint>{{ "hecateServiceUserDesc" | i18n }}</bit-hint>
          </bit-radio-button>
        </bit-radio-group>
      </div>
      <ng-container bitDialogFooter>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ (data.person ? "save" : "hecateSendInvite") | i18n }}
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
export class InviteDialogComponent {
  protected readonly data = inject<InviteDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  protected readonly Type = ProviderUserType;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    emails: ["", this.data.person ? [] : [Validators.required, emails]],
    type: [this.data.person?.type ?? ProviderUserType.ServiceUser],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    await this.data.save(parseEmails(value.emails), value.type);
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: InviteDialogData) {
    return dialogService.open<boolean, InviteDialogData>(InviteDialogComponent, { data });
  }
}
