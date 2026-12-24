import { UserId } from "@bitwarden/common/types/guid";

import { PendingItemService } from "./pending-item.service";

describe("PendingItemService", () => {
  const userId = "user-1" as UserId;
  let service: PendingItemService;

  beforeEach(() => {
    service = new PendingItemService();
    service.set(userId, "cipher-1");
  });

  it("returns the item once for its account", () => {
    expect(service.take(userId)).toBe("cipher-1");
    expect(service.take(userId)).toBeNull();
  });

  it("forgets the item when another account asks first", () => {
    expect(service.take("user-2" as UserId)).toBeNull();
    expect(service.take(userId)).toBeNull();
  });
});
