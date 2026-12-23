import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder } from "@angular/forms";
import { firstValueFrom } from "rxjs";

import { UserVerificationDialogComponent } from "@bitwarden/auth/angular";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization/organization-api.service.abstraction";
import {
  OrganizationApiKeyType,
  OrganizationConnectionType,
  ScimProviderType,
} from "@bitwarden/common/admin-console/enums";
import { ScimConfigApi } from "@bitwarden/common/admin-console/models/api/scim-config.api";
import { OrganizationApiKeyRequest } from "@bitwarden/common/admin-console/models/request/organization-api-key.request";
import { OrganizationConnectionRequest } from "@bitwarden/common/admin-console/models/request/organization-connection.request";
import { ScimConfigRequest } from "@bitwarden/common/admin-console/models/request/scim-config.request";
import { OrganizationConnectionResponse } from "@bitwarden/common/admin-console/models/response/organization-connection.response";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import { VerificationWithSecret } from "@bitwarden/common/auth/types/verification";
import { EnvironmentService } from "@bitwarden/common/platform/abstractions/environment.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

@Component({
  selector: "hecate-scim",
  templateUrl: "scim.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScimComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly organizationApi = inject(OrganizationApiServiceAbstraction);
  private readonly environmentService = inject(EnvironmentService);
  private readonly userVerificationService = inject(UserVerificationService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  private readonly connectionId = signal<string | undefined>(undefined);
  private readonly provider = signal<ScimProviderType>(ScimProviderType.Default);

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** Whether SCIM is on for the server. The form can differ until it is saved. */
  protected readonly active = signal(false);
  protected readonly scimUrl = signal("");
  /** Only filled after the admin confirmed their identity. */
  protected readonly apiKey = signal<string | undefined>(undefined);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    enabled: false,
    inviteUsers: true,
  });

  async ngOnInit() {
    try {
      const environment = await firstValueFrom(this.environmentService.environment$);
      this.scimUrl.set(`${environment.getScimUrl()}/${this.organizationId()}`);

      const connection = await this.apiService.getOrganizationConnection(
        this.organizationId(),
        OrganizationConnectionType.Scim,
        ScimConfigApi,
      );
      this.show(connection);
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly submit = async () => {
    const { enabled, inviteUsers } = this.form.getRawValue();
    const request = new OrganizationConnectionRequest(
      this.organizationId(),
      OrganizationConnectionType.Scim,
      true,
      new ScimConfigRequest(enabled, this.provider(), inviteUsers),
    );
    const saved =
      this.connectionId() == null
        ? await this.apiService.createOrganizationConnection(request, ScimConfigApi)
        : await this.apiService.updateOrganizationConnection(
            request,
            ScimConfigApi,
            this.connectionId(),
          );
    this.show(saved);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("scimSettingsSaved"),
    });
  };

  protected readonly showApiKey = async () => {
    await this.verifyAndLoadKey("hecateShowScimKey", (request) =>
      this.organizationApi.getOrCreateApiKey(this.organizationId(), request),
    );
  };

  protected readonly rotateApiKey = async () => {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "rotateScimKey" },
      content: { key: "hecateRotateScimKeyWarning" },
      acceptButtonText: { key: "rotateKey" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    const rotated = await this.verifyAndLoadKey("rotateScimKey", (request) =>
      this.organizationApi.rotateApiKey(this.organizationId(), request),
    );
    if (rotated) {
      this.toastService.showToast({
        variant: "success",
        message: this.i18nService.t("scimApiKeyRotated"),
      });
    }
  };

  /** The key can create and remove members, so it is only fetched together with a fresh proof of identity. */
  private async verifyAndLoadKey(
    title: string,
    load: (request: OrganizationApiKeyRequest) => Promise<{ apiKey: string }>,
  ): Promise<boolean> {
    let apiKey: string | undefined;
    await UserVerificationDialogComponent.open(this.dialogService, {
      title,
      verificationType: {
        type: "custom",
        verificationFn: async (verification: VerificationWithSecret) => {
          const request = await this.userVerificationService.buildRequest(
            verification,
            OrganizationApiKeyRequest,
          );
          request.type = OrganizationApiKeyType.Scim;
          apiKey = (await load(request)).apiKey;
          return true;
        },
      },
    });
    if (apiKey == null) {
      return false;
    }
    this.apiKey.set(apiKey);
    return true;
  }

  private show(connection: OrganizationConnectionResponse<ScimConfigApi> | null) {
    this.connectionId.set(connection?.id);
    this.provider.set(connection?.config?.scimProvider ?? ScimProviderType.Default);
    this.active.set(connection?.config?.enabled ?? false);
    this.form.setValue({
      enabled: connection?.config?.enabled ?? false,
      inviteUsers: connection?.config?.inviteUsersAfterProvisioning ?? true,
    });
  }
}
