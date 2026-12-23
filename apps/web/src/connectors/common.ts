/**
 * Determines the targetOrigin for postMessage calls from the connector.
 *
 * Desktop (file:// parent): preserves the provided parentUrl for Electron compatibility.
 * Everything else gets this page's own origin. The parent URL comes from the query string, so
 * trusting it would hand the login response to any site that embeds or opens the connector.
 */
export function resolvePostMessageOrigin(parentUrl: string | null): string {
  if (parentUrl) {
    try {
      if (new URL(parentUrl).protocol === "file:") {
        return parentUrl;
      }
    } catch {
      // Invalid URL — fall through
    }
  }

  return window.location.origin;
}

export function getQsParam(name: string) {
  const url = window.location.href;
  // eslint-disable-next-line
  name = name.replace(/[\[\]]/g, "\\$&");
  const regex = new RegExp("[?&]" + name + "(=([^&#]*)|&|#|$)");
  const results = regex.exec(url);

  if (!results) {
    return null;
  }
  if (!results[2]) {
    return "";
  }

  return decodeURIComponent(results[2].replace(/\+/g, " "));
}

export function b64Decode(str: string, spaceAsPlus = false) {
  if (spaceAsPlus) {
    str = str.replace(/ /g, "+");
  }

  return decodeURIComponent(
    Array.prototype.map
      .call(atob(str), (c: string) => {
        return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
      })
      .join(""),
  );
}

/** Thin wrapper around document.location.replace for testability (jsdom cannot mock it). */
export function navigateToUrl(uri: string) {
  document.location.replace(uri);
}

export function buildMobileDeeplinkUriFromParam(kind: "duo" | "webauthn"): string {
  const scheme = (getQsParam("deeplinkScheme") || "").toLowerCase();
  const path = `${kind}-callback`;
  if (scheme === "https") {
    return `https://${window.location.host}/${path}`;
  }
  return `hecate://${path}`;
}
