import { BaseResponse } from "@bitwarden/common/models/response/base.response";

export class TwoPersonRuleResponse extends BaseResponse {
  enabled: boolean = this.getResponseProperty("Enabled") ?? false;
  /** Whether it applies. It needs at least two owners. */
  active: boolean = this.getResponseProperty("Active") ?? false;
  owners: number = this.getResponseProperty("Owners") ?? 0;
}

/** A step that waits for a second owner. */
export class ApprovalResponse extends BaseResponse {
  id: string = this.getResponseProperty("Id");
  action: string = this.getResponseProperty("Action") ?? "";
  /** Written by the server in the language of the person. */
  description: string = this.getResponseProperty("Description") ?? "";
  subject: string | null = this.getResponseProperty("Subject") ?? null;
  requestedByName: string | null = this.getResponseProperty("RequestedByName") ?? null;
  requestedByEmail: string = this.getResponseProperty("RequestedByEmail") ?? "";
  mine: boolean = this.getResponseProperty("Mine") ?? false;
  approved: boolean = this.getResponseProperty("Approved") ?? false;
  canApprove: boolean = this.getResponseProperty("CanApprove") ?? false;
  creationDate: string = this.getResponseProperty("CreationDate");
  expirationDate: string = this.getResponseProperty("ExpirationDate");
}

/** Reads a list that comes either bare or wrapped in `data`. */
export function readList(response: unknown): unknown[] {
  if (Array.isArray(response)) {
    return response;
  }
  const { data, Data } = (response ?? {}) as { data?: unknown[]; Data?: unknown[] };
  return data ?? Data ?? [];
}

/** Open requests first, then the newest. */
export function sortApprovals(approvals: ApprovalResponse[]): ApprovalResponse[] {
  return [...approvals].sort(
    (a, b) =>
      Number(a.approved) - Number(b.approved) || b.creationDate.localeCompare(a.creationDate),
  );
}
