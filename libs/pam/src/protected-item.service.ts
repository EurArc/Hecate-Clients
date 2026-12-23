import { BehaviorSubject, distinctUntilChanged, map, Observable } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { CipherId, UserId } from "@bitwarden/common/types/guid";
import { CipherEncryptionService } from "@bitwarden/common/vault/abstractions/cipher-encryption.service";
import { RevealedCipherService } from "@bitwarden/common/vault/abstractions/revealed-cipher.service";
import { CipherData } from "@bitwarden/common/vault/models/data/cipher.data";
import { Cipher } from "@bitwarden/common/vault/models/domain/cipher";
import { CipherResponse } from "@bitwarden/common/vault/models/response/cipher.response";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";

import { AccessState, ItemAccess } from "./access";

interface Revealed {
  view: CipherView;
  /** Milliseconds since 1970. */
  endsAt: number;
}

/** `setTimeout` fires at once for longer delays. */
const LONGEST_TIMEOUT = 2 ** 31 - 1;

/**
 * Loads protected items while access to them is running and forgets them when it ends, when the
 * vault locks and on logout. Lives in the memory of this process only.
 */
export class ProtectedItemService implements RevealedCipherService {
  private readonly items$ = new BehaviorSubject<
    ReadonlyMap<UserId, ReadonlyMap<CipherId, Revealed>>
  >(new Map());

  constructor(
    private readonly api: ApiService,
    private readonly cipherEncryptionService: CipherEncryptionService,
    authService: AuthService,
  ) {
    authService.authStatuses$.subscribe((statuses) => {
      for (const userId of [...this.items$.value.keys()]) {
        if (statuses[userId] !== AuthenticationStatus.Unlocked) {
          this.forgetUser(userId);
        }
      }
    });
  }

  /** Asks the server for the state. Reveals the item when access is running, else forgets it. */
  async load(userId: UserId, cipherId: CipherId): Promise<ItemAccess | null> {
    const raw = await this.api.send("GET", `/ciphers/${cipherId}`, null, true, true);
    const response = new CipherResponse(raw);
    const rawAccess = raw?.access ?? raw?.Access;
    const access = rawAccess == null ? null : new ItemAccess(rawAccess);
    const endsAt = access?.endDate == null ? 0 : Date.parse(access.endDate);
    if (
      access?.state !== AccessState.Running ||
      response.partialData != null ||
      endsAt <= Date.now()
    ) {
      this.forget(userId, cipherId);
      return access;
    }
    const view = await this.cipherEncryptionService.decrypt(
      new Cipher(new CipherData(response)),
      userId,
    );
    this.set(userId, cipherId, { view, endsAt });
    this.forgetAtEnd(userId, cipherId, endsAt);
    return access;
  }

  revealed$(userId: UserId): Observable<ReadonlyMap<CipherId, CipherView>> {
    return this.items$.pipe(
      map((users) => users.get(userId)),
      distinctUntilChanged(),
      map((items) => new Map([...(items ?? [])].map(([id, item]) => [id, item.view]))),
    );
  }

  isRevealed(userId: UserId, cipherId: CipherId): boolean {
    return this.get(userId, cipherId) != null;
  }

  get(userId: UserId, cipherId: CipherId): CipherView | undefined {
    const item = this.items$.value.get(userId)?.get(cipherId);
    return item != null && item.endsAt > Date.now() ? item.view : undefined;
  }

  async getOrReveal(userId: UserId, cipherId: CipherId): Promise<CipherView | null> {
    if (!this.isRevealed(userId, cipherId)) {
      await this.load(userId, cipherId);
    }
    return this.get(userId, cipherId) ?? null;
  }

  async refresh(userId: UserId, cipherId: CipherId): Promise<void> {
    try {
      await this.load(userId, cipherId);
    } catch (e) {
      this.forget(userId, cipherId);
      throw e;
    }
  }

  displayView$(userId: UserId, storedView: CipherView): Observable<CipherView> {
    return this.revealed$(userId).pipe(
      map((views) => views.get(storedView.id as CipherId) ?? storedView),
      distinctUntilChanged(),
    );
  }

  private set(userId: UserId, cipherId: CipherId, item: Revealed) {
    const users = new Map(this.items$.value);
    users.set(userId, new Map(users.get(userId)).set(cipherId, item));
    this.items$.next(users);
  }

  private forget(userId: UserId, cipherId: CipherId) {
    const items = new Map(this.items$.value.get(userId));
    if (items.delete(cipherId)) {
      this.items$.next(new Map(this.items$.value).set(userId, items));
    }
  }

  private forgetUser(userId: UserId) {
    const users = new Map(this.items$.value);
    if (users.delete(userId)) {
      this.items$.next(users);
    }
  }

  private forgetAtEnd(userId: UserId, cipherId: CipherId, endsAt: number) {
    setTimeout(
      () => {
        const current = this.items$.value.get(userId)?.get(cipherId);
        // Extended or loaded again in the meantime: that call set its own timer
        if (current?.endsAt !== endsAt) {
          return;
        }
        if (endsAt <= Date.now()) {
          this.forget(userId, cipherId);
        } else {
          this.forgetAtEnd(userId, cipherId, endsAt);
        }
      },
      Math.min(Math.max(endsAt - Date.now(), 0), LONGEST_TIMEOUT),
    );
  }
}
