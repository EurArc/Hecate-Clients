import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { mock } from "jest-mock-extended";
import { BehaviorSubject, EMPTY } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationApiServiceAbstraction } from "@bitwarden/common/admin-console/abstractions/organization/organization-api.service.abstraction";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { PolicyService } from "@bitwarden/common/admin-console/abstractions/policy/policy.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { PlanInterval, PlanType, ProductTierType } from "@bitwarden/common/billing/enums";
import { ConfigService } from "@bitwarden/common/platform/abstractions/config/config.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { LogService } from "@bitwarden/common/platform/abstractions/log.service";
import { MessagingService } from "@bitwarden/common/platform/abstractions/messaging.service";
import { SyncService } from "@bitwarden/common/vault/abstractions/sync/sync.service.abstraction";
import { DIALOG_DATA, DialogRef, ToastService } from "@bitwarden/components";
import { KeyService } from "@bitwarden/key-management";
// eslint-disable-next-line no-restricted-imports
import { LegacyCompatKeyService } from "@bitwarden/legacy-crypto";
import { SubscriberBillingClient } from "@bitwarden/web-vault/app/billing/clients";
import { OrganizationWarningsService } from "@bitwarden/web-vault/app/billing/organizations/warnings/services";

import { BillingNotificationService } from "../services/billing-notification.service";
import { InvoicePreviewService } from "../services/invoice-preview.service";

import { ChangePlanDialogComponent } from "./change-plan-dialog.component";

describe("ChangePlanDialogComponent (self-serve block)", () => {
  let fixture: ComponentFixture<ChangePlanDialogComponent>;
  let component: ChangePlanDialogComponent;
  let subscriberBillingClient: jest.Mocked<SubscriberBillingClient>;
  let organizationApiService: jest.Mocked<OrganizationApiServiceAbstraction>;

  const planCard = {
    productTier: ProductTierType.Teams,
    nameLocalizationKey: "planNameTeams",
    isAnnual: true,
    PasswordManager: { basePrice: 0, seatPrice: 4, hasAdditionalSeatsOption: true },
    SecretsManager: null,
  };

  beforeEach(() => {
    subscriberBillingClient = mock<SubscriberBillingClient>();
    organizationApiService = mock<OrganizationApiServiceAbstraction>();
    const i18nService = mock<I18nService>();
    i18nService.t.mockImplementation((key: string) => key);
    const configService = mock<ConfigService>();
    configService.getFeatureFlag$.mockReturnValue(new BehaviorSubject(false));

    // ngOnInit loads data from many services; these tests set the loaded state directly.
    jest.spyOn(ChangePlanDialogComponent.prototype, "ngOnInit").mockResolvedValue();
    jest
      .spyOn(ChangePlanDialogComponent.prototype, "selectableProducts", "get")
      .mockReturnValue([planCard] as any);

    TestBed.configureTestingModule({
      providers: [
        { provide: DIALOG_DATA, useValue: {} },
        { provide: DialogRef, useValue: mock<DialogRef>() },
        { provide: ToastService, useValue: mock<ToastService>() },
        { provide: ApiService, useValue: mock<ApiService>() },
        { provide: I18nService, useValue: i18nService },
        { provide: KeyService, useValue: mock<KeyService>() },
        { provide: LegacyCompatKeyService, useValue: mock<LegacyCompatKeyService>() },
        { provide: Router, useValue: { url: "/", events: EMPTY } },
        { provide: SyncService, useValue: mock<SyncService>() },
        { provide: PolicyService, useValue: mock<PolicyService>() },
        { provide: OrganizationService, useValue: mock<OrganizationService>() },
        { provide: MessagingService, useValue: mock<MessagingService>() },
        { provide: OrganizationApiServiceAbstraction, useValue: organizationApiService },
        { provide: AccountService, useValue: mock<AccountService>() },
        { provide: LogService, useValue: mock<LogService>() },
        { provide: BillingNotificationService, useValue: mock<BillingNotificationService>() },
        { provide: SubscriberBillingClient, useValue: subscriberBillingClient },
        { provide: OrganizationWarningsService, useValue: mock<OrganizationWarningsService>() },
        { provide: InvoicePreviewService, useValue: mock<InvoicePreviewService>() },
        { provide: ConfigService, useValue: configService },
      ],
    });

    fixture = TestBed.createComponent(ChangePlanDialogComponent);
    component = fixture.componentInstance;
    component.organization = {} as any;
    component.passwordManagerPlans = [planCard as any];
    component.currentPlan = { productTier: ProductTierType.Free } as any;
    component.selectedPlan = planCard as any;
    component.loading = false;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const render = (subscriptionChangesBlocked: boolean) => {
    component.sub = { subscriptionChangesBlocked } as any;
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  const blockedCallout = (element: HTMLElement) =>
    element.querySelector('[data-testid="subscription-changes-blocked-callout"]');

  const submitButton = (element: HTMLElement) =>
    element.querySelector("button[type='submit']") as HTMLButtonElement;

  it("shows the scheduled-update warning when subscriptionChangesBlocked", () => {
    const element = render(true);

    expect(blockedCallout(element)?.textContent).toContain("subscriptionChangesBlocked");
  });

  it("keeps the plan options visible when subscriptionChangesBlocked", () => {
    const element = render(true);

    expect(element.querySelector("bit-card")).not.toBeNull();
  });

  it("marks every plan card disabled when subscriptionChangesBlocked", () => {
    const element = render(true);

    const cards = Array.from(element.querySelectorAll("bit-card"));
    expect(cards.map((card) => card.getAttribute("aria-disabled"))).toEqual(
      cards.map(() => "true"),
    );
  });

  it("disables the billing interval toggle when subscriptionChangesBlocked", () => {
    const element = render(true);

    expect((element.querySelector("fieldset") as HTMLFieldSetElement).disabled).toBe(true);
  });

  it("shows the submit button disabled when subscriptionChangesBlocked", () => {
    const element = render(true);

    expect(submitButton(element).getAttribute("aria-disabled")).toBe("true");
  });

  it.each([
    [true, true],
    [false, false],
  ])(
    "reports submit disabled=%s once the preview has loaded when subscriptionChangesBlocked=%s",
    (expected, subscriptionChangesBlocked) => {
      component.sub = { subscriptionChangesBlocked } as any;
      (component as any).planChangeCart = { hasValue: () => true };

      expect((component as any).isSubmitDisabled).toBe(expected);
    },
  );

  // The payment section only renders for a paid tier.
  const selectPaidTier = () =>
    component.formGroup.controls.productTier.setValue(ProductTierType.Teams);

  it("hides the change payment method link when subscriptionChangesBlocked", () => {
    selectPaidTier();
    component.paymentMethod = { type: "card", brand: "visa", last4: "4242" } as any;

    const element = render(true);

    expect(element.textContent).not.toContain("changePaymentMethod");
  });

  it("does not show the payment form when subscriptionChangesBlocked", () => {
    selectPaidTier();
    component.paymentMethod = null;

    const element = render(true);

    expect(element.querySelector("app-enter-payment-method")).toBeNull();
  });

  it("does not select a plan when subscriptionChangesBlocked", async () => {
    component.sub = { subscriptionChangesBlocked: true } as any;
    component.selectedPlan = component.currentPlan;

    await (component as any).selectPlan(planCard);

    expect(component.selectedPlan).toBe(component.currentPlan);
  });

  it("does not request a cost preview when subscriptionChangesBlocked", async () => {
    component.sub = { subscriptionChangesBlocked: true } as any;
    component.billingAddress = { country: "US", postalCode: "12345" } as any;

    (component as any).refreshCostSummary();

    expect((component as any).planChangeRequest()).toBeUndefined();
  });

  it("ignores billing interval changes when subscriptionChangesBlocked", async () => {
    component.sub = { subscriptionChangesBlocked: true } as any;
    component.selectedInterval = PlanInterval.Annually;

    await component.updateInterval(PlanInterval.Monthly);

    expect(component.selectedInterval).toBe(PlanInterval.Annually);
  });

  it("keeps the cancel button when subscriptionChangesBlocked", () => {
    const element = render(true);

    expect(element.textContent).toContain("cancel");
  });

  it("does not call updateBillingAddress or upgrade when subscriptionChangesBlocked", async () => {
    component.sub = { subscriptionChangesBlocked: true } as any;
    component.organizationId = "organization-id";
    component.organization = { hasPublicAndPrivateKeys: true } as any;
    component.paymentMethod = { type: "card" } as any;

    await component.submit();

    expect(subscriberBillingClient.updateBillingAddress).not.toHaveBeenCalled();
    expect(organizationApiService.upgrade).not.toHaveBeenCalled();
  });

  describe("renders as today when not blocked", () => {
    it("does not show the blocked callout", () => {
      const element = render(false);

      expect(blockedCallout(element)).toBeNull();
    });

    it("leaves the plan cards selectable", () => {
      const element = render(false);

      expect(element.querySelector("bit-card")?.getAttribute("aria-disabled")).toBe("false");
    });

    it("leaves the billing interval toggle enabled", () => {
      const element = render(false);

      expect((element.querySelector("fieldset") as HTMLFieldSetElement).disabled).toBe(false);
    });

    it("shows the change payment method link", () => {
      selectPaidTier();
      component.paymentMethod = { type: "card", brand: "visa", last4: "4242" } as any;

      const element = render(false);

      expect(element.textContent).toContain("changePaymentMethod");
    });

    it("shows the payment form when no payment method is saved", () => {
      selectPaidTier();
      component.paymentMethod = null;

      const element = render(false);

      expect(element.querySelector("app-enter-payment-method")).not.toBeNull();
    });

    it("requests a cost preview for the selected plan", () => {
      component.sub = { subscriptionChangesBlocked: false } as any;
      component.billingAddress = { country: "US", postalCode: "12345" } as any;
      component.selectedPlan = { type: PlanType.TeamsAnnually } as any;

      (component as any).refreshCostSummary();

      expect((component as any).planChangeRequest()).toEqual(
        expect.objectContaining({ tier: "teams", cadence: "annually" }),
      );
    });
  });

  it.each([
    ["not blocked", { subscriptionChangesBlocked: false }],
    ["no subscription is loaded", undefined],
  ])("continues past the block guard in submit when %s", async (_, sub) => {
    component.sub = sub as any;
    // An invalid form makes submit stop at its validity check, which runs after the guard and
    // touches the form.
    component.formGroup.setErrors({ invalid: true });

    await component.submit();

    expect(component.formGroup.touched).toBe(true);
    expect(organizationApiService.upgrade).not.toHaveBeenCalled();
  });
});
