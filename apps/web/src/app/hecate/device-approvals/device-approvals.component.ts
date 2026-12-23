import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";

import { AuthRequestServiceAbstraction } from "@bitwarden/auth/common";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { Utils } from "@bitwarden/common/platform/misc/utils";
import { DialogService, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { DeviceApprovalService, PendingDeviceResponse } from "./device-approval.service";

type PendingDevice = { request: PendingDeviceResponse; email: string; fingerprint: string };

@Component({
  selector: "hecate-device-approvals",
  templateUrl: "device-approvals.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeviceApprovalsComponent implements OnInit {
  private readonly approvalService = inject(DeviceApprovalService);
  private readonly authRequestService = inject(AuthRequestServiceAbstraction);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);
  protected readonly count = signal(0);
  protected readonly dataSource = new TableDataSource<PendingDevice>();

  async ngOnInit() {
    await this.load();
  }

  protected readonly approve = async (devices: PendingDevice[]) => {
    const single = devices.length === 1 ? devices[0] : undefined;
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: single ? "approveRequest" : "approveAllRequests" },
      content: single
        ? {
            key: "hecateApproveDeviceConfirm",
            placeholders: [single.email, single.fingerprint],
          }
        : { key: "hecateApproveAllConfirm", placeholders: [devices.length] },
      acceptButtonText: { key: single ? "approveRequest" : "approveAllRequests" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    await this.run(async () => {
      const { approved, notEnrolled } = await this.approvalService.approve(
        this.organizationId(),
        devices.map((d) => d.request),
      );
      if (approved.length > 0) {
        this.toastService.showToast({
          variant: "success",
          message: this.i18nService.t("hecateDevicesApproved", approved.length),
        });
      }
      if (notEnrolled.length > 0) {
        this.toastService.showToast({
          variant: "error",
          message: this.i18nService.t(
            "hecateNotEnrolled",
            notEnrolled.map((r) => r.email).join(", "),
          ),
        });
      }
    });
  };

  protected readonly deny = async (devices: PendingDevice[]) => {
    await this.run(async () => {
      await this.approvalService.deny(
        this.organizationId(),
        devices.map((d) => d.request),
      );
      this.toastService.showToast({
        variant: "success",
        message: this.i18nService.t("hecateDevicesDenied", devices.length),
      });
    });
  };

  private async run(action: () => Promise<void>) {
    this.busy.set(true);
    try {
      await action();
    } finally {
      this.busy.set(false);
      await this.load();
    }
  }

  private async load() {
    try {
      this.failed.set(false);
      const requests = await this.approvalService.getPending(this.organizationId());
      this.dataSource.data = await Promise.all(
        requests.map(async (request) => ({
          request,
          email: request.email,
          fingerprint: await this.authRequestService.getFingerprintPhrase(
            request.email,
            Utils.fromB64ToArray(request.publicKey),
          ),
        })),
      );
      this.count.set(requests.length);
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
