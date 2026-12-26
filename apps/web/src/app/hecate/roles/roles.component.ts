import { ChangeDetectionStrategy, Component, computed, inject, resource } from "@angular/core";
import { firstValueFrom } from "rxjs";

import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";
import { DialogService, ToastService } from "@bitwarden/components";

import { HeaderModule } from "../../layouts/header/header.module";
import { SharedModule } from "../../shared";
import { injectOrganization } from "../shared/route-organization";

import { RoleDialogComponent } from "./role-dialog.component";
import { customRolesLicensed, grantedPermissions, RoleResponse } from "./roles";
import { RolesApiService } from "./roles-api.service";

@Component({
  selector: "hecate-roles",
  templateUrl: "roles.component.html",
  imports: [SharedModule, HeaderModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RolesComponent {
  private readonly rolesApi = inject(RolesApiService);
  private readonly dialogService = inject(DialogService);
  private readonly toastService = inject(ToastService);
  private readonly i18nService = inject(I18nService);
  private readonly organization = injectOrganization();

  protected readonly roles = resource({
    params: () => this.organization(),
    loader: ({ params }) => this.rolesApi.list(params),
  });
  protected readonly licensed = computed(() => {
    const organization = this.organization();
    return organization != null && customRolesLicensed(organization);
  });

  protected countPermissions(role: RoleResponse): number {
    return grantedPermissions(role.permissions).size;
  }

  protected readonly add = () => this.openDialog();

  protected async openDialog(role?: RoleResponse) {
    const organization = this.organization();
    if (organization == null) {
      return;
    }
    const dialog = RoleDialogComponent.open(this.dialogService, { organization, role });
    if (await firstValueFrom(dialog.closed)) {
      this.done("hecateRoleSaved");
    }
  }

  protected readonly delete = async (role: RoleResponse) => {
    const organization = this.organization();
    const confirmed = await this.dialogService.openSimpleDialog({
      title: { key: "hecateDeleteRole", placeholders: [role.name] },
      content: { key: "hecateDeleteRoleConfirm" },
      acceptButtonText: { key: "delete" },
      type: "warning",
    });
    if (!confirmed || organization == null) {
      return;
    }
    await this.rolesApi.delete(organization.id, role.id);
    this.done("hecateRoleDeleted");
  };

  private done(message: string) {
    this.toastService.showToast({ variant: "success", message: this.i18nService.t(message) });
    this.roles.reload();
  }
}
