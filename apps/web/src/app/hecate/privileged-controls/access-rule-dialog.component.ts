import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { FormBuilder, ValidatorFn, Validators } from "@angular/forms";

import { OrganizationId } from "@bitwarden/common/types/guid";
import {
  DIALOG_DATA,
  DialogRef,
  DialogService,
  MultiSelectModule,
  SelectItemView,
} from "@bitwarden/components";
import { durationChoices, durationText } from "@bitwarden/pam";

import { SharedModule } from "../../shared";

import { AccessRule, isNetwork, parseNetworks } from "./models";
import { NamedItem, PrivilegedControlsService } from "./privileged-controls.service";

export interface AccessRuleDialogData {
  organizationId: OrganizationId;
  /** Shared folders without a rule of their own, plus those of the edited rule. */
  folders: NamedItem[];
  rule?: AccessRule;
}

const networks: ValidatorFn = ({ value }) =>
  parseNetworks(value ?? "").every(isNetwork) ? null : { networks: true };

const defaultWithinMaximum: ValidatorFn = (group) => {
  const { defaultDurationMinutes, maxDurationMinutes } = group.value;
  return maxDurationMinutes != null && defaultDurationMinutes > maxDurationMinutes
    ? { duration: true }
    : null;
};

@Component({
  selector: "hecate-access-rule-dialog",
  templateUrl: "access-rule-dialog.component.html",
  imports: [SharedModule, MultiSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessRuleDialogComponent {
  protected readonly data = inject<AccessRuleDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly service = inject(PrivilegedControlsService);
  private readonly rule = this.data.rule;

  protected readonly durations = durationChoices(null, this.rule?.defaultDurationMinutes)
    .concat(this.rule?.maxDurationMinutes ?? [])
    .filter((minutes, i, all) => all.indexOf(minutes) === i)
    .sort((a, b) => a - b)
    .map((minutes) => ({ minutes, ...durationText(minutes) }));

  protected readonly folders: SelectItemView[] = this.data.folders.map(({ id, name }) => ({
    id,
    listName: name,
    labelName: name,
    icon: "bwi-collection-shared",
  }));

  protected readonly form = inject(FormBuilder).group(
    {
      name: [this.rule?.name ?? "", [Validators.required, Validators.maxLength(256)]],
      description: [this.rule?.description ?? "", Validators.maxLength(1000)],
      enabled: [this.rule?.enabled ?? true],
      requireApproval: [this.rule?.requireApproval ?? true],
      defaultDurationMinutes: [this.rule?.defaultDurationMinutes ?? 60],
      maxDurationMinutes: [this.rule == null ? 480 : this.rule.maxDurationMinutes],
      allowExtension: [this.rule?.allowExtension ?? true],
      singleActive: [this.rule?.singleActive ?? false],
      allowedNetworks: [this.rule?.allowedNetworks.join("\n") ?? "", networks],
      folders: [this.folders.filter((f) => this.rule?.collectionIds.includes(f.id))],
    },
    { validators: defaultWithinMaximum },
  );

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { folders, allowedNetworks, ...value } = this.form.getRawValue();
    await this.service.saveRule(
      this.data.organizationId,
      {
        name: value.name!.trim(),
        description: value.description!.trim(),
        enabled: value.enabled!,
        requireApproval: value.requireApproval!,
        defaultDurationMinutes: value.defaultDurationMinutes!,
        maxDurationMinutes: value.maxDurationMinutes,
        allowExtension: value.allowExtension!,
        singleActive: value.singleActive!,
        allowedNetworks: parseNetworks(allowedNetworks!),
        collectionIds: folders!.map((f) => f.id),
      },
      this.rule?.id,
    );
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: AccessRuleDialogData) {
    return dialogService.open<boolean, AccessRuleDialogData>(AccessRuleDialogComponent, { data });
  }
}
