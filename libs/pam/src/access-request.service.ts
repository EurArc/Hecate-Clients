import { inject, Injectable } from "@angular/core";
import { filter, map, merge, Observable, Subject } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { NotificationType } from "@bitwarden/common/enums";
import { ServerNotificationsService } from "@bitwarden/common/platform/server-notifications";

import { AccessRequest, NewAccessRequest } from "./access";

/** Requests for access to protected items: for the person who asks and for those who decide. */
@Injectable({ providedIn: "root" })
export class AccessRequestService {
  private readonly api = inject(ApiService);
  private readonly changedHere = new Subject<void>();

  /** Emits after every change made here, and when the server announces one. */
  readonly changed$: Observable<void> = merge(
    this.changedHere,
    inject(ServerNotificationsService).notifications$.pipe(
      filter(
        ([notification]) =>
          notification.type === NotificationType.RefreshApproverInbox ||
          notification.type === NotificationType.RefreshAccessRequest,
      ),
      map((): void => undefined),
    ),
  );

  mine(): Promise<AccessRequest[]> {
    return this.list("/access-requests/mine");
  }

  approvals(): Promise<AccessRequest[]> {
    return this.list("/access-requests/approvals");
  }

  history(organizationId: string): Promise<AccessRequest[]> {
    return this.list(`/access-requests/history?organizationId=${organizationId}`);
  }

  create(request: NewAccessRequest): Promise<AccessRequest> {
    return this.post("/access-requests", request);
  }

  start(id: string) {
    return this.post(`/access-requests/${id}/start`);
  }

  end(id: string) {
    return this.post(`/access-requests/${id}/end`);
  }

  cancel(id: string) {
    return this.post(`/access-requests/${id}/cancel`);
  }

  extend(id: string, durationMinutes: number, reason: string) {
    return this.post(`/access-requests/${id}/extend`, { durationMinutes, reason });
  }

  approve(id: string, comment: string) {
    return this.post(`/access-requests/${id}/approve`, { comment });
  }

  deny(id: string, comment: string) {
    return this.post(`/access-requests/${id}/deny`, { comment });
  }

  revoke(id: string, comment: string) {
    return this.post(`/access-requests/${id}/revoke`, { comment });
  }

  private async list(url: string): Promise<AccessRequest[]> {
    const response = await this.api.send("GET", url, null, true, true);
    return ((response?.data ?? []) as unknown[]).map((row) => new AccessRequest(row));
  }

  private async post(url: string, body: object = {}): Promise<AccessRequest> {
    const response = await this.api.send("POST", url, body, true, true);
    this.changedHere.next();
    return new AccessRequest(response ?? {});
  }
}
