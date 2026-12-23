import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, TableDataSource, ToastService } from "@bitwarden/components";
import { durationText } from "@bitwarden/pam";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { AccessRuleDialogComponent } from "./access-rule-dialog.component";
import { AccessRule } from "./models";
import { NamedItem, PrivilegedControlsService } from "./privileged-controls.service";

@Component({
  selector: "hecate-access-rules",
  templateUrl: "access-rules.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessRulesComponent implements OnInit {
  private readonly service = inject(PrivilegedControlsService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly dataSource = new TableDataSource<AccessRule>();
  private readonly folders = signal<NamedItem[]>([]);

  async ngOnInit() {
    try {
      this.folders.set(await this.service.getSharedFolders(this.organizationId()));
      await this.load();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected folderNames(rule: AccessRule): string {
    return this.folders()
      .filter((f) => rule.collectionIds.includes(f.id))
      .map((f) => f.name)
      .join(", ");
  }

  protected duration(rule: AccessRule): string {
    if (rule.maxDurationMinutes == null) {
      return this.i18nService.t("pamAccessRuleMaxDurationNoCap");
    }
    const { key, count } = durationText(rule.maxDurationMinutes);
    return this.i18nService.t(key, count);
  }

  protected async edit(rule?: AccessRule) {
    const taken = new Set(
      this.dataSource.data.filter((r) => r.id !== rule?.id).flatMap((r) => r.collectionIds),
    );
    const dialog = AccessRuleDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      folders: this.folders().filter((f) => !taken.has(f.id)),
      rule,
    });
    if (await firstValueFrom(dialog.closed)) {
      await this.finish("hecateSaved");
    }
  }

  protected async remove(rule: AccessRule) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "pamAccessRuleDeleteConfirmTitle" },
      content: { key: "hecateDeleteRuleDesc", placeholders: [rule.name] },
      acceptButtonText: { key: "hecateDeleteRule" },
      type: "warning",
    });
    if (confirmed) {
      await this.service.deleteRule(this.organizationId(), rule.id);
      await this.finish("hecateDeleted");
    }
  }

  private async finish(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
    await this.load();
  }

  private async load() {
    this.dataSource.data = await this.service.getRules(this.organizationId());
  }
}
