import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";

import { FileDownloadService } from "@bitwarden/common/platform/abstractions/file-download/file-download.service";
import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

export interface BackupKeyDialogData {
  key: string;
  organizationName: string;
}

/** Shows a new backup key. It cannot be shown again, and without it no backup can be read. */
@Component({
  selector: "hecate-backup-key-dialog",
  template: `
    <bit-dialog [title]="'hecateBackupKey' | i18n">
      <div bitDialogContent>
        <bit-callout type="warning">{{ "hecateBackupKeyOnce" | i18n }}</bit-callout>
        <bit-form-field>
          <bit-label>{{ "hecateBackupKey" | i18n }}</bit-label>
          <textarea bitInput readonly rows="3" class="tw-break-all tw-font-mono">{{
            data.key
          }}</textarea>
          <button
            type="button"
            bitSuffix
            bitIconButton="bwi-clone"
            [appCopyClick]="data.key"
            [label]="'copyValue' | i18n"
          ></button>
        </bit-form-field>
        <button type="button" bitButton buttonType="secondary" class="tw-mb-6" (click)="download()">
          {{ "hecateBackupKeyDownload" | i18n }}
        </button>
        <bit-form-control disableMargin>
          <input
            type="checkbox"
            bitCheckbox
            [checked]="stored()"
            (change)="stored.set(!stored())"
          />
          <bit-label>{{ "hecateBackupKeyStored" | i18n }}</bit-label>
        </bit-form-control>
      </div>
      <ng-container bitDialogFooter>
        <button
          type="button"
          bitButton
          buttonType="primary"
          [disabled]="!stored()"
          (click)="dialogRef.close()"
        >
          {{ "close" | i18n }}
        </button>
      </ng-container>
    </bit-dialog>
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BackupKeyDialogComponent {
  protected readonly data = inject<BackupKeyDialogData>(DIALOG_DATA);
  protected readonly dialogRef = inject(DialogRef);
  private readonly fileDownloadService = inject(FileDownloadService);
  protected readonly stored = signal(false);

  protected download() {
    const date = new Date().toISOString().slice(0, 10);
    this.fileDownloadService.download({
      fileName: `hecate-backup-key-${date}.txt`,
      blobData: `# ${this.data.organizationName}, ${date}\n${this.data.key}\n`,
      blobOptions: { type: "text/plain" },
    });
  }

  /** Escape and clicks outside do not close it, only the button does. */
  static open(dialogService: DialogService, data: BackupKeyDialogData) {
    return dialogService.open(BackupKeyDialogComponent, { data, disableClose: true });
  }
}
