import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, input, model } from "@angular/core";

import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { CheckboxModule, FormFieldModule } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { grantedPermissions, Permission, toPermissions } from "./roles";

const FOLDER_PERMISSIONS: readonly Permission[] = [
  "createNewCollections",
  "editAnyCollection",
  "deleteAnyCollection",
];

/** The checkboxes for the permissions of a custom role. */
@Component({
  selector: "hecate-role-permissions",
  templateUrl: "role-permissions.component.html",
  imports: [CheckboxModule, FormFieldModule, I18nPipe, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolePermissionsComponent {
  readonly permissions = model.required<PermissionsApi>();
  /** The permissions that can be checked and unchecked. */
  readonly changeable = input.required<ReadonlySet<Permission>>();

  protected readonly accessPermissions = [
    { name: "accessEventLogs", label: "accessEventLogs" },
    { name: "accessImportExport", label: "accessImportExport" },
    { name: "accessReports", label: "accessReports" },
  ] as const;
  protected readonly folderPermissions = [
    { name: "createNewCollections", label: "createNewSharedFolders" },
    { name: "editAnyCollection", label: "editAnySharedFolder" },
    { name: "deleteAnyCollection", label: "deleteAnySharedFolder" },
  ] as const;
  protected readonly managePermissions = [
    { name: "manageGroups", label: "manageGroups" },
    { name: "manageSso", label: "manageSso" },
    { name: "managePolicies", label: "managePolicies" },
    { name: "manageUsers", label: "manageUsers" },
    { name: "manageResetPassword", label: "manageAccountRecovery" },
    { name: "manageScim", label: "hecateManageScim" },
    { name: "assignRoles", label: "hecateAssignRoles" },
    { name: "editRoles", label: "hecateEditRoles" },
  ] as const;

  protected readonly granted = computed(() => grantedPermissions(this.permissions()));
  private readonly grantedFolders = computed(
    () => FOLDER_PERMISSIONS.filter((permission) => this.granted().has(permission)).length,
  );
  protected readonly allFolders = computed(
    () => this.grantedFolders() === FOLDER_PERMISSIONS.length,
  );
  protected readonly someFolders = computed(() => this.grantedFolders() > 0 && !this.allFolders());
  protected readonly foldersChangeable = computed(() =>
    FOLDER_PERMISSIONS.every((permission) => this.changeable().has(permission)),
  );

  protected toggle(permission: Permission, checked: boolean) {
    this.set([permission], checked);
  }

  protected toggleFolders(checked: boolean) {
    this.set(FOLDER_PERMISSIONS, checked);
  }

  private set(permissions: readonly Permission[], checked: boolean) {
    const granted = new Set(this.granted());
    for (const permission of permissions) {
      if (checked) {
        granted.add(permission);
      } else {
        granted.delete(permission);
      }
    }
    this.permissions.set(toPermissions(granted));
  }
}
