import { mock } from "jest-mock-extended";
import { BehaviorSubject, firstValueFrom } from "rxjs";

import { ApiService } from "@bitwarden/common/abstractions/api.service";
import { AuthService } from "@bitwarden/common/auth/abstractions/auth.service";
import { AuthenticationStatus } from "@bitwarden/common/auth/enums/authentication-status";
import { CipherId, UserId } from "@bitwarden/common/types/guid";
import { CipherEncryptionService } from "@bitwarden/common/vault/abstractions/cipher-encryption.service";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";

import { AccessState } from "./access";
import { ProtectedItemService } from "./protected-item.service";

const USER = "user" as UserId;
const ITEM = "item" as CipherId;

describe("ProtectedItemService", () => {
  const api = mock<ApiService>();
  const encryption = mock<CipherEncryptionService>();
  let statuses: BehaviorSubject<Record<UserId, AuthenticationStatus>>;
  let service: ProtectedItemService;

  function serverAnswers(state: number, minutes = 60, extra: object = {}) {
    api.send.mockResolvedValue({
      id: ITEM,
      type: 1,
      login: {},
      access: { state, endDate: new Date(Date.now() + minutes * 60_000).toISOString() },
      ...extra,
    });
  }

  beforeEach(() => {
    jest.useFakeTimers();
    jest.resetAllMocks();
    encryption.decrypt.mockImplementation(async () =>
      Object.assign(new CipherView(), { id: ITEM, name: "full" }),
    );
    statuses = new BehaviorSubject({ [USER]: AuthenticationStatus.Unlocked } as Record<
      UserId,
      AuthenticationStatus
    >);
    service = new ProtectedItemService(api, encryption, {
      authStatuses$: statuses,
    } as unknown as AuthService);
  });

  afterEach(() => jest.useRealTimers());

  it("reveals the item while access is running", async () => {
    serverAnswers(AccessState.Running);
    expect((await service.getOrReveal(USER, ITEM))?.name).toBe("full");
    expect(service.isRevealed(USER, ITEM)).toBe(true);
    expect((await firstValueFrom(service.revealed$(USER))).has(ITEM)).toBe(true);
  });

  it.each([AccessState.Locked, AccessState.Waiting, AccessState.Ready, AccessState.Unavailable])(
    "reveals nothing in state %s",
    async (state) => {
      serverAnswers(state);
      expect(await service.getOrReveal(USER, ITEM)).toBeNull();
      expect(encryption.decrypt).not.toHaveBeenCalled();
    },
  );

  it("does not take a shortened answer for the full item", async () => {
    serverAnswers(AccessState.Running, 60, { partialData: {} });
    expect(await service.getOrReveal(USER, ITEM)).toBeNull();
  });

  it("forgets the item when access ends", async () => {
    serverAnswers(AccessState.Running, 10);
    await service.load(USER, ITEM);
    const stored = Object.assign(new CipherView(), { id: ITEM, name: "stored" });
    const shown: string[] = [];
    service.displayView$(USER, stored).subscribe((view) => shown.push(view.name));

    jest.advanceTimersByTime(10 * 60_000);

    expect(shown).toEqual(["full", "stored"]);
    expect(service.get(USER, ITEM)).toBeUndefined();
  });

  it("keeps the item after an extension until the new end", async () => {
    serverAnswers(AccessState.Running, 10);
    await service.load(USER, ITEM);
    serverAnswers(AccessState.Running, 30);
    await service.load(USER, ITEM);

    jest.advanceTimersByTime(20 * 60_000);
    expect(service.isRevealed(USER, ITEM)).toBe(true);
    jest.advanceTimersByTime(10 * 60_000);
    expect(service.isRevealed(USER, ITEM)).toBe(false);
  });

  it("keeps access of more than 25 days, longer than one timer can wait", async () => {
    serverAnswers(AccessState.Running, 30 * 24 * 60);
    await service.load(USER, ITEM);
    jest.advanceTimersByTime(29 * 24 * 60 * 60_000);
    expect(service.isRevealed(USER, ITEM)).toBe(true);
    jest.advanceTimersByTime(24 * 60 * 60_000);
    expect((await firstValueFrom(service.revealed$(USER))).size).toBe(0);
  });

  it.each([AuthenticationStatus.Locked, AuthenticationStatus.LoggedOut])(
    "forgets the item when the vault status becomes %s",
    async (status) => {
      serverAnswers(AccessState.Running);
      await service.load(USER, ITEM);
      statuses.next({ [USER]: status } as Record<UserId, AuthenticationStatus>);
      expect(service.isRevealed(USER, ITEM)).toBe(false);
    },
  );

  it("forgets the item when refreshing fails", async () => {
    serverAnswers(AccessState.Running);
    await service.load(USER, ITEM);
    api.send.mockRejectedValue(new Error("offline"));
    await expect(service.refresh(USER, ITEM)).rejects.toThrow("offline");
    expect(service.isRevealed(USER, ITEM)).toBe(false);
  });
});
