import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { firstValueFrom, switchMap } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { ErrorResponse } from "@bitwarden/common/models/response/error.response";
import { getById } from "@bitwarden/common/platform/misc";
import { DialogService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { EventIntegrationResponse, IntegrationKind, readDestination } from "./event-integration";
import { EventIntegrationDialogComponent } from "./event-integration-dialog.component";

@Component({
  selector: "hecate-event-integrations",
  templateUrl: "event-integrations.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventIntegrationsComponent implements OnInit {
  private readonly apiService = inject(ApiService);
  private readonly dialogService = inject(DialogService);
  private readonly organizationService = inject(OrganizationService);
  private readonly accountService = inject(AccountService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly canManageEvents = signal(false);
  protected readonly canManageScim = signal(false);
  protected readonly canManageSso = signal(false);
  private readonly integrations = signal<EventIntegrationResponse[]>([]);

  protected readonly targets = computed(() =>
    [
      {
        kind: IntegrationKind.Hec,
        name: "Splunk (HEC)",
        description: "hecateHecDesc",
      },
      {
        kind: IntegrationKind.Datadog,
        name: "Datadog",
        description: "datadogEventIntegrationDesc",
      },
      {
        kind: IntegrationKind.Webhook,
        name: "Webhook",
        description: "hecateWebhookDesc",
      },
    ].map((target) => {
      const integration = this.integrations().find((i) => i.type === target.kind);
      return {
        ...target,
        integration,
        uri: integration ? readDestination(integration.configuration).uri : "",
      };
    }),
  );

  async ngOnInit() {
    const organization = await firstValueFrom(
      this.accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => this.organizationService.organizations$(userId)),
        getById(this.organizationId()),
      ),
    );
    this.canManageEvents.set(organization?.isAdmin ?? false);
    this.canManageScim.set(organization?.canManageScim ?? false);
    this.canManageSso.set(organization?.canManageSso ?? false);
    await this.load();
  }

  protected async open(target: ReturnType<typeof this.targets>[number]) {
    const dialog = EventIntegrationDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      kind: target.kind,
      name: target.name,
      integration: target.integration,
    });
    await firstValueFrom(dialog.closed);
    await this.load();
  }

  private async load() {
    try {
      this.failed.set(false);
      if (this.canManageEvents()) {
        const response: unknown[] = await this.apiService.send(
          "GET",
          `/organizations/${this.organizationId()}/integrations`,
          null,
          true,
          true,
        );
        this.integrations.set(response.map((data) => new EventIntegrationResponse(data)));
      }
    } catch (error) {
      if (error instanceof ErrorResponse && error.statusCode === 404) {
        // This server can't forward events.
        this.canManageEvents.set(false);
        return;
      }
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
