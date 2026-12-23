import { map, Observable, of } from "rxjs";

import { BILLING_DISK, StateProvider, UserKeyDefinition } from "@bitwarden/state";

import { UserId } from "../../../types/guid";
import {
  BillingAccountProfile,
  BillingAccountProfileStateService,
  PremiumTrial,
  PremiumTrialDates,
} from "../../abstractions";

export const BILLING_ACCOUNT_PROFILE_KEY_DEFINITION = new UserKeyDefinition<BillingAccountProfile>(
  BILLING_DISK,
  "accountProfile",
  {
    deserializer: (billingAccountProfile) => billingAccountProfile,
    clearOn: ["logout"],
  },
);

export class DefaultBillingAccountProfileStateService implements BillingAccountProfileStateService {
  constructor(private readonly stateProvider: StateProvider) {}

  hasPremiumFromAnyOrganization$(userId: UserId): Observable<boolean> {
    return this.stateProvider
      .getUser(userId, BILLING_ACCOUNT_PROFILE_KEY_DEFINITION)
      .state$.pipe(map((profile) => !!profile?.hasPremiumFromAnyOrganization));
  }

  hasPremiumPersonally$(userId: UserId): Observable<boolean> {
    return this.stateProvider
      .getUser(userId, BILLING_ACCOUNT_PROFILE_KEY_DEFINITION)
      .state$.pipe(map((profile) => !!profile?.hasPremiumPersonally));
  }

  /** Hecate has no paid functions: everyone may use everything the server allows. */
  hasPremiumFromAnySource$(_userId: UserId): Observable<boolean> {
    return of(true);
  }

  hasPremiumFromPaidOrOrganization$(_userId: UserId): Observable<boolean> {
    return of(true);
  }

  premiumTrial$(_userId: UserId): Observable<PremiumTrial | null> {
    return of(null);
  }

  async setHasPremium(
    hasPremiumPersonally: boolean,
    hasPremiumFromAnyOrganization: boolean,
    userId: UserId,
    premiumTrial?: PremiumTrialDates | null,
  ): Promise<void> {
    // Login and push notifications call this without knowing the trial dates, so they are only
    // replaced when they are passed.
    const endDate = (state: BillingAccountProfile | null): string | null =>
      premiumTrial === undefined
        ? (state?.premiumTrialEndDate ?? null)
        : (premiumTrial?.endDate.toISOString() ?? null);
    const startDate = (state: BillingAccountProfile | null): string | null =>
      premiumTrial === undefined
        ? (state?.premiumTrialStartDate ?? null)
        : (premiumTrial?.startDate?.toISOString() ?? null);
    await this.stateProvider.getUser(userId, BILLING_ACCOUNT_PROFILE_KEY_DEFINITION).update(
      (state) => {
        return {
          hasPremiumPersonally: hasPremiumPersonally,
          hasPremiumFromAnyOrganization: hasPremiumFromAnyOrganization,
          premiumTrialEndDate: endDate(state),
          premiumTrialStartDate: startDate(state),
        };
      },
      {
        shouldUpdate: (state) =>
          state == null ||
          state.hasPremiumFromAnyOrganization !== hasPremiumFromAnyOrganization ||
          state.hasPremiumPersonally !== hasPremiumPersonally ||
          (state.premiumTrialEndDate ?? null) !== endDate(state) ||
          (state.premiumTrialStartDate ?? null) !== startDate(state),
      },
    );
  }
}
