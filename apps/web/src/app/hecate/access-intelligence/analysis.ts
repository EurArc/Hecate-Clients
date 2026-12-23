import { Utils } from "@bitwarden/common/platform/misc/utils";
import { CipherType } from "@bitwarden/common/vault/enums";
import { CipherView } from "@bitwarden/common/vault/models/view/cipher.view";

/** zxcvbn scores 0 to 2 are weak, 3 and 4 are good enough. */
const WEAK_BELOW = 3;

export interface MemberCiphers {
  userGuid: string;
  name: string;
  email: string;
  cipherIds: string[];
}

export interface ReportItem {
  id: string;
  name: string;
  username: string;
  weak: boolean;
  /** How many items of the organization use the same password. 1 means it is unique. */
  uses: number;
  /** How often the password appears in known leaks. `null` when the check was not possible. */
  exposed: number | null;
}

export interface ReportMember {
  id: string;
  name: string;
  email: string;
}

export interface ReportApplication {
  /** Domain, for example `example.com`. Also the identifier for the critical list. */
  name: string;
  items: ReportItem[];
  members: ReportMember[];
  atRiskItemIds: string[];
  atRiskMembers: ReportMember[];
}

export interface Report {
  date: string;
  applications: ReportApplication[];
  /** Passwords that could not be compared with known leaks, for example without internet access. */
  uncheckedPasswords: number;
}

export interface PasswordChecks {
  /** zxcvbn score from 0 to 4. */
  strength: (password: string, email: string | undefined, userInputs: string[]) => number;
  /** Number of leaks, or `null` when unknown. */
  leaks: (password: string) => Promise<number | null>;
}

export function isAtRisk(item: ReportItem): boolean {
  return item.weak || item.uses > 1 || (item.exposed ?? 0) > 0;
}

/**
 * Rates all login passwords and groups them by application. The result holds no passwords.
 * An item with several addresses appears in each of its applications.
 */
export async function analyze(
  ciphers: CipherView[],
  members: MemberCiphers[],
  checks: PasswordChecks,
  now = new Date(),
): Promise<Report> {
  const logins = ciphers.filter(
    (c) =>
      c.type === CipherType.Login && !c.isDeleted && !c.decryptionFailure && !!c.login?.password,
  );

  const uses = new Map<string, number>();
  for (const { login } of logins) {
    uses.set(login.password!, (uses.get(login.password!) ?? 0) + 1);
  }
  const leaks = new Map(
    await Promise.all(
      [...uses.keys()].map(async (password) => [password, await checks.leaks(password)] as const),
    ),
  );

  const membersByCipher = new Map<string, ReportMember[]>();
  for (const { userGuid, name, email, cipherIds } of members) {
    const member: ReportMember = { id: userGuid, name: name || email, email };
    for (const id of new Set(cipherIds)) {
      membersByCipher.set(id, [...(membersByCipher.get(id) ?? []), member]);
    }
  }

  const itemsByApplication = new Map<string, ReportItem[]>();
  for (const cipher of logins) {
    const password = cipher.login.password!;
    const username = cipher.login.username ?? "";
    const item: ReportItem = {
      id: cipher.id,
      name: cipher.name,
      username,
      weak:
        checks.strength(
          password,
          username.includes("@") ? username : undefined,
          username ? [username] : [],
        ) < WEAK_BELOW,
      uses: uses.get(password)!,
      exposed: leaks.get(password) ?? null,
    };
    for (const application of applicationsOf(cipher)) {
      itemsByApplication.set(application, [...(itemsByApplication.get(application) ?? []), item]);
    }
  }

  const applications = [...itemsByApplication].map(([name, items]): ReportApplication => {
    const atRisk = items.filter(isAtRisk);
    return {
      name,
      items,
      members: distinctMembers(items, membersByCipher),
      atRiskItemIds: atRisk.map((i) => i.id),
      atRiskMembers: distinctMembers(atRisk, membersByCipher),
    };
  });
  applications.sort(
    (a, b) => b.atRiskItemIds.length - a.atRiskItemIds.length || a.name.localeCompare(b.name),
  );

  return {
    date: now.toISOString(),
    applications,
    uncheckedPasswords: [...leaks.values()].filter((count) => count == null).length,
  };
}

export interface Totals {
  applications: number;
  atRiskApplications: number;
  members: number;
  atRiskMembers: number;
  passwords: number;
  atRiskPasswords: number;
}

/** Totals over some applications. Members and items that occur in several count once. */
export function totals(applications: ReportApplication[]): Totals {
  const distinct = (values: string[]) => new Set(values).size;
  return {
    applications: applications.length,
    atRiskApplications: applications.filter((a) => a.atRiskItemIds.length > 0).length,
    members: distinct(applications.flatMap((a) => a.members.map((m) => m.id))),
    atRiskMembers: distinct(applications.flatMap((a) => a.atRiskMembers.map((m) => m.id))),
    passwords: distinct(applications.flatMap((a) => a.items.map((i) => i.id))),
    atRiskPasswords: distinct(applications.flatMap((a) => a.atRiskItemIds)),
  };
}

function applicationsOf(cipher: CipherView): string[] {
  const names = (cipher.login.uris ?? [])
    .map((uri) => (uri.uri ? (Utils.getDomain(uri.uri) ?? Utils.getHostname(uri.uri)) : null))
    .filter((name): name is string => !!name);
  // Without a web address, the item's own name is the best description of the application.
  return names.length > 0 ? [...new Set(names)] : [cipher.name];
}

function distinctMembers(items: ReportItem[], byCipher: Map<string, ReportMember[]>) {
  const members = new Map<string, ReportMember>();
  for (const member of items.flatMap((item) => byCipher.get(item.id) ?? [])) {
    members.set(member.id, member);
  }
  return [...members.values()];
}
