import { inject, Injectable } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { SecretVerificationRequest } from "@bitwarden/common/auth/models/request/secret-verification.request";
import { OrganizationId } from "@bitwarden/common/types/guid";

import { readList } from "../two-person-rule/approvals";

import { BackupFileResponse, BackupResponse, writeSettings } from "./backup";

@Injectable({ providedIn: "root" })
export class BackupService {
  private readonly api = inject(ApiService);

  async get(id: OrganizationId): Promise<BackupResponse> {
    return new BackupResponse(
      await this.api.send("GET", `/organizations/${id}/backup`, null, true, true),
    );
  }

  async save(
    id: OrganizationId,
    settings: ReturnType<typeof writeSettings>,
    proof: SecretVerificationRequest,
  ): Promise<void> {
    const path = `/organizations/${id}/backup`;
    await this.api.send("PUT", path, { ...proof, ...settings }, true, false);
  }

  /** Creates a new key. The server returns it only this once. */
  async createKey(id: OrganizationId, proof: SecretVerificationRequest): Promise<string> {
    const path = `/organizations/${id}/backup/key`;
    const response = await this.api.send("POST", path, proof, true, true);
    const key = response?.key ?? response?.Key;
    if (typeof key !== "string" || key === "") {
      throw new Error("The server did not return a backup key.");
    }
    return key;
  }

  async run(id: OrganizationId): Promise<void> {
    await this.api.send("POST", `/organizations/${id}/backup/run`, null, true, false);
  }

  async files(id: OrganizationId): Promise<BackupFileResponse[]> {
    const response = await this.api.send(
      "GET",
      `/organizations/${id}/backup/files`,
      null,
      true,
      true,
    );
    return readList(response)
      .map((data) => new BackupFileResponse(data))
      .sort((a, b) => b.creationDate.localeCompare(a.creationDate));
  }

  async restore(
    id: OrganizationId,
    restore: { file: string; key: string; overwrite: boolean },
    proof: SecretVerificationRequest,
  ): Promise<void> {
    const path = `/organizations/${id}/backup/restore`;
    await this.api.send("POST", path, { ...proof, ...restore }, true, false);
  }
}
