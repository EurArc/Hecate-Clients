import { OrganizationUserType } from "@bitwarden/common/admin-console/enums";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { BaseResponse } from "@bitwarden/common/models/response/base.response";

const ADMIN_PERMISSIONS = [
  "accessEventLogs",
  "accessImportExport",
  "accessReports",
  "createNewCollections",
  "editAnyCollection",
  "deleteAnyCollection",
  "manageGroups",
  "manageSso",
  "managePolicies",
  "manageUsers",
  "manageResetPassword",
  "manageScim",
] as const;

/** Every permission a custom role can hold. Admins have all but the last two. */
export const PERMISSIONS = [...ADMIN_PERMISSIONS, "assignRoles", "editRoles"] as const;

export type Permission = (typeof PERMISSIONS)[number];

/** A named role of an organization. */
export class RoleResponse extends BaseResponse {
  id: string = this.getResponseProperty("Id");
  /** Readable by the server, unlike the names of folders. */
  name: string = this.getResponseProperty("Name") ?? "";
  permissions = new PermissionsApi(this.getResponseProperty("Permissions"));
  memberCount: number = this.getResponseProperty("MemberCount") ?? 0;
  /** Whether the person who asked may change it. */
  canEdit: boolean = this.getResponseProperty("CanEdit") ?? false;
  /** Whether the person who asked may give it to members. */
  canAssign: boolean = this.getResponseProperty("CanAssign") ?? false;
}

/** The role of a member, as the server expects it. */
export interface MemberRole {
  type: OrganizationUserType;
  /** The named role. `null`: {@link permissions} count. */
  roleId: string | null;
  permissions: PermissionsApi;
}

/** All fourteen as true or false: the server keeps the old value of one that is missing. */
export function toPermissions(granted: ReadonlySet<Permission>): PermissionsApi {
  const permissions = new PermissionsApi();
  for (const permission of PERMISSIONS) {
    permissions[permission] = granted.has(permission);
  }
  return permissions;
}

export function grantedPermissions(permissions: PermissionsApi): ReadonlySet<Permission> {
  return new Set(PERMISSIONS.filter((permission) => permissions[permission]));
}

/** The permissions the user holds. Nobody can grant or take one that they lack. */
export function heldPermissions(organization: Organization): ReadonlySet<Permission> {
  if (organization.isOwner) {
    return new Set(PERMISSIONS);
  }
  if (organization.type === OrganizationUserType.Admin) {
    return new Set(ADMIN_PERMISSIONS);
  }
  return organization.type === OrganizationUserType.Custom
    ? grantedPermissions(organization.permissions)
    : new Set();
}

/** Whether custom roles can be created and extended. With a frozen license they only run on. */
export function customRolesLicensed(organization: Organization): boolean {
  return (
    organization.useCustomPermissions && organization.enterpriseFeatures?.["roles"] !== "frozen"
  );
}

/** Whether the user holds everything an admin may do, and so can make somebody an admin. */
export function canMakeAdmin(organization: Organization): boolean {
  const held = heldPermissions(organization);
  return organization.canAssignRoles && ADMIN_PERMISSIONS.every((p) => held.has(p));
}

/** Whether the user may act on the account of a member with these permissions. */
export function holdsAll(organization: Organization, permissions: PermissionsApi): boolean {
  const held = heldPermissions(organization);
  return [...grantedPermissions(permissions)].every((permission) => held.has(permission));
}
