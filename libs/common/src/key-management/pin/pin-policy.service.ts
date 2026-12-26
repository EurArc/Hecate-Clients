import { catchError, distinctUntilChanged, EMPTY, filter, map, mergeMap, switchMap } from "rxjs";

import { LogService } from "@bitwarden/logging";

import { PolicyService } from "../../admin-console/abstractions/policy/policy.service.abstraction";
import { PolicyType } from "../../admin-console/enums";
import { AccountService } from "../../auth/abstractions/account.service";
import { AuthService } from "../../auth/abstractions/auth.service";
import { AuthenticationStatus } from "../../auth/enums/authentication-status";
import { UserId } from "../../types/guid";

import { PinServiceAbstraction } from "./pin.service.abstraction";

/**
 * Removes the PIN of every account whose organization forbids unlocking with one. The settings only
 * keep people from setting a new PIN.
 */
export class PinPolicyService {
  constructor(
    private readonly accountService: AccountService,
    private readonly authService: AuthService,
    private readonly policyService: PolicyService,
    private readonly pinService: PinServiceAbstraction,
    private readonly logService: LogService,
  ) {}

  /** Runs as long as the app does. */
  init() {
    const seen = new Set<UserId>();
    this.accountService.accounts$
      .pipe(
        mergeMap((accounts) => {
          const added = (Object.keys(accounts) as UserId[]).filter((userId) => !seen.has(userId));
          added.forEach((userId) => seen.add(userId));
          return added;
        }),
        mergeMap((userId) => this.enforce$(userId)),
      )
      .subscribe();
  }

  /** Waits for the unlock, so that nobody loses the only way into a vault that is locked. */
  private enforce$(userId: UserId) {
    return this.authService.authStatusFor$(userId).pipe(
      map((status) => status === AuthenticationStatus.Unlocked),
      distinctUntilChanged(),
      switchMap((unlocked) =>
        unlocked
          ? this.policyService.policiesByType$(PolicyType.RemoveUnlockWithPin, userId)
          : EMPTY,
      ),
      filter((policies) => policies.some((policy) => policy.enabled)),
      switchMap(() => this.removePin(userId)),
      catchError((error: unknown) => {
        this.logService.error("Failed to watch the policy that forbids PINs", error);
        return EMPTY;
      }),
    );
  }

  private async removePin(userId: UserId) {
    try {
      if (await this.pinService.isPinSet(userId)) {
        await this.pinService.unsetPin(userId);
      }
    } catch (error) {
      this.logService.error("Failed to remove a PIN that a policy forbids", error);
    }
  }
}
