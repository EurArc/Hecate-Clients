import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from "@angular/forms";
import { of } from "rxjs";

import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { SavePolicyRequest } from "@bitwarden/common/admin-console/models/request/save-policy.request";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrgKey } from "@bitwarden/common/types/key";
import { FormControlModule, FormFieldModule, SwitchComponent } from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import {
  BasePolicyEditComponent,
  BasePolicyEditDefinition,
  PolicyCategory,
} from "../../admin-console/organizations/policies";
import { isWebUrl } from "../sso/sso-form";

/** The browser extension reads the hosts as one comma-separated text and only accepts https. */
export function splitHosts(value: string | null | undefined): string[] {
  return (value ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter((host) => host !== "");
}

@Component({
  selector: "hecate-automatic-app-login-policy",
  template: `
    <bit-form-control>
      <bit-switch [formControl]="enabled"></bit-switch>
      <bit-label>{{ "enablePolicy" | i18n }}</bit-label>
    </bit-form-control>
    <div [formGroup]="data">
      <bit-form-field>
        <bit-label>{{ "automaticAppLoginIdpHostLabel" | i18n }}</bit-label>
        <textarea bitInput rows="3" formControlName="idpHost"></textarea>
        <bit-hint>{{ "automaticAppLoginIdpHostDesc" | i18n }}</bit-hint>
      </bit-form-field>
    </div>
  `,
  imports: [ReactiveFormsModule, FormControlModule, FormFieldModule, SwitchComponent, I18nPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AutomaticAppLoginPolicyComponent extends BasePolicyEditComponent {
  private readonly i18nService = inject(I18nService);

  override readonly data = inject(FormBuilder).nonNullable.group({
    idpHost: [
      "",
      [
        Validators.required,
        (control: { value: string }): ValidationErrors | null =>
          splitHosts(control.value).every((host) => isWebUrl(host, true))
            ? null
            : { url: { message: this.i18nService.t("hecateInvalidHttpsUrls") } },
      ],
    ],
  });

  protected override buildRequestData() {
    return { idpHost: splitHosts(this.data.getRawValue().idpHost).join(", ") };
  }

  override async buildRequest(orgKey?: OrgKey): Promise<SavePolicyRequest> {
    if (this.enabled.value && this.data.invalid) {
      this.data.markAllAsTouched();
      throw new Error(this.i18nService.t("hecateInvalidHttpsUrls"));
    }
    return super.buildRequest(orgKey);
  }
}

export class AutomaticAppLoginPolicy extends BasePolicyEditDefinition {
  name = "automaticAppLoginWithSSO";
  description = "automaticAppLoginWithSSODescV2";
  type = PolicyType.AutomaticAppLogIn;
  category = PolicyCategory.VaultManagement;
  priority = 40;
  component = AutomaticAppLoginPolicyComponent;

  override display$(organization: Organization) {
    return of(organization.useSso);
  }
}
