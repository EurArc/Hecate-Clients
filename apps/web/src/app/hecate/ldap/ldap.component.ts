import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder } from "@angular/forms";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { MemberDecryptionType } from "@bitwarden/common/auth/enums/sso";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { SyncService } from "@bitwarden/common/vault/abstractions/sync/sync.service.abstraction";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganization, injectOrganizationId } from "../shared/route-organization";

import { buildLdapForm, fillLdapForm, LdapResponse, readLdapForm } from "./ldap";

@Component({
  selector: "hecate-ldap",
  templateUrl: "ldap.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LdapComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly syncService = inject(SyncService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();
  private readonly organization = injectOrganization();

  protected readonly Decryption = MemberDecryptionType;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  /** Whether the directory is on for the server. The form can differ until it is saved. */
  private readonly active = signal(false);

  protected readonly form = buildLdapForm(inject(FormBuilder), {
    ldapUrl: this.i18nService.t("hecateLdapInvalidUrl"),
    httpsUrl: this.i18nService.t("hecateInvalidHttpsUrls"),
    filter: this.i18nService.t("hecateLdapInvalidFilter"),
  });

  async ngOnInit() {
    try {
      this.show(await this.apiService.send("GET", this.path(), null, true, true));
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid || !(await this.confirmReplacing())) {
      return;
    }
    const request = readLdapForm(this.form);
    this.show(await this.apiService.send("POST", this.path(), request, true, true));
    // The menu depends on the new settings, for example "Device approvals".
    await this.syncService.fullSync(true);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("hecateLdapSaved"),
    });
  };

  /** Saving a directory removes the settings of an identity service. */
  private async confirmReplacing(): Promise<boolean> {
    if (this.active() || !this.organization()?.ssoEnabled) {
      return true;
    }
    return await this.dialogService.openSimpleDialog({
      title: { key: "hecateLdapReplaceSso" },
      content: { key: "hecateLdapReplaceSsoDesc" },
      acceptButtonText: { key: "save" },
      type: "warning",
    });
  }

  private path() {
    return `/organizations/${this.organizationId()}/ldap`;
  }

  private show(data: unknown) {
    const response = new LdapResponse(data);
    this.active.set(response.enabled);
    fillLdapForm(this.form, response);
    this.form.markAsPristine();
  }
}
