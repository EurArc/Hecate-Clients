import { FormControl } from "@angular/forms";

import { domainNameValidator, newDomainValidator, normalizeDomain } from "./domain-name.validator";

describe("domain name validation", () => {
  const validate = domainNameValidator("invalid");

  it.each(["example.com", " Example.COM ", "mail.example.co.uk", "xn--mller-kva.de", "a.xn--p1ai"])(
    "accepts %p",
    (value) => {
      expect(validate(new FormControl(value))).toBeNull();
    },
  );

  it.each([
    "https://example.com",
    "example.com/path",
    "example",
    "*.example.com",
    "-example.com",
    "example.com:8080",
    "exa mple.com",
    "192.168.0.1",
  ])("refuses %p", (value) => {
    expect(validate(new FormControl(value))).toEqual({ domainName: { message: "invalid" } });
  });

  it("leaves an empty value to the required validator", () => {
    expect(validate(new FormControl(""))).toBeNull();
  });

  it("refuses a domain that was already added, whatever its case", () => {
    const isNew = newDomainValidator(["example.com"], "exists");
    expect(isNew(new FormControl("EXAMPLE.com"))).toEqual({ domainExists: { message: "exists" } });
    expect(isNew(new FormControl("example.org"))).toBeNull();
  });

  it("normalizes missing values", () => {
    expect(normalizeDomain(null)).toBe("");
  });
});
