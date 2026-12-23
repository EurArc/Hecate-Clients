import { Utils } from "@bitwarden/common/platform/misc/utils";
import { OrgKey } from "@bitwarden/common/types/key";
// eslint-disable-next-line no-restricted-imports
import {
  CsprngArray,
  EncryptService,
  KeyGenerationService,
  SymmetricCryptoKey,
} from "@bitwarden/legacy-crypto";

export interface PreparedAccessToken {
  request: { name: string; encryptedPayload: string; key: string; expireAt: string | null };
  /** Builds the text the machine account signs in with. It is shown once and never sent. */
  assemble: (tokenId: string, clientSecret: string) => string;
}

/**
 * Inputs for the key derivation. They differ so that a token never fits in the other area. The
 * programs that sign in with the tokens use the same values, see chapters 16 and 17 of the spec.
 */
export const TOKEN_KINDS = {
  machineAccount: { salt: "bitwarden-accesstoken", purpose: "sm-access-token" },
  connector: { salt: "eurarc-hecate-connector", purpose: "connector-token-v1" },
} as const;

/**
 * An access token carries 16 random bytes. A key derived from them protects the organization key,
 * so the server can hand out the payload without being able to read it. The derivation has to match
 * the programs that sign in with the token.
 */
export async function prepareAccessToken(
  kind: keyof typeof TOKEN_KINDS,
  name: string,
  expireAt: string | null,
  orgKey: OrgKey,
  encryptService: EncryptService,
  keyGeneration: KeyGenerationService,
  randomBytes: () => Uint8Array = () => crypto.getRandomValues(new Uint8Array(16)),
): Promise<PreparedAccessToken> {
  const material = randomBytes();
  const materialB64 = Utils.fromBufferToB64(material);
  const tokenKey: SymmetricCryptoKey = await keyGeneration.deriveKeyFromMaterial(
    material as CsprngArray,
    TOKEN_KINDS[kind].salt,
    TOKEN_KINDS[kind].purpose,
  );
  const encrypt = async (value: string, key: SymmetricCryptoKey) =>
    (await encryptService.encryptString(value, key)).encryptedString!;

  return {
    request: {
      name: await encrypt(name, orgKey),
      encryptedPayload: await encrypt(
        JSON.stringify({ encryptionKey: orgKey.toBase64() }),
        tokenKey,
      ),
      key: await encrypt(materialB64, orgKey),
      expireAt,
    },
    assemble: (tokenId, clientSecret) => `0.${tokenId}.${clientSecret}:${materialB64}`,
  };
}
