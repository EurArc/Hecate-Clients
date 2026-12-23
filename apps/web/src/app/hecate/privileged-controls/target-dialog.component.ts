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

import { SharedModule } from "../../shared";

import { Connector, TargetKind, TargetMode, TargetSystem } from "./models";
import { PrivilegedControlsService } from "./privileged-controls.service";

interface TargetDialogData {
  organizationId: OrganizationId;
  connectors: Connector[];
  target?: TargetSystem;
}

const oneCharacterType: ValidatorFn = ({ value }) =>
  value.upper || value.lower || value.digits || value.special ? null : { characters: true };

@Component({
  selector: "hecate-target-dialog",
  templateUrl: "target-dialog.component.html",
  imports: [SharedModule, MultiSelectModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TargetDialogComponent {
  protected readonly data = inject<TargetDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly service = inject(PrivilegedControlsService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly target = this.data.target;

  protected readonly Mode = TargetMode;
  protected readonly kinds = [
    { value: TargetKind.Entra, text: "Microsoft Entra ID" },
    { value: TargetKind.ActiveDirectory, text: "Active Directory" },
    { value: TargetKind.Script, textKey: "pamTargetSystemTypeCustomScript" },
  ];
  protected readonly actions = [
    "hecateActionChangePassword",
    "hecateActionDisableAccount",
    "hecateActionDeleteAccount",
  ];
  protected readonly characters = [
    { name: "upper", text: "pamTargetSystemPolicyUppercaseLetters" },
    { name: "lower", text: "pamTargetSystemPolicyLowercaseLetters" },
    { name: "digits", text: "pamTargetSystemPolicyDigitsOption" },
    { name: "special", text: "pamTargetSystemPolicySymbolsOption" },
  ];
  protected readonly connectors: SelectItemView[] = this.data.connectors.map(({ id, name }) => ({
    id,
    listName: name,
    labelName: name,
    icon: "bwi-server",
  }));

  protected readonly form = this.formBuilder.nonNullable.group({
    name: [this.target?.name ?? "", [Validators.required, Validators.maxLength(256)]],
    // The server fixes both once the target exists
    mode: [{ value: this.target?.mode ?? TargetMode.Automatic, disabled: this.target != null }],
    kind: [{ value: this.target?.kind ?? TargetKind.Entra, disabled: this.target != null }],
    connectors: [this.connectors.filter((c) => this.target?.connectorIds.includes(c.id))],
    action: [this.target?.action ?? 0],
    passwordPolicy: this.formBuilder.nonNullable.group(
      {
        length: [
          this.target?.passwordPolicy.length ?? 24,
          [Validators.required, Validators.min(12), Validators.max(128)],
        ],
        upper: [this.target?.passwordPolicy.upper ?? true],
        lower: [this.target?.passwordPolicy.lower ?? true],
        digits: [this.target?.passwordPolicy.digits ?? true],
        special: [this.target?.passwordPolicy.special ?? true],
      },
      { validators: oneCharacterType },
    ),
  });

  protected get automatic() {
    return this.form.getRawValue().mode === TargetMode.Automatic;
  }

  protected readonly submit = async () => {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const { connectors, kind, ...value } = this.form.getRawValue();
    await this.service.saveTarget(
      this.data.organizationId,
      {
        ...value,
        name: value.name.trim(),
        kind: this.automatic ? kind : null,
        connectorIds: this.automatic ? connectors.map((c) => c.id) : [],
      },
      this.target?.id,
    );
    await this.dialogRef.close(true);
  };

  static open(dialogService: DialogService, data: TargetDialogData) {
    return dialogService.open<boolean, TargetDialogData>(TargetDialogComponent, { data });
  }
}
