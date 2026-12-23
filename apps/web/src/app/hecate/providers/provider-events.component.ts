import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";

import { ApiService } from "@bitwarden/common/abstractions/api.service";

import { EventService } from "../../dirt/event-logs";
import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { injectProviderId } from "./provider.service";

const DAYS = 30;

@Component({
  selector: "hecate-provider-events",
  template: `
    <app-header [title]="'eventLogs' | i18n"></app-header>
    <bit-container>
      <p>{{ "hecateProviderEventsIntro" | i18n }}</p>
      @if (loading()) {
        <bit-icon name="bwi-spinner" class="bwi-spin tw-text-muted" [title]="'loading' | i18n" />
      } @else if (failed()) {
        <bit-callout type="danger">{{ "hecateLoadFailed" | i18n }}</bit-callout>
      } @else {
        <bit-table>
          <ng-container header>
            <tr>
              <th bitCell>{{ "timestamp" | i18n }}</th>
              <th bitCell>{{ "user" | i18n }}</th>
              <th bitCell>{{ "event" | i18n }}</th>
            </tr>
          </ng-container>
          <ng-template body>
            @for (entry of entries(); track $index) {
              <tr bitRow>
                <td bitCell class="tw-whitespace-nowrap">{{ entry.date | date: "medium" }}</td>
                <td bitCell>{{ entry.who }}</td>
                <td bitCell>{{ entry.message }}</td>
              </tr>
            } @empty {
              <tr bitRow>
                <td bitCell colspan="3" class="tw-text-muted">{{ "noEventsInList" | i18n }}</td>
              </tr>
            }
          </ng-template>
        </bit-table>
        @if (next()) {
          <button type="button" bitButton buttonType="secondary" class="tw-mt-4" [bitAction]="more">
            {{ "loadMore" | i18n }}
          </button>
        }
      }
    </bit-container>
  `,
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProviderEventsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly eventService = inject(EventService);
  private readonly providerId = injectProviderId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly entries = signal<{ date: string; who: string; message: string }[]>([]);
  protected readonly next = signal<string | null>(null);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());
  private readonly end = new Date();
  private readonly start = new Date(this.end.getTime() - DAYS * 24 * 60 * 60 * 1000);

  async ngOnInit() {
    try {
      const people = await this.api.getProviderUsers(this.providerId());
      this.names.set(new Map(people.data.map((p) => [p.userId, p.name || p.email])));
      await this.more();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected readonly more = async () => {
    const page = await this.api.getEventsProvider(
      this.providerId(),
      this.start.toISOString(),
      this.end.toISOString(),
      this.next()!,
    );
    const found = await Promise.all(
      page.data.map(async (event) => ({
        date: event.date,
        who: this.names().get(event.actingUserId) ?? "",
        message: (await this.eventService.getEventInfo(event)).humanReadableMessage,
      })),
    );
    this.entries.update((entries) => [...entries, ...found]);
    this.next.set(page.continuationToken);
  };
}
