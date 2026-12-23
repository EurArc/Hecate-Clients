import { inject, Injectable } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AuditService } from "@bitwarden/common/abstractions/audit.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { BaseResponse } from "@bitwarden/common/models/response/base.response";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { PasswordStrengthServiceAbstraction } from "@bitwarden/common/tools/password-strength";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { SecurityTaskType } from "@bitwarden/common/vault/tasks";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, EncString, KeyGenerationService } from "@bitwarden/legacy-crypto";

import { getOrgKey } from "../shared/route-organization";

import { analyze, MemberCiphers, Report, Totals, totals } from "./analysis";

export interface StoredReport {
  id: string;
  report: Report;
  /** Names of the applications that the organization marked as critical. */
  critical: string[];
}

class OrganizationReportResponse extends BaseResponse {
  id: string = this.getResponseProperty("Id");
  reportData: string | null = this.getResponseProperty("ReportData");
  applicationData: string | null = this.getResponseProperty("ApplicationData");
  contentEncryptionKey: string | null = this.getResponseProperty("ContentEncryptionKey");
}

/**
 * Runs the report in the browser and stores it encrypted. The server only learns the totals.
 */
@Injectable({ providedIn: "root" })
export class AccessIntelligenceService {
  private readonly apiService = inject(ApiService);
  private readonly auditService = inject(AuditService);
  private readonly cipherService = inject(CipherService);
  private readonly passwordStrength = inject(PasswordStrengthServiceAbstraction);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly keyGeneration = inject(KeyGenerationService);

  /** The newest stored report, or `null` when none was made yet. */
  async getLatest(organizationId: OrganizationId): Promise<StoredReport | null> {
    let response: OrganizationReportResponse;
    try {
      response = new OrganizationReportResponse(
        await this.apiService.send(
          "GET",
          `/reports/organizations/${organizationId}/latest`,
          null,
          true,
          true,
        ),
      );
    } catch (error) {
      if (error instanceof ErrorResponse && error.statusCode === 404) {
        return null;
      }
      throw error;
    }
    if (!response.reportData || !response.contentEncryptionKey) {
      return null;
    }
    const key = await this.unwrapKey(organizationId, response.contentEncryptionKey);
    return {
      id: response.id,
      report: JSON.parse(await this.decrypt(response.reportData, key)),
      critical: response.applicationData
        ? JSON.parse(await this.decrypt(response.applicationData, key)).critical
        : [],
    };
  }

  async run(organizationId: OrganizationId, critical: string[]): Promise<StoredReport> {
    const [ciphers, members] = await Promise.all([
      this.cipherService.getAllFromApiForOrganization(organizationId, true),
      this.getMembers(organizationId),
    ]);
    const report = await analyze(ciphers, members, {
      strength: (password, email, inputs) =>
        this.passwordStrength.getPasswordStrength(password, email, inputs).score,
      leaks: async (password) => {
        try {
          return await this.auditService.passwordLeakedStrict(password);
        } catch {
          return null;
        }
      },
    });

    const orgKey = await this.getOrgKey(organizationId);
    const { derivedKey: key } = await this.keyGeneration.createKeyWithPurpose(512, "hecate-report");
    const encrypt = async (value: unknown) =>
      (await this.encryptService.encryptString(JSON.stringify(value), key)).encryptedString;

    const saved = await this.apiService.send(
      "POST",
      `/reports/organizations/${organizationId}`,
      {
        contentEncryptionKey: (await this.encryptService.wrapSymmetricKey(key, orgKey))
          .encryptedString,
        reportData: await encrypt(report),
        summaryData: await encrypt(totals(report.applications)),
        applicationData: await encrypt({ critical }),
        metrics: metrics(report, critical),
      },
      true,
      true,
    );
    return { id: new OrganizationReportResponse(saved).id, report, critical };
  }

  async setCritical(
    organizationId: OrganizationId,
    stored: StoredReport,
    critical: string[],
  ): Promise<StoredReport> {
    const response = new OrganizationReportResponse(
      await this.apiService.send(
        "GET",
        `/reports/organizations/${organizationId}/${stored.id}`,
        null,
        true,
        true,
      ),
    );
    const key = await this.unwrapKey(organizationId, response.contentEncryptionKey!);
    await this.apiService.send(
      "PATCH",
      `/reports/organizations/${organizationId}/data/application/${stored.id}`,
      {
        applicationData: (
          await this.encryptService.encryptString(JSON.stringify({ critical }), key)
        ).encryptedString,
      },
      true,
      true,
    );
    return { ...stored, critical };
  }

  /** Asks the members who can edit these items to change the password. */
  async requestPasswordChange(organizationId: OrganizationId, cipherIds: string[]): Promise<void> {
    await this.apiService.send(
      "POST",
      `/tasks/${organizationId}/bulk-create`,
      {
        tasks: [...new Set(cipherIds)].map((cipherId) => ({
          type: SecurityTaskType.UpdateAtRiskCredential,
          cipherId,
        })),
      },
      true,
      true,
    );
  }

  private async getMembers(organizationId: OrganizationId): Promise<MemberCiphers[]> {
    const response: unknown[] = await this.apiService.send(
      "GET",
      `/reports/member-cipher-details/${organizationId}`,
      null,
      true,
      true,
    );
    return response.map((data) => {
      const member = new MemberCiphersResponse(data);
      return {
        userGuid: member.userGuid,
        name: member.userName,
        email: member.email,
        cipherIds: member.cipherIds,
      };
    });
  }

  private getOrgKey(organizationId: OrganizationId) {
    return getOrgKey(this.accountService, this.keyService, organizationId);
  }

  private async unwrapKey(organizationId: OrganizationId, wrapped: string) {
    return this.encryptService.unwrapSymmetricKey(
      new EncString(wrapped),
      await this.getOrgKey(organizationId),
    );
  }

  private decrypt(value: string, key: Parameters<EncryptService["decryptString"]>[1]) {
    return this.encryptService.decryptString(new EncString(value), key);
  }
}

class MemberCiphersResponse extends BaseResponse {
  userGuid: string = this.getResponseProperty("UserGuid");
  userName: string = this.getResponseProperty("UserName") ?? "";
  email: string = this.getResponseProperty("Email");
  cipherIds: string[] = this.getResponseProperty("CipherIds") ?? [];
}

function metrics(report: Report, critical: string[]) {
  const all: Totals = totals(report.applications);
  const important = totals(report.applications.filter((a) => critical.includes(a.name)));
  return {
    totalApplicationCount: all.applications,
    totalAtRiskApplicationCount: all.atRiskApplications,
    totalCriticalApplicationCount: important.applications,
    totalCriticalAtRiskApplicationCount: important.atRiskApplications,
    totalMemberCount: all.members,
    totalAtRiskMemberCount: all.atRiskMembers,
    totalCriticalMemberCount: important.members,
    totalCriticalAtRiskMemberCount: important.atRiskMembers,
    totalPasswordCount: all.passwords,
    totalAtRiskPasswordCount: all.atRiskPasswords,
    totalCriticalPasswordCount: important.passwords,
    totalCriticalAtRiskPasswordCount: important.atRiskPasswords,
  };
}
