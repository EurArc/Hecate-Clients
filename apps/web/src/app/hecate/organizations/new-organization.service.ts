import { inject, Injectable } from "@angular/core";

import { OrganizationApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization/organization-api.service.abstraction";
import { OrganizationCreateRequest } from "@bitwarden/common/admin-console/models/request/organization-create.request";
import { OrganizationKeysRequest } from "@bitwarden/common/admin-console/models/request/organization-keys.request";
import { PlanType } from "@bitwarden/common/billing/enums";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { SyncService } from "@bitwarden/common/platform/sync";
import { UserId } from "@bitwarden/common/types/guid";
import { OrgKey, ProviderKey } from "@bitwarden/common/types/key";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, LegacyCompatKeyService } from "@bitwarden/legacy-crypto";
import { UnsignedSharedKeyNamespace } from "@bitwarden/sdk-internal";

/**
 * Creates organizations with all functions. Hecate has no plans and no payment, so only the fields
 * the server needs are asked for.
 */
@Injectable({ providedIn: "root" })
export class NewOrganizationService {
  private readonly organizationApi = inject(OrganizationApiServiceAbstraction);
  private readonly legacyKeys = inject(LegacyCompatKeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly i18nService = inject(I18nService);
  private readonly syncService = inject(SyncService);

  /** Returns the id of the new organization. */
  async create(userId: UserId, name: string, email: string): Promise<string> {
    const { id } = await this.organizationApi.create(await this.prepare(userId, name, email));
    await this.syncService.fullSync(true);
    return id;
  }

  /**
   * Makes the organization's keys. The organization key is protected for the user or, for an
   * organization that a provider creates, with the provider key.
   */
  async prepare(
    userId: UserId,
    name: string,
    email: string,
    providerKey?: ProviderKey,
  ): Promise<OrganizationCreateRequest> {
    const [keyForUser, orgKey] = await this.legacyKeys.makeOrgKey<OrgKey>(
      userId,
      UnsignedSharedKeyNamespace.OrganizationKey,
    );
    const [publicKey, privateKey] = await this.legacyKeys.makeKeyPair(orgKey);
    const folderName = await this.encryptService.encryptString(
      this.i18nService.t("defaultCollection"),
      orgKey,
    );
    const key =
      providerKey == null
        ? keyForUser
        : await this.encryptService.wrapSymmetricKey(orgKey, providerKey);

    const request = new OrganizationCreateRequest(
      key.encryptedString!,
      new OrganizationKeysRequest(publicKey, privateKey.encryptedString!),
      folderName.encryptedString!,
    );
    request.name = name;
    request.billingEmail = email;
    request.planType = PlanType.EnterpriseAnnually;
    return request;
  }
}
