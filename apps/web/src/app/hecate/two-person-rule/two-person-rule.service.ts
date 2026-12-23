import { inject, Injectable } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { SecretVerificationRequest } from "@bitwarden/common/auth/models/request/secret-verification.request";
import { OrganizationId } from "@bitwarden/common/types/guid";

import { ApprovalResponse, readList, sortApprovals, TwoPersonRuleResponse } from "./approvals";

/** The two-person rule: dangerous steps of an organization need the consent of a second owner. */
@Injectable({ providedIn: "root" })
export class TwoPersonRuleService {
  private readonly api = inject(ApiService);

  async getRule(organizationId: OrganizationId): Promise<TwoPersonRuleResponse> {
    const path = `/organizations/${organizationId}/two-person-rule`;
    return new TwoPersonRuleResponse(await this.api.send("GET", path, null, true, true));
  }

  async setRule(
    organizationId: OrganizationId,
    enabled: boolean,
    proof: SecretVerificationRequest,
  ): Promise<void> {
    const path = `/organizations/${organizationId}/two-person-rule`;
    await this.api.send("PUT", path, { ...proof, enabled }, true, false);
  }

  async getApprovals(organizationId: OrganizationId): Promise<ApprovalResponse[]> {
    const path = `/organizations/${organizationId}/approvals`;
    const response = await this.api.send("GET", path, null, true, true);
    return sortApprovals(readList(response).map((data) => new ApprovalResponse(data)));
  }

  async approve(
    organizationId: OrganizationId,
    id: string,
    proof: SecretVerificationRequest,
  ): Promise<void> {
    const path = `/organizations/${organizationId}/approvals/${id}/approve`;
    await this.api.send("POST", path, proof, true, false);
  }

  /** Rejects the request of somebody else or withdraws an own one. */
  async remove(organizationId: OrganizationId, id: string): Promise<void> {
    await this.api.send(
      "DELETE",
      `/organizations/${organizationId}/approvals/${id}`,
      null,
      true,
      false,
    );
  }
}
