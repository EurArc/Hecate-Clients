import { OrganizationUserType } from "@bitwarden/common/admin-console/enums";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";

import {
  canMakeAdmin,
  customRolesLicensed,
  grantedPermissions,
  heldPermissions,
  holdsAll,
  Permission,
  PERMISSIONS,
  RoleResponse,
  toPermissions,
} from "./roles";

function permissions(...granted: Permission[]) {
  return toPermissions(new Set(granted));
}

function organization(type: OrganizationUserType, ...granted: Permission[]) {
  return Object.assign(Object.create(Organization.prototype) as Organization, {
    type,
    enabled: true,
    isMember: true,
    isProviderUser: false,
    permissions: permissions(...granted),
    useCustomPermissions: true,
    enterpriseFeatures: { roles: "on" },
  });
}

const owner = organization(OrganizationUserType.Owner);
const admin = organization(OrganizationUserType.Admin);
const user = organization(OrganizationUserType.User);

describe("roles", () => {
  it("sends every permission, so that the server doesn't keep an old value", () => {
    const sent = JSON.parse(JSON.stringify(permissions("manageUsers")));

    expect(PERMISSIONS).toHaveLength(14);
    expect(Object.keys(sent)).toEqual(expect.arrayContaining([...PERMISSIONS]));
    expect(Object.values(sent).filter((value) => value === true)).toHaveLength(1);
    expect(Object.values(sent).filter((value) => value === false)).toHaveLength(13);
  });

  it("knows what each type of member holds", () => {
    expect(heldPermissions(owner).size).toBe(14);
    expect(heldPermissions(user).size).toBe(0);
    expect(heldPermissions(organization(OrganizationUserType.Custom, "manageSso"))).toEqual(
      new Set(["manageSso"]),
    );
  });

  it("doesn't let admins assign or edit roles", () => {
    const held = heldPermissions(admin);

    expect(held.size).toBe(12);
    expect(held.has("assignRoles")).toBe(false);
    expect(held.has("editRoles")).toBe(false);
  });

  it("offers the admin role only to people who may assign roles and hold as much", () => {
    const all = PERMISSIONS.filter((permission) => permission !== "editRoles");

    expect(canMakeAdmin(owner)).toBe(true);
    expect(canMakeAdmin(admin)).toBe(false);
    expect(canMakeAdmin(organization(OrganizationUserType.Custom, ...all))).toBe(true);
    expect(canMakeAdmin(organization(OrganizationUserType.Custom, "assignRoles"))).toBe(false);
  });

  it("compares the permissions of a member with one's own", () => {
    expect(holdsAll(admin, permissions("manageUsers"))).toBe(true);
    expect(holdsAll(admin, permissions("manageUsers", "assignRoles"))).toBe(false);
    expect(holdsAll(user, permissions())).toBe(true);
  });

  it.each([
    ["on", true, true],
    ["frozen", true, false],
    ["off", false, false],
  ])("treats a license that is %s", (roles, useCustomPermissions, expected) => {
    const licensed = Object.assign(organization(OrganizationUserType.Owner), {
      useCustomPermissions,
      enterpriseFeatures: { roles },
    });

    expect(customRolesLicensed(licensed)).toBe(expected);
  });

  it("reads a role and fails closed when rights are missing", () => {
    const role = new RoleResponse({ id: "1", name: "Support", permissions: { manageUsers: true } });

    expect(grantedPermissions(role.permissions)).toEqual(new Set(["manageUsers"]));
    expect([role.canEdit, role.canAssign, role.memberCount]).toEqual([false, false, 0]);
  });
});
