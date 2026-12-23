import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { OrgDomainApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization-domain/org-domain-api.service.abstraction";
import { OrganizationDomainResponse } from "@bitwarden/common/admin-console/abstractions/organization-domain/responses/organization-domain.response";
import { OrganizationDomainRequest } from "@bitwarden/common/admin-console/services/organization-domain/requests/organization-domain.request";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { domainNameValidator, newDomainValidator, normalizeDomain } from "./domain-name.validator";

export interface ClaimDomainDialogData {
  organizationId: OrganizationId;
  /** Set to show an existing domain instead of adding one. */
  domain?: OrganizationDomainResponse;
  existingDomains: string[];
}

/**
 * Two steps in one dialog: adding the domain returns the TXT record, then the same dialog shows it
 * and lets the admin check the DNS entry.
 */
@Component({
  selector: "hecate-claim-domain-dialog",
  templateUrl: "claim-domain-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClaimDomainDialogComponent {
  private readonly data = inject<ClaimDomainDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef);
  private readonly domainApi = inject(OrgDomainApiServiceAbstraction);
  private readonly i18nService = inject(I18nService);
  private readonly toastService = inject(ToastService);

  protected readonly domain = signal(this.data.domain);
  protected readonly notFound = signal(false);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    domainName: [
      this.data.domain?.domainName ?? "",
      [
        Validators.required,
        domainNameValidator(this.i18nService.t("hecateInvalidDomain")),
        ...(this.data.domain == null
          ? [
              newDomainValidator(
                this.data.existingDomains,
                this.i18nService.t("hecateDomainAlreadyAdded"),
              ),
            ]
          : []),
      ],
    ],
  });

  protected readonly submit = async () => {
    const domain = this.domain();
    if (domain == null) {
      await this.addDomain();
    } else if (domain.verifiedDate == null) {
      await this.verify(domain);
    } else {
      await this.dialogRef.close();
    }
  };

  private async addDomain() {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const name = normalizeDomain(this.form.getRawValue().domainName);
    this.domain.set(
      await this.domainApi.post(this.data.organizationId, new OrganizationDomainRequest(name)),
    );
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("domainSaved"),
    });
  }

  private async verify(domain: OrganizationDomainResponse) {
    const updated = await this.domainApi.verify(this.data.organizationId, domain.id);
    this.domain.set(updated);
    this.notFound.set(updated.verifiedDate == null);
    if (updated.verifiedDate != null) {
      this.toastService.showToast({
        variant: "success",
        message: this.i18nService.t("domainClaimed"),
      });
      await this.dialogRef.close();
    }
  }

  static open(dialogService: DialogService, data: ClaimDomainDialogData) {
    return dialogService.open(ClaimDomainDialogComponent, { data });
  }
}
