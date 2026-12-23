import { TestBed } from "@angular/core/testing";
import { mock, MockProxy } from "jest-mock-extended";
import { of } from "rxjs";

import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { SharedUnlockSettingsService } from "@bitwarden/common/key-management/shared-unlock";
import { LogService } from "@bitwarden/logging";
import { UnlockService } from "@bitwarden/unlock";
import { UserId } from "@bitwarden/user-core";

import { OtherAccountsUnlockService } from "./other-accounts-unlock.service";

describe("OtherAccountsUnlockService", () => {
  const active = "active" as UserId;
  const lockedOptedIn = "locked-opted-in" as UserId;
  const lockedOptedIn2 = "locked-opted-in-2" as UserId;
  const lockedOptedOut = "locked-opted-out" as UserId;
  const loggedOut = "logged-out" as UserId;
  const unlocked = "unlocked" as UserId;

  let service: OtherAccountsUnlockService;
  let unlockService: MockProxy<UnlockService>;

  beforeEach(() => {
    unlockService = mock<UnlockService>();
    const settings = mock<SharedUnlockSettingsService>();
    settings.unlockWithOtherAccounts$.mockImplementation((id) => of(id !== lockedOptedOut));
    const authService = mock<AuthService>();
    authService.authStatuses$ = of({
      [active]: AuthenticationStatus.Unlocked,
      [lockedOptedIn]: AuthenticationStatus.Locked,
      [lockedOptedIn2]: AuthenticationStatus.Locked,
      [lockedOptedOut]: AuthenticationStatus.Locked,
      [loggedOut]: AuthenticationStatus.LoggedOut,
      [unlocked]: AuthenticationStatus.Unlocked,
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: SharedUnlockSettingsService, useValue: settings },
        { provide: UnlockService, useValue: unlockService },
        { provide: LogService, useValue: mock<LogService>() },
      ],
    });
    service = TestBed.inject(OtherAccountsUnlockService);
  });

  it("tries the password only on locked accounts that opted in", async () => {
    await service.unlockOthers(active, "password");

    expect(unlockService.unlockWithMasterPassword.mock.calls).toEqual([
      [lockedOptedIn, "password"],
      [lockedOptedIn2, "password"],
    ]);
  });

  it("goes on with the next account when one has another password", async () => {
    unlockService.unlockWithMasterPassword.mockRejectedValueOnce(new Error("wrong password"));

    await expect(service.unlockOthers(active, "password")).resolves.toBeUndefined();

    expect(unlockService.unlockWithMasterPassword).toHaveBeenCalledTimes(2);
  });
});
