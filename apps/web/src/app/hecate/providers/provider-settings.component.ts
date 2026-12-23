import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";
import { Router } from "@angular/router";

import { UserVerificationDialogComponent } from "@bitwarden/auth/angular";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { SyncService } from "@bitwarden/common/platform/sync";
import { ProviderApiServiceAbstraction } from "@bitwarden/common/provider/abstractions/provider-api.service.abstraction";
import { ProviderUpdateRequest } from "@bitwarden/common/provider/models/request/provider-update.request";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { injectProviderId } from "./provider.service";

@Component({
  selector: "hecate-provider-settings",
  template: `
    <app-header [title]="'settings' | i18n"></app-header>
    <bit-container>
      @if (loading()) {
        <bit-icon name="bwi-spinner" class="bwi-spin tw-text-muted" [title]="'loading' | i18n" />
      } @else if (failed()) {
        <bit-callout type="danger">{{ "hecateLoadFailed" | i18n }}</bit-callout>
      } @else {
        <form [formGroup]="form" [bitSubmit]="submit" class="tw-mb-10 tw-max-w-xl">
          <bit-form-field>
            <bit-label>{{ "providerName" | i18n }}</bit-label>
            <input bitInput formControlName="name" />
          </bit-form-field>
          <bit-form-field>
            <bit-label>{{ "hecateContactEmail" | i18n }}</bit-label>
            <input bitInput type="email" formControlName="billingEmail" />
          </bit-form-field>
          <button type="submit" bitButton bitFormButton buttonType="primary">
            {{ "save" | i18n }}
          </button>
        </form>
        <section class="tw-max-w-xl">
          <h2 bitTypography="h3">{{ "deleteProvider" | i18n }}</h2>
          <p>{{ "hecateDeleteProviderDesc" | i18n }}</p>
          <button type="button" bitButton buttonType="danger" [bitAction]="remove">
            {{ "deleteProvider" | i18n }}
          </button>
        </section>
      }
    </bit-container>
  `,
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProviderSettingsComponent implements OnInit {
  private readonly api = inject(ProviderApiServiceAbstraction);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly syncService = inject(SyncService);
  private readonly router = inject(Router);
  private readonly providerId = injectProviderId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ["", [Validators.required, Validators.maxLength(50)]],
    billingEmail: ["", [Validators.required, Validators.email]],
  });

  async ngOnInit() {
    try {
      const provider = await this.api.getProvider(this.providerId());
      this.form.setValue({ name: provider.name, billingEmail: provider.billingEmail ?? "" });
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    await this.api.putProvider(
      this.providerId(),
      new ProviderUpdateRequest({ ...this.form.getRawValue(), businessName: "" }),
    );
    await this.syncService.fullSync(true);
    this.toastService.showToast({ variant: "success", message: this.i18nService.t("hecateSaved") });
  };

  protected readonly remove = async () => {
    const result = await UserVerificationDialogComponent.open(this.dialogService, {
      title: "deleteProvider",
      calloutOptions: { text: "hecateDeleteProviderDesc", type: "warning" },
      confirmButtonOptions: { text: "deleteProvider", type: "danger" },
    });
    if (result.userAction === "cancel" || !result.verificationSuccess) {
      return;
    }
    await this.api.deleteProvider(this.providerId());
    await this.syncService.fullSync(true);
    await this.router.navigate(["/"]);
  };
}
