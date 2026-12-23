import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";
import { ActivatedRoute, Router } from "@angular/router";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { HecateProviderService } from "./provider.service";

/** Reached from the invitation the server's administration sends. */
@Component({
  selector: "hecate-setup-provider",
  template: `
    @if (providerId && token) {
      <form [formGroup]="form" [bitSubmit]="submit">
        <p>{{ "hecateSetupProviderIntro" | i18n }}</p>
        <bit-form-field>
          <bit-label>{{ "providerName" | i18n }}</bit-label>
          <input bitInput autocomplete="organization" formControlName="name" />
        </bit-form-field>
        <bit-form-field>
          <bit-label>{{ "hecateContactEmail" | i18n }}</bit-label>
          <input bitInput type="email" autocomplete="email" formControlName="billingEmail" />
        </bit-form-field>
        <button type="submit" bitButton bitFormButton buttonType="primary" block>
          {{ "hecateSetupProvider" | i18n }}
        </button>
      </form>
    } @else {
      <bit-callout type="danger">{{ "hecateInvalidLink" | i18n }}</bit-callout>
    }
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SetupProviderComponent {
  private readonly service = inject(HecateProviderService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly router = inject(Router);
  private readonly params = inject(ActivatedRoute).snapshot.queryParams;

  protected readonly providerId: string | undefined = this.params.providerId;
  protected readonly token: string | undefined = this.params.token;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ["", [Validators.required, Validators.maxLength(50)]],
    billingEmail: [this.params.email ?? "", [Validators.required, Validators.email]],
  });

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    await this.service.setUp(this.providerId!, this.token!, this.form.getRawValue());
    this.toastService.showToast({ variant: "success", message: this.i18nService.t("hecateSaved") });
    await this.router.navigate(["/providers", this.providerId]);
  };
}
