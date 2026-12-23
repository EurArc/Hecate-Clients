import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

import { DIALOG_DATA, DialogRef, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

/** Shows a new connector's token. It cannot be shown again. */
@Component({
  selector: "hecate-connector-token-dialog",
  template: `
    <bit-dialog [title]="'pamAccessConnectorTokenTitle' | i18n">
      <div bitDialogContent>
        <bit-callout type="warning">
          {{ "pamAccessConnectorTokenShownOnceWarning" | i18n }}
        </bit-callout>
        <bit-form-field disableMargin>
          <bit-label>{{ "pamAccessConnectorTokenTitle" | i18n }}</bit-label>
          <input bitInput readonly class="tw-font-mono" [value]="token" />
          <button
            type="button"
            bitSuffix
            bitIconButton="bwi-clone"
            [appCopyClick]="token"
            [label]="'pamAccessConnectorTokenCopy' | i18n"
          ></button>
          <bit-hint>{{ "pamAccessConnectorTokenConfigurationHint" | i18n }}</bit-hint>
        </bit-form-field>
      </div>
      <ng-container bitDialogFooter>
        <button type="button" bitButton buttonType="primary" (click)="dialogRef.close()">
          {{ "close" | i18n }}
        </button>
      </ng-container>
    </bit-dialog>
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectorTokenDialogComponent {
  protected readonly token = inject<string>(DIALOG_DATA);
  protected readonly dialogRef = inject(DialogRef);

  /** Escape and clicks outside do not close it, only the button does. */
  static open(dialogService: DialogService, token: string) {
    return dialogService.open(ConnectorTokenDialogComponent, { data: token, disableClose: true });
  }
}
