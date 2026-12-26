import { NgModule } from "@angular/core";

import {
  AccordionComponent,
  BannerModule,
  FileUploadComponent,
  SpinnerComponent,
} from "@bitwarden/components";
import { CartSummaryComponent, DiscountBadgeComponent } from "@bitwarden/pricing";
import {
  EnterBillingAddressComponent,
  EnterPaymentMethodComponent,
} from "@bitwarden/web-vault/app/billing/payment/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { AdjustStorageDialogComponent } from "./adjust-storage-dialog/adjust-storage-dialog.component";
import { BillingHistoryComponent } from "./billing-history.component";
import { OffboardingSurveyComponent } from "./offboarding-survey.component";
import { PlanCardComponent } from "./plan-card/plan-card.component";
import { TrialPaymentDialogComponent } from "./trial-payment-dialog/trial-payment-dialog.component";

@NgModule({
  imports: [
    AccordionComponent,
    BannerModule,
    CartSummaryComponent,
    DiscountBadgeComponent,
    EnterBillingAddressComponent,
    EnterPaymentMethodComponent,
    FileUploadComponent,
    HeaderModule,
    SharedModule,
    SpinnerComponent,
  ],
  declarations: [
    BillingHistoryComponent,
    OffboardingSurveyComponent,
    AdjustStorageDialogComponent,
    TrialPaymentDialogComponent,
    PlanCardComponent,
  ],
  exports: [
    SharedModule,
    BillingHistoryComponent,
    OffboardingSurveyComponent,
    DiscountBadgeComponent,
  ],
})
export class BillingSharedModule {}
