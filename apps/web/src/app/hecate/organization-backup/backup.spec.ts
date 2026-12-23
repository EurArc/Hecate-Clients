import { FormBuilder } from "@angular/forms";

import {
  BackupResponse,
  buildBackupForm,
  formatSize,
  isTargetAddress,
  keepsSecret,
  readSettings,
  TargetKind,
  targetMistake,
  writeSettings,
} from "./backup";

const s3 = {
  enabled: true,
  everyHours: 12,
  keep: 7,
  target: "s3://s3.example.com/bucket/folder?region=eu",
  accessKey: "AK",
  hasSecret: true,
  hasKey: true,
};

describe("backup settings", () => {
  it("survive the way to the form and back, without the secret", () => {
    const form = buildBackupForm(new FormBuilder());
    form.setValue(readSettings(new BackupResponse(s3)));

    expect(form.valid).toBe(true);
    expect(writeSettings(form.getRawValue())).toEqual({
      enabled: true,
      everyHours: 12,
      keep: 7,
      target: s3.target,
      hostKey: null,
      accessKey: "AK",
    });
  });

  it("send only the fields of the chosen kind", () => {
    const value = {
      ...readSettings(new BackupResponse(s3)),
      kind: TargetKind.Folder,
      hostKey: "ssh-ed25519 AAAA",
      secretKey: "s",
    };

    expect(writeSettings(value)).toEqual({
      enabled: true,
      everyHours: 12,
      keep: 7,
      target: "folder",
      hostKey: null,
      accessKey: null,
    });
  });

  it("propose regular backups as long as there is no target", () => {
    expect(readSettings(new BackupResponse({ enabled: false })).enabled).toBe(true);
    expect(readSettings(new BackupResponse({ ...s3, enabled: false })).enabled).toBe(false);
  });

  it.each([
    ["everyHours", 0],
    ["everyHours", 8761],
    ["everyHours", 1.5],
    ["keep", 0],
    ["keep", 1001],
  ] as const)("reject %s = %s", (field, value) => {
    const form = buildBackupForm(new FormBuilder());
    form.controls[field].setValue(value);
    expect(form.invalid).toBe(true);
  });

  it.each([
    [TargetKind.Sftp, "sftp://user@host/folder", true],
    [TargetKind.Sftp, "sftp://user@host:2222/folder", true],
    [TargetKind.Sftp, "sftp://host/folder", false],
    [TargetKind.Sftp, "sftp://user:password@host/folder", false],
    [TargetKind.Sftp, "sftp://user@host", false],
    [TargetKind.Sftp, "s3://host/bucket", false],
    [TargetKind.S3, "s3://host/bucket", true],
    [TargetKind.S3, "s3://host/", false],
    [TargetKind.S3, "https://host/bucket", false],
    [TargetKind.Folder, "", true],
  ])("%s address '%s': %s", (kind, address, valid) => {
    expect(isTargetAddress(kind, address)).toBe(valid);
  });
});

describe("stored secret", () => {
  const backup = new BackupResponse(s3);
  const value = readSettings(backup);

  it("stays while target and access key are the same", () => {
    expect(keepsSecret(backup, { ...value, everyHours: 1 })).toBe(true);
    expect(targetMistake(backup, value)).toBeUndefined();
  });

  it.each([{ address: "s3://other.example.com/bucket" }, { accessKey: "other" }])(
    "is needed again after %j",
    (change) => {
      expect(keepsSecret(backup, { ...value, ...change })).toBe(false);
      expect(targetMistake(backup, { ...value, ...change })).toBe("hecateBackupS3KeyMissing");
      expect(targetMistake(backup, { ...value, ...change, secretKey: "s" })).toBeUndefined();
    },
  );

  it("is optional for SFTP, where the server signs in with its own key", () => {
    const sftp = { ...value, kind: TargetKind.Sftp, address: "sftp://user@host/folder" };
    expect(targetMistake(backup, sftp)).toBeUndefined();
  });
});

describe("formatSize", () => {
  it.each([
    [0, "0 byte"],
    [999, "999 byte"],
    [1500, "1.5 kB"],
    [12_345_678, "12.3 MB"],
  ])("%s bytes", (bytes, text) => {
    expect(formatSize(bytes, "en")).toBe(text);
  });
});
