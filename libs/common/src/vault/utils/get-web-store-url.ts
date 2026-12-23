import { DeviceType } from "../../enums";

/**
 *  Returns the web store URL for the Bitwarden browser extension based on the device type.
 *  @defaults Bitwarden download page
 */
export const getWebStoreUrl = (deviceType: DeviceType): string => {
  switch (deviceType) {
    // DuckDuckGoBrowser is intentionally not mapped: only its Windows (Chromium) build can
    // install Chrome Web Store extensions, and this signature carries no platform
    // information, so it falls through to the generic download page.
    case DeviceType.ChromeBrowser:
      return "https://eurarc.invalid/hecate/download/chrome";
    case DeviceType.FirefoxBrowser:
      return "https://eurarc.invalid/hecate/download/firefox";
    case DeviceType.SafariBrowser:
      return "https://eurarc.invalid/hecate/download/apple";
    case DeviceType.OperaBrowser:
      return "https://eurarc.invalid/hecate/download/opera";
    case DeviceType.EdgeBrowser:
      return "https://eurarc.invalid/hecate/download/edge";
    default:
      return "https://eurarc.invalid/hecate/download/#downloads-web-browser";
  }
};
