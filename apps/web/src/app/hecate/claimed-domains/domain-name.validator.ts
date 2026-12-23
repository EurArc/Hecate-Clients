import { AbstractControl, ValidationErrors, ValidatorFn } from "@angular/forms";

const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const DOMAIN = new RegExp(`^(?:${LABEL}\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$`);

/** Lower-cases and trims a domain name the way it is sent to the server. */
export function normalizeDomain(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/** Accepts a plain domain name such as `example.com`, without scheme, path, port or wildcard. */
export function domainNameValidator(message: string): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const domain = normalizeDomain(control.value);
    if (domain === "" || (domain.length <= 253 && DOMAIN.test(domain))) {
      return null;
    }
    return { domainName: { message } };
  };
}

/** Refuses a domain that the organization has already added. */
export function newDomainValidator(existing: string[], message: string): ValidatorFn {
  const known = new Set(existing.map(normalizeDomain));
  return (control: AbstractControl): ValidationErrors | null =>
    known.has(normalizeDomain(control.value)) ? { domainExists: { message } } : null;
}
