import {
  getQsParam,
  b64Decode,
  buildMobileDeeplinkUriFromParam,
  resolvePostMessageOrigin,
} from "./common";

describe("common connector utilities", () => {
  describe("getQsParam", () => {
    function setHref(url: string) {
      Object.defineProperty(window, "location", {
        value: { href: url },
        writable: true,
        configurable: true,
      });
    }

    it("returns the value for an existing query parameter", () => {
      setHref("https://example.com?foo=bar");
      expect(getQsParam("foo")).toBe("bar");
    });

    it("returns null when the parameter does not exist", () => {
      setHref("https://example.com?foo=bar");
      expect(getQsParam("missing")).toBeNull();
    });

    it("decodes URI-encoded values", () => {
      setHref("https://example.com?msg=hello%20world");
      expect(getQsParam("msg")).toBe("hello world");
    });

    it("returns empty string for a parameter with no value", () => {
      setHref("https://example.com?flag&other=1");
      expect(getQsParam("flag")).toBe("");
    });
  });

  describe("b64Decode", () => {
    it("decodes a base64 string", () => {
      const encoded = btoa("hello world");
      expect(b64Decode(encoded)).toBe("hello world");
    });

    it("handles spaceAsPlus replacement", () => {
      const original = btoa("test");
      const withSpaces = original.replace(/\+/g, " ");
      expect(b64Decode(withSpaces, true)).toBe("test");
    });
  });

  describe("buildMobileDeeplinkUriFromParam", () => {
    function setLocation(href: string, hostname: string) {
      Object.defineProperty(window, "location", {
        value: { href, hostname, host: hostname },
        writable: true,
        configurable: true,
      });
    }

    describe("when deeplinkScheme=https", () => {
      it("returns the host that serves the vault", () => {
        setLocation(
          "https://hecate.example.com/connector?deeplinkScheme=https",
          "hecate.example.com",
        );
        expect(buildMobileDeeplinkUriFromParam("webauthn")).toBe(
          "https://hecate.example.com/webauthn-callback",
        );
      });
    });

    describe("when deeplinkScheme is not https", () => {
      it("returns hecate:// for bitwarden scheme", () => {
        setLocation(
          "https://hecate.example.com/connector?deeplinkScheme=bitwarden",
          "hecate.example.com",
        );
        expect(buildMobileDeeplinkUriFromParam("webauthn")).toBe("hecate://webauthn-callback");
      });

      it("returns hecate:// when deeplinkScheme is absent", () => {
        setLocation("https://hecate.example.com/connector", "hecate.example.com");
        expect(buildMobileDeeplinkUriFromParam("webauthn")).toBe("hecate://webauthn-callback");
      });
    });

    describe("duo kind", () => {
      it("builds correct path for duo callbacks", () => {
        setLocation(
          "https://hecate.example.com/connector?deeplinkScheme=https",
          "hecate.example.com",
        );
        expect(buildMobileDeeplinkUriFromParam("duo")).toBe(
          "https://hecate.example.com/duo-callback",
        );
      });
    });
  });

  describe("resolvePostMessageOrigin", () => {
    function setLocation(hostname: string, origin: string) {
      Object.defineProperty(window, "location", {
        value: { hostname, origin, href: origin + "/connector" },
        writable: true,
        configurable: true,
      });
    }

    describe("on the web", () => {
      it("returns window.location.origin when parent is a web URL", () => {
        setLocation("hecate.example.com", "https://hecate.example.com");
        expect(resolvePostMessageOrigin("https://hecate.example.com/some-page")).toBe(
          "https://hecate.example.com",
        );
      });

      it("returns window.location.origin regardless of the provided parent URL", () => {
        setLocation("hecate.example.com", "https://hecate.example.com");
        expect(resolvePostMessageOrigin("https://unrelated.example.com")).toBe(
          "https://hecate.example.com",
        );
      });

      it("preserves a file:// parent URL for desktop compatibility", () => {
        setLocation("hecate.example.com", "https://hecate.example.com");
        expect(resolvePostMessageOrigin("file:///path/to/electron/index.html")).toBe(
          "file:///path/to/electron/index.html",
        );
      });

      it("returns window.location.origin when parent URL is null", () => {
        setLocation("hecate.example.com", "https://hecate.example.com");
        expect(resolvePostMessageOrigin(null)).toBe("https://hecate.example.com");
      });

      it("returns window.location.origin when parent URL is invalid", () => {
        setLocation("hecate.example.com", "https://hecate.example.com");
        expect(resolvePostMessageOrigin("not-a-url")).toBe("https://hecate.example.com");
      });
    });
  });
});
