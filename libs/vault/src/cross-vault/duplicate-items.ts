import {
  CipherViewLike,
  CipherViewLikeUtils,
} from "@bitwarden/common/vault/utils/cipher-view-like-utils";

/** The website and username pairs of a login. Two logins that share one are duplicates. */
function duplicateKeys(cipher: CipherViewLike): string[] {
  const login = CipherViewLikeUtils.getLogin(cipher);
  const username = login?.username?.trim().toLowerCase();
  if (!username) {
    return [];
  }
  const hosts = (login?.uris ?? [])
    .map((uri) => CipherViewLikeUtils.getUriHostname(uri)?.replace(/^www\./, ""))
    .filter((host) => !!host);
  return [...new Set(hosts)].map((host) => `${host}|${username}`);
}

/**
 * The logins that exist more than once, duplicates next to each other. A login that shares a
 * website and username with several groups is listed once, in the first of them.
 */
export function findDuplicateItems<T extends { cipher: CipherViewLike }>(items: T[]): T[] {
  const itemsByKey = new Map<string, T[]>();
  for (const item of items) {
    for (const key of duplicateKeys(item.cipher)) {
      itemsByKey.set(key, [...(itemsByKey.get(key) ?? []), item]);
    }
  }
  const groups = [...itemsByKey.entries()]
    .filter(([, group]) => group.length > 1)
    .sort(([a], [b]) => a.localeCompare(b));
  return [...new Set(groups.flatMap(([, group]) => group))];
}
