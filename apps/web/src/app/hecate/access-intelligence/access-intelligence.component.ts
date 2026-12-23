import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormControl } from "@angular/forms";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, SearchModule, TableDataSource, ToastService } from "@bitwarden/components";
import { LogService } from "@bitwarden/logging";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

import { AccessIntelligenceService, StoredReport } from "./access-intelligence.service";
import { ReportApplication, totals } from "./analysis";
import { ApplicationDialogComponent } from "./application-dialog.component";

type Row = {
  application: ReportApplication;
  name: string;
  critical: boolean;
  atRisk: number;
  passwords: number;
  members: number;
};

@Component({
  selector: "hecate-access-intelligence",
  templateUrl: "access-intelligence.component.html",
  imports: [SharedModule, HeaderModule, SearchModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessIntelligenceComponent implements OnInit {
  private readonly service = inject(AccessIntelligenceService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly logService = inject(LogService);
  private readonly organizationId = injectOrganizationId();

  protected readonly state = signal<"loading" | "running" | "ready" | "failed">("loading");
  protected readonly stored = signal<StoredReport | null>(null);
  protected readonly search = new FormControl("", { nonNullable: true });
  protected readonly show = new FormControl<"all" | "critical">("all", { nonNullable: true });
  private readonly searchText = toSignal(this.search.valueChanges, { initialValue: "" });
  private readonly shown = toSignal(this.show.valueChanges, { initialValue: "all" as const });

  protected readonly dataSource = new TableDataSource<Row>();
  private readonly rows = computed((): Row[] => {
    const stored = this.stored();
    return (stored?.report.applications ?? [])
      .map((application) => ({
        application,
        name: application.name,
        critical: stored!.critical.includes(application.name),
        atRisk: application.atRiskItemIds.length,
        passwords: application.items.length,
        members: application.members.length,
      }))
      .filter((row) => this.shown() === "all" || row.critical);
  });
  protected readonly totals = computed(() => totals(this.rows().map((r) => r.application)));

  constructor() {
    effect(() => {
      this.dataSource.data = this.rows();
      const wanted = this.searchText().trim().toLowerCase();
      this.dataSource.filter = (row) => row.name.toLowerCase().includes(wanted);
    });
  }

  async ngOnInit() {
    try {
      this.stored.set(await this.service.getLatest(this.organizationId()));
      this.state.set("ready");
    } catch (error) {
      this.logService.error("Could not load the last report", error);
      this.state.set("failed");
    }
  }

  protected readonly run = async () => {
    this.state.set("running");
    try {
      const report = await this.service.run(this.organizationId(), this.stored()?.critical ?? []);
      this.stored.set(report);
      this.state.set("ready");
    } catch (error) {
      this.logService.error("Report failed", error);
      this.state.set("failed");
    }
  };

  protected async toggleCritical(row: Row) {
    const stored = this.stored();
    if (stored == null) {
      return;
    }
    const critical = row.critical
      ? stored.critical.filter((name) => name !== row.name)
      : [...stored.critical, row.name];
    this.stored.set(await this.service.setCritical(this.organizationId(), stored, critical));
  }

  protected async open(row: Row) {
    const dialog = ApplicationDialogComponent.open(this.dialogService, row.application);
    if ((await firstValueFrom(dialog.closed)) === "requestChange") {
      await this.requestChange(row.application.atRiskItemIds);
    }
  }

  /** Covers what the table shows: all applications or only the critical ones. */
  protected readonly requestChangeForAll = async () => {
    const ids = [...new Set(this.rows().flatMap((row) => row.application.atRiskItemIds))];
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "requestPasswordChange" },
      content: { key: "hecateRequestChangeConfirm", placeholders: [ids.length] },
      acceptButtonText: { key: "requestPasswordChange" },
      type: "info",
    });
    if (confirmed) {
      await this.requestChange(ids);
    }
  };

  private async requestChange(cipherIds: string[]) {
    await this.service.requestPasswordChange(this.organizationId(), cipherIds);
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("notifiedMembers"),
    });
  }
}
