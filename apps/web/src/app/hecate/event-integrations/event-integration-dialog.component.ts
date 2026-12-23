import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from "@angular/core";
import { FormBuilder, Validators } from "@angular/forms";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";
import { isWebUrl } from "../sso/sso-form";

import {
  DEFAULT_TEMPLATES,
  EVENT_GROUPS,
  EventIntegrationResponse,
  EventRuleResponse,
  eventTypesFor,
  groupsFor,
  IntegrationKind,
  planRules,
  readDestination,
  writeDestination,
} from "./event-integration";

export interface EventIntegrationDialogData {
  organizationId: OrganizationId;
  kind: IntegrationKind;
  name: string;
  integration?: EventIntegrationResponse;
}

@Component({
  selector: "hecate-event-integration-dialog",
  templateUrl: "event-integration-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventIntegrationDialogComponent implements OnInit {
  protected readonly data = inject<EventIntegrationDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef);
  private readonly apiService = inject(ApiService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly Kind = IntegrationKind;
  protected readonly eventGroups = EVENT_GROUPS;
  protected readonly schemes = ["Splunk", "Bearer"];
  protected readonly ready = signal(this.data.integration == null);
  private readonly stored = readDestination(this.data.integration?.configuration ?? null);
  private readonly rules = signal<EventRuleResponse[]>([]);

  protected readonly form = this.fb.group({
    uri: [
      this.stored.uri,
      [
        Validators.required,
        (control: { value: string }) =>
          !control.value || isWebUrl(control.value)
            ? null
            : { url: { message: this.i18nService.t("hecateInvalidUrl") } },
      ],
    ],
    scheme: [
      this.data.integration == null && this.data.kind === IntegrationKind.Hec
        ? "Splunk"
        : this.stored.scheme,
    ],
    token: ["", this.data.kind === IntegrationKind.Webhook ? [] : [Validators.required]],
    service: [this.stored.service],
    allEvents: [true],
    groups: this.fb.group(Object.fromEntries(EVENT_GROUPS.map((g) => [g.id, false]))),
    template: [DEFAULT_TEMPLATES[this.data.kind], Validators.required],
  });

  private get baseUrl() {
    return `/organizations/${this.data.organizationId}/integrations`;
  }

  async ngOnInit() {
    if (this.data.integration == null) {
      return;
    }
    const response: unknown[] = await this.apiService.send(
      "GET",
      `${this.baseUrl}/${this.data.integration.id}/configurations`,
      null,
      true,
      true,
    );
    this.rules.set(response.map((data) => new EventRuleResponse(data)));
    const groups = groupsFor(this.rules());
    this.form.patchValue({
      allEvents: groups === "all",
      groups: Object.fromEntries((groups === "all" ? [] : groups).map((id) => [id, true])),
      template: this.rules()[0]?.template ?? DEFAULT_TEMPLATES[this.data.kind],
    });
    this.ready.set(true);
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const groups = value.allEvents
      ? "all"
      : Object.keys(value.groups).filter((id) => (value.groups as Record<string, boolean>)[id]);
    if (groups.length === 0) {
      this.toastService.showToast({
        variant: "error",
        message: this.i18nService.t("hecateChooseEvents"),
      });
      return;
    }

    const request = {
      type: this.data.kind,
      configuration: writeDestination(this.data.kind, value),
    };
    const saved = new EventIntegrationResponse(
      this.data.integration == null
        ? await this.apiService.send("POST", this.baseUrl, request, true, true)
        : await this.apiService.send(
            "PUT",
            `${this.baseUrl}/${this.data.integration.id}`,
            request,
            true,
            true,
          ),
    );
    await this.saveRules(saved.id, eventTypesFor(groups), value.template);

    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("integrationConnectedSuccessfully", this.data.name),
    });
    await this.dialogRef.close();
  };

  protected readonly remove = async () => {
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateRemoveConnection" },
      content: { key: "hecateRemoveConnectionDesc", placeholders: [this.data.name] },
      acceptButtonText: { key: "hecateRemoveConnection" },
      type: "warning",
    });
    if (!confirmed) {
      return;
    }
    await this.apiService.send(
      "DELETE",
      `${this.baseUrl}/${this.data.integration!.id}`,
      null,
      true,
      false,
    );
    await this.dialogRef.close();
  };

  private async saveRules(integrationId: string, wanted: (number | null)[], template: string) {
    const url = `${this.baseUrl}/${integrationId}/configurations`;
    const plan = planRules(this.rules(), wanted, template);
    const body = (eventType: number | null) => ({
      eventType,
      template,
      configuration: null as string | null,
      filters: null as string | null,
    });
    // New rules first, so that no event is lost while the selection changes.
    for (const eventType of plan.add) {
      await this.apiService.send("POST", url, body(eventType), true, true);
    }
    for (const id of plan.update) {
      const { eventType } = this.rules().find((rule) => rule.id === id)!;
      await this.apiService.send("PUT", `${url}/${id}`, body(eventType), true, true);
    }
    for (const id of plan.remove) {
      await this.apiService.send("DELETE", `${url}/${id}`, null, true, false);
    }
  }

  static open(dialogService: DialogService, data: EventIntegrationDialogData) {
    return dialogService.open(EventIntegrationDialogComponent, { data });
  }
}
