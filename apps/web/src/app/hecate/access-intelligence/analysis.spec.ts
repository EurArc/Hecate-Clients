import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";
import { LoginUriView } from "@bitwarden/common/vault/models/view/login-uri.view";

import { analyze, PasswordChecks, totals } from "./analysis";

function login(id: string, password: string | null, ...uris: string[]) {
  const cipher = new CipherView();
  cipher.id = id;
  cipher.name = `Item ${id}`;
  cipher.type = CipherType.Login;
  cipher.login.username = "anna@example.com";
  cipher.login.password = password!;
  cipher.login.uris = uris.map((uri) => Object.assign(new LoginUriView(), { uri }));
  return cipher;
}

const checks: PasswordChecks = {
  strength: (password) => (password.startsWith("weak") ? 1 : 4),
  leaks: async (password) => (password.startsWith("leaked") ? 7 : 0),
};
const anna = { userGuid: "anna", name: "Anna", email: "a@x.eu", cipherIds: ["1", "2"] };
const ben = { userGuid: "ben", name: "", email: "b@x.eu", cipherIds: ["2", "2"] };

describe("Access Intelligence analysis", () => {
  it("finds weak, reused and leaked passwords", async () => {
    const report = await analyze(
      [
        login("1", "weak", "https://weak.example.com"),
        login("2", "same", "https://one.org"),
        login("3", "same", "https://two.org"),
        login("4", "leaked", "https://leak.net"),
        login("5", "strong", "https://safe.net"),
      ],
      [],
      checks,
    );
    const atRisk = report.applications.filter((a) => a.atRiskItemIds.length > 0).map((a) => a.name);
    expect(atRisk.sort()).toEqual(["example.com", "leak.net", "one.org", "two.org"]);
    expect(report.uncheckedPasswords).toBe(0);
  });

  it("counts members and items once, even across applications", async () => {
    const report = await analyze(
      [login("1", "weak1", "https://a.org"), login("2", "weak2", "https://a.org", "https://b.org")],
      [anna, ben],
      checks,
    );
    expect(totals(report.applications)).toEqual({
      applications: 2,
      atRiskApplications: 2,
      members: 2,
      atRiskMembers: 2,
      passwords: 2,
      atRiskPasswords: 2,
    });
    const b = report.applications.find((a) => a.name === "b.org")!;
    expect(b.members.map((m) => m.name)).toEqual(["Anna", "b@x.eu"]);
  });

  it("never puts a password into the report", async () => {
    const report = await analyze([login("1", "weak-secret", "https://a.org")], [anna], checks);
    expect(JSON.stringify(report)).not.toContain("weak-secret");
  });

  it("says how many passwords could not be checked for leaks", async () => {
    const report = await analyze([login("1", "strong", "https://a.org")], [], {
      ...checks,
      leaks: async () => null,
    });
    expect(report.uncheckedPasswords).toBe(1);
    expect(report.applications[0].atRiskItemIds).toEqual([]);
  });

  it("skips deleted items and items without a password", async () => {
    const deleted = login("1", "weak", "https://a.org");
    deleted.deletedDate = new Date();
    const report = await analyze([deleted, login("2", null, "https://a.org")], [], checks);
    expect(report.applications).toEqual([]);
  });

  it("uses the item name when there is no web address", async () => {
    const report = await analyze([login("1", "strong")], [], checks);
    expect(report.applications[0].name).toBe("Item 1");
  });
});
