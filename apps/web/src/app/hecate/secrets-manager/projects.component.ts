import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { NameDialogComponent } from "../shared/name-dialog.component";
import { injectOrganizationId } from "../shared/route-organization";

import { AccessDialogComponent } from "./access-dialog.component";
import { Project } from "./models";
import { SecretsManagerService } from "./secrets-manager.service";

@Component({
  selector: "hecate-sm-projects",
  templateUrl: "projects.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectsComponent implements OnInit {
  private readonly service = inject(SecretsManagerService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  protected readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<Project>();

  async ngOnInit() {
    await this.load();
  }

  protected async edit(row?: Project) {
    const dialog = NameDialogComponent.open(this.dialogService, {
      title: row == null ? "newProject" : "editProject",
      label: "projectName",
      value: row?.name,
      save: (name) => this.service.saveProject(this.organizationId(), name, row?.id),
    });
    if (await firstValueFrom(dialog.closed)) {
      this.toast("hecateSaved");
      await this.load();
    }
  }

  protected openAccess(row: Project, kind: "projectPeople" | "projectMachines") {
    AccessDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      target: { kind, id: row.id },
      name: row.name,
      description:
        kind === "projectPeople" ? "projectPeopleDescription" : "projectMachineAccountsDescription",
    });
  }

  protected async remove(row: Project) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "deleteProject" },
      content: { key: "hecateDeleteProjectDesc", placeholders: [row.name] },
      acceptButtonText: { key: "deleteProject" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.deleteProjects([row.id]);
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
      this.dataSource.data = await this.service.getProjects(this.organizationId());
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }
}
