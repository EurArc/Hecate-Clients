import { Region, RegionConfig } from "../src/platform/abstractions/environment.service";

const region = (key: Region, domain: string): RegionConfig => ({
  key,
  domain,
  urls: {
    base: null as unknown as string,
    api: `https://api.${domain}`,
    identity: `https://identity.${domain}`,
    icons: `https://icons.${domain}`,
    webVault: `https://vault.${domain}`,
    notifications: `https://notifications.${domain}`,
    events: `https://events.${domain}`,
    scim: `https://scim.${domain}`,
    send: `https://send.${domain}`,
  },
});

/**
 * Hecate ships without hosted regions, but an operator can add some (`additionalRegions` in the web
 * config). These stand in for them in tests.
 */
export const FAKE_REGIONS: RegionConfig[] = [
  region(Region.US, "us.example.com"),
  region(Region.EU, "eu.example.com"),
  region(Region.Gov, "gov.example.com"),
];
