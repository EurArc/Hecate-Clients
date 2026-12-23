import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { OrgDomainApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization-domain/org-domain-api.service.abstraction";
import { OrganizationDomainResponse } from "@bitwarden/common/admin-console/abstractions/organization-domain/responses/organization-domain.response";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { ClaimDomainDialogComponent } from "./claim-domain-dialog.component";

@Component({
  selector: "hecate-claimed-domains",
  templateUrl: "claimed-domains.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClaimedDomainsComponent implements OnInit {
  private readonly domainApi = inject(OrgDomainApiServiceAbstraction);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<OrganizationDomainResponse>();

  async ngOnInit() {
    await this.load();
  }

  protected readonly add = async () => {
    await this.openDialog();
  };

  protected async openDialog(domain?: OrganizationDomainResponse) {
    const dialog = ClaimDomainDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      domain,
      existingDomains: this.dataSource.data.map((d) => d.domainName),
    });
    await firstValueFrom(dialog.closed);
    await this.load();
  }

  protected async verify(domain: OrganizationDomainResponse) {
    const updated = await this.domainApi.verify(this.organizationId(), domain.id);
    const claimed = updated.verifiedDate != null;
    this.toastService.showToast({
      variant: claimed ? "success" : "error",
      message: claimed
        ? this.i18nService.t("domainClaimed")
        : this.i18nService.t("domainNotClaimed", domain.domainName),
    });
    await this.load();
  }

  protected async remove(domain: OrganizationDomainResponse) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "removeDomain" },
      content: { key: "removeDomainWarning" },
      acceptButtonText: { key: "removeDomain" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    await this.domainApi.delete(this.organizationId(), domain.id);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("domainRemoved"),
    });
    await this.load();
  }

  private async load() {
    try {
      this.failed.set(false);
      const domains = await this.domainApi.getAllByOrgId(this.organizationId());
      this.dataSource.data = domains.sort((a, b) => a.domainName.localeCompare(b.domainName));
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
