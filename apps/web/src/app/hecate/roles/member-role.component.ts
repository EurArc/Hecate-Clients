import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  resource,
} from "@angular/core";
import { FormsModule } from "@angular/forms";

import { OrganizationUserType } from "@bitwarden/common/admin-console/enums";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import {
  A11yTitleDirective,
  FormFieldModule,
  LinkModule,
  SelectModule,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import { RolePermissionsComponent } from "./role-permissions.component";
import {
  canMakeAdmin,
  customRolesLicensed,
  grantedPermissions,
  heldPermissions,
  MemberRole,
} from "./roles";
import { RolesApiService } from "./roles-api.service";

/**
 * Chooses the role of a member: user, admin, owner, a named role or single permissions. It offers
 * only what the signed-in user may give, and always the role the member has now.
 */
@Component({
  selector: "hecate-member-role",
  templateUrl: "member-role.component.html",
  imports: [
    A11yTitleDirective,
    FormFieldModule,
    FormsModule,
    I18nPipe,
    LinkModule,
    RolePermissionsComponent,
    SelectModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemberRoleComponent {
  private readonly rolesApi = inject(RolesApiService);

  readonly organization = input.required<Organization>();
  readonly role = model.required<MemberRole>();
  /** The stored role of the member. Leave it out for a new member. */
  readonly current = input<MemberRole>();
  readonly disabled = input(false);

  protected readonly Type = OrganizationUserType;

  private readonly roles = resource({
    params: () => this.organization(),
    loader: ({ params }) => this.rolesApi.list(params),
  });
  protected readonly namedRoles = computed(() => {
    const roles = this.roles.hasValue() ? this.roles.value() : [];
    return roles.filter((role) => role.canAssign || role.id === this.current()?.roleId);
  });
  protected readonly rolesFailed = computed(() => this.roles.error() != null);

  /** The option in the list: the id of a named role, or the type. */
  protected readonly selected = linkedSignal(() => optionOf(this.role()));
  private readonly currentOption = computed(() => {
    const current = this.current();
    return current == null ? undefined : optionOf(current);
  });

  protected readonly licensed = computed(() => customRolesLicensed(this.organization()));
  protected readonly showAdmin = computed(
    () => canMakeAdmin(this.organization()) || this.currentOption() === this.Type.Admin,
  );
  protected readonly showOwner = computed(
    () => this.organization().isOwner || this.currentOption() === this.Type.Owner,
  );
  protected readonly showCustom = computed(
    () => this.organization().canAssignRoles || this.currentOption() === this.Type.Custom,
  );
  protected readonly customDisabled = computed(
    () => !this.licensed() && this.currentOption() !== this.Type.Custom,
  );
  /** The named role of the member is not in the list, for example because loading it failed. */
  protected readonly unknownRoleId = computed(() => {
    const id = this.current()?.roleId;
    return id != null && !this.namedRoles().some((role) => role.id === id) ? id : undefined;
  });
  protected readonly singlePermissions = computed(() => this.selected() === this.Type.Custom);

  /** What the user holds themself, and without a license only what the member has already. */
  protected readonly changeable = computed(() => {
    const organization = this.organization();
    if (this.disabled() || !organization.canAssignRoles) {
      return new Set<never>();
    }
    const held = heldPermissions(organization);
    if (this.licensed()) {
      return held;
    }
    const current = this.current();
    const granted = current == null ? undefined : grantedPermissions(current.permissions);
    return new Set([...held].filter((permission) => granted?.has(permission)));
  });

  protected select(option: OrganizationUserType | string | null) {
    if (option == null) {
      return;
    }
    if (typeof option === "string") {
      const permissions =
        this.namedRoles().find((role) => role.id === option)?.permissions ?? new PermissionsApi();
      this.role.set({ type: this.Type.Custom, roleId: option, permissions });
      return;
    }
    const current = this.current();
    const permissions =
      option === this.Type.Custom && current?.type === this.Type.Custom
        ? current.permissions
        : new PermissionsApi();
    this.role.set({ type: option, roleId: null, permissions });
  }

  protected setPermissions(permissions: PermissionsApi) {
    this.role.update((role) => ({ ...role, permissions }));
  }
}

function optionOf(role: MemberRole): OrganizationUserType | string {
  return role.type === OrganizationUserType.Custom && role.roleId != null ? role.roleId : role.type;
}
