import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

import { DIALOG_DATA, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { isAtRisk, ReportApplication } from "./analysis";

@Component({
  selector: "hecate-application-dialog",
  template: `
    <bit-dialog dialogSize="large" [title]="app.name">
      <div bitDialogContent>
        <h3 bitTypography="h4">{{ "atRiskPasswords" | i18n }} ({{ atRiskItems.length }})</h3>
        <ul class="tw-mb-6 tw-list-none tw-p-0">
          @for (item of atRiskItems; track item.id) {
            <li class="tw-flex tw-flex-wrap tw-items-center tw-gap-2 tw-py-2">
              <span class="tw-flex-1">
                {{ item.name }}
                <span class="tw-block tw-text-sm tw-text-muted">{{ item.username }}</span>
              </span>
              @if (item.weak) {
                <span bitBadge variant="warning">{{ "hecateWeak" | i18n }}</span>
              }
              @if (item.uses > 1) {
                <span bitBadge variant="warning">{{ "hecateUsedTimes" | i18n: item.uses }}</span>
              }
              @if (item.exposed) {
                <span bitBadge variant="danger">{{ "hecateLeaked" | i18n }}</span>
              }
            </li>
          } @empty {
            <li class="tw-text-muted">{{ "hecateNothingAtRisk" | i18n }}</li>
          }
        </ul>
        <h3 bitTypography="h4">{{ "atRiskMembers" | i18n }} ({{ app.atRiskMembers.length }})</h3>
        <ul class="tw-list-none tw-p-0">
          @for (member of app.atRiskMembers; track member.id) {
            <li class="tw-py-1">
              {{ member.name }}
              @if (member.name !== member.email) {
                <span class="tw-text-muted">{{ member.email }}</span>
              }
            </li>
          }
        </ul>
      </div>
      <ng-container bitDialogFooter>
        @if (atRiskItems.length > 0) {
          <button type="button" bitButton buttonType="primary" bitDialogClose="requestChange">
            {{ "requestPasswordChange" | i18n }}
          </button>
        }
        <button type="button" bitButton buttonType="secondary" bitDialogClose>
          {{ "close" | i18n }}
        </button>
      </ng-container>
    </bit-dialog>
  `,
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApplicationDialogComponent {
  protected readonly app = inject<ReportApplication>(DIALOG_DATA);
  protected readonly atRiskItems = this.app.items.filter(isAtRisk);

  static open(dialogService: DialogService, application: ReportApplication) {
    return dialogService.open<string>(ApplicationDialogComponent, { data: application });
  }
}
