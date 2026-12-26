import { ComponentFixture, TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";

import { OrganizationUserType } from "@bitwarden/common/admin-console/enums";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";

import { MemberRoleComponent } from "./member-role.component";
import { MemberRole, Permission, RoleResponse, toPermissions } from "./roles";
import { RolesApiService } from "./roles-api.service";

const { Admin, Custom, Owner, User } = OrganizationUserType;

const support = new RoleResponse({
  id: "support",
  name: "Support",
  permissions: { manageUsers: true },
  canAssign: true,
});
const security = new RoleResponse({ id: "security", name: "Security", canAssign: false });

function organization(type: OrganizationUserType, granted: Permission[] = [], roles = "on") {
  return Object.assign(Object.create(Organization.prototype) as Organization, {
    id: "org",
    type,
    enabled: true,
    isMember: true,
    isProviderUser: false,
    permissions: toPermissions(new Set(granted)),
    useCustomPermissions: roles !== "off",
    enterpriseFeatures: { roles },
  });
}

function role(type: OrganizationUserType, more: Partial<MemberRole> = {}): MemberRole {
  return { type, roleId: null, permissions: new PermissionsApi(), ...more };
}

describe("MemberRoleComponent", () => {
  let fixture: ComponentFixture<MemberRoleComponent>;
  const rolesApi = mock<RolesApiService>();

  async function setup(org: Organization, current?: MemberRole) {
    rolesApi.list.mockResolvedValue([support, security]);
    const i18nService = mock<I18nService>();
    i18nService.t.mockImplementation((key) => key);
    TestBed.configureTestingModule({
      imports: [MemberRoleComponent],
      providers: [
        { provide: RolesApiService, useValue: rolesApi },
        { provide: I18nService, useValue: i18nService },
      ],
    });
    fixture = TestBed.createComponent(MemberRoleComponent);
    fixture.componentRef.setInput("organization", org);
    fixture.componentRef.setInput("current", current);
    fixture.componentRef.setInput("role", current ?? role(User));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it("offers everything to owners, but only roles they may assign", async () => {
    const component = await setup(organization(Owner));

    expect(component["showAdmin"]()).toBe(true);
    expect(component["showOwner"]()).toBe(true);
    expect(component["showCustom"]()).toBe(true);
    expect(component["namedRoles"]()).toEqual([support]);
  });

  it("offers no administrative role to admins", async () => {
    const component = await setup(organization(Admin));

    expect(component["showAdmin"]()).toBe(false);
    expect(component["showOwner"]()).toBe(false);
    expect(component["showCustom"]()).toBe(false);
  });

  it("always shows the role that the member has", async () => {
    const component = await setup(organization(Admin), role(Custom, { roleId: "security" }));

    expect(component["namedRoles"]()).toContain(security);
    expect(component["selected"]()).toBe("security");
  });

  it("picks a named role with its permissions", async () => {
    const component = await setup(organization(Owner));

    component["select"]("support");

    expect(component.role()).toEqual({
      type: Custom,
      roleId: "support",
      permissions: support.permissions,
    });
    expect(component["singlePermissions"]()).toBe(false);
  });

  it("drops the permissions when the member becomes a user", async () => {
    const permissions = toPermissions(new Set<Permission>(["manageSso"]));
    const component = await setup(organization(Owner), role(Custom, { permissions }));

    component["select"](User);

    expect(component.role()).toEqual(role(User));
  });

  it("limits the checkboxes to what the user holds", async () => {
    const component = await setup(organization(Custom, ["assignRoles", "manageSso"]));

    expect(component["changeable"]()).toEqual(new Set(["assignRoles", "manageSso"]));
  });

  it("only allows taking permissions away without a license", async () => {
    const permissions = toPermissions(new Set<Permission>(["manageSso"]));
    const component = await setup(organization(Owner, [], "frozen"), role(Custom, { permissions }));

    expect(component["changeable"]()).toEqual(new Set(["manageSso"]));
    expect(component["customDisabled"]()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain("hecateCustomRolesNeedLicense");
  });

  it("disables single permissions for new members without a license", async () => {
    const component = await setup(organization(Owner, [], "off"));

    expect(component["customDisabled"]()).toBe(true);
  });
});
