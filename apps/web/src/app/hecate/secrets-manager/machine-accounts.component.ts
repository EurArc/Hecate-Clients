import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { NameDialogComponent } from "../shared/name-dialog.component";
import { injectOrganizationId } from "../shared/route-organization";

import { AccessDialogComponent } from "./access-dialog.component";
import { AccessTokensDialogComponent } from "./access-tokens-dialog.component";
import { MachineAccount } from "./models";
import { SecretsManagerService } from "./secrets-manager.service";

@Component({
  selector: "hecate-sm-machine-accounts",
  templateUrl: "machine-accounts.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MachineAccountsComponent implements OnInit {
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  protected readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<MachineAccount>();

  async ngOnInit() {
    await this.load();
  }

  protected async edit(row?: MachineAccount) {
    const dialog = NameDialogComponent.open(this.dialogService, {
      title: row == null ? "addMachineAccount" : "editMachineAccount",
      label: "machineAccountName",
      value: row?.name,
      save: (name) => this.service.saveMachineAccount(this.organizationId(), name, row?.id),
    });
    if (await firstValueFrom(dialog.closed)) {
      this.toast("hecateSaved");
      await this.load();
    }
  }

  protected openAccess(row: MachineAccount, kind: "machinePeople" | "machineProjects") {
    AccessDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      target: { kind, id: row.id },
      name: row.name,
      description:
        kind === "machinePeople"
          ? "machineAccountPeopleDescription"
          : "machineAccountProjectsDescription",
    });
  }

  protected openTokens(account: MachineAccount) {
    AccessTokensDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      account,
    });
  }

  protected async remove(row: MachineAccount) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "deleteMachineAccount" },
      content: { key: "deleteMachineAccountDialogMessage", placeholders: [row.name] },
      acceptButtonText: { key: "deleteMachineAccount" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.deleteMachineAccounts([row.id]);
      this.toast("hecateDeleted");
      await this.load();
    }
  }

  protected search(text: string) {
    const wanted = text.trim().toLowerCase();
    this.dataSource.filter = (row) => row.name.toLowerCase().includes(wanted);
  }

  private toast(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
  }

  private async load() {
    try {
      this.failed.set(false);
      this.dataSource.data = await this.service.getMachineAccounts(this.organizationId());
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
