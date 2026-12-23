import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from "@angular/forms";

import { PolicyType } from "@bitwarden/common/admin-console/enums";
import { SavePolicyRequest } from "@bitwarden/common/admin-console/models/request/save-policy.request";
import {
  MaximumSessionTimeoutPolicyData,
  SessionTimeoutAction,
  SessionTimeoutType,
} from "@bitwarden/common/key-management/session-timeout";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrgKey } from "@bitwarden/common/types/key";
import {
  CalloutModule,
  FormControlModule,
  FormFieldModule,
  SelectModule,
  SwitchComponent,
} from "@bitwarden/components";
import { I18nPipe } from "@bitwarden/ui-common";

import {
  BasePolicyEditComponent,
  BasePolicyEditDefinition,
  PolicyCategory,
} from "../../admin-console/organizations/policies";

const DEFAULT_MINUTES = 8 * 60;
const MAX_HOURS = 9999;

@Component({
  selector: "hecate-session-timeout-policy",
  templateUrl: "session-timeout.component.html",
  imports: [
    ReactiveFormsModule,
    CalloutModule,
    FormControlModule,
    FormFieldModule,
    SelectModule,
    SwitchComponent,
    I18nPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SessionTimeoutPolicyComponent extends BasePolicyEditComponent {
  private readonly i18nService = inject(I18nService);

  protected readonly types: { label: string; value: NonNullable<SessionTimeoutType> }[] = [
    { label: this.i18nService.t("immediately"), value: "immediately" },
    { label: this.i18nService.t("custom"), value: "custom" },
    { label: this.i18nService.t("onSystemLock"), value: "onSystemLock" },
    { label: this.i18nService.t("hecateOnAppRestart"), value: "onAppRestart" },
    { label: this.i18nService.t("never"), value: "never" },
  ];
  protected readonly actions: { label: string; value: SessionTimeoutAction }[] = [
    { label: this.i18nService.t("userPreference"), value: null },
    { label: this.i18nService.t("lock"), value: "lock" },
    { label: this.i18nService.t("logOut"), value: "logOut" },
  ];

  private readonly fb = inject(FormBuilder);

  override readonly data = this.fb.group(
    {
      type: this.fb.nonNullable.control<NonNullable<SessionTimeoutType>>("custom"),
      hours: this.fb.nonNullable.control(Math.floor(DEFAULT_MINUTES / 60), [
        Validators.required,
        Validators.min(0),
        Validators.max(MAX_HOURS),
      ]),
      minutes: this.fb.nonNullable.control(DEFAULT_MINUTES % 60, [
        Validators.required,
        Validators.min(0),
        Validators.max(59),
      ]),
      action: this.fb.control<SessionTimeoutAction>(null),
    },
    {
      validators: (group): ValidationErrors | null => {
        const { type, hours, minutes } = group.getRawValue();
        return type === "custom" && !hours && !minutes ? { noTime: true } : null;
      },
    },
  );

  protected override loadData() {
    const stored = this.policyResponse()?.data as MaximumSessionTimeoutPolicyData | undefined;
    if (stored == null) {
      return;
    }
    // Policies saved by older versions only have minutes.
    const minutes = stored.minutes > 0 ? stored.minutes : DEFAULT_MINUTES;
    this.data.setValue({
      type: stored.type ?? "custom",
      hours: Math.floor(minutes / 60),
      minutes: minutes % 60,
      action: stored.action ?? null,
    });
  }

  protected override buildRequestData(): MaximumSessionTimeoutPolicyData {
    const { type, hours, minutes, action } = this.data.getRawValue();
    return { type, minutes: hours * 60 + minutes, action };
  }

  override async buildRequest(orgKey?: OrgKey): Promise<SavePolicyRequest> {
    if (this.enabled.value && this.data.invalid) {
      throw new Error(this.i18nService.t("sessionTimeoutPolicyInvalidTime"));
    }
    return super.buildRequest(orgKey);
  }
}

export class SessionTimeoutPolicy extends BasePolicyEditDefinition {
  name = "sessionTimeoutPolicyTitle";
  description = "sessionTimeoutPolicyDescription";
  type = PolicyType.MaximumVaultTimeout;
  category = PolicyCategory.Authentication;
  priority = 50;
  component = SessionTimeoutPolicyComponent;
  prerequisiteKey = "requireSsoPolicyReqV2";
}
