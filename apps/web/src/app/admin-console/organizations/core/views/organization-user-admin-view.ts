import { OrganizationUserDetailsResponse } from "@bitwarden/admin-console/common";
import {
  OrganizationUserStatusType,
  OrganizationUserType,
} from "@bitwarden/common/admin-console/enums";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { CollectionAccessSelectionView } from "@bitwarden/common/admin-console/models/collections";
import { Guid, OrganizationId, UserId } from "@bitwarden/common/types/guid";

export class OrganizationUserAdminView {
  id: Guid;
  userId: UserId;
  organizationId: OrganizationId;
  type: OrganizationUserType;
  status: OrganizationUserStatusType;
  /** Only set when the member was provisioned by SCIM or Directory Connector. */
  externalId?: string;
  /** Only set when the member is linked to an SSO identity. */
  ssoExternalId?: string;
  permissions: PermissionsApi;
  /** The named role, `null` without one. */
  roleId: string | null;
  resetPasswordEnrolled: boolean;
  hasMasterPassword: boolean;
  claimedByOrganization: boolean;

  collections: CollectionAccessSelectionView[] = [];
  groups: string[] = [];

  constructor(c: {
    id: Guid;
    userId: UserId;
    organizationId: OrganizationId;
    collections: CollectionAccessSelectionView[];
    groups: string[];
    type: OrganizationUserType;
    status: OrganizationUserStatusType;
    externalId?: string;
    ssoExternalId?: string;
    permissions: PermissionsApi;
    roleId?: string | null;
    resetPasswordEnrolled: boolean;
    hasMasterPassword: boolean;
    claimedByOrganization: boolean;
  }) {
    this.id = c.id;
    this.userId = c.userId;
    this.organizationId = c.organizationId;
    this.collections = c.collections;
    this.groups = c.groups;
    this.type = c.type;
    this.status = c.status;
    this.externalId = c.externalId;
    this.ssoExternalId = c.ssoExternalId;
    this.permissions = c.permissions;
    this.roleId = c.roleId ?? null;
    this.resetPasswordEnrolled = c.resetPasswordEnrolled;
    this.hasMasterPassword = c.hasMasterPassword;
    this.claimedByOrganization = c.claimedByOrganization;
  }

  static fromResponse(
    organizationId: OrganizationId,
    response: OrganizationUserDetailsResponse,
  ): OrganizationUserAdminView {
    const view = new OrganizationUserAdminView({
      id: response.id as Guid,
      userId: response.userId as UserId,
      organizationId: organizationId,
      collections: response.collections.map((c) => new CollectionAccessSelectionView(c)),
      groups: response.groups ?? [],
      type: response.type,
      status: response.status,
      externalId: response.externalId,
      ssoExternalId: response.ssoExternalId,
      permissions: response.permissions,
      roleId: response.roleId,
      resetPasswordEnrolled: response.resetPasswordEnrolled ?? false,
      hasMasterPassword: response.hasMasterPassword ?? false,
      claimedByOrganization: response.claimedByOrganization ?? false,
    });

    return view;
  }
}
