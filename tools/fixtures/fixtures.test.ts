import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { ENTITY_TYPES } from "../../src/domain/entity.ts";
import { scan, valid } from "../../test/support/scan.ts";
import { type DrawnValue, FIXTURES_FOLDER, generateFixtures } from "./fixtures.ts";

const COMMITTED = join(import.meta.dir, "..", "..", FIXTURES_FOLDER);

const drawn = async () => (await generateFixtures()).flatMap(({ values }) => values);

/** What the generator promises about a value, without its separators. */
const UNASSIGNED: Partial<Record<DrawnValue["type"], RegExp>> = {
  NIF: /^9999\d{4}[A-Z]$/,
  NIE: /^Z999\d{4}[A-Z]$/,
  CIF: /^B9999\d{4}$/,
  IBAN: /^(ES\d{2})?99999999\d{12}$/,
  NAF: /^99\d{10}$/,
  CUPS: /^ES9999\d{12}[A-Z]{2}$/,
  PHONE: /^6000000\d{2}$/,
  EMAIL: /@example\.com$/,
};

describe("FIX-01 Always the same", () => {
  test("two runs give the same bytes", async () => {
    expect(await generateFixtures()).toEqual(await generateFixtures());
  });

  test("the committed files are those, and no others", async () => {
    const fixtures = await generateFixtures();
    expect((await readdir(COMMITTED)).sort()).toEqual(fixtures.map(({ name }) => name).sort());
    for (const { name, bytes } of fixtures) {
      expect(Buffer.from(await Bun.file(join(COMMITTED, name)).bytes()).equals(bytes)).toBe(true);
    }
  });
});

describe("FIX-02 The whole set of types", () => {
  test("every phase 1 type is drawn", async () => {
    const phase1 = ENTITY_TYPES.filter((t) => !["PERSON", "ADDRESS", "ORGANIZATION"].includes(t));
    expect(new Set((await drawn()).map(({ type }) => type))).toEqual(new Set(phase1));
  });

  test("every value, after its label, is detected and validated", async () => {
    for (const { type, label, text } of await drawn()) {
      expect(scan(`${label}: ${text}`)).toEqual([valid(type, text)]);
    }
  });

  test("both documents belong to the same person", async () => {
    const [first, second] = (await generateFixtures()).map(({ values }) =>
      values.find(({ type }) => type === "NIF"),
    );
    expect(first?.text).toBeString();
    expect(first?.text).toBe(second?.text as string);
  });
});

describe("FIX-03 Nobody's values", () => {
  test("every value is in a range that nobody has been given", async () => {
    for (const { type, text } of await drawn()) {
      const range = UNASSIGNED[type];
      if (type === "POSTCODE" || type === "DATE_OF_BIRTH") continue;
      expect(range).toBeDefined();
      expect(text.replace(/[ /-]/g, "")).toMatch(range as RegExp);
    }
  });
});
