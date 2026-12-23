import { BaseResponse } from "@bitwarden/common/models/response/base.response";
import { CipherId, OrganizationId } from "@bitwarden/common/types/guid";

/** What the current member may do with a protected item right now. */
export const AccessState = Object.freeze({
  Locked: 0,
  Waiting: 1,
  Ready: 2,
  Running: 3,
  /** Someone else has access, or the network is not allowed. */
  Unavailable: 4,
} as const);
export type AccessState = (typeof AccessState)[keyof typeof AccessState];

/** `access` of an item: the rule that applies and the state for the current member. */
export class ItemAccess extends BaseResponse {
  readonly state: AccessState = this.getResponseProperty("State");
  readonly requestId: string | null = this.getResponseProperty("RequestId") ?? null;
  readonly startDate: string | null = this.getResponseProperty("StartDate") ?? null;
  readonly endDate: string | null = this.getResponseProperty("EndDate") ?? null;
  readonly defaultDurationMinutes: number =
    this.getResponseProperty("DefaultDurationMinutes") ?? 60;
  readonly maxDurationMinutes: number | null =
    this.getResponseProperty("MaxDurationMinutes") ?? null;
  readonly requireApproval: boolean = this.getResponseProperty("RequireApproval") ?? false;
  readonly allowExtension: boolean = this.getResponseProperty("AllowExtension") ?? false;
}

export const RequestStatus = Object.freeze({
  Pending: 0,
  Approved: 1,
  Running: 2,
  Ended: 3,
  Denied: 4,
  Canceled: 5,
  Expired: 6,
  Revoked: 7,
} as const);
export type RequestStatus = (typeof RequestStatus)[keyof typeof RequestStatus];

export class AccessRequest extends BaseResponse {
  readonly id: string = this.getResponseProperty("Id");
  readonly organizationId: OrganizationId = this.getResponseProperty("OrganizationId");
  readonly cipherId: CipherId = this.getResponseProperty("CipherId");
  readonly userName: string = this.getResponseProperty("UserName") ?? "";
  readonly userEmail: string = this.getResponseProperty("UserEmail") ?? "";
  readonly status: RequestStatus = this.getResponseProperty("Status");
  readonly reason: string = this.getResponseProperty("Reason") ?? "";
  readonly requestedDate: string = this.getResponseProperty("RequestedDate");
  readonly startDate: string | null = this.getResponseProperty("StartDate") ?? null;
  readonly durationMinutes: number = this.getResponseProperty("DurationMinutes");
  readonly endDate: string | null = this.getResponseProperty("EndDate") ?? null;
  readonly extended: boolean = this.getResponseProperty("Extended") ?? false;
  readonly comment: string = this.getResponseProperty("Comment") ?? "";
}

export interface NewAccessRequest {
  cipherId: string;
  durationMinutes: number;
  /** ISO date, or `null` for now. */
  startDate: string | null;
  reason: string;
}

/** Durations to choose from, up to the longest the rule allows. The limit itself is always offered. */
export function durationChoices(max: number | null, preferred?: number): number[] {
  const usual = [15, 30, 60, 120, 240, 480, 1440, 4320, 10080];
  const choices = new Set(usual.filter((minutes) => max == null || minutes <= max));
  for (const extra of [max, preferred]) {
    if (extra != null && (max == null || extra <= max)) {
      choices.add(extra);
    }
  }
  return [...choices].sort((a, b) => a - b);
}

/** Splits minutes into the largest unit that fits evenly, for the texts `hecateMinutes` and so on. */
export function durationText(minutes: number): { key: string; count: number } {
  if (minutes % 1440 === 0) {
    return { key: minutes === 1440 ? "hecateDay" : "hecateDays", count: minutes / 1440 };
  }
  if (minutes % 60 === 0) {
    return { key: minutes === 60 ? "hecateHour" : "hecateHours", count: minutes / 60 };
  }
  return { key: "hecateMinutes", count: minutes };
}
