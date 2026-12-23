import { inject } from "@angular/core";
import { CanActivateFn, Router, Routes } from "@angular/router";
import { firstValueFrom, switchMap } from "rxjs";

import { authGuard } from "@bitwarden/angular/auth/guards";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { SyncService } from "@bitwarden/common/platform/sync";
import { ProviderService } from "@bitwarden/common/provider/abstractions/provider.service";
import { Provider } from "@bitwarden/common/provider/models/domain/provider";

function providerGuard(condition: (provider: Provider) => boolean): CanActivateFn {
  return async (route) => {
    const router = inject(Router);
    const accountService = inject(AccountService);
    const providerService = inject(ProviderService);
    const syncService = inject(SyncService);

    const id = route.params.providerId ?? route.parent?.params.providerId;
    if ((await syncService.getLastSync()) == null) {
      await syncService.fullSync(false);
    }
    const provider = await firstValueFrom(
      accountService.activeAccount$.pipe(
        getUserId,
        switchMap((userId) => providerService.get$(id, userId)),
      ),
    );
    return provider != null && condition(provider) ? true : router.createUrlTree(["/"]);
  };
}

const adminOnly = [providerGuard((p) => p.isProviderAdmin)];

export const providerRoutes: Routes = [
  {
    path: ":providerId",
    loadComponent: () =>
      import("./provider-layout.component").then((m) => m.ProviderLayoutComponent),
    canActivate: [authGuard, providerGuard((p) => p.canAccess)],
    children: [
      { path: "", pathMatch: "full", redirectTo: "clients" },
      {
        path: "clients",
        loadComponent: () => import("./clients.component").then((m) => m.ClientsComponent),
        data: { titleId: "clients" },
      },
      {
        path: "people",
        loadComponent: () => import("./people.component").then((m) => m.PeopleComponent),
        canActivate: adminOnly,
        data: { titleId: "people" },
      },
      {
        path: "events",
        loadComponent: () =>
          import("./provider-events.component").then((m) => m.ProviderEventsComponent),
        canActivate: adminOnly,
        data: { titleId: "eventLogs" },
      },
      {
        path: "settings",
        loadComponent: () =>
          import("./provider-settings.component").then((m) => m.ProviderSettingsComponent),
        canActivate: adminOnly,
        data: { titleId: "settings" },
      },
    ],
  },
];
