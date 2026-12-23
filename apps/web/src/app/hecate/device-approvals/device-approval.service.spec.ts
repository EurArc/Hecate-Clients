import { TestBed } from "@angular/core/testing";
import { mock, MockProxy } from "jest-mock-extended";
import { of } from "rxjs";

import { OrganizationUserApiService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { mockAccountServiceWith } from "@bitwarden/common/spec";
import { OrganizationId, UserId } from "@bitwarden/common/types/guid";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService } from "@bitwarden/legacy-crypto";
import { UnsignedSharedKeyNamespace } from "@bitwarden/sdk-internal";

import { DeviceApprovalService, PendingDeviceResponse } from "./device-approval.service";

const ORG = "org" as OrganizationId;

function pending(id: string, organizationUserId: string) {
  return new PendingDeviceResponse({
    id,
    organizationUserId,
    email: `${organizationUserId}@example.com`,
    publicKey: "AQID",
  });
}

describe("DeviceApprovalService", () => {
  let api: MockProxy<ApiService>;
  let memberApi: MockProxy<OrganizationUserApiService>;
  let crypto: MockProxy<EncryptService>;
  let service: DeviceApprovalService;

  beforeEach(() => {
    api = mock<ApiService>();
    memberApi = mock<OrganizationUserApiService>();
    crypto = mock<EncryptService>();
    const keyService = mock<KeyService>();
    keyService.orgKeys$.mockReturnValue(of({ [ORG]: "org-key" } as any));

    crypto.unwrapDecapsulationKey.mockResolvedValue(new Uint8Array([9]));
    crypto.decapsulateKeyUnsigned.mockResolvedValue("user-key" as any);
    crypto.encapsulateKeyUnsigned.mockResolvedValue({ encryptedString: "4.for-device" } as any);
    memberApi.getManyOrganizationUserAccountRecoveryDetails.mockResolvedValue({
      data: [
        { organizationUserId: "anna", resetPasswordKey: "4.anna", encryptedPrivateKey: "2.a|b|c" },
        { organizationUserId: "ben", resetPasswordKey: null, encryptedPrivateKey: "2.a|b|c" },
      ],
    } as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: OrganizationUserApiService, useValue: memberApi },
        { provide: AccountService, useValue: mockAccountServiceWith("admin" as UserId) },
        { provide: KeyService, useValue: keyService },
        { provide: EncryptService, useValue: crypto },
      ],
    });
    service = TestBed.inject(DeviceApprovalService);
  });

  it("encrypts the user key for the device and sends only the encrypted key", async () => {
    const result = await service.approve(ORG, [pending("r1", "anna")]);

    expect(crypto.encapsulateKeyUnsigned).toHaveBeenCalledWith(
      "user-key",
      new Uint8Array([1, 2, 3]),
      UnsignedSharedKeyNamespace.AuthRequest,
    );
    expect(api.send).toHaveBeenCalledWith(
      "POST",
      "/organizations/org/auth-requests",
      [{ id: "r1", key: "4.for-device", approved: true }],
      true,
      false,
    );
    expect(result.approved).toHaveLength(1);
  });

  it("skips members who are not enrolled in account recovery and reports them", async () => {
    const result = await service.approve(ORG, [pending("r1", "anna"), pending("r2", "ben")]);

    expect(result.approved.map((r) => r.id)).toEqual(["r1"]);
    expect(result.notEnrolled.map((r) => r.id)).toEqual(["r2"]);
    expect(api.send.mock.calls[0][2]).toHaveLength(1);
  });

  it("sends nothing when nobody can be approved", async () => {
    await service.approve(ORG, [pending("r2", "ben")]);
    await service.approve(ORG, []);
    expect(api.send).not.toHaveBeenCalled();
  });

  it("denies by id", async () => {
    await service.deny(ORG, [pending("r1", "anna"), pending("r2", "ben")]);
    expect(api.send).toHaveBeenCalledWith(
      "POST",
      "/organizations/org/auth-requests/deny",
      { ids: ["r1", "r2"] },
      true,
      false,
    );
  });
});
