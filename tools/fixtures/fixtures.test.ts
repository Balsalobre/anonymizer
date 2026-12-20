import { describe, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { detect } from "../../src/detection/index.ts";
import { pdfiumExtractor } from "../../src/extraction/infrastructure/pdf/pdfium-extractor.ts";
import { ENTITY_TYPES } from "../../src/shared/entity-type.ts";
import { scan, valid } from "../../test/support/scan.ts";
import { type DrawnValue, FIXTURES_FOLDER, generateFixtures } from "./fixtures.ts";
import { DENSE_PAYSLIP_DECOYS } from "./payslip-dense.ts";

const COMMITTED = join(import.meta.dir, "..", "..", FIXTURES_FOLDER);

const drawn = async () =>
  (await generateFixtures()).filter(({ scanned }) => !scanned).flatMap(({ values }) => values);

/** What the generator promises about a value, without its separators. */
const UNASSIGNED: Partial<Record<DrawnValue["type"], RegExp>> = {
  NIF: /^9999\d{4}[A-Z]$/,
  NIE: /^Z999\d{4}[A-Z]$/,
  CIF: /^B9999\d{4}$/,
  IBAN: /^(ES\d{2})?99999999\d{12}$/,
  NAF: /^99\d{10}$/,
  CONTRIBUTION_ACCOUNT: /^99\d{9}$/,
  CUPS: /^ES9999\d{12}[A-Z]{2}$/,
  PHONE: /^6000000\d{2}$/,
  EMAIL: /@example\.com$/,
};

describe("FIX-01 Always the same", () => {
  test("two runs give the same bytes", async () => {
    expect(await generateFixtures()).toEqual(await generateFixtures());
  }, 60_000);

  test("the committed files are those, and no others", async () => {
    const fixtures = await generateFixtures();
    expect((await readdir(COMMITTED)).sort()).toEqual(fixtures.map(({ name }) => name).sort());
    for (const { name, bytes } of fixtures) {
      expect(Buffer.from(await Bun.file(join(COMMITTED, name)).bytes()).equals(bytes)).toBe(true);
    }
  });
});

const NAMES: readonly string[] = ["PERSON", "ADDRESS", "ORGANIZATION"];

describe("FIX-02 The whole set of types", () => {
  test("every phase 1 type is drawn", async () => {
    const phase1 = ENTITY_TYPES.filter((t) => !NAMES.includes(t));
    expect(new Set((await drawn()).map(({ type }) => type))).toEqual(new Set(phase1));
  });

  test("every value, after its label, is detected and validated", async () => {
    for (const { type, label, text } of await drawn()) {
      expect(scan(`${label}: ${text}`)).toEqual([valid(type, text)]);
    }
  });

  test("both documents belong to the same person", async () => {
    const [first, second] = (await generateFixtures())
      .slice(0, 2)
      .map(({ values }) => values.find(({ type }) => type === "NIF"));
    expect(first?.text).toBeString();
    expect(first?.text).toBe(second?.text as string);
  });
});

describe("FIX-02 Reading the PDFs", () => {
  test("they have exactly the values the generator says it drew, all validated", async () => {
    for (const { name, bytes, values } of (await generateFixtures()).filter((f) => !f.scanned)) {
      const extraction = await pdfiumExtractor.extract({ name, bytes });
      if (!extraction.ok) throw new Error(`${name}: ${extraction.error}`);
      // Names after a label are found too (DET-56), and the postcode inside an address in running
      // text (DET-82), but the generator does not record them yet.
      const drawnPostcode = values.some(({ type }) => type === "POSTCODE");
      const found = detect(extraction.value.document)
        .filter(({ type }) => !NAMES.includes(type))
        .filter(({ type }) => type !== "POSTCODE" || drawnPostcode)
        .map(({ span, type, text, validated }) => ({ page: span.page, type, text, validated }));
      const key = (value: { page: number; type: string; text: string }) =>
        `${value.page} ${value.type} ${value.text}`;
      expect(found.map(key).sort()).toEqual(values.map(key).sort());
      expect(found.every(({ validated }) => validated)).toBe(true);
    }
  });
});

describe("FIX-10 Scanned copies", () => {
  test("they are images only, with the values of the document they copy", async () => {
    const fixtures = await generateFixtures();
    for (const { name, bytes, values, scanned } of fixtures.filter((f) => f.scanned)) {
      // Without OCR there is nothing to read: no page has text of its own.
      expect((await pdfiumExtractor.extract({ name, bytes })).ok).toBe(false);
      const source = fixtures.find((f) => f.name === name.replace("-scanned", ""));
      expect(scanned).toBe(true);
      expect(values).toEqual(source?.values ?? []);
    }
  });
});

/** The wording each document of phase 6 must have, and the words of other classes it names. */
const WORDING: Record<string, { pages: number; words: readonly string[] }> = {
  "contract.pdf": {
    pages: 1,
    words: ["CONTRATO DE TRABAJO", "REUNIDOS", "CLÁUSULAS", "periodo de prueba", "nómina"],
  },
  "deed.pdf": {
    pages: 2,
    words: ["ESCRITURA DE COMPRAVENTA", "Ante mí", "Notario", "COMPARECEN", "OTORGAN", "Doy fe"],
  },
  "bank-statement.pdf": {
    pages: 1,
    words: ["EXTRACTO DE CUENTA", "Saldo anterior", "Saldo final", "Nómina", "Recibo"],
  },
  "utility-bill.pdf": {
    pages: 1,
    words: ["FACTURA DE ELECTRICIDAD", "CUPS", "Potencia contratada", "kWh", "Total a pagar"],
  },
};

describe("FIX-11 One document of each class", () => {
  test("each has the wording of its class", async () => {
    const fixtures = await generateFixtures();
    for (const [name, { pages, words }] of Object.entries(WORDING)) {
      const fixture = fixtures.find((f) => f.name === name);
      if (fixture === undefined) throw new Error(`${name} is not generated`);
      const extraction = await pdfiumExtractor.extract(fixture);
      if (!extraction.ok) throw new Error(`${name}: ${extraction.error}`);
      const { document } = extraction.value;
      expect(document.pages.length).toBe(pages);
      const text = document.pages.map((page) => page.text).join("\n");
      for (const word of words) expect(text).toContain(word);
      // Every company named is invented: no real name, no real template (ADR 0008).
      for (const [company] of text.matchAll(/[\p{Lu}][\p{L} ]+, S\.[AL]\./gu)) {
        expect(company).toMatch(/Ficti/);
      }
      expect(text).toContain("DOCUMENTO SINTÉTICO");
    }
  });
});

describe("FIX-12 A payslip as payroll software prints it", () => {
  test("its rows, its NAF written 2/10 and its headings", async () => {
    const fixture = (await generateFixtures()).find((f) => f.name === "payslip-dense.pdf");
    if (fixture === undefined) throw new Error("payslip-dense.pdf is not generated");
    const extraction = await pdfiumExtractor.extract(fixture);
    if (!extraction.ok) throw new Error(extraction.error);
    const { document } = extraction.value;
    const text = document.pages.map((page) => page.text).join("\n");
    expect(text).toContain("DOCUMENTO SINTÉTICO");
    expect(text).toMatch(/Nº afiliación a la Seg\. Social\n *99 \d{10}/);
    expect(text).toMatch(/Código cuenta cotización +99 \d{9}/);
    expect(text).toMatch(/Población +28013-MADRID/);
    for (const decoy of DENSE_PAYSLIP_DECOYS) expect(text).toContain(decoy);
    // The values are the ones recorded (FIX-02); no rule takes a decoy for a name.
    const named = detect(document).filter(({ type }) => NAMES.includes(type));
    for (const { text: value } of named) {
      for (const decoy of DENSE_PAYSLIP_DECOYS) expect(value).not.toContain(decoy);
    }
    expect(fixture.values.map(({ type }) => type).sort()).toEqual(
      (["CIF", "CONTRIBUTION_ACCOUNT", "NAF", "NIF"] as DrawnValue["type"][]).sort(),
    );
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
