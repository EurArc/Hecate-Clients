import { AbstractControl, FormBuilder, ValidationErrors, Validators } from "@angular/forms";

import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { MemberDecryptionType } from "@bitwarden/common/auth/enums/sso";
import { BaseResponse } from "@bitwarden/common/models/response/base.response";

import { isWebUrl } from "../sso/sso-form";

/** Same people as for single sign-on. A frozen directory can still be seen and turned off. */
export function canManageLdap(organization: Organization): boolean {
  const state = organization.enterpriseFeatures?.["ldap"];
  return (
    (organization.isAdmin || organization.permissions.manageSso) &&
    (state === "on" || state === "frozen")
  );
}

export class LdapDirectoryResponse extends BaseResponse {
  url: string = this.getResponseProperty("Url") ?? "";
  certificate: string = this.getResponseProperty("Certificate") ?? "";
  bindDn: string = this.getResponseProperty("BindDn") ?? "";
  /** `********` when a password is stored. Sending that back keeps it. */
  bindPassword: string = this.getResponseProperty("BindPassword") ?? "";
  baseDn: string = this.getResponseProperty("BaseDn") ?? "";
  filter: string = this.getResponseProperty("Filter") ?? "";
  idAttribute: string = this.getResponseProperty("IdAttribute") ?? "";
  mailAttribute: string = this.getResponseProperty("MailAttribute") ?? "";
  nameAttribute: string = this.getResponseProperty("NameAttribute") ?? "";
}

export class LdapResponse extends BaseResponse {
  enabled: boolean = this.getResponseProperty("Enabled") ?? false;
  identifier: string = this.getResponseProperty("Identifier") ?? "";
  memberDecryptionType: MemberDecryptionType =
    this.getResponseProperty("MemberDecryptionType") ?? MemberDecryptionType.MasterPassword;
  keyConnectorUrl: string = this.getResponseProperty("KeyConnectorUrl") ?? "";
  data = new LdapDirectoryResponse(this.getResponseProperty("Data") ?? {});
}

/** `ldap://` is only used with StartTLS, so both are encrypted. */
export function isLdapUrl(value: string): boolean {
  return /^ldaps?:\/\/[^\s/?#]+\/?$/i.test(value.trim());
}

/** The messages are passed in, so that the form can be built without the translation service. */
export function buildLdapForm(
  fb: FormBuilder,
  messages: { ldapUrl: string; httpsUrl: string; filter: string },
) {
  const form = fb.nonNullable.group({
    enabled: [false],
    identifier: ["", [Validators.required, Validators.maxLength(50)]],
    memberDecryptionType: [MemberDecryptionType.MasterPassword as MemberDecryptionType],
    keyConnectorUrl: [""],
    data: fb.nonNullable.group({
      url: ["", [Validators.required, check(isLdapUrl, messages.ldapUrl)]],
      certificate: [""],
      bindDn: [""],
      bindPassword: [""],
      baseDn: ["", Validators.required],
      // Without the placeholder everybody would match, whatever name was typed.
      filter: ["", check((filter) => filter.includes("{name}"), messages.filter)],
      idAttribute: [""],
      mailAttribute: [""],
      nameAttribute: [""],
    }),
  });
  const keyConnector = form.controls.keyConnectorUrl;
  form.controls.memberDecryptionType.valueChanges.subscribe((type) => {
    keyConnector.setValidators(
      type === MemberDecryptionType.KeyConnector
        ? [Validators.required, check((url) => isWebUrl(url, true), messages.httpsUrl)]
        : [],
    );
    keyConnector.updateValueAndValidity();
  });
  return form;
}

export type LdapForm = ReturnType<typeof buildLdapForm>;

export function fillLdapForm(form: LdapForm, response: LdapResponse) {
  const { enabled, identifier, memberDecryptionType, keyConnectorUrl, data } = response;
  form.patchValue({ enabled, identifier, memberDecryptionType, keyConnectorUrl, data });
}

export function readLdapForm(form: LdapForm) {
  const { data, ...value } = form.getRawValue();
  return {
    ...value,
    identifier: value.identifier.trim(),
    keyConnectorUrl:
      value.memberDecryptionType === MemberDecryptionType.KeyConnector
        ? value.keyConnectorUrl.trim()
        : null,
    data: {
      ...data,
      url: data.url.trim(),
      certificate: data.certificate.trim() || null,
    },
  };
}

/** An empty field is left to `Validators.required`. */
function check(valid: (value: string) => boolean, message: string) {
  return (control: AbstractControl<string>): ValidationErrors | null =>
    control.value === "" || valid(control.value) ? null : { invalid: { message } };
}
