import { ChangeDetectionStrategy, Component, inject } from "@angular/core";

import { DIALOG_DATA, DialogService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { MemberAccess, permissionKey } from "./member-access";

@Component({
  selector: "hecate-member-access-dialog",
  template: `
    <bit-dialog dialogSize="large" [title]="member.name" [subtitle]="member.email">
      <div bitDialogContent>
        <bit-table>
          <ng-container header>
            <tr>
              <th bitCell>{{ "collection" | i18n }}</th>
              <th bitCell>{{ "hecateGroup" | i18n }}</th>
              <th bitCell>{{ "permission" | i18n }}</th>
              <th bitCell>{{ "hecateAccessEnd" | i18n }}</th>
              <th bitCell>{{ "items" | i18n }}</th>
            </tr>
          </ng-container>
          <ng-template body>
            @for (access of member.access; track $index) {
              <tr bitRow>
                <td bitCell>
                  {{ access.collectionName ?? ("memberAccessReportNoCollection" | i18n) }}
                </td>
                <td bitCell>{{ access.groupName ?? ("memberAccessReportNoGroup" | i18n) }}</td>
                <td bitCell>
                  @if (access.collectionId) {
                    {{ permissionKey(access) | i18n }}
                  }
                </td>
                <td bitCell>{{ access.expirationDate | date: "short" }}</td>
                <td bitCell>{{ access.cipherIds.length }}</td>
              </tr>
            }
          </ng-template>
        </bit-table>
      </div>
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
export class MemberAccessDialogComponent {
  protected readonly member = inject<MemberAccess>(DIALOG_DATA);
  protected readonly permissionKey = permissionKey;

  static open(dialogService: DialogService, member: MemberAccess) {
    return dialogService.open(MemberAccessDialogComponent, { data: member });
  }
}
