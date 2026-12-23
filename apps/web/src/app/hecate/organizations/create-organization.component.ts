import { ChangeDetectionStrategy, Component, inject, OnInit } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";
import { Router } from "@angular/router";
import { firstValueFrom } from "rxjs";

import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { NewOrganizationService } from "./new-organization.service";

@Component({
  selector: "hecate-create-organization",
  template: `
    <app-header></app-header>
    <bit-container>
      <form [formGroup]="form" [bitSubmit]="submit" class="tw-max-w-xl">
        <p>{{ "hecateNewOrganizationIntro" | i18n }}</p>
        <bit-form-field>
          <bit-label>{{ "organizationName" | i18n }}</bit-label>
          <input bitInput autocomplete="organization" formControlName="name" />
          <bit-hint>{{ "hecateOrganizationNameHint" | i18n }}</bit-hint>
        </bit-form-field>
        <bit-form-field>
          <bit-label>{{ "hecateContactEmail" | i18n }}</bit-label>
          <input bitInput type="email" autocomplete="email" formControlName="email" />
          <bit-hint>{{ "hecateContactEmailHint" | i18n }}</bit-hint>
        </bit-form-field>
        <button type="submit" bitButton bitFormButton buttonType="primary">
          {{ "hecateCreateOrganization" | i18n }}
        </button>
      </form>
    </bit-container>
  `,
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateOrganizationComponent implements OnInit {
  private readonly service = inject(NewOrganizationService);
  private readonly accountService = inject(AccountService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly router = inject(Router);

  protected readonly form = inject(FormBuilder).nonNullable.group({
    name: ["", [Validators.required, Validators.maxLength(50)]],
    email: ["", [Validators.required, Validators.email, Validators.maxLength(256)]],
  });

  async ngOnInit() {
    const account = await firstValueFrom(this.accountService.activeAccount$);
    this.form.controls.email.setValue(account?.email ?? "");
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { name, email } = this.form.getRawValue();
    const account = await firstValueFrom(this.accountService.activeAccount$);
    const id = await this.service.create(account!.id, name.trim(), email.trim());
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("organizationCreated"),
    });
    await this.router.navigate(["/organizations", id]);
  };
}
