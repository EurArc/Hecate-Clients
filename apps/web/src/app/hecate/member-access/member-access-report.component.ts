import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FormControl } from "@angular/forms";
import * as papa from "papaparse";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { FileDownloadService } from "@bitwarden/common/platform/abstractions/file-download/file-download.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import {
  BreadcrumbsModule,
  DialogService,
  SearchModule,
  TableDataSource,
} from "@bitwarden/components";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, EncString } from "@bitwarden/legacy-crypto";
import { LogService } from "@bitwarden/logging";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { getOrgKey, injectOrganizationId } from "../shared/route-organization";

import {
  MemberAccess,
  MemberAccessResponse,
  permissionKey,
  summarizeMemberAccess,
} from "./member-access";
import { MemberAccessDialogComponent } from "./member-access-dialog.component";

@Component({
  selector: "hecate-member-access-report",
  templateUrl: "member-access-report.component.html",
  imports: [SharedModule, HeaderModule, BreadcrumbsModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemberAccessReportComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly accountService = inject(AccountService);
  private readonly keyService = inject(KeyService);
  private readonly encryptService = inject(EncryptService);
  private readonly i18nService = inject(I18nService);
  private readonly dialogService = inject(DialogService);
  private readonly fileDownloadService = inject(FileDownloadService);
  private readonly logService = inject(LogService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<MemberAccess>();
  protected readonly search = new FormControl("", { nonNullable: true });

  constructor() {
    this.search.valueChanges.pipe(takeUntilDestroyed()).subscribe((text) => {
      const wanted = text.trim().toLowerCase();
      this.dataSource.filter = (member) =>
        member.name.toLowerCase().includes(wanted) || member.email.toLowerCase().includes(wanted);
    });
  }

  async ngOnInit() {
    try {
      const response = await this.apiService.send(
        "GET",
        `/reports/member-access/${this.organizationId()}`,
        null,
        true,
        true,
      );
      const rows = (response as unknown[]).map((row) => new MemberAccessResponse(row));
      await this.decryptCollectionNames(rows);
      this.dataSource.data = summarizeMemberAccess(rows);
    } catch (error) {
      this.logService.error("Member access report failed", error);
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }

  protected showDetails(member: MemberAccess) {
    MemberAccessDialogComponent.open(this.dialogService, member);
  }

  protected readonly export = async () => {
    const t = (key: string) => this.i18nService.t(key);
    const onOff = (value: boolean) => t(value ? "on" : "off");
    const rows = this.dataSource.data.flatMap((member) =>
      member.access.map((access) => ({
        [t("email")]: member.email,
        [t("name")]: member.name,
        [t("twoStepLogin")]: onOff(member.twoFactorEnabled),
        [t("accountRecovery")]: onOff(member.accountRecoveryEnabled),
        [t("hecateGroup")]: access.groupName ?? t("memberAccessReportNoGroup"),
        [t("collection")]: access.collectionName ?? t("memberAccessReportNoCollection"),
        [t("permission")]: access.collectionId ? t(permissionKey(access)) : "",
        [t("hecateAccessEnd")]: access.expirationDate ?? "",
        [t("items")]: access.cipherIds.length,
      })),
    );
    this.fileDownloadService.download({
      fileName: `hecate-member-access-${new Date().toISOString().slice(0, 10)}.csv`,
      // A member may choose their own name, so spreadsheet formulas in it are neutralized.
      blobData: papa.unparse(rows, { escapeFormulae: true }),
      blobOptions: { type: "text/csv" },
    });
  };

  private async decryptCollectionNames(rows: MemberAccessResponse[]) {
    const orgKey = await getOrgKey(this.accountService, this.keyService, this.organizationId());
    const names = new Map<string, string>();
    for (const row of rows) {
      if (row.collectionName == null) {
        continue;
      }
      if (!names.has(row.collectionName)) {
        names.set(row.collectionName, await this.decryptName(row.collectionName, orgKey));
      }
      row.collectionName = names.get(row.collectionName)!;
    }
  }

  private async decryptName(name: string, key: Awaited<ReturnType<typeof getOrgKey>>) {
    try {
      return await this.encryptService.decryptString(new EncString(name), key);
    } catch (error) {
      this.logService.error("Could not decrypt a collection name", error);
      return this.i18nService.t("errorCannotDecrypt");
    }
  }
}
