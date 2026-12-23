import { hkdfSync } from "crypto";

import { mock } from "jest-mock-extended";

import { OrgKey } from "@bitwarden/common/types/key";
// eslint-disable-next-line no-restricted-imports
import { EncryptService, KeyGenerationService, SymmetricCryptoKey } from "@bitwarden/legacy-crypto";

import { prepareAccessToken, TOKEN_KINDS } from "./access-token";
import { Grant } from "./models";
import { grantsBody, parseImport } from "./secrets-manager.service";

const grant = (type: Grant["type"], id: string, write: boolean, editable = true): Grant => ({
  type,
  id,
  name: id,
  write,
  editable,
});

describe("Secrets Manager", () => {
  describe("access lists", () => {
    it("separates people and groups and always includes read access", () => {
      expect(
        grantsBody({ kind: "projectPeople", id: "p" }, [
          grant("user", "anna", true),
          grant("group", "ops", false),
        ]),
      ).toEqual({
        userAccessPolicyRequests: [{ granteeId: "anna", read: true, write: true }],
        groupAccessPolicyRequests: [{ granteeId: "ops", read: true, write: false }],
      });
    });

    it("leaves projects out that the current user may not change", () => {
      expect(
        grantsBody({ kind: "machineProjects", id: "m" }, [
          grant("project", "mine", false),
          grant("project", "other", true, false),
        ]),
      ).toEqual({
        projectGrantedPolicyRequests: [{ grantedId: "mine", read: true, write: false }],
      });
    });
  });

  describe("import", () => {
    it("reads an export file", () => {
      const file = parseImport(
        '{"projects":[{"id":"p","name":"Web"}],"secrets":[{"id":"s","key":"K","value":"V","projectIds":["p"]}]}',
      );
      expect(file.secrets[0]).toEqual({
        id: "s",
        key: "K",
        value: "V",
        note: "",
        projectIds: ["p"],
      });
    });

    it.each(["{}", "[]", "null", '{"secrets":[{"id":"s","key":"K"}]}', '{"projects":"x"}', "no"])(
      "refuses %p",
      (text) => {
        expect(() => parseImport(text)).toThrow();
      },
    );
  });

  describe("access token", () => {
    // Fixed examples from the interface specification (tests/testdata/token.json).
    it.each([
      [
        "machineAccount",
        "AAECAwQFBgcICQoLDA0ODw==",
        "VlYhpAfupv4gyis7ZRhjX6G6Mnw/AQ3I5SKinkyT0UuKGOPCxvOzPMjn8rCk7eKF7nZqudu3bTX+ARBCaa0PmQ==",
      ],
      [
        "connector",
        "EBESExQVFhcYGRobHB0eHw==",
        "leXnuYWtfiIKq+O+c2HuhbWZ2Ps25Gt1emY8glMZx72y/1qc+SHjj+gHHscOJP/qqBQY297LBhBsR3cE4BmLqw==",
      ],
    ] as const)("derives the key of the %s example", (kind, material, derivedKey) => {
      const { salt, purpose } = TOKEN_KINDS[kind];
      const key = hkdfSync("sha256", Buffer.from(material, "base64"), salt, purpose, 64);
      expect(Buffer.from(key).toString("base64")).toBe(derivedKey);
    });

    it("never sends the random part in the clear", async () => {
      const orgKey = new SymmetricCryptoKey(new Uint8Array(64).fill(7)) as OrgKey;
      const tokenKey = new SymmetricCryptoKey(new Uint8Array(64).fill(3));
      const keyGeneration = mock<KeyGenerationService>();
      keyGeneration.deriveKeyFromMaterial.mockResolvedValue(tokenKey);
      const encryptService = mock<EncryptService>();
      encryptService.encryptString.mockImplementation(
        async (value, key) =>
          ({ encryptedString: `${key === orgKey ? "org" : "token"}(${value.length})` }) as any,
      );

      const token = await prepareAccessToken(
        "machineAccount",
        "CI",
        null,
        orgKey,
        encryptService,
        keyGeneration,
        () => new Uint8Array(16).fill(1),
      );

      const secretPart = "AQEBAQEBAQEBAQEBAQEBAQ==";
      expect(token.assemble("id", "secret")).toBe(`0.id.secret:${secretPart}`);
      expect(token.request).toMatchObject({ name: "org(2)", key: "org(24)", expireAt: null });
      expect(token.request.encryptedPayload).toMatch(/^token/);
      expect(JSON.stringify(token.request)).not.toContain(secretPart);
      expect(encryptService.encryptString).toHaveBeenCalledWith(
        JSON.stringify({ encryptionKey: orgKey.toBase64() }),
        tokenKey,
      );
    });
  });
});
