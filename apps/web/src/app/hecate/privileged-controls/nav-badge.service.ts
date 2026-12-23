import { inject, Injectable } from "@angular/core";
import { catchError, from, of, shareReplay, startWith, switchMap } from "rxjs";

import { AccessRequestService } from "@bitwarden/pam";

import { PamNavBadgeService } from "../../pam/pam-nav-badge.service";

/** Counts the requests the member has to decide on. */
@Injectable()
export class HecateNavBadgeService extends PamNavBadgeService {
  private readonly requests = inject(AccessRequestService);

  readonly count$ = this.requests.changed$.pipe(
    startWith(undefined),
    switchMap(() =>
      from(this.requests.approvals().then((list) => list.length)).pipe(catchError(() => of(0))),
    ),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
}
