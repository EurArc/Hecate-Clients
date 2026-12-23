import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom, switchMap } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { UserVerificationService } from "@bitwarden/common/auth/abstractions/user-verification/user-verification.service.abstraction";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { getById } from "@bitwarden/common/platform/misc";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { confirmIdentity } from "../shared/confirm-identity";
import { injectOrganizationId } from "../shared/route-organization";

import { ApprovalResponse, TwoPersonRuleResponse } from "./approvals";
import { TwoPersonRuleService } from "./two-person-rule.service";

/** Requests that wait for a second owner, and the switch for the two-person rule. */
@Component({
  selector: "hecate-two-person-rule",
  templateUrl: "two-person-rule.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TwoPersonRuleComponent implements OnInit {
  private readonly service = inject(TwoPersonRuleService);
  private readonly organizationService = inject(OrganizationService);
  private readonly accountService = inject(AccountService);
  private readonly userVerificationService = inject(UserVerificationService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  /** Translation key of the reason why there is nothing to show. */
  protected readonly failed = signal<string | undefined>(undefined);
  protected readonly isOwner = signal(false);
  protected readonly rule = signal<TwoPersonRuleResponse | undefined>(undefined);
  protected readonly approvals = signal<ApprovalResponse[]>([]);

  async ngOnInit() {
    const organization = await firstValueFrom(
      this.accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => this.organizationService.organizations$(userId)),
        getById(this.organizationId()),
      ),
    );
    this.isOwner.set(organization?.isOwner ?? false);
    await this.load();
  }

  protected readonly load = async () => {
    try {
      const [rule, approvals] = await Promise.all([
        this.service.getRule(this.organizationId()),
        this.service.getApprovals(this.organizationId()),
      ]);
      this.rule.set(rule);
      this.approvals.set(approvals);
      this.failed.set(undefined);
    } catch (error) {
      const missing = error instanceof ErrorResponse && error.statusCode === 404;
      this.failed.set(missing ? "hecateServerTooOld" : "hecateLoadFailed");
    } finally {
      this.loading.set(false);
    }
  };

  protected readonly toggle = async () => {
    const enable = !this.rule()!.enabled;
    const title = enable ? "hecateTwoPersonTurnOn" : "hecateTwoPersonTurnOff";
    await this.run(title, !enable, enable ? "hecateTwoPersonOn" : "hecateTwoPersonOff", (proof) =>
      this.service.setRule(this.organizationId(), enable, proof),
    );
  };

  protected readonly approve = (approval: ApprovalResponse) =>
    this.run("approve", false, "hecateApprovalGiven", (proof) =>
      this.service.approve(this.organizationId(), approval.id, proof),
    );

  protected readonly remove = async (approval: ApprovalResponse) => {
    try {
      await this.service.remove(this.organizationId(), approval.id);
      this.success(approval.mine ? "hecateApprovalWithdrawn" : "hecateApprovalRejected");
    } finally {
      await this.load();
    }
  };

  private async run(
    title: string,
    danger: boolean,
    done: string,
    action: (proof: Parameters<TwoPersonRuleService["approve"]>[2]) => Promise<void>,
  ) {
    const proof = await confirmIdentity(this.dialogService, this.userVerificationService, {
      title,
      danger,
    });
    if (proof == null) {
      return;
    }
    try {
      await action(proof);
      this.success(done);
    } finally {
      // Also after an error: the step may have become a request to a second owner.
      await this.load();
    }
  }

  private success(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
  }
}
