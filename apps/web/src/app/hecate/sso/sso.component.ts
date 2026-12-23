import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder } from "@angular/forms";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization/organization-api.service.abstraction";
import {
  MemberDecryptionType,
  OpenIdConnectRedirectBehavior,
  Saml2BindingType,
  Saml2NameIdFormat,
  Saml2SigningBehavior,
  SsoType,
} from "@bitwarden/common/auth/enums/sso";
import { SsoConfigApi } from "@bitwarden/common/auth/models/api/sso-config.api";
import { OrganizationSsoRequest } from "@bitwarden/common/auth/models/request/organization-sso.request";
import { OrganizationSsoResponse } from "@bitwarden/common/auth/models/response/organization-sso.response";
import { SsoConfigView } from "@bitwarden/common/auth/models/view/sso-config.view";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { SyncService } from "@bitwarden/common/vault/abstractions/sync/sync.service.abstraction";
import { ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { buildSsoForm, fillSsoForm, readSsoForm, SIGNING_ALGORITHMS } from "./sso-form";

@Component({
  selector: "hecate-sso",
  templateUrl: "sso.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SsoComponent implements OnInit {
  private readonly organizationApi = inject(OrganizationApiServiceAbstraction);
  private readonly apiService = inject(ApiService);
  private readonly syncService = inject(SyncService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly SsoType = SsoType;
  protected readonly Decryption = MemberDecryptionType;
  protected readonly signingAlgorithms = SIGNING_ALGORITHMS;
  protected readonly protocols = [
    { label: "OpenID Connect", value: SsoType.OpenIdConnect },
    { label: "SAML 2.0", value: SsoType.Saml2 },
  ];
  protected readonly redirectBehaviors = [
    { label: "Redirect GET", value: OpenIdConnectRedirectBehavior.RedirectGet },
    { label: "Form POST", value: OpenIdConnectRedirectBehavior.FormPost },
  ];
  protected readonly bindings = [
    { label: "Redirect", value: Saml2BindingType.HttpRedirect },
    { label: "HTTP POST", value: Saml2BindingType.HttpPost },
  ];
  protected readonly nameIdFormats = [
    { label: this.i18nService.t("hecateNotConfigured"), value: Saml2NameIdFormat.NotConfigured },
    { label: "Unspecified", value: Saml2NameIdFormat.Unspecified },
    { label: "Email Address", value: Saml2NameIdFormat.EmailAddress },
    { label: "X.509 Subject Name", value: Saml2NameIdFormat.X509SubjectName },
    {
      label: "Windows Domain Qualified Name",
      value: Saml2NameIdFormat.WindowsDomainQualifiedName,
    },
    { label: "Kerberos Principal Name", value: Saml2NameIdFormat.KerberosPrincipalName },
    { label: "Entity Identifier", value: Saml2NameIdFormat.EntityIdentifier },
    { label: "Persistent", value: Saml2NameIdFormat.Persistent },
    { label: "Transient", value: Saml2NameIdFormat.Transient },
  ];
  protected readonly signingBehaviors = [
    {
      label: this.i18nService.t("hecateSignIfRequested"),
      value: Saml2SigningBehavior.IfIdpWantAuthnRequestsSigned,
    },
    { label: this.i18nService.t("hecateSignAlways"), value: Saml2SigningBehavior.Always },
    { label: this.i18nService.t("never"), value: Saml2SigningBehavior.Never },
  ];

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly urls = signal<OrganizationSsoResponse["urls"] | undefined>(undefined);
  protected readonly keyConnectorReached = signal<boolean | undefined>(undefined);

  protected readonly form = buildSsoForm(inject(FormBuilder), {
    url: this.i18nService.t("hecateInvalidUrl"),
    authorityOrMetadata: this.i18nService.t("hecateAuthorityOrMetadata"),
    singleSignOnUrl: this.i18nService.t("idpSingleSignOnServiceUrlRequired"),
  });

  async ngOnInit() {
    try {
      this.show(await this.organizationApi.getSso(this.organizationId()));
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly testKeyConnector = async () => {
    const url = this.form.getRawValue().keyConnectorUrl.trim();
    try {
      await this.apiService.getKeyConnectorAlive(url);
      this.keyConnectorReached.set(true);
    } catch {
      this.keyConnectorReached.set(false);
    }
  };

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.toastService.showToast({
        variant: "error",
        message: this.i18nService.t("domainFormInvalid"),
      });
      return;
    }

    const view = readSsoForm(this.form);
    if (view.memberDecryptionType === MemberDecryptionType.KeyConnector) {
      await this.testKeyConnector();
      if (!this.keyConnectorReached()) {
        return;
      }
    }

    const request = new OrganizationSsoRequest();
    request.enabled = view.enabled;
    request.identifier = view.ssoIdentifier;
    request.data = SsoConfigApi.fromView(view);

    this.show(await this.organizationApi.updateSso(this.organizationId(), request));
    // The menu depends on the new settings, for example "Device approvals".
    await this.syncService.fullSync(true);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("ssoSettingsSaved"),
    });
  };

  private show(response: OrganizationSsoResponse) {
    this.urls.set(response.urls);
    fillSsoForm(this.form, new SsoConfigView(response));
    this.form.markAsPristine();
  }
}
