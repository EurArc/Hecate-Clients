import { inject, NgModule } from "@angular/core";
import { RouterModule, Routes } from "@angular/router";

import { authGuard } from "@bitwarden/angular/auth/guards";
import { featureFlaggedRoute } from "@bitwarden/angular/platform/utils/feature-flagged-route";
import {
  canAccessAccessIntelligence,
  canAccessOrgAdmin,
  canAccessAccessRulesTab,
  canAccessGroupsTab,
  canAccessMembersTab,
  canAccessVaultTab,
  canAccessReportingTab,
  canAccessRotationTab,
  canAccessSettingsTab,
} from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { FeatureFlag } from "@bitwarden/common/enums/feature-flag.enum";

import { deepLinkGuard } from "../../auth/guards/deep-link/deep-link.guard";
import { PAM_ORG_ADMIN_ROUTE } from "../../pam/pam-org-admin-route.token";

import { VaultModule } from "./collections/vault.module";
import { organizationPermissionsGuard } from "./guards/org-permissions.guard";
import { organizationRedirectGuard } from "./guards/org-redirect.guard";
import { OrganizationLayoutComponent } from "./layouts/organization-layout.component";
import { GroupsV2Component } from "./manage/groups-v2.component";
import { GroupsComponent } from "./manage/groups.component";

const routes: Routes = [
  {
    path: ":organizationId",
    component: OrganizationLayoutComponent,
    canActivate: [deepLinkGuard(), authGuard, organizationPermissionsGuard(canAccessOrgAdmin)],
    children: [
      {
        path: "",
        pathMatch: "full",
        canActivate: [organizationRedirectGuard(getOrganizationRoute)],
        children: [], // This is required to make the auto redirect work, },
      },
      {
        path: "vault",
        loadChildren: () => VaultModule,
      },
      {
        path: "settings",
        loadChildren: () =>
          import("./settings/organization-settings.routes").then(
            (m) => m.organizationSettingsRoutes,
          ),
      },
      {
        path: "access-intelligence",
        loadComponent: () =>
          import("../../hecate/access-intelligence/access-intelligence.component").then(
            (m) => m.AccessIntelligenceComponent,
          ),
        canActivate: [organizationPermissionsGuard(canAccessAccessIntelligence)],
        data: {
          titleId: "accessIntelligence",
        },
      },
      {
        path: "integrations",
        loadComponent: () =>
          import("../../hecate/event-integrations/event-integrations.component").then(
            (m) => m.EventIntegrationsComponent,
          ),
        canActivate: [organizationPermissionsGuard((org) => org.canAccessIntegrations)],
        data: {
          titleId: "integrations",
        },
      },
      {
        path: "pam/access-rules",
        loadComponent: () =>
          import("../../hecate/privileged-controls/access-rules.component").then(
            (m) => m.AccessRulesComponent,
          ),
        canActivate: [organizationPermissionsGuard((org) => org.canManageAccessRules)],
        data: { titleId: "pamAccessRules" },
      },
      {
        path: "pam/audit",
        loadComponent: () =>
          import("../../hecate/privileged-controls/audit.component").then(
            (m) => m.PrivilegedAuditComponent,
          ),
        canActivate: [organizationPermissionsGuard((org) => org.usePam && org.canAccessEventLogs)],
        data: { titleId: "pamAuditLog" },
      },
      {
        path: "pam/rotation",
        loadComponent: () =>
          import("../../hecate/privileged-controls/rotation.component").then(
            (m) => m.RotationComponent,
          ),
        canActivate: [organizationPermissionsGuard((org) => org.canManageRotation)],
        data: { titleId: "pamRotation" },
      },
      {
        path: "pam",
        pathMatch: "full",
        canActivate: [
          organizationRedirectGuard((org) =>
            org.canManageAccessRules ? "pam/access-rules" : "pam/rotation",
          ),
        ],
        children: [],
      },
      {
        path: "members",
        loadChildren: () => import("./members").then((m) => m.membersRoutes),
      },
      ...featureFlaggedRoute({
        defaultComponent: GroupsComponent,
        flaggedComponent: GroupsV2Component,
        featureFlag: FeatureFlag.GroupsComponentRefactor,
        routeOptions: {
          path: "groups",
          canActivate: [organizationPermissionsGuard(canAccessGroupsTab)],
          data: {
            titleId: "groups",
          },
        },
      }),
      {
        path: "reporting",
        loadChildren: () =>
          import("../organizations/reporting/organization-reporting.routes").then(
            (m) => m.organizationReportingRoutes,
          ),
      },
      {
        path: "billing",
        loadChildren: () =>
          import("../../billing/organizations/organization-billing.module").then(
            (m) => m.OrganizationBillingModule,
          ),
      },
    ],
  },
];

/**
 * The Admin Console section to land a member on, checked most central first. Must be called in an
 * injection context.
 */
export function getOrganizationRoute(organization: Organization): string | undefined {
  if (canAccessVaultTab(organization)) {
    return "vault";
  }
  if (canAccessMembersTab(organization)) {
    return "members";
  }
  if (canAccessGroupsTab(organization)) {
    return "groups";
  }
  if (canAccessReportingTab(organization)) {
    return "reporting";
  }
  if (canAccessSettingsTab(organization)) {
    return "settings";
  }
  // Unprovided in OSS-only builds, which mount no PAM pages. Annotated because `inject` infers
  // `unknown` from a SafeInjectionToken.
  const pamRoute: string | null = inject(PAM_ORG_ADMIN_ROUTE, { optional: true });
  if (
    pamRoute != null &&
    (canAccessAccessRulesTab(organization) || canAccessRotationTab(organization))
  ) {
    return pamRoute;
  }
  return undefined;
}

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule],
})
export class OrganizationsRoutingModule {}
