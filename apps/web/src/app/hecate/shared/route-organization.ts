import { inject, Signal } from "@angular/core";
import { toObservable, toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute } from "@angular/router";
import { combineLatest, firstValueFrom, map, switchMap } from "rxjs";

import { OrganizationService } from "@bitwarden/common/admin-console/abstractions/organization/organization.service.abstraction";
import { Organization } from "@bitwarden/common/admin-console/models/domain/organization";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { getUserId } from "@bitwarden/common/auth/services/account.service";
import { OrganizationId } from "@bitwarden/common/types/guid";
import { OrgKey } from "@bitwarden/common/types/key";
import { KeyService } from "@bitwarden/key-management";

/** The organization id of the current route. Must be called in an injection context. */
export function injectOrganizationId(): Signal<OrganizationId> {
  const route = inject(ActivatedRoute);
  return toSignal(
    route.params.pipe(
      map(
        (params) => (params.organizationId ?? findParam(route, "organizationId")) as OrganizationId,
      ),
    ),
    { requireSync: true },
  );
}

/** The organization of the current route. Must be called in an injection context. */
export function injectOrganization(): Signal<Organization | undefined> {
  const organizationService = inject(OrganizationService);
  return toSignal(
    combineLatest([
      inject(AccountService).activeAccount$.pipe(
        getUserId,
        switchMap((userId) => organizationService.organizations$(userId)),
      ),
      toObservable(injectOrganizationId()),
    ]).pipe(map(([organizations, id]) => organizations.find((o) => o.id === id))),
  );
}

function findParam(route: ActivatedRoute, name: string): string | undefined {
  for (let r: ActivatedRoute | null = route; r != null; r = r.parent) {
    const value = r.snapshot?.params?.[name];
    if (value != null) {
      return value;
    }
  }
  return undefined;
}

/** Reads the decrypted organization key of the active user and fails loudly when it is missing. */
export async function getOrgKey(
  accountService: AccountService,
  keyService: KeyService,
  organizationId: OrganizationId,
): Promise<OrgKey> {
  const keys = await firstValueFrom(
    accountService.activeAccount$.pipe(
      getUserId,
      switchMap((userId) => keyService.orgKeys$(userId)),
    ),
  );
  const key = keys?.[organizationId];
  if (key == null) {
    throw new Error("No key for this organization.");
  }
  return key;
}
