import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormGroup } from "@angular/forms";

import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DIALOG_DATA, DialogRef, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { MemberRoleComponent } from "./member-role.component";
import { MemberRole } from "./roles";
import { RolesApiService } from "./roles-api.service";

export interface MemberRoleDialogData {
  organization: Organization;
  member: MemberRole & { id: string; email: string; name?: string };
}

/** Changes the role of a member, for people who may assign roles but not manage members. */
@Component({
  selector: "hecate-member-role-dialog",
  template: `
    <form
      bit-dialog
      dialogSize="large"
      [formGroup]="form"
      [bitSubmit]="submit"
      [title]="'hecateChangeRole' | i18n"
    >
      <div bitDialogContent>
        <p bitTypography="body1">{{ data.member.name || data.member.email }}</p>
        <hecate-member-role
          [organization]="data.organization"
          [current]="data.member"
          [(role)]="role"
        />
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
  imports: [SharedModule, MemberRoleComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemberRoleDialogComponent {
  protected readonly data = inject<MemberRoleDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly rolesApi = inject(RolesApiService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);

  /** The role is not a form field, but `bitSubmit` needs a form. */
  protected readonly form = new FormGroup({});
  protected readonly role = signal<MemberRole>({
    type: this.data.member.type,
    roleId: this.data.member.roleId,
    permissions: this.data.member.permissions,
  });

  protected readonly submit = async () => {
    await this.rolesApi.assign(this.data.organization.id, this.data.member.id, this.role());
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("hecateRoleChanged"),
    });
    await this.dialogRef.close(true);
  };

  /** Resolves with `true` after a change. */
  static open(dialogService: DialogService, data: MemberRoleDialogData) {
    return dialogService.open<boolean, MemberRoleDialogData>(MemberRoleDialogComponent, { data });
  }
}
