import { AbstractControl, FormBuilder, ValidationErrors, Validators } from "@angular/forms";

import {
  MemberDecryptionType,
  OpenIdConnectRedirectBehavior,
  Saml2BindingType,
  Saml2NameIdFormat,
  Saml2SigningBehavior,
  SsoType,
} from "@bitwarden/common/auth/enums/sso";
import { SsoConfigView } from "@bitwarden/common/auth/models/view/sso-config.view";

/** RSA signature algorithms by their XML Signature identifiers. SHA-1 is left out on purpose. */
export const SIGNING_ALGORITHMS = [
  { label: "RSA-SHA256", value: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256" },
  { label: "RSA-SHA384", value: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha384" },
  { label: "RSA-SHA512", value: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha512" },
];

const RSA_SHA256 = SIGNING_ALGORITHMS[0].value;

export function isWebUrl(value: string | null | undefined, httpsOnly = false): boolean {
  try {
    const { protocol } = new URL((value ?? "").trim());
    return protocol === "https:" || (!httpsOnly && protocol === "http:");
  } catch {
    return false;
  }
}

/** The four texts are passed in, so that the form can be built without the translation service. */
export interface SsoFormMessages {
  url: string;
  authorityOrMetadata: string;
  singleSignOnUrl: string;
}

export function buildSsoForm(fb: FormBuilder, messages: SsoFormMessages) {
  const url = (control: AbstractControl): ValidationErrors | null =>
    !control.value || isWebUrl(control.value) ? null : { url: { message: messages.url } };

  const openId = fb.nonNullable.group({
    authority: ["", url],
    clientId: ["", Validators.required],
    clientSecret: ["", Validators.required],
    metadataAddress: ["", url],
    redirectBehavior: [OpenIdConnectRedirectBehavior.RedirectGet],
    getClaimsFromUserInfoEndpoint: [true],
    additionalScopes: [""],
    additionalUserIdClaimTypes: [""],
    additionalEmailClaimTypes: [""],
    additionalNameClaimTypes: [""],
    acrValues: [""],
    expectedReturnAcrValue: [""],
  });
  // The server needs at least one address to discover the provider.
  openId.controls.authority.addValidators((control) =>
    control.value || control.parent?.get("metadataAddress")?.value
      ? null
      : { address: { message: messages.authorityOrMetadata } },
  );
  openId.controls.metadataAddress.valueChanges.subscribe(() =>
    openId.controls.authority.updateValueAndValidity(),
  );

  const saml = fb.nonNullable.group({
    spUniqueEntityId: [true],
    spNameIdFormat: [Saml2NameIdFormat.Persistent],
    spOutboundSigningAlgorithm: [RSA_SHA256],
    spSigningBehavior: [Saml2SigningBehavior.IfIdpWantAuthnRequestsSigned],
    spMinIncomingSigningAlgorithm: [RSA_SHA256],
    spWantAssertionsSigned: [true],
    spValidateCertificates: [true],
    idpEntityId: ["", Validators.required],
    idpBindingType: [Saml2BindingType.HttpRedirect],
    idpSingleSignOnServiceUrl: ["", url],
    idpSingleLogoutServiceUrl: ["", url],
    idpX509PublicCert: ["", Validators.required],
    idpOutboundSigningAlgorithm: [RSA_SHA256],
    idpAllowUnsolicitedAuthnResponse: [false],
    idpAllowOutboundLogoutRequests: [true],
    idpWantAuthnRequestsSigned: [false],
  });
  // Without an explicit URL the provider's metadata is loaded from the entity ID.
  saml.controls.idpSingleSignOnServiceUrl.addValidators((control) =>
    control.value || isWebUrl(control.parent?.get("idpEntityId")?.value)
      ? null
      : { singleSignOnUrl: { message: messages.singleSignOnUrl } },
  );
  saml.controls.idpEntityId.valueChanges.subscribe(() =>
    saml.controls.idpSingleSignOnServiceUrl.updateValueAndValidity(),
  );

  const form = fb.nonNullable.group({
    enabled: [false],
    ssoIdentifier: ["", [Validators.required, Validators.maxLength(50)]],
    configType: [SsoType.OpenIdConnect as SsoType],
    memberDecryptionType: [MemberDecryptionType.MasterPassword as MemberDecryptionType],
    keyConnectorUrl: [""],
    openId,
    saml,
  });

  const updateSections = () => {
    const { configType, memberDecryptionType } = form.getRawValue();
    toggle(openId, configType === SsoType.OpenIdConnect);
    toggle(saml, configType === SsoType.Saml2);
    const keyConnector = form.controls.keyConnectorUrl;
    keyConnector.setValidators(
      memberDecryptionType === MemberDecryptionType.KeyConnector ? [Validators.required, url] : [],
    );
    keyConnector.updateValueAndValidity({ emitEvent: false });
  };
  form.controls.configType.valueChanges.subscribe(updateSections);
  form.controls.memberDecryptionType.valueChanges.subscribe(updateSections);
  updateSections();
  return form;
}

export type SsoForm = ReturnType<typeof buildSsoForm>;

/** Shows a stored configuration. Fields the server left empty keep the form's defaults. */
export function fillSsoForm(form: SsoForm, view: SsoConfigView) {
  form.patchValue(
    withoutEmpty({
      enabled: view.enabled,
      ssoIdentifier: view.ssoIdentifier,
      configType: view.configType || undefined,
      memberDecryptionType: view.memberDecryptionType,
      keyConnectorUrl: view.keyConnectorUrl,
      openId: view.openId && withoutEmpty(view.openId),
      saml: view.saml && withoutEmpty(view.saml),
    }),
  );
}

export function readSsoForm(form: SsoForm): SsoConfigView {
  const value = form.getRawValue();
  const view = new SsoConfigView(null!);
  return Object.assign(view, {
    ...value,
    ssoIdentifier: value.ssoIdentifier.trim(),
    keyConnectorUrl:
      value.memberDecryptionType === MemberDecryptionType.KeyConnector
        ? value.keyConnectorUrl.trim()
        : null,
  });
}

function toggle(control: AbstractControl, enabled: boolean) {
  if (enabled) {
    control.enable({ emitEvent: false });
  } else {
    control.disable({ emitEvent: false });
  }
}

function withoutEmpty<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, v]) => v !== null && v !== undefined),
  ) as Partial<T>;
}
