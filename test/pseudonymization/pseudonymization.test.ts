// These scenarios check normalization (detection) and tokens (pseudonymization) together, so they
// live outside src/: a leaf context imports no other one, not even in its tests (ADR 0017).
import { describe, expect, test } from "bun:test";
import type { Entity } from "../../src/detection/index.ts";
import { detect } from "../../src/detection/index.ts";
import { keyFingerprint } from "../../src/pseudonymization/application/key-fingerprint.ts";
import type { Hasher, Key } from "../../src/pseudonymization/application/ports.ts";
import { replaceEntities } from "../../src/pseudonymization/domain/replace.ts";
import { assignTokens } from "../../src/pseudonymization/domain/token.ts";
import { nodeHasher } from "../../src/pseudonymization/infrastructure/crypto/node-hasher.ts";

// The public test key (ADR 0004): bytes 00, 01… 1f.
const TEST_KEY: Key = Uint8Array.from({ length: 32 }, (_, index) => index);
const OTHER_KEY: Key = new Uint8Array(32);

const alwaysTheSame: Hasher = {
  hmacSha256: () => "0".repeat(64),
  sha256: () => "0".repeat(64),
};

const entitiesOf = (...texts: string[]): Entity[] =>
  texts.flatMap((text) => detect({ pages: [{ number: 1, text }] }));

const assign = (entities: Entity[], hasher: Hasher = nodeHasher, key: Key = TEST_KEY) =>
  assignTokens(entities, (value) => hasher.hmacSha256(key, value));

function tokensOf(texts: string[], key: Key = TEST_KEY): (string | undefined)[] {
  const entities = entitiesOf(...texts);
  const tokens = assign(entities, nodeHasher, key);
  if (!tokens.ok) throw new Error(tokens.error.message);
  return entities.map((entity) => tokens.value.get(entity));
}

function pseudonymize(text: string): string {
  const entities = entitiesOf(text);
  const tokens = assign(entities);
  if (!tokens.ok) throw new Error(tokens.error.message);
  return replaceEntities(text, entities, (entity) => tokens.value.get(entity) ?? "MISSING");
}

describe("pseudonymization", () => {
  test.each([
    ["12345678Z", "<NIF_6daa784a6ada>"],
    ["ES9121000418450200051332", "<IBAN_3fd012231a0c>"],
    ["281234567840", "<NAF_ac992c024339>"],
    ["ES0021000000000001RK", "<CUPS_b2a9c55bd42e>"],
    ["+34600000001", "<PHONE_4fb5ae0f264b>"],
    ["persona@example.com", "<EMAIL_f9d128b60f0e>"],
  ])("PSE-01 known tokens: %s", (value, token) => {
    expect(tokensOf([value])).toEqual([token]);
  });

  test("PSE-01 known tokens: a contribution account, which needs its label", () => {
    expect(tokensOf(["Código cuenta cotización 28 1234567 42"])).toEqual([
      "<CONTRIBUTION_ACCOUNT_403452391c43>",
    ]);
  });

  test.each([
    [["12345678Z", "12345678-z", "12.345.678-Z"]],
    [["600000001", "600 000 001", "0034600000001", "+34 600.000.001"]],
    [["Persona@Example.com", "persona@example.com"]],
    [["ES0021000000000001RK", "ES0021000000000001RK1F"]],
    [["28/12345678/40", "281234567840"]],
    [["600000001", "600 000 001"]],
  ])("PSE-02 one value, several spellings: %j", (spellings) => {
    const tokens = tokensOf(spellings);
    expect(tokens).toHaveLength(spellings.length);
    expect(tokens[0]).toMatch(/^<[A-Z]+_[0-9a-f]{12}>$/);
    expect(new Set(tokens).size).toBe(1);
  });

  test("PSE-03 account number and IBAN", () => {
    expect(tokensOf(["2100 0418 45 0200051332", "ES91 2100 0418 4502 0005 1332"])).toEqual([
      "<IBAN_3fd012231a0c>",
      "<IBAN_3fd012231a0c>",
    ]);
  });

  test("PSE-03 an invalid account number is not completed", () => {
    const [entity] = entitiesOf("2100 0418 46 0200051332");
    if (entity === undefined) throw new Error("not detected");
    let hashed = "";
    assignTokens([entity], (value) => {
      hashed = value;
      return "0".repeat(64);
    });
    expect(hashed).toBe("21000418460200051332");
  });

  test("PSE-04 another key", () => {
    const [token] = tokensOf(["12345678Z"], TEST_KEY);
    const [other] = tokensOf(["12345678Z"], OTHER_KEY);
    expect(token).toBeDefined();
    expect(other).toBeDefined();
    expect(token).not.toBe(other);
  });

  test("PSE-05 invalid candidates are hidden too", () => {
    expect(pseudonymize("NIF 12345678A")).toBe("NIF <NIF_64dcea40ea55>");
  });

  test("PSE-06 the rest of the text is untouched", () => {
    expect(pseudonymize("Año\t2026 😀\r\nNIF: 12345678Z, email: persona@example.com.\r\n")).toBe(
      "Año\t2026 😀\r\nNIF: <NIF_6daa784a6ada>, email: <EMAIL_f9d128b60f0e>.\r\n",
    );
  });

  test("GEN-04 known token of an invalid postcode", () => {
    expect(tokensOf(["C.P. 99001"])).toEqual(["<POSTCODE_b285cfdf6dde>"]);
  });

  test("PSE-07 collision", () => {
    const result = assign(entitiesOf("12345678Z", "00000000T"), alwaysTheSame);
    expect(result).toMatchObject({
      ok: false,
      error: {
        kind: "token-collision",
        type: "NIF",
        message:
          "Token collision in type NIF. Nothing was written. A new key fixes it, but breaks linkage with earlier outputs.",
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/12345678|00000000T/);
  });

  test("PSE-07 the same hash in two types is not a collision", () => {
    expect(assign(entitiesOf("12345678Z", "600000001"), alwaysTheSame).ok).toBe(true);
  });

  test("PSE-08 not a collision", () => {
    const entities = entitiesOf("12345678Z", "12345678-z");
    const result = assign(entities, alwaysTheSame);
    expect(result.ok && result.value.size).toBe(2);
  });

  test("PSE-09 key fingerprint", () => {
    expect(keyFingerprint(nodeHasher, TEST_KEY)).toBe("630dcd2966c4");
  });
});
