import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { RolePermissionsComponent } from "./role-permissions.component";
import {
  customRolesLicensed,
  grantedPermissions,
  heldPermissions,
  RoleResponse,
  toPermissions,
} from "./roles";
import { RolesApiService } from "./roles-api.service";

export interface RoleDialogData {
  organization: Organization;
  /** Missing for a new role. */
  role?: RoleResponse;
}

/** Creates or changes a named role. */
@Component({
  selector: "hecate-role-dialog",
  template: `
    <form
      bit-dialog
      dialogSize="large"
      [formGroup]="form"
      [bitSubmit]="submit"
      [title]="(data.role ? 'hecateEditRole' : 'hecateNewRole') | i18n"
    >
      <div bitDialogContent>
        <bit-form-field>
          <bit-label>{{ "name" | i18n }}</bit-label>
          <input bitInput appAutofocus autocomplete="off" formControlName="name" />
          <bit-hint>{{ "hecateRoleNameHint" | i18n }}</bit-hint>
        </bit-form-field>
        <hecate-role-permissions [(permissions)]="permissions" [changeable]="changeable" />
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
  imports: [SharedModule, RolePermissionsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleDialogComponent {
  protected readonly data = inject<RoleDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly rolesApi = inject(RolesApiService);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: [this.data.role?.name ?? "", [Validators.required, Validators.maxLength(100)]],
  });
  protected readonly permissions = signal(this.data.role?.permissions ?? new PermissionsApi());
  protected readonly changeable = this.findChangeable();

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    const name = this.form.getRawValue().name.trim();
    if (this.form.invalid || name === "") {
      return;
    }
    const permissions = toPermissions(grantedPermissions(this.permissions()));
    await this.rolesApi.save(this.data.organization.id, { name, permissions }, this.data.role?.id);
    await this.dialogRef.close(true);
  };

  /** What the user holds themself, and without a license only what the role has already. */
  private findChangeable() {
    const held = heldPermissions(this.data.organization);
    if (customRolesLicensed(this.data.organization)) {
      return held;
    }
    const granted = grantedPermissions(this.permissions());
    return new Set([...held].filter((permission) => granted.has(permission)));
  }

  /** Resolves with `true` after a change. */
  static open(dialogService: DialogService, data: RoleDialogData) {
    return dialogService.open<boolean, RoleDialogData>(RoleDialogComponent, { data });
  }
}
