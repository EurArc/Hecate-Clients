import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { BadgeVariant, DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { NameDialogComponent } from "../shared/name-dialog.component";
import { injectOrganizationId } from "../shared/route-organization";

import { ConnectorTokenDialogComponent } from "./connector-token-dialog.component";
import { CredentialDialogComponent } from "./credential-dialog.component";
import { Connector, CredentialState, ManagedCredential, TargetMode, TargetSystem } from "./models";
import {
  CredentialAction,
  NamedItem,
  PrivilegedControlsService,
} from "./privileged-controls.service";
import { RotationHistoryDialogComponent } from "./rotation-history-dialog.component";
import { TargetDialogComponent } from "./target-dialog.component";

type Tab = "credentials" | "targets" | "connectors";

/** Password rotation: which logins, on which systems, carried out by which connector. */
@Component({
  selector: "hecate-rotation",
  templateUrl: "rotation.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RotationComponent implements OnInit {
  private readonly service = inject(PrivilegedControlsService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organizationId = injectOrganizationId();

  protected readonly State = CredentialState;
  protected readonly states: { text: string; variant: BadgeVariant }[] = [
    { text: "hecateStateOk", variant: "success" },
    { text: "pamRotationConfigRotationDueBadge", variant: "warning" },
    { text: "pamRotationConfigRotatingBadge", variant: "primary" },
    { text: "pamRotationConfigStatusPaused", variant: "secondary" },
    { text: "pamRotationConfigStatusFailed", variant: "danger" },
  ];
  protected readonly connectorStates: { text: string; variant: BadgeVariant }[] = [
    { text: "hecateNeverConnected", variant: "secondary" },
    { text: "pamAccessConnectorConnected", variant: "success" },
    { text: "pamAccessConnectorDisconnected", variant: "danger" },
  ];
  protected readonly tabs: { id: Tab; text: string }[] = [
    { id: "credentials", text: "pamRotationTabManagedCredentials" },
    { id: "targets", text: "pamRotationTabTargetSystems" },
    { id: "connectors", text: "pamRotationTabAccessConnectors" },
  ];

  protected readonly tab = signal<Tab>("credentials");
  protected readonly loading = signal(true);
  protected readonly failed = signal(false);
  protected readonly credentials = signal<ManagedCredential[]>([]);
  protected readonly targets = signal<TargetSystem[]>([]);
  protected readonly connectors = signal<Connector[]>([]);
  private readonly logins = signal<NamedItem[]>([]);

  async ngOnInit() {
    try {
      this.logins.set(await this.service.getLogins(this.organizationId()));
      await this.load();
    } catch (error) {
      this.failed.set(true);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  protected loginName(credential: ManagedCredential) {
    return this.logins().find((l) => l.id === credential.cipherId)?.name ?? credential.account;
  }

  protected targetOf(credential: ManagedCredential) {
    return this.targets().find((t) => t.id === credential.targetSystemId);
  }

  protected isManual(credential: ManagedCredential) {
    return this.targetOf(credential)?.mode === TargetMode.Manual;
  }

  protected connectorNames(target: TargetSystem) {
    return this.connectors()
      .filter((c) => target.connectorIds.includes(c.id))
      .map((c) => c.name)
      .join(", ");
  }

  protected add() {
    switch (this.tab()) {
      case "credentials":
        return this.editCredential();
      case "targets":
        return this.editTarget();
      case "connectors":
        return this.addConnector();
    }
  }

  protected async editCredential(credential?: ManagedCredential) {
    const managed = new Set(
      this.credentials()
        .filter((c) => c.id !== credential?.id)
        .map((c) => c.cipherId),
    );
    const dialog = CredentialDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      logins: this.logins().filter((l) => !managed.has(l.id)),
      targets: this.targets(),
      credential,
    });
    if (await firstValueFrom(dialog.closed)) {
      await this.finish("hecateSaved");
    }
  }

  protected async editTarget(target?: TargetSystem) {
    const dialog = TargetDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      connectors: this.connectors(),
      target,
    });
    if (await firstValueFrom(dialog.closed)) {
      await this.finish("hecateSaved");
    }
  }

  protected async addConnector() {
    let token = "";
    const dialog = NameDialogComponent.open(this.dialogService, {
      title: "pamAccessConnectorRegister",
      label: "name",
      maxLength: 256,
      save: async (name) => {
        token = await this.service.createConnector(this.organizationId(), name);
      },
    });
    if (await firstValueFrom(dialog.closed)) {
      await firstValueFrom(ConnectorTokenDialogComponent.open(this.dialogService, token).closed);
      await this.load();
    }
  }

  protected async run(credential: ManagedCredential, action: CredentialAction) {
    const messages: Record<CredentialAction, string> = {
      rotate: "pamRotationConfigRotateNowStarted",
      "mark-rotated": "pamRotationConfigMarkedRotated",
      pause: "pamRotationConfigPauseSuccess",
      resume: "pamRotationConfigResumeSuccess",
    };
    await this.service.runCredentialAction(this.organizationId(), credential.id, action);
    await this.finish(messages[action]);
  }

  protected showHistory(credential: ManagedCredential) {
    RotationHistoryDialogComponent.open(this.dialogService, {
      organizationId: this.organizationId(),
      credentialId: credential.id,
      name: this.loginName(credential),
    });
  }

  protected removeCredential(credential: ManagedCredential) {
    return this.confirmDelete(
      "pamRotationConfigRemoveFromRotation",
      "hecateRemoveCredentialDesc",
      this.loginName(credential),
      () => this.service.deleteCredential(this.organizationId(), credential.id),
    );
  }

  protected removeTarget(target: TargetSystem) {
    return this.confirmDelete(
      "pamTargetSystemDeleteTarget",
      "hecateDeleteTargetDesc",
      target.name,
      () => this.service.deleteTarget(this.organizationId(), target.id),
    );
  }

  protected removeConnector(connector: Connector) {
    return this.confirmDelete(
      "pamAccessConnectorDeleteAccessConnector",
      "hecateDeleteConnectorDesc",
      connector.name,
      () => this.service.deleteConnector(this.organizationId(), connector.id),
    );
  }

  private async confirmDelete(
    title: string,
    content: string,
    name: string,
    remove: () => Promise<void>,
  ) {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: title },
      content: { key: content, placeholders: [name] },
      acceptButtonText: { key: title },
      type: "warning",
    });
    if (confirmed) {
      await remove();
      await this.finish("hecateDeleted");
    }
  }

  private async finish(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
    await this.load();
  }

  private async load() {
    const org = this.organizationId();
    const [credentials, targets, connectors] = await Promise.all([
      this.service.getCredentials(org),
      this.service.getTargets(org),
      this.service.getConnectors(org),
    ]);
    this.credentials.set(credentials);
    this.targets.set(targets);
    this.connectors.set(connectors);
  }
}
