import { inject } from "@angular/core";
import { CanActivateFn, Router, Routes } from "@angular/router";
import { firstValueFrom, switchMap } from "rxjs";

import { authGuard } from "@bitwarden/angular/auth/guards";
import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { SyncService } from "@bitwarden/common/platform/sync";

/** Opens the page only for members of the organization in the address who meet the condition. */
function memberGuard(condition: (organization: Organization) => boolean): CanActivateFn {
  return async (route) => {
    const router = inject(Router);
    const accountService = inject(AccountService);
    const organizationService = inject(OrganizationService);
    const syncService = inject(SyncService);

    let current: typeof route | null = route;
    while (current != null && current.params.organizationId == null) {
      current = current.parent;
    }
    if ((await syncService.getLastSync()) == null) {
      await syncService.fullSync(false);
    }
    const organizations = await firstValueFrom(
      accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => organizationService.organizations$(userId)),
      ),
    );
    const organization = organizations.find((o) => o.id === current?.params.organizationId);
    return organization?.enabled && condition(organization) ? true : router.createUrlTree(["/"]);
  };
}

export const secretsManagerRoutes: Routes = [
  {
    path: ":organizationId",
    loadComponent: () =>
      import("./secrets-manager-layout.component").then((m) => m.SecretsManagerLayoutComponent),
    canActivate: [authGuard, memberGuard((o) => o.canAccessSecretsManager)],
    children: [
      { path: "", pathMatch: "full", redirectTo: "secrets" },
      {
        path: "secrets",
        loadComponent: () => import("./secrets.component").then((m) => m.SecretsComponent),
        data: { titleId: "secrets" },
      },
      {
        path: "projects",
        loadComponent: () => import("./projects.component").then((m) => m.ProjectsComponent),
        data: { titleId: "projects" },
      },
      {
        path: "machine-accounts",
        loadComponent: () =>
          import("./machine-accounts.component").then((m) => m.MachineAccountsComponent),
        data: { titleId: "machineAccounts" },
      },
      {
        path: "trash",
        loadComponent: () => import("./trash.component").then((m) => m.TrashComponent),
        canActivate: [memberGuard((o) => o.isAdmin)],
        data: { titleId: "trash" },
      },
      {
        path: "porting",
        loadComponent: () => import("./porting.component").then((m) => m.PortingComponent),
        canActivate: [memberGuard((o) => o.isAdmin)],
        data: { titleId: "hecateImportExport" },
      },
    ],
  },
];
