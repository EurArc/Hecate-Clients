import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";

import { OrganizationUserApiService } from "@bitwarden/admin-console/common";
import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { EventType } from "@bitwarden/common/dirt/event-logs";

import { EventService } from "../../dirt/event-logs";
import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

interface Entry {
  date: string;
  who: string;
  message: string;
}

const DAYS = 30;

/** The organization's event log, reduced to Privileged Controls. */
@Component({
  selector: "hecate-privileged-audit",
  templateUrl: "audit.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivilegedAuditComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly eventService = inject(EventService);
  private readonly organizationUsers = inject(OrganizationUserApiService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly entries = signal<Entry[]>([]);
  protected readonly next = signal<string | null>(null);
  private readonly names = signal<ReadonlyMap<string, string>>(new Map());

  private readonly end = new Date();
  private readonly start = new Date(this.end.getTime() - DAYS * 24 * 60 * 60 * 1000);

  async ngOnInit() {
    try {
      const users = await this.organizationUsers.getAllMiniUserDetails(this.organizationId());
      this.names.set(new Map(users.data.map((u) => [u.userId, u.name || u.email])));
      await this.more();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  /** Reads on until a page contains something relevant or the log ends. */
  protected readonly more = async () => {
    let token = this.next();
    let found: Entry[] = [];
    do {
      const page = await this.api.getEventsOrganization(
        this.organizationId(),
        this.start.toISOString(),
        this.end.toISOString(),
        token!,
      );
      found = await Promise.all(
        page.data
          .filter(
            (e) =>
              e.type >= EventType.Pam_AccessRequest_Submitted &&
              e.type <= EventType.Pam_Rotation_Failed,
          )
          .map(async (event) => ({
            date: event.date,
            who: this.names().get(event.actingUserId) ?? "",
            message: (await this.eventService.getEventInfo(event)).humanReadableMessage,
          })),
      );
      token = page.continuationToken;
    } while (found.length === 0 && token != null);
    this.entries.update((entries) => [...entries, ...found]);
    this.next.set(token);
  };
}
