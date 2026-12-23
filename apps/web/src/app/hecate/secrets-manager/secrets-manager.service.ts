import { inject, Injectable } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { OrgKey } from "@bitwarden/common/types/key";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, EncString, KeyGenerationService } from "@bitwarden/legacy-crypto";

import { getOrgKey } from "../shared/route-organization";

import { prepareAccessToken } from "./access-token";
import {
  AccessTokenInfo,
  Grant,
  Grantee,
  MachineAccount,
  Project,
  Row,
  Secret,
  SecretSummary,
  SecretVersion,
} from "./models";

export interface SecretInput {
  name: string;
  value: string;
  note: string;
  projectId: string | null;
}

/** What an access list belongs to, and which list. */
export type AccessTarget =
  | { kind: "projectPeople"; id: string }
  | { kind: "projectMachines"; id: string }
  | { kind: "machinePeople"; id: string }
  | { kind: "machineProjects"; id: string };

export interface ExportFile {
  projects: { id: string; name: string }[];
  secrets: { id: string; key: string; value: string; note: string; projectIds: string[] }[];
}

/** Talks to the server and encrypts everything a person enters, all with the organization key. */
@Injectable({ providedIn: "root" })
export class SecretsManagerService {
  private readonly api = inject(ApiService);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly keyGeneration = inject(KeyGenerationService);

  // ---- projects

  async getProjects(org: OrganizationId): Promise<Project[]> {
    const key = await this.key(org);
    const response = await this.get(`/organizations/${org}/projects`);
    return Promise.all(
      response.list("data").map(async (row) => ({
        id: row.get<string>("id"),
        name: await this.decrypt(row.get("name"), key),
        revisionDate: row.get<string>("revisionDate"),
        write: row.get<boolean>("write"),
      })),
    );
  }

  async saveProject(org: OrganizationId, name: string, id?: string): Promise<void> {
    const body = { name: await this.encrypt(name, await this.key(org)) };
    await (id == null
      ? this.api.send("POST", `/organizations/${org}/projects`, body, true, true)
      : this.api.send("PUT", `/projects/${id}`, body, true, true));
  }

  deleteProjects(ids: string[]) {
    return this.bulk("/projects/delete", ids);
  }

  // ---- secrets

  async getSecrets(org: OrganizationId, projectId?: string): Promise<SecretSummary[]> {
    return this.readSecretList(
      org,
      projectId ? `/projects/${projectId}/secrets` : `/organizations/${org}/secrets`,
    );
  }

  async getTrash(org: OrganizationId): Promise<SecretSummary[]> {
    return this.readSecretList(org, `/secrets/${org}/trash`);
  }

  async getSecret(org: OrganizationId, id: string): Promise<Secret> {
    const key = await this.key(org);
    const row = await this.get(`/secrets/${id}`);
    return {
      id,
      name: await this.decrypt(row.get("key"), key),
      value: await this.decrypt(row.get("value"), key),
      note: await this.decrypt(row.get("note"), key),
      revisionDate: row.get("revisionDate"),
      write: row.get("write"),
      projects: await this.readProjectNames(row, key),
    };
  }

  async createSecret(org: OrganizationId, input: SecretInput): Promise<void> {
    await this.api.send(
      "POST",
      `/organizations/${org}/secrets`,
      await this.secretBody(org, input),
      true,
      true,
    );
  }

  /** `valueChanged` tells the server to keep the old value as a version. */
  async updateSecret(
    org: OrganizationId,
    id: string,
    input: SecretInput,
    valueChanged: boolean,
  ): Promise<void> {
    await this.api.send(
      "PUT",
      `/secrets/${id}`,
      { ...(await this.secretBody(org, input)), valueChanged },
      true,
      true,
    );
  }

  deleteSecrets(ids: string[]) {
    return this.bulk("/secrets/delete", ids);
  }

  restoreSecrets(org: OrganizationId, ids: string[]): Promise<void> {
    return this.api.send("POST", `/secrets/${org}/trash/restore`, ids, true, false);
  }

  deleteSecretsForever(org: OrganizationId, ids: string[]): Promise<void> {
    return this.api.send("POST", `/secrets/${org}/trash/empty`, ids, true, false);
  }

  async getVersions(org: OrganizationId, secretId: string): Promise<SecretVersion[]> {
    const key = await this.key(org);
    const response = await this.get(`/secrets/${secretId}/versions`);
    return Promise.all(
      response.list("data").map(async (row) => ({
        id: row.get<string>("id"),
        value: await this.decrypt(row.get("value"), key),
        date: row.get<string>("versionDate"),
        editor:
          row.get<string | null>("editorOrganizationUserName") ??
          (await this.decrypt(row.get("editorServiceAccountName"), key)),
      })),
    );
  }

  restoreVersion(secretId: string, versionId: string): Promise<void> {
    return this.api.send("PUT", `/secrets/${secretId}/versions/restore`, { versionId }, true, true);
  }

  // ---- machine accounts

  async getMachineAccounts(org: OrganizationId): Promise<MachineAccount[]> {
    const key = await this.key(org);
    const response = await this.get(
      `/organizations/${org}/service-accounts?includeAccessToSecrets=true`,
    );
    return Promise.all(
      response.list("data").map(async (row) => ({
        id: row.get<string>("id"),
        name: await this.decrypt(row.get("name"), key),
        revisionDate: row.get<string>("revisionDate"),
        accessToSecrets: row.get<number>("accessToSecrets") ?? 0,
      })),
    );
  }

  async saveMachineAccount(org: OrganizationId, name: string, id?: string): Promise<void> {
    const body = { name: await this.encrypt(name, await this.key(org)) };
    await (id == null
      ? this.api.send("POST", `/organizations/${org}/service-accounts`, body, true, true)
      : this.api.send("PUT", `/service-accounts/${id}`, body, true, true));
  }

  deleteMachineAccounts(ids: string[]) {
    return this.bulk("/service-accounts/delete", ids);
  }

  async getAccessTokens(org: OrganizationId, accountId: string): Promise<AccessTokenInfo[]> {
    const key = await this.key(org);
    const response = await this.get(`/service-accounts/${accountId}/access-tokens`);
    return Promise.all(
      response.list("data").map(async (row) => ({
        id: row.get<string>("id"),
        name: await this.decrypt(row.get("name"), key),
        expireAt: row.get<string | null>("expireAt"),
        creationDate: row.get<string>("creationDate"),
      })),
    );
  }

  /** Returns the complete token. It cannot be shown again later. */
  async createAccessToken(
    org: OrganizationId,
    accountId: string,
    name: string,
    expireAt: string | null,
  ): Promise<string> {
    const prepared = await prepareAccessToken(
      "machineAccount",
      name,
      expireAt,
      await this.key(org),
      this.encryptService,
      this.keyGeneration,
    );
    const created = new Row(
      await this.api.send(
        "POST",
        `/service-accounts/${accountId}/access-tokens`,
        prepared.request,
        true,
        true,
      ),
    );
    return prepared.assemble(created.get("id"), created.get("clientSecret"));
  }

  revokeAccessTokens(accountId: string, ids: string[]): Promise<void> {
    return this.api.send(
      "POST",
      `/service-accounts/${accountId}/access-tokens/revoke`,
      { ids },
      true,
      false,
    );
  }

  // ---- access

  async getGrants(org: OrganizationId, target: AccessTarget): Promise<Grant[]> {
    const key = await this.key(org);
    const row = await this.get(accessUrl(target));
    switch (target.kind) {
      case "projectPeople":
      case "machinePeople":
        return [
          ...row.list("userAccessPolicies").map((p): Grant => ({
            type: "user",
            id: p.get("organizationUserId"),
            name: p.get("organizationUserName") ?? "",
            write: p.get("write"),
            editable: true,
          })),
          ...row.list("groupAccessPolicies").map((p): Grant => ({
            type: "group",
            id: p.get("groupId"),
            name: p.get("groupName") ?? "",
            write: p.get("write"),
            editable: true,
          })),
        ];
      case "projectMachines":
        return Promise.all(
          row.list("serviceAccountAccessPolicies").map(async (p): Promise<Grant> => ({
            type: "serviceAccount",
            id: p.get("serviceAccountId"),
            name: await this.decrypt(p.get("serviceAccountName"), key),
            write: p.get("write"),
            editable: true,
          })),
        );
      case "machineProjects":
        return Promise.all(
          row.list("grantedProjectPolicies").map(async (entry): Promise<Grant> => {
            const p = new Row(entry.get("accessPolicy"));
            return {
              type: "project",
              id: p.get("grantedProjectId"),
              name: await this.decrypt(p.get("grantedProjectName"), key),
              write: p.get("write"),
              editable: entry.get("hasPermission") ?? false,
            };
          }),
        );
    }
  }

  async setGrants(target: AccessTarget, grants: Grant[]): Promise<void> {
    await this.api.send("PUT", accessUrl(target), grantsBody(target, grants), true, true);
  }

  async getPotentialGrantees(org: OrganizationId, target: AccessTarget): Promise<Grantee[]> {
    const key = await this.key(org);
    const list = {
      projectPeople: "people",
      machinePeople: "people",
      projectMachines: "service-accounts",
      machineProjects: "projects",
    }[target.kind];
    const response = await this.get(
      `/organizations/${org}/access-policies/${list}/potential-grantees`,
    );
    return Promise.all(
      response.list("data").map(async (row): Promise<Grantee> => {
        const name = row.get<string | null>("name");
        if (list === "people") {
          return {
            type: row.get<string>("type")?.toLowerCase() === "group" ? "group" : "user",
            id: row.get("id"),
            name: name || (row.get<string | null>("email") ?? ""),
          };
        }
        return {
          type: list === "projects" ? "project" : "serviceAccount",
          id: row.get("id"),
          name: await this.decrypt(name, key),
        };
      }),
    );
  }

  // ---- import and export

  async export(org: OrganizationId): Promise<ExportFile> {
    const key = await this.key(org);
    const response = await this.get(`/sm/${org}/export`);
    return {
      projects: await Promise.all(
        response.list("projects").map(async (row) => ({
          id: row.get<string>("id"),
          name: await this.decrypt(row.get("name"), key),
        })),
      ),
      secrets: await Promise.all(
        response.list("secrets").map(async (row) => ({
          id: row.get<string>("id"),
          key: await this.decrypt(row.get("key"), key),
          value: await this.decrypt(row.get("value"), key),
          note: await this.decrypt(row.get("note"), key),
          projectIds: row.get<string[] | null>("projectIds") ?? [],
        })),
      ),
    };
  }

  async import(org: OrganizationId, file: ExportFile): Promise<void> {
    const key = await this.key(org);
    await this.api.send(
      "POST",
      `/sm/${org}/import`,
      {
        projects: await Promise.all(
          file.projects.map(async (p) => ({ id: p.id, name: await this.encrypt(p.name, key) })),
        ),
        secrets: await Promise.all(
          file.secrets.map(async (s) => ({
            id: s.id,
            key: await this.encrypt(s.key, key),
            value: await this.encrypt(s.value, key),
            note: await this.encrypt(s.note, key),
            projectIds: s.projectIds,
          })),
        ),
      },
      true,
      false,
    );
  }

  // ---- helpers

  private async readSecretList(org: OrganizationId, url: string): Promise<SecretSummary[]> {
    const key = await this.key(org);
    const response = await this.get(url);
    return Promise.all(
      response.list("secrets").map(async (row) => ({
        id: row.get<string>("id"),
        name: await this.decrypt(row.get("key"), key),
        revisionDate: row.get<string>("revisionDate"),
        write: row.get<boolean>("write"),
        projects: await this.readProjectNames(row, key),
      })),
    );
  }

  private readProjectNames(row: Row, key: OrgKey) {
    return Promise.all(
      row.list("projects").map(async (project) => ({
        id: project.get<string>("id"),
        name: await this.decrypt(project.get("name"), key),
      })),
    );
  }

  private async secretBody(org: OrganizationId, input: SecretInput) {
    const key = await this.key(org);
    return {
      key: await this.encrypt(input.name, key),
      value: await this.encrypt(input.value, key),
      note: await this.encrypt(input.note, key),
      projectIds: input.projectId ? [input.projectId] : [],
    };
  }

  /** Bulk calls answer per item. Any refusal is reported as an error. */
  private async bulk(url: string, ids: string[]): Promise<void> {
    const response = new Row(await this.api.send("POST", url, ids, true, true));
    const errors = response
      .list("data")
      .map((row) => row.get<string | null>("error"))
      .filter((error) => !!error);
    if (errors.length > 0) {
      throw new Error([...new Set(errors)].join("\n"));
    }
  }

  private async get(url: string): Promise<Row> {
    return new Row(await this.api.send("GET", url, null, true, true));
  }

  private key(org: OrganizationId): Promise<OrgKey> {
    return getOrgKey(this.accountService, this.keyService, org);
  }

  private async encrypt(value: string, key: OrgKey): Promise<string> {
    return (await this.encryptService.encryptString(value, key)).encryptedString!;
  }

  private async decrypt(value: string | null, key: OrgKey): Promise<string> {
    return value ? this.encryptService.decryptString(new EncString(value), key) : "";
  }
}

function accessUrl(target: AccessTarget): string {
  switch (target.kind) {
    case "projectPeople":
      return `/projects/${target.id}/access-policies/people`;
    case "projectMachines":
      return `/projects/${target.id}/access-policies/service-accounts`;
    case "machinePeople":
      return `/service-accounts/${target.id}/access-policies/people`;
    case "machineProjects":
      return `/service-accounts/${target.id}/granted-policies`;
  }
}

/** The server replaces the whole list. Write access always includes read access. */
export function grantsBody(target: AccessTarget, grants: Grant[]) {
  const request = (type: Grant["type"], idField = "granteeId") =>
    grants
      .filter((g) => g.type === type && g.editable)
      .map((g) => ({ [idField]: g.id, read: true, write: g.write }));
  switch (target.kind) {
    case "projectPeople":
    case "machinePeople":
      return {
        userAccessPolicyRequests: request("user"),
        groupAccessPolicyRequests: request("group"),
      };
    case "projectMachines":
      return { serviceAccountAccessPolicyRequests: request("serviceAccount") };
    case "machineProjects":
      return { projectGrantedPolicyRequests: request("project", "grantedId") };
  }
}

/** Checks an import file before anything is sent. */
export function parseImport(text: string): ExportFile {
  const json = JSON.parse(text);
  const isText = (value: unknown) => typeof value === "string";
  const projects = json?.projects ?? [];
  const secrets = json?.secrets ?? [];
  const valid =
    Array.isArray(projects) &&
    Array.isArray(secrets) &&
    projects.every((p) => isText(p?.id) && isText(p?.name)) &&
    secrets.every((s) => isText(s?.id) && isText(s?.key) && isText(s?.value)) &&
    projects.length + secrets.length > 0;
  if (!valid) {
    throw new Error("Not a Secrets Manager export.");
  }
  return {
    projects: projects.map((p) => ({ id: p.id, name: p.name })),
    secrets: secrets.map((s) => ({
      id: s.id,
      key: s.key,
      value: s.value,
      note: s.note ?? "",
      projectIds: s.projectIds ?? [],
    })),
  };
}
