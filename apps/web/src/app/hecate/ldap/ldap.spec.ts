import { FormBuilder } from "@angular/forms";

import { OrganizationUserType } from "@bitwarden/common/admin-console/enums";
import { PermissionsApi } from "@bitwarden/common/admin-console/models/api/permissions.api";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { MemberDecryptionType } from "@bitwarden/common/auth/enums/sso";

import {
  buildLdapForm,
  canManageLdap,
  fillLdapForm,
  isLdapUrl,
  LdapResponse,
  readLdapForm,
} from "./ldap";

const stored = {
  enabled: true,
  identifier: "example",
  memberDecryptionType: 0,
  keyConnectorUrl: null as string | null,
  data: {
    url: "ldaps://directory.example.com",
    certificate: null as string | null,
    bindDn: "cn=hecate,dc=example,dc=com",
    bindPassword: "********",
    baseDn: "ou=people,dc=example,dc=com",
    filter: "",
    idAttribute: "",
    mailAttribute: "",
    nameAttribute: "",
  },
};

function build() {
  return buildLdapForm(new FormBuilder(), { ldapUrl: "ldap", httpsUrl: "https", filter: "filter" });
}

describe("LDAP form", () => {
  it("sends back what it received, including the placeholder for the password", () => {
    const form = build();
    fillLdapForm(form, new LdapResponse(stored));

    expect(form.valid).toBe(true);
    expect(readLdapForm(form)).toEqual(stored);
  });

  it("starts empty when the organization has no directory", () => {
    const form = build();
    fillLdapForm(form, new LdapResponse({ enabled: false }));

    expect(form.valid).toBe(false);
    expect(form.getRawValue().data.url).toBe("");
  });

  it("needs a filter that uses the name", () => {
    const filter = build().controls.data.controls.filter;

    filter.setValue("(memberOf=cn=hecate)");
    expect(filter.valid).toBe(false);
    filter.setValue("(&(uid={name})(memberOf=cn=hecate))");
    expect(filter.valid).toBe(true);
  });

  it("needs an https address for the Key Connector only if it is used", () => {
    const form = build();
    fillLdapForm(form, new LdapResponse({ ...stored, keyConnectorUrl: "http://keys.example" }));
    expect(form.valid).toBe(true);
    expect(readLdapForm(form).keyConnectorUrl).toBeNull();

    form.controls.memberDecryptionType.setValue(MemberDecryptionType.KeyConnector);
    expect(form.valid).toBe(false);
    form.controls.keyConnectorUrl.setValue("https://keys.example");
    expect(form.valid).toBe(true);
  });
});

describe("isLdapUrl", () => {
  it.each(["ldaps://a.example", "ldap://a.example:389", "LDAPS://10.0.0.1/"])("accepts %s", (url) =>
    expect(isLdapUrl(url)).toBe(true),
  );
  it.each(["https://a.example", "a.example", "ldaps://", "ldaps://a.example/dc=x?uid"])(
    "refuses %s",
    (url) => expect(isLdapUrl(url)).toBe(false),
  );
});

describe("canManageLdap", () => {
  const organization = (type: OrganizationUserType, ldap?: string, manageSso = false) =>
    Object.assign(Object.create(Organization.prototype) as Organization, {
      type,
      permissions: Object.assign(new PermissionsApi(), { manageSso }),
      enterpriseFeatures: ldap == null ? undefined : { ldap },
    });

  it.each([
    [OrganizationUserType.Owner, "on", false, true],
    [OrganizationUserType.Admin, "frozen", false, true],
    [OrganizationUserType.Custom, "on", true, true],
    [OrganizationUserType.Custom, "on", false, false],
    [OrganizationUserType.Owner, "off", false, false],
    [OrganizationUserType.Owner, undefined, false, false],
  ])("for type %s, license %s, manage SSO %s", (type, ldap, manageSso, expected) => {
    expect(canManageLdap(organization(type, ldap, manageSso))).toBe(expected);
  });
});
