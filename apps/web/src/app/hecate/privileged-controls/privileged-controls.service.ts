import { inject, Injectable } from "@angular/core";
import { firstValueFrom, switchMap } from "rxjs";

import { CollectionAdminService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { CipherType } from "@bitwarden/common/vault/enums";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, EncString, KeyGenerationService } from "@bitwarden/legacy-crypto";

import { prepareAccessToken } from "../secrets-manager/access-token";
import { getOrgKey } from "../shared/route-organization";

import {
  AccessRule,
  AccessRuleRequest,
  Connector,
  ManagedCredential,
  RotationRecord,
  TargetSystem,
} from "./models";

export interface NamedItem {
  id: string;
  name: string;
}

export type CredentialAction = "rotate" | "mark-rotated" | "pause" | "resume";

/** Access rules and password rotation of one organization. */
@Injectable({ providedIn: "root" })
export class PrivilegedControlsService {
  private readonly api = inject(ApiService);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly keyGeneration = inject(KeyGenerationService);
  private readonly collectionService = inject(CollectionAdminService);
  private readonly cipherService = inject(CipherService);

  getRules(org: OrganizationId): Promise<AccessRule[]> {
    return this.list(`/organizations/${org}/access-rules`, AccessRule);
  }

  saveRule(org: OrganizationId, rule: AccessRuleRequest, id?: string): Promise<void> {
    return this.save(`/organizations/${org}/access-rules`, rule, id);
  }

  deleteRule(org: OrganizationId, id: string): Promise<void> {
    return this.delete(`/organizations/${org}/access-rules/${id}`);
  }

  /** Shared folders a rule can cover. A member's own folder (type 1) cannot have one. */
  async getSharedFolders(org: OrganizationId): Promise<NamedItem[]> {
    const collections = await firstValueFrom(
      this.accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => this.collectionService.collectionAdminViews$(org, userId)),
      ),
    );
    return collections
      .filter((c) => c.type !== 1)
      .map((c) => ({ id: c.id, name: c.name }))
      .sort(byName);
  }

  async getLogins(org: OrganizationId): Promise<NamedItem[]> {
    const ciphers = await this.cipherService.getAllFromApiForOrganization(org);
    return ciphers
      .filter((c) => c.type === CipherType.Login && !c.isDeleted)
      .map((c) => ({ id: c.id, name: c.name }))
      .sort(byName);
  }

  // ---- connectors

  async getConnectors(org: OrganizationId): Promise<Connector[]> {
    const connectors = await this.list(`/organizations/${org}/connectors`, Connector);
    const key = await getOrgKey(this.accountService, this.keyService, org);
    await Promise.all(
      connectors.map(async (connector) => {
        connector.name = await this.encryptService.decryptString(
          new EncString(connector.name),
          key,
        );
      }),
    );
    return connectors.sort(byName);
  }

  /** Returns the token for the connector program. The server cannot show it again. */
  async createConnector(org: OrganizationId, name: string): Promise<string> {
    const prepared = await prepareAccessToken(
      "connector",
      name,
      null,
      await getOrgKey(this.accountService, this.keyService, org),
      this.encryptService,
      this.keyGeneration,
    );
    const { name: encryptedName, key, encryptedPayload } = prepared.request;
    const created = await this.api.send(
      "POST",
      `/organizations/${org}/connectors`,
      { name: encryptedName, key, encryptedPayload },
      true,
      true,
    );
    return prepared.assemble(
      `connector.${(created.id ?? created.Id).toLowerCase()}`,
      created.clientSecret ?? created.ClientSecret,
    );
  }

  deleteConnector(org: OrganizationId, id: string): Promise<void> {
    return this.delete(`/organizations/${org}/connectors/${id}`);
  }

  // ---- target systems

  async getTargets(org: OrganizationId): Promise<TargetSystem[]> {
    return (await this.list(`/organizations/${org}/target-systems`, TargetSystem)).sort(byName);
  }

  saveTarget(org: OrganizationId, target: object, id?: string): Promise<void> {
    return this.save(`/organizations/${org}/target-systems`, target, id);
  }

  deleteTarget(org: OrganizationId, id: string): Promise<void> {
    return this.delete(`/organizations/${org}/target-systems/${id}`);
  }

  // ---- managed credentials

  getCredentials(org: OrganizationId): Promise<ManagedCredential[]> {
    return this.list(`/organizations/${org}/managed-credentials`, ManagedCredential);
  }

  saveCredential(org: OrganizationId, credential: object, id?: string): Promise<void> {
    return this.save(`/organizations/${org}/managed-credentials`, credential, id);
  }

  deleteCredential(org: OrganizationId, id: string): Promise<void> {
    return this.delete(`/organizations/${org}/managed-credentials/${id}`);
  }

  runCredentialAction(org: OrganizationId, id: string, action: CredentialAction): Promise<void> {
    return this.api.send(
      "POST",
      `/organizations/${org}/managed-credentials/${id}/${action}`,
      {},
      true,
      false,
    );
  }

  getHistory(org: OrganizationId, id: string): Promise<RotationRecord[]> {
    return this.list(`/organizations/${org}/managed-credentials/${id}/history`, RotationRecord);
  }

  private async list<T>(url: string, type: new (row: unknown) => T): Promise<T[]> {
    const response = await this.api.send("GET", url, null, true, true);
    return ((response?.data ?? response?.Data ?? []) as unknown[]).map((row) => new type(row));
  }

  private save(url: string, body: object, id?: string): Promise<void> {
    return id == null
      ? this.api.send("POST", url, body, true, false)
      : this.api.send("PUT", `${url}/${id}`, body, true, false);
  }

  private delete(url: string): Promise<void> {
    return this.api.send("DELETE", url, null, true, false);
  }
}

function byName(a: { name: string }, b: { name: string }) {
  return a.name.localeCompare(b.name);
}
