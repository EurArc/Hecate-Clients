import { inject, Injectable, Signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute } from "@angular/router";
import { firstValueFrom, map, switchMap } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { Utils } from "@bitwarden/common/platform/misc/utils";
import { SyncService } from "@bitwarden/common/platform/sync";
import { ProviderUserType } from "@bitwarden/common/provider/enums";
import { ProviderAddOrganizationRequest } from "@bitwarden/common/provider/models/request/provider-add-organization.request";
import { ProviderOrganizationCreateRequest } from "@bitwarden/common/provider/models/request/provider-organization-create.request";
import { ProviderUserConfirmRequest } from "@bitwarden/common/provider/models/request/provider-user-confirm.request";
import { ProviderUserInviteRequest } from "@bitwarden/common/provider/models/request/provider-user-invite.request";
import { OrganizationId, ProviderId } from "@bitwarden/common/types/guid";
import { ProviderKey } from "@bitwarden/common/types/key";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, LegacyCompatKeyService } from "@bitwarden/legacy-crypto";
import { UnsignedSharedKeyNamespace } from "@bitwarden/sdk-internal";

import { NewOrganizationService } from "../organizations/new-organization.service";
import { getOrgKey } from "../shared/route-organization";

export interface PendingPerson {
  publicKey: Uint8Array;
  /** Words both sides can compare to make sure that the key belongs to the person. */
  fingerprint: string;
}

/** Everything a provider does that needs the provider key. */
@Injectable({ providedIn: "root" })
export class HecateProviderService {
  private readonly api = inject(ApiService);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly legacyKeys = inject(LegacyCompatKeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly syncService = inject(SyncService);
  private readonly newOrganization = inject(NewOrganizationService);

  /** Finishes the setup of a provider that the server's administration created. */
  async setUp(
    providerId: string,
    token: string,
    details: { name: string; billingEmail: string },
  ): Promise<void> {
    const [key] = await this.legacyKeys.makeOrgKey<ProviderKey>(
      await this.userId(),
      UnsignedSharedKeyNamespace.ProviderKey,
    );
    await this.api.send(
      "POST",
      `/providers/${providerId}/setup`,
      { ...details, token, key: key.encryptedString },
      true,
      false,
    );
    await this.api.refreshIdentityToken();
    await this.syncService.fullSync(true);
  }

  async createClient(
    providerId: ProviderId,
    name: string,
    ownerEmail: string,
    contactEmail: string,
  ): Promise<void> {
    const organization = await this.newOrganization.prepare(
      await this.userId(),
      name,
      contactEmail,
      await this.providerKey(providerId),
    );
    await this.api.postProviderCreateOrganization(
      providerId,
      new ProviderOrganizationCreateRequest(ownerEmail, organization),
    );
    await this.reload();
  }

  async addClient(providerId: ProviderId, organizationId: OrganizationId): Promise<void> {
    const orgKey = await getOrgKey(this.accountService, this.keyService, organizationId);
    const key = await this.encryptService.wrapSymmetricKey(
      orgKey,
      await this.providerKey(providerId),
    );
    await this.api.postProviderAddOrganization(
      providerId,
      new ProviderAddOrganizationRequest({ organizationId, key: key.encryptedString! }),
    );
    await this.reload();
  }

  async removeClient(providerId: string, id: string): Promise<void> {
    await this.api.deleteProviderOrganization(providerId, id);
    await this.reload();
  }

  invite(providerId: string, emails: string[], type: ProviderUserType): Promise<void> {
    return this.api.postProviderUserInvite(
      providerId,
      new ProviderUserInviteRequest({ emails, type }),
    );
  }

  async loadPending(userId: string): Promise<PendingPerson> {
    const response = await this.api.getUserPublicKey(userId);
    const publicKey = Utils.fromB64ToArray(response.publicKey);
    const fingerprint = await this.legacyKeys.getFingerprint(userId, publicKey);
    return { publicKey, fingerprint: fingerprint.join("-") };
  }

  async confirm(providerId: ProviderId, id: string, publicKey: Uint8Array): Promise<void> {
    const key = await this.encryptService.encapsulateKeyUnsigned(
      await this.providerKey(providerId),
      publicKey,
      UnsignedSharedKeyNamespace.ProviderKey,
    );
    await this.api.postProviderUserConfirm(
      providerId,
      id,
      new ProviderUserConfirmRequest(key.encryptedString!),
    );
  }

  private userId() {
    return firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
  }

  private async providerKey(providerId: ProviderId): Promise<ProviderKey> {
    const keys = await firstValueFrom(
      this.accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => this.keyService.providerKeys$(userId)),
      ),
    );
    const key = keys?.[providerId];
    if (key == null) {
      throw new Error("No key for this provider.");
    }
    return key;
  }

  /** A changed client list changes what the token allows and which keys the sync delivers. */
  private async reload() {
    await this.api.refreshIdentityToken();
    await this.syncService.fullSync(true);
  }
}

/** The provider id of the current route. Must be called in an injection context. */
export function injectProviderId(): Signal<ProviderId> {
  let route: ActivatedRoute | null = inject(ActivatedRoute);
  while (route.snapshot.params.providerId == null && route.parent != null) {
    route = route.parent;
  }
  return toSignal(route.params.pipe(map((params) => params.providerId as ProviderId)), {
    requireSync: true,
  });
}

/** Splits a list of addresses that were typed or pasted with commas, spaces or line breaks. */
export function parseEmails(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,;]+/)
        .map((email) => email.trim().toLowerCase())
        .filter((email) => email !== ""),
    ),
  ];
}
