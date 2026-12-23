import { FormBuilder, Validators } from "@angular/forms";

import { BaseResponse } from "@bitwarden/common/models/response/base.response";

export const TargetKind = Object.freeze({
  Sftp: "sftp",
  S3: "s3",
  Folder: "folder",
} as const);
export type TargetKind = (typeof TargetKind)[keyof typeof TargetKind];

export class RestoreResultResponse extends BaseResponse {
  file: string = this.getResponseProperty("File") ?? "";
  entries: number = this.getResponseProperty("Entries") ?? 0;
  overwritten: number = this.getResponseProperty("Overwritten") ?? 0;
  files: number = this.getResponseProperty("Files") ?? 0;
  folders: number = this.getResponseProperty("Folders") ?? 0;
  groups: number = this.getResponseProperty("Groups") ?? 0;
  skipped: number = this.getResponseProperty("Skipped") ?? 0;
}

export class BackupResponse extends BaseResponse {
  enabled: boolean = this.getResponseProperty("Enabled") ?? false;
  everyHours: number = this.getResponseProperty("EveryHours") ?? 24;
  keep: number = this.getResponseProperty("Keep") ?? 30;
  target: string = this.getResponseProperty("Target") ?? "";
  folderAvailable: boolean = this.getResponseProperty("FolderAvailable") ?? false;
  hostKey: string = this.getResponseProperty("HostKey") ?? "";
  accessKey: string = this.getResponseProperty("AccessKey") ?? "";
  hasSecret: boolean = this.getResponseProperty("HasSecret") ?? false;

  hasKey: boolean = this.getResponseProperty("HasKey") ?? false;
  sshPublicKey: string = this.getResponseProperty("SshPublicKey") ?? "";
  running: "backup" | "restore" | null = this.getResponseProperty("Running") ?? null;
  lastBackupDate: string | null = this.getResponseProperty("LastBackupDate") ?? null;
  nextDate: string | null = this.getResponseProperty("NextDate") ?? null;
  error: string | null = this.getResponseProperty("Error") ?? null;
  restored: RestoreResultResponse | null = null;

  constructor(response: unknown) {
    super(response);
    const restored = this.getResponseProperty("Restored");
    this.restored = restored == null ? null : new RestoreResultResponse(restored);
  }
}

export class BackupFileResponse extends BaseResponse {
  name: string = this.getResponseProperty("Name");
  size: number = this.getResponseProperty("Size") ?? 0;
  creationDate: string = this.getResponseProperty("CreationDate");
}

export type BackupForm = ReturnType<typeof buildBackupForm>;

export function buildBackupForm(fb: FormBuilder) {
  return fb.nonNullable.group({
    enabled: [true],
    everyHours: [24, [Validators.required, wholeNumber, Validators.min(1), Validators.max(8760)]],
    keep: [30, [Validators.required, wholeNumber, Validators.min(1), Validators.max(1000)]],
    kind: [TargetKind.Sftp as TargetKind],
    address: [""],
    hostKey: [""],
    accessKey: [""],
    secretKey: [""],
  });
}

function wholeNumber(control: { value: unknown }) {
  return control.value == null || control.value === "" || Number.isInteger(control.value)
    ? null
    : { pattern: true };
}

export type BackupFormValue = ReturnType<BackupForm["getRawValue"]>;

export function readSettings(backup: BackupResponse): BackupFormValue {
  const kind = kindOf(backup.target) ?? TargetKind.Sftp;
  return {
    // Before the first target there is nothing that could be switched on, so propose it.
    enabled: backup.target === "" || backup.enabled,
    everyHours: backup.everyHours,
    keep: backup.keep,
    kind,
    address: kind === TargetKind.Folder ? "" : backup.target,
    hostKey: backup.hostKey,
    accessKey: backup.accessKey,
    secretKey: "", // Never prefilled: the server does not return it.
  };
}

export function kindOf(target: string): TargetKind | undefined {
  if (target === TargetKind.Folder) {
    return TargetKind.Folder;
  }
  return [TargetKind.Sftp, TargetKind.S3].find((kind) => target.startsWith(`${kind}://`));
}

/** Whether the address has everything that this kind of target needs. */
export function isTargetAddress(kind: TargetKind, address: string): boolean {
  switch (kind) {
    case TargetKind.Folder:
      return true;
    case TargetKind.Sftp:
      return /^sftp:\/\/[^\s/@:]+@[^\s/@]+\/\S/.test(address.trim());
    case TargetKind.S3:
      return /^s3:\/\/[^\s/@]+\/[^\s/]+/.test(address.trim());
  }
}

/** The body for the server. `secretKey` is left out when the stored one stays. */
export function writeSettings(value: BackupFormValue) {
  const { enabled, everyHours, keep, kind } = value;
  return {
    enabled,
    everyHours,
    keep,
    target: kind === TargetKind.Folder ? TargetKind.Folder : value.address.trim(),
    hostKey: kind === TargetKind.Sftp ? value.hostKey.trim() || null : null,
    accessKey: kind === TargetKind.S3 ? value.accessKey.trim() : null,
    ...(kind !== TargetKind.Folder && value.secretKey !== "" ? { secretKey: value.secretKey } : {}),
  };
}

/** Whether the server keeps the stored secret when these settings are saved without a new one. */
export function keepsSecret(backup: BackupResponse, value: BackupFormValue): boolean {
  const next = writeSettings(value);
  return (
    backup.hasSecret &&
    next.target === backup.target &&
    (next.hostKey ?? "") === backup.hostKey &&
    (next.accessKey ?? "") === backup.accessKey
  );
}

/** The translation key of the first mistake in the target, if there is one. */
export function targetMistake(backup: BackupResponse, value: BackupFormValue): string | undefined {
  if (!isTargetAddress(value.kind, value.address)) {
    return value.kind === TargetKind.S3 ? "hecateBackupS3Invalid" : "hecateBackupSftpInvalid";
  }
  if (
    value.kind === TargetKind.S3 &&
    (value.accessKey.trim() === "" || (value.secretKey === "" && !keepsSecret(backup, value)))
  ) {
    return "hecateBackupS3KeyMissing";
  }
  return undefined;
}

export function formatSize(bytes: number, locale: string): string {
  const units = ["byte", "kilobyte", "megabyte", "gigabyte", "terabyte"];
  const step = Math.min(
    bytes < 1 ? 0 : Math.floor(Math.log(bytes) / Math.log(1000)),
    units.length - 1,
  );
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: units[step],
    maximumFractionDigits: 1,
  }).format(bytes / 1000 ** step);
}
