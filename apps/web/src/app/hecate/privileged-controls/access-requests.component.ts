import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { firstValueFrom, map, startWith, switchMap } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { uuidAsString } from "@bitwarden/common/platform/abstractions/sdk/sdk.service";
import { CipherService } from "@bitwarden/common/vault/abstractions/cipher.service";
import { CipherViewLike } from "@bitwarden/common/vault/utils/cipher-view-like-utils";
import { BadgeVariant, DialogService } from "@bitwarden/components";
import {
  AccessFormDialogComponent,
  AccessRequest,
  AccessRequestService,
  durationText,
  RequestStatus,
} from "@bitwarden/pam";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

const STATUS: Record<RequestStatus, { text: string; variant: BadgeVariant }> = {
  [RequestStatus.Pending]: { text: "hecateWaiting", variant: "warning" },
  [RequestStatus.Approved]: { text: "pamStatusApproved", variant: "success" },
  [RequestStatus.Running]: { text: "pamStatusInUse", variant: "primary" },
  [RequestStatus.Ended]: { text: "pamStatusSessionEnded", variant: "secondary" },
  [RequestStatus.Denied]: { text: "pamStatusDenied", variant: "danger" },
  [RequestStatus.Canceled]: { text: "pamStatusCanceled", variant: "secondary" },
  [RequestStatus.Expired]: { text: "pamStatusExpired", variant: "secondary" },
  [RequestStatus.Revoked]: { text: "pamStatusRevoked", variant: "danger" },
};

type Tab = "approvals" | "mine" | "history";

/** Own requests, requests to decide on, and what happened in the last 90 days. */
@Component({
  selector: "hecate-access-requests",
  templateUrl: "access-requests.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessRequestsComponent {
  private readonly service = inject(AccessRequestService);
  private readonly dialogService = inject(DialogService);
  private readonly organizationService = inject(OrganizationService);
  private readonly cipherService = inject(CipherService);
  private readonly userId$ = inject(AccountService).activeAccount$.pipe(getUserId);

  protected readonly Status = RequestStatus;
  protected readonly status = STATUS;
  protected readonly durationText = durationText;
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly tab = signal<Tab>("mine");
  private readonly lists = signal<Record<Tab, AccessRequest[]>>({
    approvals: [],
    mine: [],
    history: [],
  });
  protected readonly requests = computed(() => this.lists()[this.tab()]);
  protected readonly tabs = computed(() => [
    { id: "mine" as Tab, text: "pamTabMyRequests", count: 0 },
    { id: "approvals" as Tab, text: "pamTabApprovals", count: this.lists().approvals.length },
    { id: "history" as Tab, text: "pamTabHistory", count: 0 },
  ]);

  private readonly names = toSignal(
    this.userId$.pipe(
      switchMap((userId) => this.cipherService.cipherListViewsIncludingRestricted$(userId)),
      map(
        (ciphers) =>
          new Map((ciphers as CipherViewLike[]).map((c) => [uuidAsString(c.id), c.name] as const)),
      ),
    ),
    { initialValue: new Map<string, string>() },
  );

  constructor() {
    this.service.changed$
      .pipe(
        startWith(undefined),
        switchMap(() => this.load()),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  protected itemName(request: AccessRequest) {
    return this.names().get(request.cipherId);
  }

  protected readonly start = (request: AccessRequest) => this.service.start(request.id);
  protected readonly end = (request: AccessRequest) => this.service.end(request.id);
  protected readonly cancel = (request: AccessRequest) => this.service.cancel(request.id);

  protected readonly approve = (request: AccessRequest) =>
    this.decide("pamDecideApproveTitle", "pamInboxApprove", false, (text) =>
      this.service.approve(request.id, text),
    );

  protected readonly deny = (request: AccessRequest) =>
    this.decide("pamDecideDenyTitle", "pamInboxDeny", true, (text) =>
      this.service.deny(request.id, text),
    );

  protected readonly revoke = (request: AccessRequest) =>
    this.decide("pamApprovalsRevokeAccess", "pamApprovalsRevokeAccess", false, (text) =>
      this.service.revoke(request.id, text),
    );

  private decide(
    title: string,
    confirm: string,
    textRequired: boolean,
    action: (text: string) => Promise<unknown>,
  ) {
    return firstValueFrom(
      AccessFormDialogComponent.open(this.dialogService, {
        title,
        confirm,
        textRequired,
        textLabel: textRequired ? "hecateReason" : "hecateReasonOptional",
        submit: ({ text }) => action(text),
      }).closed,
    );
  }

  private async load() {
    try {
      const organizations = await firstValueFrom(
        this.userId$.pipe(switchMap((id) => this.organizationService.organizations$(id))),
      );
      const [mine, approvals, ...histories] = await Promise.all([
        this.service.mine(),
        this.service.approvals(),
        // Members who may not decide anything get an error for the history: nothing to show then
        ...organizations
          .filter((o) => o.usePam)
          .map((o) => this.service.history(o.id).catch((): AccessRequest[] => [])),
      ]);
      const newestFirst = (a: AccessRequest, b: AccessRequest) =>
        b.requestedDate.localeCompare(a.requestedDate);
      this.lists.set({
        mine: mine.sort(newestFirst),
        approvals: approvals.sort(newestFirst),
        history: histories.flat().sort(newestFirst),
      });
      this.failed.set(false);
    } catch {
      this.failed.set(true);
    } finally {
      this.loading.set(false);
    }
  }
}
