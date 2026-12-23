import { BaseResponse } from "@bitwarden/common/models/response/base.response";

export class AccessRule extends BaseResponse {
  readonly id: string = this.getResponseProperty("Id");
  readonly name: string = this.getResponseProperty("Name");
  readonly description: string = this.getResponseProperty("Description") ?? "";
  readonly enabled: boolean = this.getResponseProperty("Enabled") ?? false;
  readonly defaultDurationMinutes: number =
    this.getResponseProperty("DefaultDurationMinutes") ?? 60;
  readonly maxDurationMinutes: number | null =
    this.getResponseProperty("MaxDurationMinutes") ?? null;
  readonly allowExtension: boolean = this.getResponseProperty("AllowExtension") ?? false;
  readonly requireApproval: boolean = this.getResponseProperty("RequireApproval") ?? false;
  readonly allowedNetworks: string[] = this.getResponseProperty("AllowedNetworks") ?? [];
  readonly singleActive: boolean = this.getResponseProperty("SingleActive") ?? false;
  readonly collectionIds: string[] = this.getResponseProperty("CollectionIds") ?? [];
}

export type AccessRuleRequest = Omit<
  AccessRule,
  "id" | "getResponseProperty" | "response" | "getResponsePropertyFromResponse"
>;

export class Connector extends BaseResponse {
  readonly id: string = this.getResponseProperty("Id");
  /** Encrypted in the server's answer, readable after the service decrypted it. */
  name: string = this.getResponseProperty("Name");
  /** 0 never connected, 1 connected, 2 disconnected. */
  readonly status: 0 | 1 | 2 = this.getResponseProperty("Status") ?? 0;
}

export const TargetMode = Object.freeze({ Automatic: 0, Manual: 1 } as const);
export const TargetKind = Object.freeze({ Entra: 0, ActiveDirectory: 1, Script: 2 } as const);

export interface PasswordRules {
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  special: boolean;
}

export class TargetSystem extends BaseResponse {
  readonly id: string = this.getResponseProperty("Id");
  readonly name: string = this.getResponseProperty("Name");
  readonly mode: number = this.getResponseProperty("Mode");
  readonly kind: number | null = this.getResponseProperty("Kind") ?? null;
  readonly connectorIds: string[] = this.getResponseProperty("ConnectorIds") ?? [];
  /** 0 change the password, 1 disable the account, 2 delete the account. */
  readonly action: number = this.getResponseProperty("Action") ?? 0;
  readonly passwordPolicy: PasswordRules = {
    length: 24,
    upper: true,
    lower: true,
    digits: true,
    special: true,
    ...this.getResponseProperty("PasswordPolicy"),
  };
}

export const ScheduleType = Object.freeze({ None: 0, Preset: 1, Interval: 2, Cron: 3 } as const);

export interface Schedule {
  type: number;
  value: string | number | null;
}

export const CredentialState = Object.freeze({
  Ok: 0,
  Due: 1,
  Running: 2,
  Paused: 3,
  Failed: 4,
} as const);

export class ManagedCredential extends BaseResponse {
  readonly id: string = this.getResponseProperty("Id");
  readonly cipherId: string = this.getResponseProperty("CipherId");
  readonly targetSystemId: string = this.getResponseProperty("TargetSystemId");
  readonly account: string = this.getResponseProperty("Account") ?? "";
  readonly terminateSessions: boolean = this.getResponseProperty("TerminateSessions") ?? false;
  readonly rotateAfterAccess: boolean = this.getResponseProperty("RotateAfterAccess") ?? false;
  readonly schedule: Schedule = this.getResponseProperty("Schedule") ?? { type: 0, value: null };
  readonly state: number = this.getResponseProperty("State") ?? 0;
  readonly lastRotationDate: string | null = this.getResponseProperty("LastRotationDate") ?? null;
  readonly nextRotationDate: string | null = this.getResponseProperty("NextRotationDate") ?? null;
}

export class RotationRecord extends BaseResponse {
  /** 0 schedule, 1 by hand, 2 access ended. */
  readonly trigger: number = this.getResponseProperty("Trigger");
  /** 0 waiting, 1 running, 2 done, 3 failed. */
  readonly status: number = this.getResponseProperty("Status");
  readonly date: string = this.getResponseProperty("Date");
  readonly error: string = this.getResponseProperty("Error") ?? "";
}

const PRESETS = ["hourly", "6h", "daily", "weekly", "monthly"];

/**
 * One text field covers every schedule: a preset, a number of hours or a Quartz cron expression.
 * Returns `null` when the text is none of them.
 */
export function parseSchedule(choice: string, custom: string): Schedule | null {
  if (choice === "none") {
    return { type: ScheduleType.None, value: null };
  }
  if (PRESETS.includes(choice)) {
    return { type: ScheduleType.Preset, value: choice };
  }
  const text = custom.trim();
  if (choice === "interval") {
    const hours = Number(text);
    return Number.isInteger(hours) && hours >= 1
      ? { type: ScheduleType.Interval, value: hours * 60 }
      : null;
  }
  return text.split(/\s+/).length === 6 ? { type: ScheduleType.Cron, value: text } : null;
}

/** The reverse of `parseSchedule`. */
export function describeSchedule({ type, value }: Schedule): { choice: string; custom: string } {
  switch (type) {
    case ScheduleType.Preset:
      return { choice: String(value), custom: "" };
    case ScheduleType.Interval:
      return { choice: "interval", custom: String(Number(value) / 60) };
    case ScheduleType.Cron:
      return { choice: "cron", custom: String(value) };
    default:
      return { choice: "none", custom: "" };
  }
}

/** Checks one network in CIDR notation. A plain address counts as a single host. */
export function isNetwork(text: string): boolean {
  const [address, prefix, ...rest] = text.split("/");
  if (rest.length > 0) {
    return false;
  }
  const v4 =
    /^\d{1,3}(\.\d{1,3}){3}$/.test(address) && address.split(".").every((n) => Number(n) <= 255);
  const v6 = !v4 && address.includes(":") && URL.canParse(`http://[${address}]/`);
  return (
    (v4 || v6) &&
    (prefix == null || (/^\d{1,3}$/.test(prefix) && Number(prefix) <= (v4 ? 32 : 128)))
  );
}

export function parseNetworks(text: string): string[] {
  return text
    .split(/[\s,;]+/)
    .filter((line) => line !== "")
    .map((line) => (line.includes("/") ? line : `${line}/${line.includes(":") ? 128 : 32}`));
}
