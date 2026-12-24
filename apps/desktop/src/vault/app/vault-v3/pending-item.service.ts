import { Injectable } from "@angular/core";

import { UserId } from "@bitwarden/common/types/guid";

/** Remembers the item to open while the app switches to the account that owns it. */
@Injectable({ providedIn: "root" })
export class PendingItemService {
  private pending: { userId: UserId; cipherId: string } | null = null;

  set(userId: UserId, cipherId: string) {
    this.pending = { userId, cipherId };
  }

  /** The item to open for the account, if any. An item is only opened once. */
  take(userId: UserId): string | null {
    const pending = this.pending;
    this.pending = null;
    return pending?.userId === userId ? pending.cipherId : null;
  }
}
