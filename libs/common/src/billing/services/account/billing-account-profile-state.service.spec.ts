import { firstValueFrom } from "rxjs";

import {
  FakeAccountService,
  mockAccountServiceWith,
  FakeStateProvider,
  FakeSingleUserState,
} from "../../../../spec";
import { UserId } from "../../../types/guid";
import { BillingAccountProfile } from "../../abstractions";

import {
  BILLING_ACCOUNT_PROFILE_KEY_DEFINITION,
  DefaultBillingAccountProfileStateService,
} from "./billing-account-profile-state.service";

describe("BillingAccountProfileStateService", () => {
  let stateProvider: FakeStateProvider;
  let sut: DefaultBillingAccountProfileStateService;
  let userBillingAccountProfileState: FakeSingleUserState<BillingAccountProfile>;
  let accountService: FakeAccountService;

  const userId = "fakeUserId" as UserId;

  beforeEach(() => {
    accountService = mockAccountServiceWith(userId);
    stateProvider = new FakeStateProvider(accountService);

    sut = new DefaultBillingAccountProfileStateService(stateProvider);

    userBillingAccountProfileState = stateProvider.singleUser.getFake(
      userId,
      BILLING_ACCOUNT_PROFILE_KEY_DEFINITION,
    );
  });

  afterEach(() => {
    return jest.resetAllMocks();
  });

  describe("hasPremiumFromAnyOrganization$", () => {
    it("returns true when they have premium from an organization", async () => {
      userBillingAccountProfileState.nextState({
        hasPremiumPersonally: false,
        hasPremiumFromAnyOrganization: true,
      });

      expect(await firstValueFrom(sut.hasPremiumFromAnyOrganization$(userId))).toBe(true);
    });

    it("return false when they do not have premium from an organization", async () => {
      userBillingAccountProfileState.nextState({
        hasPremiumPersonally: false,
        hasPremiumFromAnyOrganization: false,
      });

      expect(await firstValueFrom(sut.hasPremiumFromAnyOrganization$(userId))).toBe(false);
    });
  });

  describe("hasPremiumPersonally$", () => {
    it("returns true when the user has premium personally", async () => {
      userBillingAccountProfileState.nextState({
        hasPremiumPersonally: true,
        hasPremiumFromAnyOrganization: false,
      });

      expect(await firstValueFrom(sut.hasPremiumPersonally$(userId))).toBe(true);
    });

    it("returns false when the user does not have premium personally", async () => {
      userBillingAccountProfileState.nextState({
        hasPremiumPersonally: false,
        hasPremiumFromAnyOrganization: false,
      });

      expect(await firstValueFrom(sut.hasPremiumPersonally$(userId))).toBe(false);
    });
  });

  describe("functions that are paid upstream", () => {
    it.each([
      ["there is no state", null],
      [
        "the server reports no premium",
        { hasPremiumPersonally: false, hasPremiumFromAnyOrganization: false },
      ],
      [
        "the server reports premium",
        { hasPremiumPersonally: true, hasPremiumFromAnyOrganization: true },
      ],
    ])("are available to everyone, without a trial, when %s", async (_, profile) => {
      userBillingAccountProfileState.nextState(profile);

      expect(await firstValueFrom(sut.hasPremiumFromAnySource$(userId))).toBe(true);
      expect(await firstValueFrom(sut.hasPremiumFromPaidOrOrganization$(userId))).toBe(true);
      expect(await firstValueFrom(sut.premiumTrial$(userId))).toBeNull();
    });
  });

  describe("setHasPremium", () => {
    it("should update the user's state when called", async () => {
      await sut.setHasPremium(true, false, userId);

      expect(await firstValueFrom(sut.hasPremiumFromAnyOrganization$(userId))).toBe(false);
      expect(await firstValueFrom(sut.hasPremiumPersonally$(userId))).toBe(true);
      expect(await firstValueFrom(sut.hasPremiumFromAnySource$(userId))).toBe(true);
    });
  });
  describe("trial dates from the server", () => {
    const MS_PER_DAY = 24 * 60 * 60 * 1000;
    const now = new Date("2027-01-01T12:00:00.000Z");
    const daysFromNow = (days: number) => new Date(now.getTime() + days * MS_PER_DAY).toISOString();

    beforeEach(() => {
      jest.useFakeTimers();
      jest.setSystemTime(now);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    const trialProfile = (
      overrides: Partial<BillingAccountProfile> = {},
    ): BillingAccountProfile => ({
      hasPremiumPersonally: false,
      hasPremiumFromAnyOrganization: false,
      premiumTrialEndDate: daysFromNow(30),
      ...overrides,
    });

    describe("setHasPremium", () => {
      it("keeps the stored trial end date when none is passed", async () => {
        const endDate = daysFromNow(12);
        userBillingAccountProfileState.nextState(trialProfile({ premiumTrialEndDate: endDate }));

        await sut.setHasPremium(true, false, userId);

        expect(await firstValueFrom(userBillingAccountProfileState.state$)).toEqual({
          hasPremiumPersonally: true,
          hasPremiumFromAnyOrganization: false,
          premiumTrialEndDate: endDate,
          premiumTrialStartDate: null,
        });
      });

      it("does not write when the premium fields are unchanged and no end date is stored", async () => {
        userBillingAccountProfileState.nextState({
          hasPremiumPersonally: false,
          hasPremiumFromAnyOrganization: false,
        });

        await sut.setHasPremium(false, false, userId);

        expect(userBillingAccountProfileState.nextMock).not.toHaveBeenCalled();
      });

      it("stores the trial end date a sync passes", async () => {
        userBillingAccountProfileState.nextState({
          hasPremiumPersonally: false,
          hasPremiumFromAnyOrganization: true,
        });
        const endDate = new Date(daysFromNow(30));

        await sut.setHasPremium(false, true, userId, { endDate, startDate: now });

        expect(await firstValueFrom(userBillingAccountProfileState.state$)).toEqual({
          hasPremiumPersonally: false,
          hasPremiumFromAnyOrganization: true,
          premiumTrialEndDate: endDate.toISOString(),
          premiumTrialStartDate: now.toISOString(),
        });
      });

      it("clears the trial end date when a sync reports no trial", async () => {
        userBillingAccountProfileState.nextState(trialProfile());

        await sut.setHasPremium(false, false, userId, null);

        expect(await firstValueFrom(userBillingAccountProfileState.state$)).toMatchObject({
          premiumTrialEndDate: null,
          premiumTrialStartDate: null,
        });
      });

      it("stores the trial end date when there is no state yet", async () => {
        userBillingAccountProfileState.nextState(null);
        const endDate = new Date(daysFromNow(30));

        await sut.setHasPremium(false, false, userId, { endDate, startDate: null });

        expect(await firstValueFrom(userBillingAccountProfileState.state$)).toEqual({
          hasPremiumPersonally: false,
          hasPremiumFromAnyOrganization: false,
          premiumTrialEndDate: endDate.toISOString(),
          premiumTrialStartDate: null,
        });
      });
    });
  });
});
