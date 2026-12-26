import { inject, Injectable } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";

import { readList } from "../two-person-rule/approvals";

import { MemberRole, RoleResponse } from "./roles";

export interface RoleRequest {
  name: string;
  permissions: PermissionsApi;
}

@Injectable({ providedIn: "root" })
export class RolesApiService {
  private readonly api = inject(ApiService);

  /** The named roles by name. Empty for people who may not see them and without the feature. */
  async list(organization: Organization): Promise<RoleResponse[]> {
    if (!(
      organization.canManageUsers ||
      organization.canAssignRoles ||
      organization.canEditRoles
    )) {
      return [];
    }
    try {
      const response = await this.api.send(
        "GET",
        `/organizations/${organization.id}/roles`,
        null,
        true,
        true,
      );
      return readList(response)
        .map((role) => new RoleResponse(role))
        .sort((a, b) => a.name.localeCompare(b.name));
    } catch (error) {
      // Servers without custom roles do not have this address.
      if (error instanceof ErrorResponse && error.statusCode === 404) {
        return [];
      }
      throw error;
    }
  }

  /** Changes the role with this id, or creates one. */
  async save(organizationId: string, role: RoleRequest, id?: string): Promise<void> {
    const path = `/organizations/${organizationId}/roles`;
    if (id == null) {
      await this.api.send("POST", path, role, true, false);
    } else {
      await this.api.send("PUT", `${path}/${id}`, role, true, false);
    }
  }

  async delete(organizationId: string, id: string): Promise<void> {
    await this.api.send(
      "DELETE",
      `/organizations/${organizationId}/roles/${id}`,
      null,
      true,
      false,
    );
  }

  /** Changes nothing but the role of the member, so it also works without "manage users". */
  async assign(organizationId: string, memberId: string, role: MemberRole): Promise<void> {
    const path = `/organizations/${organizationId}/users/${memberId}/role`;
    await this.api.send("PUT", path, role, true, false);
  }
}
