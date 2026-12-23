import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { ProviderService } from "@bitwarden/common/provider/abstractions/provider.service";
import { ProviderOrganizationOrganizationDetailsResponse } from "@bitwarden/common/provider/models/response/provider-organization.response";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";

import { ClientDialogComponent } from "./client-dialog.component";
import { HecateProviderService, injectProviderId } from "./provider.service";

/** The organizations a provider looks after. */
@Component({
  selector: "hecate-provider-clients",
  templateUrl: "clients.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClientsComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly service = inject(HecateProviderService);
  private readonly accountService = inject(AccountService);
  private readonly organizationService = inject(OrganizationService);
  private readonly providerService = inject(ProviderService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly providerId = injectProviderId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly mayManage = signal(false);
  protected readonly addable = signal<Organization[]>([]);
  protected readonly dataSource =
    new TableDataSource<ProviderOrganizationOrganizationDetailsResponse>();

  async ngOnInit() {
    try {
      await this.load();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected search(text: string) {
    const wanted = text.trim().toLowerCase();
    this.dataSource.filter = (row) => row.organizationName.toLowerCase().includes(wanted);
  }

  protected async open(existing?: Organization[]) {
    const dialog = ClientDialogComponent.open(this.dialogService, {
      providerId: this.providerId(),
      existing,
    });
    if (await firstValueFrom(dialog.closed)) {
      this.toast("hecateSaved");
      await this.load();
    }
  }

  protected async remove(client: ProviderOrganizationOrganizationDetailsResponse) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateDetachClient" },
      content: { key: "hecateDetachClientDesc", placeholders: [client.organizationName] },
      acceptButtonText: { key: "hecateDetachClient" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.removeClient(this.providerId(), client.id);
      this.toast("hecateSaved");
      await this.load();
    }
  }

  private toast(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
  }

  private async load() {
    const userId = await firstValueFrom(this.accountService.activeAccount$.pipe(getUserId));
    const [clients, organizations, provider] = await Promise.all([
      this.api.getProviderClients(this.providerId()),
      firstValueFrom(this.organizationService.organizations$(userId)),
      firstValueFrom(this.providerService.get$(this.providerId(), userId)),
    ]);
    this.dataSource.data = clients.data;
    this.mayManage.set(provider?.canCreateOrganizations ?? false);
    this.addable.set(
      organizations.filter((o) => o.isOwner && !o.isProviderUser && !o.hasProvider && o.enabled),
    );
  }
}
