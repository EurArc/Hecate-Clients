import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from "@angular/core";
import { FormControl } from "@angular/forms";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { DIALOG_DATA, DialogRef, DialogService, ToastService } from "@bitwarden/components";

import { SharedModule } from "../../shared";

import { Grant, Grantee, GranteeType } from "./models";
import { AccessTarget, SecretsManagerService } from "./secrets-manager.service";

export interface AccessDialogData {
  organizationId: OrganizationId;
  target: AccessTarget;
  /** Name of the project or machine account. */
  name: string;
  /** Translation key. */
  description: string;
}

const ICONS: Record<GranteeType, string> = {
  user: "bwi-user",
  group: "bwi-users",
  serviceAccount: "bwi-wrench",
  project: "bwi-collection",
};

/** One dialog for all four access lists: who has access, and may they change something? */
@Component({
  selector: "hecate-access-dialog",
  templateUrl: "access-dialog.component.html",
  imports: [SharedModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccessDialogComponent implements OnInit {
  protected readonly data = inject<AccessDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject(DialogRef);
  private readonly service = inject(SecretsManagerService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);

  protected readonly icons = ICONS;
  protected readonly loading = signal(true);
  protected readonly grants = signal<Grant[]>([]);
  private readonly candidates = signal<Grantee[]>([]);
  protected readonly available = computed(() =>
    this.candidates().filter((c) => !this.grants().some((g) => sameGrantee(g, c))),
  );
  protected readonly add = new FormControl<Grantee | null>(null);

  async ngOnInit() {
    const { organizationId, target } = this.data;
    const [grants, candidates] = await Promise.all([
      this.service.getGrants(organizationId, target),
      this.service.getPotentialGrantees(organizationId, target),
    ]);
    this.grants.set(grants);
    this.candidates.set(candidates.sort((a, b) => a.name.localeCompare(b.name)));
    this.loading.set(false);
  }

  protected addSelected(grantee: Grantee | null) {
    if (grantee != null) {
      this.grants.update((grants) => [...grants, { ...grantee, write: false, editable: true }]);
      this.add.reset();
    }
  }

  protected setWrite(grant: Grant, write: boolean) {
    this.grants.update((grants) => grants.map((g) => (g === grant ? { ...g, write } : g)));
  }

  protected remove(grant: Grant) {
    this.grants.update((grants) => grants.filter((g) => g !== grant));
  }

  protected readonly save = async () => {
    await this.service.setGrants(this.data.target, this.grants());
    this.toastService.showToast({
      variant: "success",
      message: this.i18nService.t("hecateAccessSaved"),
    });
    await this.dialogRef.close();
  };

  static open(dialogService: DialogService, data: AccessDialogData) {
    return dialogService.open(AccessDialogComponent, { data });
  }
}

function sameGrantee(a: Grantee, b: Grantee) {
  return a.type === b.type && a.id === b.id;
}
