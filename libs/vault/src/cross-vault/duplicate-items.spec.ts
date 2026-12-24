import { CipherListView } from "@bitwarden/sdk-internal";

import { findDuplicateItems } from "./duplicate-items";

describe("findDuplicateItems", () => {
  const login = (name: string, username: string | undefined, ...uris: string[]) => ({
    cipher: {
      name,
      type: { login: { username, hasFido2: false, uris: uris.map((uri) => ({ uri })) } },
    } as unknown as CipherListView,
  });
  const names = (items: { cipher: CipherListView }[]) => items.map((item) => item.cipher.name);

  it("lists logins with the same website and username next to each other", () => {
    const items = [
      login("b1", "me", "https://b.example"),
      login("a1", "me", "https://a.example/login"),
      login("b2", " ME ", "https://www.b.example/x"),
      login("a2", "me", "https://a.example"),
    ];

    expect(names(findDuplicateItems(items))).toEqual(["a1", "a2", "b1", "b2"]);
  });

  it("keeps out other usernames, other websites and logins without a username", () => {
    const items = [
      login("one", "me", "https://a.example"),
      login("two", "you", "https://a.example"),
      login("three", "me", "https://b.example"),
      login("four", undefined, "https://c.example"),
      login("five", undefined, "https://c.example"),
    ];

    expect(findDuplicateItems(items)).toEqual([]);
  });

  it("does not count a login twice for its own URIs", () => {
    const item = login("one", "me", "https://a.example", "https://a.example/login");

    expect(findDuplicateItems([item])).toEqual([]);
  });

  it("lists a login once when it belongs to two groups", () => {
    const items = [
      login("both", "me", "https://a.example", "https://b.example"),
      login("a", "me", "https://a.example"),
      login("b", "me", "https://b.example"),
    ];

    expect(names(findDuplicateItems(items))).toEqual(["both", "a", "b"]);
  });
});
