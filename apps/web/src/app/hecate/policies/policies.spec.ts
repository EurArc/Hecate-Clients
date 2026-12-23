import { NO_ERRORS_SCHEMA, Type } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { mock } from "jest-mock-extended";
import { of } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { PolicyApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/policy/policy-api.service.abstraction";
import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { PolicyStatusResponse } from "@bitwarden/common/admin-console/models/response/policy-status.response";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { mockAccountServiceWith } from "@bitwarden/common/spec";
import { UserId } from "@bitwarden/common/types/guid";
import { KeyService } from "@bitwarden/key-management";

import {
  BasePolicyEditComponent,
  BasePolicyEditDefinition,
  ossPolicyEditRegister,
} from "../../admin-console/organizations/policies";

import {
  AutomaticAppLoginPolicy,
  AutomaticAppLoginPolicyComponent,
} from "./automatic-app-login.component";
import { SessionTimeoutPolicy, SessionTimeoutPolicyComponent } from "./session-timeout.component";

import { hecatePolicyEditRegister } from ".";

function create<T extends BasePolicyEditComponent>(
  type: Type<T>,
  policy: BasePolicyEditDefinition,
  data: object | null,
) {
  const fixture = TestBed.createComponent(type);
  fixture.componentRef.setInput("policy", policy);
  fixture.componentRef.setInput(
    "policyResponse",
    new PolicyStatusResponse({
      OrganizationId: "org",
      Type: policy.type,
      Enabled: true,
      Data: data,
    }),
  );
  fixture.componentInstance.ngOnInit();
  return fixture.componentInstance;
}

describe("Hecate policies", () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        { provide: OrganizationService, useValue: { organizations$: () => of([]) } },
        { provide: AccountService, useValue: mockAccountServiceWith("user" as UserId) },
        { provide: KeyService, useValue: mock<KeyService>() },
        { provide: PolicyApiServiceAbstraction, useValue: mock<PolicyApiServiceAbstraction>() },
        { provide: I18nService, useValue: { t: (key: string) => key } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it("registers every policy type once", () => {
    const types = [...ossPolicyEditRegister, ...hecatePolicyEditRegister].map((p) => p.type);
    for (const type of [
      PolicyType.MaximumVaultTimeout,
      PolicyType.DisablePersonalVaultExport,
      PolicyType.ActivateAutofill,
      PolicyType.AutomaticAppLogIn,
      PolicyType.BlockClaimedDomainAccountCreation,
    ]) {
      expect(types.filter((t) => t === type)).toHaveLength(1);
    }
  });

  describe("session timeout", () => {
    const policy = new SessionTimeoutPolicy();

    it("splits and joins hours and minutes", async () => {
      const component = create(SessionTimeoutPolicyComponent, policy, {
        type: "custom",
        minutes: 135,
        action: "lock",
      });
      expect(component.data.getRawValue()).toMatchObject({ hours: 2, minutes: 15 });
      expect((await component.buildRequest()).policy.data).toEqual({
        type: "custom",
        minutes: 135,
        action: "lock",
      });
    });

    it("reads old policies that only have minutes", () => {
      const component = create(SessionTimeoutPolicyComponent, policy, { minutes: 60 });
      expect(component.data.getRawValue()).toEqual({
        type: "custom",
        hours: 1,
        minutes: 0,
        action: null,
      });
    });

    it("refuses a custom timeout of zero", async () => {
      const component = create(SessionTimeoutPolicyComponent, policy, null);
      component.data.patchValue({ hours: 0, minutes: 0 });
      await expect(component.buildRequest()).rejects.toThrow("sessionTimeoutPolicyInvalidTime");
    });

    it("can be turned off whatever the form contains", async () => {
      const component = create(SessionTimeoutPolicyComponent, policy, null);
      component.data.patchValue({ hours: 0, minutes: 0 });
      component.enabled.setValue(false);
      expect((await component.buildRequest()).policy.enabled).toBe(false);
    });
  });

  describe("automatic app login", () => {
    const policy = new AutomaticAppLoginPolicy();

    it("cleans up the list of hosts", async () => {
      const component = create(AutomaticAppLoginPolicyComponent, policy, {
        idpHost: " https://a.example.com,, https://b.example.com ",
      });
      expect((await component.buildRequest()).policy.data).toEqual({
        idpHost: "https://a.example.com, https://b.example.com",
      });
    });

    it.each(["", "http://a.example.com", "https://a.example.com, b.example.com"])(
      "refuses %p",
      async (idpHost) => {
        const component = create(AutomaticAppLoginPolicyComponent, policy, { idpHost });
        await expect(component.buildRequest()).rejects.toThrow();
      },
    );
  });
});
