import { inject, Injectable } from "@angular/core";

import { OrganizationUserApiService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { BaseResponse } from "@bitwarden/common/models/response/base.response";
import { ListResponse } from "@bitwarden/common/models/response/list.response";
import { Utils } from "@bitwarden/common/platform/misc/utils";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, EncString } from "@bitwarden/legacy-crypto";
import { UnsignedSharedKeyNamespace } from "@bitwarden/sdk-internal";

import { getOrgKey } from "../shared/route-organization";

/** A member's device that waits for an administrator to hand over the member's user key. */
export class PendingDeviceResponse extends BaseResponse {
  id: string;
  organizationUserId: string;
  email: string;
  publicKey: string;
  requestDeviceIdentifier: string;
  requestDeviceType: string;
  requestIpAddress: string;
  requestCountryName?: string;
  creationDate: string;

  constructor(response: any) {
    super(response);
    this.id = this.getResponseProperty("Id");
    this.organizationUserId = this.getResponseProperty("OrganizationUserId");
    this.email = this.getResponseProperty("Email");
    this.publicKey = this.getResponseProperty("PublicKey");
    this.requestDeviceIdentifier = this.getResponseProperty("RequestDeviceIdentifier");
    this.requestDeviceType = this.getResponseProperty("RequestDeviceType");
    this.requestIpAddress = this.getResponseProperty("RequestIpAddress");
    this.requestCountryName = this.getResponseProperty("RequestCountryName");
    this.creationDate = this.getResponseProperty("CreationDate");
  }
}

export interface ApprovalResult {
  approved: PendingDeviceResponse[];
  /** Members without a recovery key: the organization cannot restore their user key. */
  notEnrolled: PendingDeviceResponse[];
}

@Injectable({ providedIn: "root" })
export class DeviceApprovalService {
  private readonly apiService = inject(ApiService);
  private readonly organizationUserApi = inject(OrganizationUserApiService);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly encryptService = inject(EncryptService);

  async getPending(organizationId: OrganizationId): Promise<PendingDeviceResponse[]> {
    const response = await this.apiService.send(
      "GET",
      `/organizations/${organizationId}/auth-requests`,
      null,
      true,
      true,
    );
    return new ListResponse(response, PendingDeviceResponse).data;
  }

  /**
   * Hands the members' user keys to the requesting devices. The organization can open the recovery
   * key of each enrolled member with its private key. The user key is then encrypted for the public
   * key of the device, so the server never sees it.
   */
  async approve(
    organizationId: OrganizationId,
    requests: PendingDeviceResponse[],
  ): Promise<ApprovalResult> {
    const result: ApprovalResult = { approved: [], notEnrolled: [] };
    if (requests.length === 0) {
      return result;
    }

    const orgKey = await getOrgKey(this.accountService, this.keyService, organizationId);
    const memberIds = [...new Set(requests.map((r) => r.organizationUserId))];
    const recovery = await this.organizationUserApi.getManyOrganizationUserAccountRecoveryDetails(
      organizationId,
      memberIds,
    );
    const recoveryByMember = new Map(recovery.data.map((d) => [d.organizationUserId, d]));

    const updates: { id: string; key: string; approved: true }[] = [];
    for (const request of requests) {
      const details = recoveryByMember.get(request.organizationUserId);
      if (!details?.resetPasswordKey || !details.encryptedPrivateKey) {
        result.notEnrolled.push(request);
        continue;
      }
      const orgPrivateKey = await this.encryptService.unwrapDecapsulationKey(
        new EncString(details.encryptedPrivateKey),
        orgKey,
      );
      const userKey = await this.encryptService.decapsulateKeyUnsigned(
        new EncString(details.resetPasswordKey),
        orgPrivateKey,
        UnsignedSharedKeyNamespace.AccountRecovery,
      );
      const keyForDevice = await this.encryptService.encapsulateKeyUnsigned(
        userKey,
        Utils.fromB64ToArray(request.publicKey),
        UnsignedSharedKeyNamespace.AuthRequest,
      );
      updates.push({ id: request.id, key: keyForDevice.encryptedString!, approved: true });
      result.approved.push(request);
    }

    if (updates.length > 0) {
      await this.apiService.send(
        "POST",
        `/organizations/${organizationId}/auth-requests`,
        updates,
        true,
        false,
      );
    }
    return result;
  }

  async deny(organizationId: OrganizationId, requests: PendingDeviceResponse[]): Promise<void> {
    await this.apiService.send(
      "POST",
      `/organizations/${organizationId}/auth-requests/deny`,
      { ids: requests.map((r) => r.id) },
      true,
      false,
    );
  }
}
