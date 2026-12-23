import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { OrganizationId, ProviderId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { HecateProviderService } from "./provider.service";

interface ClientDialogData {
  providerId: ProviderId;
  /** Given: add one of these organizations. Left out: create a new one. */
  existing?: Organization[];
}

@Component({
  selector: "hecate-client-dialog",
  template: `
    <form
      bit-dialog
      [formGroup]="form"
      [bitSubmit]="submit"
      [title]="(data.existing ? 'addExistingOrganization' : 'newClientOrganization') | i18n"
    >
      <div bitDialogContent>
        @if (data.existing; as organizations) {
          <bit-form-field disableMargin>
            <bit-label>{{ "organization" | i18n }}</bit-label>
            <bit-select formControlName="organizationId">
              @for (organization of organizations; track organization.id) {
                <bit-option [value]="organization.id" [label]="organization.name"></bit-option>
              }
            </bit-select>
            <bit-hint>{{ "hecateAddClientHint" | i18n }}</bit-hint>
          </bit-form-field>
        } @else {
          <bit-form-field>
            <bit-label>{{ "organizationName" | i18n }}</bit-label>
            <input bitInput autocomplete="off" formControlName="name" />
          </bit-form-field>
          <bit-form-field disableMargin>
            <bit-label>{{ "clientOwnerEmail" | i18n }}</bit-label>
            <input bitInput type="email" autocomplete="off" formControlName="ownerEmail" />
            <bit-hint>{{ "hecateClientOwnerHint" | i18n }}</bit-hint>
          </bit-form-field>
        }
      </div>
      <ng-container bitDialogFooter>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ (data.existing ? "add" : "hecateCreateOrganization") | i18n }}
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
export class ClientDialogComponent {
  protected readonly data = inject<ClientDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly service = inject(HecateProviderService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    organizationId: ["", this.data.existing ? Validators.required : []],
    name: ["", this.data.existing ? [] : [Validators.required, Validators.maxLength(50)]],
    ownerEmail: ["", this.data.existing ? [] : [Validators.required, Validators.email]],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { organizationId, name, ownerEmail } = this.form.getRawValue();
    if (this.data.existing) {
      await this.service.addClient(this.data.providerId, organizationId as OrganizationId);
    } else {
      const email = ownerEmail.trim();
      await this.service.createClient(this.data.providerId, name.trim(), email, email);
    }
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: ClientDialogData) {
    return dialogService.open<boolean, ClientDialogData>(ClientDialogComponent, { data });
  }
}
