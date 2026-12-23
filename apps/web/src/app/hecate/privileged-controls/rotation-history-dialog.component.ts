import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";

import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { RotationRecord } from "./models";
import { PrivilegedControlsService } from "./privileged-controls.service";

interface RotationHistoryDialogData {
  organizationId: OrganizationId;
  credentialId: string;
  name: string;
}

@Component({
  selector: "hecate-rotation-history-dialog",
  template: `
    <bit-dialog
      dialogSize="large"
      [title]="'pamAccessConnectorTabRotationHistory' | i18n"
      [subtitle]="data.name"
      [loading]="loading()"
    >
      <ul bitDialogContent class="tw-m-0 tw-list-none tw-p-0">
        @for (record of records(); track $index) {
          <li class="tw-py-2">
            <span class="tw-flex tw-items-center tw-gap-2">
              <span class="tw-flex-1">{{ record.date | date: "medium" }}</span>
              <span class="tw-text-muted">{{ triggers[record.trigger] | i18n }}</span>
              <span bitBadge [variant]="record.status === 3 ? 'danger' : 'secondary'">{{
                statuses[record.status] | i18n
              }}</span>
            </span>
            @if (record.error) {
              <span class="tw-block tw-break-words tw-text-sm tw-text-muted">{{
                record.error
              }}</span>
            }
          </li>
        } @empty {
          <li class="tw-text-muted">{{ "pamRotationConfigHistoryEmpty" | i18n }}</li>
        }
      </ul>
      <ng-container bitDialogFooter>
        <button type="button" bitButton buttonType="secondary" bitDialogClose>
          {{ "close" | i18n }}
        </button>
      </ng-container>
    </bit-dialog>
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RotationHistoryDialogComponent implements OnInit {
  protected readonly data = inject<RotationHistoryDialogData>(DIALOG_DATA);
  private readonly service = inject(PrivilegedControlsService);

  protected readonly loading = signal(true);
  protected readonly records = signal<RotationRecord[]>([]);
  protected readonly triggers = [
    "pamRotationSourceScheduled",
    "pamRotationSourceOnDemand",
    "pamRotationSourceAccessEnd",
  ];
  protected readonly statuses = [
    "pamRotationJobStatusPending",
    "pamRotationNextInProgress",
    "pamRotationJobStatusSucceeded",
    "pamRotationJobStatusFailed",
  ];

  async ngOnInit() {
    this.records.set(
      await this.service.getHistory(this.data.organizationId, this.data.credentialId),
    );
    this.loading.set(false);
  }

  static open(dialogService: DialogService, data: RotationHistoryDialogData) {
    return dialogService.open(RotationHistoryDialogComponent, { data });
  }
}
