import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { RouterModule } from "@angular/router";
import { map, switchMap } from "rxjs";

import { SecretsManagerLogo } from "@bitwarden/assets/svg";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";

import { OrgSwitcherComponent } from "../../layouts/org-switcher/org-switcher.component";
import { WebLayoutModule } from "../../layouts/web-layout.module";
import { SharedModule } from "../../shared";
import { injectOrganizationId } from "../shared/route-organization";

@Component({
  selector: "hecate-secrets-manager-layout",
  template: `
    <app-layout>
      <app-side-nav variant="secondary">
        <bit-nav-logo [openIcon]="logo" route="." [label]="'secretsManager' | i18n"></bit-nav-logo>
        <org-switcher [filter]="hasSecretsManager" [hideNewButton]="true"></org-switcher>
        <bit-nav-item icon="bwi-key" [text]="'secrets' | i18n" route="secrets"></bit-nav-item>
        <bit-nav-item
          icon="bwi-collection"
          [text]="'projects' | i18n"
          route="projects"
        ></bit-nav-item>
        <bit-nav-item
          icon="bwi-wrench"
          [text]="'machineAccounts' | i18n"
          route="machine-accounts"
        ></bit-nav-item>
        @if (isAdmin()) {
          <bit-nav-item icon="bwi-trash" [text]="'trash' | i18n" route="trash"></bit-nav-item>
          <bit-nav-item
            icon="bwi-cog"
            [text]="'hecateImportExport' | i18n"
            route="porting"
          ></bit-nav-item>
        }
      </app-side-nav>
      <router-outlet></router-outlet>
    </app-layout>
  `,
  imports: [SharedModule, RouterModule, WebLayoutModule, OrgSwitcherComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SecretsManagerLayoutComponent {
  protected readonly logo = SecretsManagerLogo;
  private readonly organizationId = injectOrganizationId();
  private readonly organizations = toSignal(
    inject(AccountService).activeAccount$.pipe(
      getUserId,
      switchMap((userId) => this.organizationService.organizations$(userId)),
      map((organizations) => organizations ?? []),
    ),
    { initialValue: [] as Organization[] },
  );

  constructor(private readonly organizationService: OrganizationService) {}

  protected readonly hasSecretsManager = (organization: Organization) =>
    organization.canAccessSecretsManager;

  protected isAdmin() {
    return this.organizations().find((o) => o.id === this.organizationId())?.isAdmin ?? false;
  }
}
