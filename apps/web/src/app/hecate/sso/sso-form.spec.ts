import { FormBuilder } from "@angular/forms";

import { MemberDecryptionType, Saml2NameIdFormat, SsoType } from "@bitwarden/common/auth/enums/sso";
import { SsoConfigApi } from "@bitwarden/common/auth/models/api/sso-config.api";
import { OrganizationSsoResponse } from "@bitwarden/common/auth/models/response/organization-sso.response";
import { SsoConfigView } from "@bitwarden/common/auth/models/view/sso-config.view";

import { buildSsoForm, fillSsoForm, readSsoForm, SsoForm } from "./sso-form";

function newForm() {
  return buildSsoForm(new FormBuilder(), {
    url: "url",
    authorityOrMetadata: "address",
    singleSignOnUrl: "sso",
  });
}

function fillOpenId(form: SsoForm) {
  form.patchValue({
    ssoIdentifier: "acme",
    openId: { authority: "https://login.example.com", clientId: "id", clientSecret: "secret" },
  });
}

describe("SSO form", () => {
  it("accepts a complete OpenID Connect configuration", () => {
    const form = newForm();
    expect(form.valid).toBe(false);
    fillOpenId(form);
    expect(form.valid).toBe(true);
  });

  it("accepts a metadata address instead of an authority", () => {
    const form = newForm();
    fillOpenId(form);
    form.controls.openId.controls.authority.setValue("");
    expect(form.valid).toBe(false);
    form.controls.openId.controls.metadataAddress.setValue("https://login.example.com/meta");
    expect(form.valid).toBe(true);
  });

  it("refuses addresses that are not http(s)", () => {
    const form = newForm();
    fillOpenId(form);
    form.controls.openId.controls.authority.setValue("javascript:alert(1)");
    expect(form.valid).toBe(false);
  });

  it("only validates the chosen protocol", () => {
    const form = newForm();
    form.patchValue({ ssoIdentifier: "acme", configType: SsoType.Saml2 });
    expect(form.controls.openId.disabled).toBe(true);
    form.controls.saml.patchValue({ idpEntityId: "urn:idp", idpX509PublicCert: "MII" });
    expect(form.valid).toBe(false); // an entity ID that is no URL needs a sign-on URL
    form.controls.saml.controls.idpSingleSignOnServiceUrl.setValue("https://idp.example.com/sso");
    expect(form.valid).toBe(true);
  });

  it("needs a Key Connector URL only for Key Connector decryption", () => {
    const form = newForm();
    fillOpenId(form);
    form.controls.memberDecryptionType.setValue(MemberDecryptionType.KeyConnector);
    expect(form.valid).toBe(false);
    form.controls.keyConnectorUrl.setValue("https://keys.example.com");
    expect(form.valid).toBe(true);
    form.controls.memberDecryptionType.setValue(MemberDecryptionType.TrustedDeviceEncryption);
    expect(readSsoForm(form).keyConnectorUrl).toBeNull();
  });

  it("keeps a stored SAML configuration unchanged when it is saved again", () => {
    const stored = {
      configType: SsoType.Saml2,
      memberDecryptionType: MemberDecryptionType.TrustedDeviceEncryption,
      spNameIdFormat: Saml2NameIdFormat.EmailAddress,
      spWantAssertionsSigned: false,
      idpEntityId: "https://idp.example.com",
      idpX509PublicCert: "MII",
      idpDisableOutboundLogoutRequests: true,
    };
    const response = new OrganizationSsoResponse({
      enabled: true,
      identifier: "acme",
      data: stored,
      urls: {},
    });
    const form = newForm();
    fillSsoForm(form, new SsoConfigView(response));
    expect(form.valid).toBe(true);

    const view = readSsoForm(form);
    expect(view.enabled).toBe(true);
    expect(SsoConfigApi.fromView(view)).toMatchObject(stored);
  });

  it("signs with SHA-256 or better by default", () => {
    const { saml } = newForm().getRawValue();
    expect(saml.spMinIncomingSigningAlgorithm).toContain("rsa-sha256");
    expect(saml.spWantAssertionsSigned).toBe(true);
    expect(saml.spValidateCertificates).toBe(true);
    expect(saml.idpAllowUnsolicitedAuthnResponse).toBe(false);
  });
});
