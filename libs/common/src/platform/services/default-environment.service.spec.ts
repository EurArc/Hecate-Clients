import { firstValueFrom } from "rxjs";

import { FAKE_REGIONS, FakeStateProvider, awaitAsync, mockAccountInfoWith } from "../../../spec";
import { FakeAccountService } from "../../../spec/fake-account-service";
import { UserId } from "../../types/guid";
import { CloudRegion, Region } from "../abstractions/environment.service";

import {
  GLOBAL_ENVIRONMENT_KEY,
  DefaultEnvironmentService,
  EnvironmentUrls,
  NO_SERVER_URL,
  PRODUCTION_REGIONS,
  isServerConfigured,
  USER_ENVIRONMENT_KEY,
} from "./default-environment.service";

// There are a few main states EnvironmentService could be in when first used
// 1. Not initialized, no active user. Hopefully not to likely but possible
// 2. Not initialized, with active user. Not likely
// 3. Initialized, no active user.
// 4. Initialized, with active user.
describe("EnvironmentService", () => {
  let accountService: FakeAccountService;
  let stateProvider: FakeStateProvider;

  let sut: DefaultEnvironmentService;

  const testUser = "00000000-0000-1000-a000-000000000001" as UserId;
  const alternateTestUser = "00000000-0000-1000-a000-000000000002" as UserId;

  beforeEach(async () => {
    accountService = new FakeAccountService({
      [testUser]: mockAccountInfoWith({
        name: "name",
        email: "email",
      }),
      [alternateTestUser]: mockAccountInfoWith({
        name: "name",
        email: "email",
      }),
    });
    stateProvider = new FakeStateProvider(accountService);

    sut = new DefaultEnvironmentService(stateProvider, accountService, FAKE_REGIONS);
  });

  const switchUser = async (userId: UserId) => {
    accountService.activeAccountSubject.next({
      id: userId,
      ...mockAccountInfoWith({
        email: "test@example.com",
        name: `Test Name ${userId}`,
      }),
    });
    await awaitAsync();
  };

  const setGlobalData = (region: Region, environmentUrls: EnvironmentUrls) => {
    stateProvider.global.getFake(GLOBAL_ENVIRONMENT_KEY).stateSubject.next({
      region: region,
      urls: environmentUrls,
    });
  };

  const setUserData = (
    region: Region,
    environmentUrls: EnvironmentUrls,
    userId: UserId = testUser,
  ) => {
    stateProvider.singleUser.getFake(userId, USER_ENVIRONMENT_KEY).nextState({
      region: region,
      urls: environmentUrls,
    });
  };

  const REGION_SETUP = [
    {
      region: Region.US,
      expectedUrls: {
        webVault: "https://vault.us.example.com",
        identity: "https://identity.us.example.com",
        api: "https://api.us.example.com",
        icons: "https://icons.us.example.com",
        notifications: "https://notifications.us.example.com",
        events: "https://events.us.example.com",
        scim: "https://scim.us.example.com/v2",
        send: "https://send.us.example.com",
      },
    },
    {
      region: Region.EU,
      expectedUrls: {
        webVault: "https://vault.eu.example.com",
        identity: "https://identity.eu.example.com",
        api: "https://api.eu.example.com",
        icons: "https://icons.eu.example.com",
        notifications: "https://notifications.eu.example.com",
        events: "https://events.eu.example.com",
        scim: "https://scim.eu.example.com/v2",
        send: "https://send.eu.example.com",
      },
    },
    {
      region: Region.Gov,
      expectedUrls: {
        webVault: "https://vault.gov.example.com",
        identity: "https://identity.gov.example.com",
        api: "https://api.gov.example.com",
        icons: "https://icons.gov.example.com",
        notifications: "https://notifications.gov.example.com",
        events: "https://events.gov.example.com",
        scim: "https://scim.gov.example.com/v2",
        send: "https://send.gov.example.com",
      },
    },
  ];

  describe("with user", () => {
    it.each(REGION_SETUP)(
      "sets correct urls for each region %s",
      async ({ region, expectedUrls }) => {
        setUserData(region, new EnvironmentUrls());
        await switchUser(testUser);

        const env = await firstValueFrom(sut.environment$);

        expect(env.hasBaseUrl()).toBe(false);
        expect(env.getWebVaultUrl()).toBe(expectedUrls.webVault);
        expect(env.getIdentityUrl()).toBe(expectedUrls.identity);
        expect(env.getApiUrl()).toBe(expectedUrls.api);
        expect(env.getIconsUrl()).toBe(expectedUrls.icons);
        expect(env.getNotificationsUrl()).toBe(expectedUrls.notifications);
        expect(env.getEventsUrl()).toBe(expectedUrls.events);
        expect(env.getScimUrl()).toBe(expectedUrls.scim);
        expect(env.getSendUrl()).toBe(expectedUrls.send + "/#/send/");
        expect(env.getKeyConnectorUrl()).toBe(undefined);
        expect(env.isCloud()).toBe(true);
        expect(env.getUrls()).toEqual({
          base: null,
          cloudWebVault: undefined,
          webVault: expectedUrls.webVault,
          identity: expectedUrls.identity,
          api: expectedUrls.api,
          icons: expectedUrls.icons,
          notifications: expectedUrls.notifications,
          events: expectedUrls.events,
          scim: expectedUrls.scim.replace("/v2", ""),
          keyConnector: undefined,
          send: expectedUrls.send,
        });
      },
    );

    describe("logout race condition: USER_ENVIRONMENT_KEY cleared before activeAccountId$ switches to null", () => {
      // The race: background clears USER_ENVIRONMENT_KEY ("logout" state event) before
      // the popup's activeAccountId$ receives the null emission from accountService.clean().
      // If the USER_ENVIRONMENT_KEY clear propagates first, environment$ watches USER state while
      // setEnvironment() writes only to GLOBAL, causing the selector to fall back to the default (US) immediately.

      it("falls back to global when user environment state is cleared mid-logout", async () => {
        setGlobalData(Region.EU, new EnvironmentUrls());
        setUserData(Region.EU, new EnvironmentUrls());
        await switchUser(testUser);

        // Storage event arrives: USER_ENVIRONMENT_KEY = null (logout cleared it)
        // but activeAccountId$ still emits testUser (account not yet cleaned up)
        stateProvider.singleUser.getFake(testUser, USER_ENVIRONMENT_KEY).nextState(null);
        await awaitAsync();

        const env = await firstValueFrom(sut.environment$);
        // Without fix: null USER state → buildEnvironment(null, null) → US (default)
        // With fix: falls back to GLOBAL → EU
        expect(env.getRegion()).toBe(Region.EU);
      });

      it("reflects setEnvironment call when user environment state is null mid-logout", async () => {
        // GLOBAL is US (never explicitly set to EU on this context)
        // USER was EU (seeded at login time)
        setGlobalData(Region.US, new EnvironmentUrls());
        setUserData(Region.EU, new EnvironmentUrls());
        await switchUser(testUser);

        // Race: USER_ENVIRONMENT_KEY clear arrives before activeAccountId$ → null
        stateProvider.singleUser.getFake(testUser, USER_ENVIRONMENT_KEY).nextState(null);
        await awaitAsync();

        // User clicks EU in the environment selector → setEnvironment(EU) → writes GLOBAL
        // Without fix: environment$ watches USER state (which is null and defaults to US) and ignores GLOBAL write and the value stays US
        // With fix: environment$ falls back to GLOBAL, so setEnvironment(EU) updates GLOBAL and emits EU
        await sut.setEnvironment(Region.EU);
        await awaitAsync();

        const env = await firstValueFrom(sut.environment$);
        expect(env.getRegion()).toBe(Region.EU);
      });
    });

    it("returns user data", async () => {
      const globalEnvironmentUrls = new EnvironmentUrls();
      globalEnvironmentUrls.base = "https://global-url.example.com";
      setGlobalData(Region.SelfHosted, globalEnvironmentUrls);

      const userEnvironmentUrls = new EnvironmentUrls();
      userEnvironmentUrls.base = "https://user-url.example.com";
      setUserData(Region.SelfHosted, userEnvironmentUrls);

      await switchUser(testUser);

      const env = await firstValueFrom(sut.environment$);

      expect(env.getWebVaultUrl()).toBe("https://user-url.example.com");
      expect(env.getIdentityUrl()).toBe("https://user-url.example.com/identity");
      expect(env.getApiUrl()).toBe("https://user-url.example.com/api");
      expect(env.getIconsUrl()).toBe("https://user-url.example.com/icons");
      expect(env.getNotificationsUrl()).toBe("https://user-url.example.com/notifications");
      expect(env.getEventsUrl()).toBe("https://user-url.example.com/events");
      expect(env.getScimUrl()).toBe("https://user-url.example.com/scim/v2");
      expect(env.getSendUrl()).toBe("https://user-url.example.com/#/send/");
      expect(env.isCloud()).toBe(false);
      expect(env.getUrls()).toEqual({
        base: "https://user-url.example.com",
        api: null,
        cloudWebVault: undefined,
        events: null,
        icons: null,
        identity: null,
        keyConnector: null,
        notifications: null,
        scim: null,
        webVault: null,
        send: null,
      });
    });

    it("getSendUrl falls back to webVault when only webVault is configured (regression)", async () => {
      // Regression: self-hosted user sets only webVault (no base, no send).
      // getSendUrl() must use the self-hosted webVault, not the Bitwarden cloud send URL.
      const userEnvironmentUrls = new EnvironmentUrls();
      userEnvironmentUrls.webVault = "https://vault.myserver.com";
      setUserData(Region.SelfHosted, userEnvironmentUrls);

      await switchUser(testUser);

      const env = await firstValueFrom(sut.environment$);

      expect(env.getWebVaultUrl()).toBe("https://vault.myserver.com");
      // Must NOT return "https://send.us.example.com/#/" (cloud fallback)
      expect(env.getSendUrl()).toBe("https://vault.myserver.com/#/send/");
    });

    it("getScimUrl falls back to webVault when only webVault is configured (regression)", async () => {
      // Regression: self-hosted user sets only webVault (no base, no scim).
      // getScimUrl() must use the self-hosted webVault, not the Bitwarden cloud scim URL.
      const userEnvironmentUrls = new EnvironmentUrls();
      userEnvironmentUrls.webVault = "https://vault.myserver.com";
      setUserData(Region.SelfHosted, userEnvironmentUrls);
      await switchUser(testUser);
      const env = await firstValueFrom(sut.environment$);
      expect(env.getWebVaultUrl()).toBe("https://vault.myserver.com");
      // Must NOT return "https://scim.us.example.com/v2" (cloud fallback)
      expect(env.getScimUrl()).toBe("https://vault.myserver.com/scim/v2");
    });

    it("derives urls from webVault for self-hosted when base is not set", async () => {
      const userEnvironmentUrls = new EnvironmentUrls();
      userEnvironmentUrls.webVault = "https://vault.atjb.link";
      setUserData(Region.SelfHosted, userEnvironmentUrls);

      await switchUser(testUser);

      const env = await firstValueFrom(sut.environment$);

      expect(env.getWebVaultUrl()).toBe("https://vault.atjb.link");
      expect(env.getIdentityUrl()).toBe("https://vault.atjb.link/identity");
      expect(env.getApiUrl()).toBe("https://vault.atjb.link/api");
      expect(env.getIconsUrl()).toBe("https://vault.atjb.link/icons");
      expect(env.getNotificationsUrl()).toBe("https://vault.atjb.link/notifications");
      expect(env.getEventsUrl()).toBe("https://vault.atjb.link/events");
      expect(env.getScimUrl()).toBe("https://vault.atjb.link/scim/v2");
      expect(env.getSendUrl()).toBe("https://vault.atjb.link/#/send/");
      expect(env.isCloud()).toBe(false);
    });
  });

  describe("without user", () => {
    it.each(REGION_SETUP)("gets default urls %s", async ({ region, expectedUrls }) => {
      setGlobalData(region, new EnvironmentUrls());
      const env = await firstValueFrom(sut.environment$);

      expect(env.hasBaseUrl()).toBe(false);
      expect(env.getWebVaultUrl()).toBe(expectedUrls.webVault);
      expect(env.getIdentityUrl()).toBe(expectedUrls.identity);
      expect(env.getApiUrl()).toBe(expectedUrls.api);
      expect(env.getIconsUrl()).toBe(expectedUrls.icons);
      expect(env.getNotificationsUrl()).toBe(expectedUrls.notifications);
      expect(env.getEventsUrl()).toBe(expectedUrls.events);
      expect(env.getScimUrl()).toBe(expectedUrls.scim);
      expect(env.getSendUrl()).toBe(expectedUrls.send + "/#/send/");
      expect(env.getKeyConnectorUrl()).toBe(undefined);
      expect(env.isCloud()).toBe(true);
      expect(env.getUrls()).toEqual({
        base: null,
        cloudWebVault: undefined,
        webVault: expectedUrls.webVault,
        identity: expectedUrls.identity,
        api: expectedUrls.api,
        icons: expectedUrls.icons,
        notifications: expectedUrls.notifications,
        events: expectedUrls.events,
        scim: expectedUrls.scim.replace("/v2", ""),
        keyConnector: undefined,
        send: expectedUrls.send,
      });
    });

    it("gets global data", async () => {
      const globalEnvironmentUrls = new EnvironmentUrls();
      globalEnvironmentUrls.base = "https://global-url.example.com";
      globalEnvironmentUrls.keyConnector = "https://global-key-connector.example.com";
      setGlobalData(Region.SelfHosted, globalEnvironmentUrls);

      const userEnvironmentUrls = new EnvironmentUrls();
      userEnvironmentUrls.base = "https://user-url.example.com";
      userEnvironmentUrls.keyConnector = "https://user-key-connector.example.com";
      setUserData(Region.SelfHosted, userEnvironmentUrls);

      const env = await firstValueFrom(sut.environment$);

      expect(env.getWebVaultUrl()).toBe("https://global-url.example.com");
      expect(env.getIdentityUrl()).toBe("https://global-url.example.com/identity");
      expect(env.getApiUrl()).toBe("https://global-url.example.com/api");
      expect(env.getIconsUrl()).toBe("https://global-url.example.com/icons");
      expect(env.getNotificationsUrl()).toBe("https://global-url.example.com/notifications");
      expect(env.getEventsUrl()).toBe("https://global-url.example.com/events");
      expect(env.getScimUrl()).toBe("https://global-url.example.com/scim/v2");
      expect(env.getSendUrl()).toBe("https://global-url.example.com/#/send/");
      expect(env.getKeyConnectorUrl()).toBe("https://global-key-connector.example.com");
      expect(env.isCloud()).toBe(false);
      expect(env.getUrls()).toEqual({
        api: null,
        base: "https://global-url.example.com",
        cloudWebVault: undefined,
        webVault: null,
        events: null,
        icons: null,
        identity: null,
        keyConnector: "https://global-key-connector.example.com",
        notifications: null,
        scim: null,
        send: null,
      });
    });
  });

  describe("without a chosen server", () => {
    it("ships without hosted regions", () => {
      expect(PRODUCTION_REGIONS).toEqual([]);
    });

    it("never resolves to a real host", async () => {
      const env = await firstValueFrom(sut.environment$);

      expect(isServerConfigured(env)).toBe(false);
      for (const url of [
        env.getWebVaultUrl(),
        env.getApiUrl(),
        env.getIdentityUrl(),
        env.getIconsUrl(),
        env.getNotificationsUrl(),
        env.getEventsUrl(),
        env.getSendUrl(),
      ]) {
        expect(new URL(url).origin).toBe(NO_SERVER_URL);
      }
    });

    it("does not guess a host when only one address is set", async () => {
      await sut.setEnvironment(Region.SelfHosted, { api: "api.example.com" });

      const env = await firstValueFrom(sut.environment$);

      expect(env.getApiUrl()).toBe("https://api.example.com");
      expect(new URL(env.getIdentityUrl()).origin).toBe(NO_SERVER_URL);
    });

    it("clearing all addresses goes back to no server", async () => {
      await sut.setEnvironment(Region.SelfHosted, { base: "hecate.example.com" });
      await sut.setEnvironment(Region.SelfHosted, { base: null });

      expect(isServerConfigured(await firstValueFrom(sut.environment$))).toBe(false);
    });
  });

  describe("setEnvironment", () => {
    it("self-hosted with base-url", async () => {
      await sut.setEnvironment(Region.SelfHosted, {
        base: "base.example.com",
      });
      await awaitAsync();

      const env = await firstValueFrom(sut.environment$);

      expect(env.getRegion()).toBe(Region.SelfHosted);
      expect(env.getUrls()).toEqual({
        base: "https://base.example.com",
        api: null,
        identity: null,
        webVault: null,
        icons: null,
        notifications: null,
        scim: null,
        events: null,
        keyConnector: null,
        send: null,
      });
    });

    it("self-hosted and sets all urls", async () => {
      let env = await firstValueFrom(sut.environment$);
      expect(isServerConfigured(env)).toBe(false);

      await sut.setEnvironment(Region.SelfHosted, {
        base: "base.example.com",
        api: "api.example.com",
        identity: "identity.example.com",
        webVault: "vault.example.com",
        icons: "icons.example.com",
        notifications: "notifications.example.com",
        scim: "scim.example.com",
      });

      env = await firstValueFrom(sut.environment$);

      expect(env.getRegion()).toBe(Region.SelfHosted);
      expect(env.getUrls()).toEqual({
        base: "https://base.example.com",
        api: "https://api.example.com",
        identity: "https://identity.example.com",
        webVault: "https://vault.example.com",
        icons: "https://icons.example.com",
        notifications: "https://notifications.example.com",
        scim: null,
        events: null,
        keyConnector: null,
        send: null,
      });
      expect(env.getScimUrl()).toBe("https://vault.example.com/scim/v2");
    });

    it("sets the region", async () => {
      await sut.setEnvironment(Region.US);

      const data = await firstValueFrom(sut.environment$);

      expect(data.getRegion()).toBe(Region.US);
    });

    it("normalizes a blank send url to null", async () => {
      await sut.setEnvironment(Region.SelfHosted, {
        base: "base.example.com",
        send: "", // empty string from the dialog — should be normalized to null
      });
      await awaitAsync();

      const env = await firstValueFrom(sut.environment$);

      // A blank send URL should fall back through base, not persist as "" causing getSendUrl() to return "/#/"
      expect(env.getSendUrl()).toBe("https://base.example.com/#/send/");
    });
  });

  describe("getEnvironment$", () => {
    it.each([
      { region: Region.US, expectedHost: "us.example.com" },
      { region: Region.EU, expectedHost: "eu.example.com" },
    ])("gets it from the passed in userId: %s", async ({ region, expectedHost }) => {
      setUserData(Region.US, new EnvironmentUrls());
      setUserData(region, new EnvironmentUrls(), alternateTestUser);

      await switchUser(testUser);

      const env = await firstValueFrom(sut.getEnvironment$(alternateTestUser));
      expect(env?.getHostname()).toBe(expectedHost);
    });

    it("gets env from saved self host config from passed in user when there is a different active user", async () => {
      setUserData(Region.EU, new EnvironmentUrls());

      const selfHostUserUrls = new EnvironmentUrls();
      selfHostUserUrls.base = "https://base.example.com";
      setUserData(Region.SelfHosted, selfHostUserUrls, alternateTestUser);

      await switchUser(testUser);

      const env = await firstValueFrom(sut.getEnvironment$(alternateTestUser));
      expect(env?.getHostname()).toBe("base.example.com");
    });
  });

  describe("getEnvironment (deprecated)", () => {
    it("gets self hosted env from active user when no user passed in", async () => {
      const selfHostUserUrls = new EnvironmentUrls();
      selfHostUserUrls.base = "https://base.example.com";
      setUserData(Region.SelfHosted, selfHostUserUrls);

      await switchUser(testUser);

      const env = await sut.getEnvironment();
      expect(env?.getHostname()).toBe("base.example.com");
    });

    it("gets self hosted env from passed in user", async () => {
      const selfHostUserUrls = new EnvironmentUrls();
      selfHostUserUrls.base = "https://base.example.com";
      setUserData(Region.SelfHosted, selfHostUserUrls);

      await switchUser(testUser);

      const env = await sut.getEnvironment(testUser);
      expect(env?.getHostname()).toBe("base.example.com");
    });
  });

  describe("cloudWebVaultUrl$", () => {
    it("returns the user's own server when no hosted region is set", async () => {
      await sut.setEnvironment(Region.SelfHosted, { base: "https://hecate.example.com" });
      expect(await firstValueFrom(sut.cloudWebVaultUrl$)).toBe("https://hecate.example.com");
    });

    it.each([
      { region: Region.US, expectedVault: "https://vault.us.example.com" },
      { region: Region.EU, expectedVault: "https://vault.eu.example.com" },
    ])(
      "no extra initialization, returns expected host for each region %s",
      async ({ region, expectedVault }) => {
        await switchUser(testUser);

        expect(await sut.setCloudRegion(testUser, region as CloudRegion));
        expect(await firstValueFrom(sut.cloudWebVaultUrl$)).toBe(expectedVault);
      },
    );
  });
});
