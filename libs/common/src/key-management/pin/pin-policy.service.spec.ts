import { mock } from "jest-mock-extended";
import { BehaviorSubject } from "rxjs";

import { LogService } from "@bitwarden/logging";

import { PolicyService } from "../../admin-console/abstractions/policy/policy.service.abstraction";
import { Policy } from "../../admin-console/models/domain/policy";
import { AccountService } from "../../auth/abstractions/account.service";
import { AuthService } from "../../auth/abstractions/auth.service";
import { AuthenticationStatus } from "../../auth/enums/authentication-status";
import { UserId } from "../../types/guid";

import { PinPolicyService } from "./pin-policy.service";
import { PinServiceAbstraction } from "./pin.service.abstraction";

const USER = "user" as UserId;

describe("PinPolicyService", () => {
  let status$: BehaviorSubject<AuthenticationStatus>;
  let policies$: BehaviorSubject<Policy[]>;
  const pinService = mock<PinServiceAbstraction>();

  const flush = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    jest.resetAllMocks();
    status$ = new BehaviorSubject<AuthenticationStatus>(AuthenticationStatus.Unlocked);
    policies$ = new BehaviorSubject([{ enabled: true } as Policy]);
    pinService.isPinSet.mockResolvedValue(true);
  });

  function start() {
    const authService = mock<AuthService>();
    authService.authStatusFor$.mockReturnValue(status$);
    const policyService = mock<PolicyService>();
    policyService.policiesByType$.mockReturnValue(policies$);
    new PinPolicyService(
      { accounts$: new BehaviorSubject({ [USER]: {} }) } as unknown as AccountService,
      authService,
      policyService,
      pinService,
      mock<LogService>(),
    ).init();
  }

  it("removes the PIN when the policy is on", async () => {
    start();
    await flush();
    expect(pinService.unsetPin).toHaveBeenCalledWith(USER);
  });

  it("removes it as soon as the policy arrives", async () => {
    policies$.next([]);
    start();
    await flush();
    expect(pinService.unsetPin).not.toHaveBeenCalled();

    policies$.next([{ enabled: true } as Policy]);
    await flush();
    expect(pinService.unsetPin).toHaveBeenCalledTimes(1);
  });

  it("keeps the PIN of a locked vault until the unlock", async () => {
    status$.next(AuthenticationStatus.Locked);
    start();
    await flush();
    expect(pinService.unsetPin).not.toHaveBeenCalled();

    status$.next(AuthenticationStatus.Unlocked);
    await flush();
    expect(pinService.unsetPin).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the policy is off", async () => {
    policies$.next([{ enabled: false } as Policy]);
    start();
    await flush();
    expect(pinService.unsetPin).not.toHaveBeenCalled();
  });
});
