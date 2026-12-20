import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import type { EntityDetector } from "../../detection/index.ts";
import { detect, ruleDetector } from "../../detection/index.ts";
import {
  extractorByExtension,
  type InputFile,
  type TextExtractor,
} from "../../extraction/index.ts";
import { plainTextExtractor } from "../../extraction/infrastructure/plain-text/plain-text-extractor.ts";
import type { Hasher } from "../../pseudonymization/index.ts";
import { nodeHasher } from "../../pseudonymization/infrastructure/crypto/node-hasher.ts";
import { ok } from "../../shared/result.ts";
import { anonymizeDocuments } from "./anonymize-documents.ts";

const ROOT = join(import.meta.dir, "..", "..", "..");
const TEST_KEY = Uint8Array.from({ length: 32 }, (_, index) => index);
const TEST_KEY_HEX = Buffer.from(TEST_KEY).toString("hex");
const MORNING = "2026-12-10T09:00:00.000Z";
const EVENING = "2026-12-10T21:00:00.000Z";

const input = (name: string, content: string | Uint8Array): InputFile => ({
  name,
  bytes: typeof content === "string" ? new TextEncoder().encode(content) : content,
});

/** What OCR writes for a word it could not read (spec OCR). */
const UNREADABLE_WORD = "<UNREADABLE>";

const NOT_UTF8 = Uint8Array.from([0x41, 0xff, 0xfe, 0x42]);

/** Stands for PDFium: pages are separated by a bar in the bytes, and an empty one has no text. */
const pagesExtractor: TextExtractor = {
  extract: async ({ bytes }) => {
    const pages = new TextDecoder().decode(bytes).split("|");
    return ok({
      document: { pages: pages.map((text, index) => ({ number: index + 1, text })) },
      extractor: "fake-pdf 1.0",
      pagesWithoutText: pages.flatMap((text, index) => (text === "" ? [index + 1] : [])),
      pagesReadByOcr: [],
      unreadableWords: 0,
    });
  },
};

async function run(
  inputs: InputFile[],
  {
    generatedAt = MORNING,
    hasher = nodeHasher,
    detector = ruleDetector,
    extractor = pagesExtractor,
  }: {
    generatedAt?: string;
    hasher?: Hasher;
    detector?: EntityDetector;
    extractor?: TextExtractor;
  } = {},
) {
  const files = new Map<string, string>();
  const result = await anonymizeDocuments(
    inputs,
    {
      extractor: extractorByExtension({
        ".txt": plainTextExtractor,
        ".md": plainTextExtractor,
        ".pdf": extractor,
      }),
      detector,
      hasher,
      writer: {
        write: async ({ name, content }) => {
          files.set(name, content);
        },
      },
    },
    { key: TEST_KEY, toolVersion: "0.0.0", generatedAt },
  );
  return { result, files };
}

const payslip = async () => {
  const text = await Bun.file(join(ROOT, "test/fixtures/plain-text/payslip.txt")).text();
  return { text, file: input("payslip.txt", text) };
};

/** The token written for the n-th entity of a document called renta. */
const tokenOf = (files: Map<string, string>, index: number) => {
  return json(files, "renta.json").entities[index].token;
};

const json = (files: Map<string, string>, name: string) => JSON.parse(files.get(name) ?? "null");

describe("pipeline", () => {
  test("PIP-01 golden files", async () => {
    const { file } = await payslip();
    const { files } = await run([file]);
    expect([...files.keys()].sort()).toEqual([
      "payslip.json",
      "payslip.manifest.json",
      "payslip.md",
    ]);
    if (process.env["UPDATE_GOLDEN"]) {
      for (const [name, content] of files)
        await Bun.write(join(ROOT, "test/golden", name), content);
    }
    for (const [name, content] of files) {
      expect(content).toBe(await Bun.file(join(ROOT, "test/golden", name)).text());
    }
  });

  test("PIP-01 the fixture has every type that rules detect", async () => {
    const { text } = await payslip();
    const types = new Set<string>(detect({ pages: [{ number: 1, text }] }).map(({ type }) => type));
    expect([...types].sort()).toEqual(
      [
        "CIF",
        "CUPS",
        "DATE_OF_BIRTH",
        "EMAIL",
        "IBAN",
        "NAF",
        "NIE",
        "NIF",
        "ORGANIZATION",
        "PERSON",
        "PHONE",
        "POSTCODE",
      ].sort(),
    );
  });

  test("PIP-02 same input, same output", async () => {
    const { file } = await payslip();
    const first = (await run([file], { generatedAt: MORNING })).files;
    const second = (await run([file], { generatedAt: EVENING })).files;
    expect(first.size).toBe(3);
    expect(second.get("payslip.md")).toBe(first.get("payslip.md") as string);
    expect(second.get("payslip.json")).toBe(first.get("payslip.json") as string);
    expect(json(second, "payslip.manifest.json")).toEqual({
      ...json(first, "payslip.manifest.json"),
      generatedAt: EVENING,
    });
  });

  test("PIP-03 no original value in the output", async () => {
    const { text, file } = await payslip();
    const { files } = await run([file]);
    expect(files.size).toBe(3);
    const entities = detect({ pages: [{ number: 1, text }] });
    for (const content of files.values()) {
      for (const entity of entities) expect(content).not.toContain(entity.text);
    }
  });

  test.each(["Total a ingresar: 1.234,56 €\r\n", ""])(
    "PIP-04 nothing to replace: %j",
    async (text) => {
      const { result, files } = await run([input("a.txt", text)]);
      expect(files.get("a.md")).toBe(text);
      expect(json(files, "a.json")).toEqual({
        classification: { class: "other", method: "none" },
        entities: [],
        pagesReadByOcr: [],
        pagesWithoutText: [],
        schemaVersion: 1,
        unreadableWords: 0,
      });
      expect(result).toEqual({
        ok: true,
        value: [
          {
            status: "done",
            name: "a.txt",
            entities: 0,
            notValidated: 0,
            pagesWithoutText: [],
            pagesReadByOcr: [],
            unreadableWords: 0,
          },
        ],
      });
    },
  );

  test("PIP-05 one document fails", async () => {
    const { result, files } = await run([input("a.txt", "12345678A"), input("b.txt", NOT_UTF8)]);
    expect([...files.keys()].sort()).toEqual(["a.json", "a.manifest.json", "a.md"]);
    expect(result).toEqual({
      ok: true,
      value: [
        {
          status: "done",
          name: "a.txt",
          entities: 1,
          notValidated: 1,
          pagesWithoutText: [],
          pagesReadByOcr: [],
          unreadableWords: 0,
        },
        { status: "failed", name: "b.txt", reason: "not valid UTF-8" },
      ],
    });
  });

  test("PIP-06 byte order mark", async () => {
    const { files } = await run([input("a.txt", "﻿12345678Z")]);
    expect(files.get("a.md")).toBe("<NIF_6daa784a6ada>");
    expect(json(files, "a.json").entities).toMatchObject([{ start: 0, end: 9 }]);
  });

  test.each([
    ["renta.txt", "renta.md", "renta.md"],
    ["renta.txt", "Renta.md", "Renta.md"],
    ["renta.txt", "renta.manifest.txt", "renta.manifest.json"],
  ])("PIP-07, PIP-08 two inputs, one output: %s and %s", async (first, second, output) => {
    const { result, files } = await run([input(first, "a"), input(second, "b")]);
    expect(result).toEqual({
      ok: false,
      error: { message: `${first} and ${second} would both write ${output}` },
    });
    expect(files.size).toBe(0);
  });

  test("PIP-09 personal data in the file name", async () => {
    const { result, files } = await run([input("nomina-12345678Z.txt", "a"), input("b.txt", "b")]);
    expect(result).toMatchObject({
      ok: true,
      value: [
        {
          status: "failed",
          name: "nomina-12345678Z.txt",
          reason: "the file name contains personal data; rename the file",
        },
        { status: "done", name: "b.txt" },
      ],
    });
    expect([...files.keys()].sort()).toEqual(["b.json", "b.manifest.json", "b.md"]);
  });

  test("PIP-11 a name in the file name", async () => {
    const shown: string[] = [];
    const detector: EntityDetector = {
      detect: async (document) => {
        const found = await ruleDetector.detect(document);
        for (const { number, text } of document.pages) {
          shown.push(text);
          const start = text.indexOf("Lucia Fernandez");
          if (start >= 0) {
            found.push({
              type: "PERSON",
              span: { page: number, start, end: start + 15 },
              text: "Lucia Fernandez",
              normalized: "LUCIAFERNANDEZ",
              source: "ner",
              validated: false,
            });
          }
        }
        return found;
      },
    };
    const names = ["Lucia Fernandez carta.txt", "nomina_lucia_fernandez.txt"];
    const { result, files } = await run(
      names.map((name) => input(name, "a")),
      { detector },
    );
    expect(result).toMatchObject({
      ok: true,
      value: names.map((name) => ({
        status: "failed",
        name,
        reason: "the file name contains personal data; rename the file",
      })),
    });
    expect(files.size).toBe(0);
    expect(shown).toContain("Lucia Fernandez Carta");
    expect(shown).toContain("Nomina Lucia Fernandez");
  });

  test("PIP-13 an organization in the file name", async () => {
    const detector: EntityDetector = {
      detect: async (document) => {
        const found = await ruleDetector.detect(document);
        for (const { number, text } of document.pages) {
          const start = text.indexOf("Mercadona");
          if (start >= 0) {
            found.push({
              type: "ORGANIZATION",
              span: { page: number, start, end: start + 9 },
              text: "Mercadona",
              normalized: "MERCADONA",
              source: "ner",
              validated: false,
            });
          }
        }
        return found;
      },
    };
    const { result, files } = await run([input("nomina_mercadona.txt", "a")], { detector });
    expect(result).toMatchObject({
      ok: true,
      value: [{ status: "done", name: "nomina_mercadona.txt" }],
    });
    expect([...files.keys()].sort()).toEqual([
      "nomina_mercadona.json",
      "nomina_mercadona.manifest.json",
      "nomina_mercadona.md",
    ]);
  });

  test("PIP-14 document words in the file name are not a person", async () => {
    const detector: EntityDetector = {
      detect: async (document) => {
        const found = await ruleDetector.detect(document);
        for (const { number, text } of document.pages) {
          for (const value of ["Payslip Dense", "Lucia Fernandez"]) {
            const start = text.indexOf(value);
            if (start < 0) continue;
            found.push({
              type: "PERSON",
              span: { page: number, start, end: start + value.length },
              text: value,
              normalized: value.toUpperCase(),
              source: "ner",
              validated: false,
            });
          }
        }
        return found;
      },
    };
    const names = ["payslip-dense.txt", "nomina_lucia_fernandez.txt"];
    const { result } = await run(
      names.map((name) => input(name, "a")),
      { detector },
    );
    expect(result).toMatchObject({
      ok: true,
      value: [
        { status: "done", name: names[0] },
        { status: "failed", name: names[1] },
      ],
    });
  });

  test("PIP-10 the manifest identifies the input", async () => {
    const { files } = await run([input("a.txt", "uno"), input("b.txt", "dos")]);
    const [a, b] = [json(files, "a.manifest.json"), json(files, "b.manifest.json")];
    expect(a.inputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a.inputSha256).not.toBe(b.inputSha256);
    expect(files.get("a.manifest.json")).not.toContain(TEST_KEY_HEX);
  });

  test("PIP-10 the hash covers the byte order mark", async () => {
    const { files } = await run([input("a.txt", "uno"), input("b.txt", "﻿uno")]);
    const [a, b] = [json(files, "a.manifest.json"), json(files, "b.manifest.json")];
    expect(a.inputSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(a.inputSha256).not.toBe(b.inputSha256);
  });

  test("EXT-08 pages are marked, and the report says which have no text", async () => {
    const bytes = "Nombre 12345678Z||Otro 00000000T";
    const { result, files } = await run([input("renta.pdf", bytes)]);
    const token = json(files, "renta.json").entities;
    expect(files.get("renta.md")).toBe(
      [
        "<!-- page 1 -->",
        `Nombre ${tokenOf(files, 0)}`,
        "",
        "<!-- page 2 -->",
        "",
        "",
        "<!-- page 3 -->",
        `Otro ${tokenOf(files, 1)}`,
      ].join("\n"),
    );
    expect(token).toMatchObject([{ page: 1 }, { page: 3 }]);
    expect(json(files, "renta.json").pagesWithoutText).toEqual([2]);
    expect(result).toMatchObject({
      ok: true,
      value: [{ status: "done", name: "renta.pdf", pagesWithoutText: [2] }],
    });
  });

  test("OCR-07 the report says which pages OCR read and how many words it could not", async () => {
    const scanned: TextExtractor = {
      extract: async () =>
        ok({
          document: { pages: [{ number: 1, text: `Nombre ${UNREADABLE_WORD}` }] },
          extractor: "fake-pdf 1.0; fake-ocr 1.0",
          pagesWithoutText: [],
          pagesReadByOcr: [1],
          unreadableWords: 1,
        }),
    };
    const { result, files } = await run([input("nomina.pdf", "")], { extractor: scanned });
    expect(json(files, "nomina.json")).toMatchObject({ pagesReadByOcr: [1], unreadableWords: 1 });
    expect(files.get("nomina.md")).toBe(`Nombre ${UNREADABLE_WORD}`);
    expect(result).toMatchObject({
      ok: true,
      value: [{ status: "done", pagesReadByOcr: [1], unreadableWords: 1 }],
    });
  });

  test("EXT-08 one page has no mark", async () => {
    const { files } = await run([input("renta.pdf", "Nombre 12345678Z")]);
    expect(files.get("renta.md")).toBe(`Nombre ${tokenOf(files, 0)}`);
  });

  test("EXT-14 the manifest says what read the text", async () => {
    const { files } = await run([input("a.txt", "uno"), input("b.PDF", "dos")]);
    expect(json(files, "a.manifest.json").textExtractor).toBe("plain-text");
    expect(json(files, "b.manifest.json").textExtractor).toBe("fake-pdf 1.0");
  });

  test("CLS-11 the report says the class of the document and what decided it", async () => {
    const { file } = await payslip();
    const { files } = await run([file, input("receta.txt", "Tortilla de patatas")]);
    expect(json(files, "payslip.json").classification).toEqual({
      class: "payslip",
      method: "rule",
      phrases: ["liquido a percibir", "total devengado"],
    });
    expect(json(files, "receta.json").classification).toEqual({ class: "other", method: "none" });
  });

  test("CLS-12 the manifest says which fingerprints classified it", async () => {
    const { files } = await run([input("a.txt", "uno")]);
    expect(json(files, "a.manifest.json")).toMatchObject({
      fingerprintsVersion: 1,
      schemaVersion: 1,
    });
  });

  test("PIP-12 a file type nobody reads fails on its own", async () => {
    const { result, files } = await run([input("a.docx", "uno"), input("b.txt", "dos")]);
    expect(result).toMatchObject({
      ok: true,
      value: [
        { status: "failed", name: "a.docx", reason: "unsupported file type" },
        { status: "done", name: "b.txt" },
      ],
    });
    expect([...files.keys()].sort()).toEqual(["b.json", "b.manifest.json", "b.md"]);
  });

  test("PSE-07 a collision between documents writes nothing", async () => {
    const hasher: Hasher = { ...nodeHasher, hmacSha256: () => "0".repeat(64) };
    const { result, files } = await run(
      [input("a.txt", "12345678Z"), input("b.txt", "00000000T"), input("c.txt", "nada")],
      { hasher },
    );
    expect(result).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("Token collision in type NIF.") },
    });
    expect(files.size).toBe(0);
  });
});

describe("verification and model detection", () => {
  // Finds "Ficticio" only in the text of a document, not in its file name.
  const fakeNer: EntityDetector = {
    detect: async ({ pages }) =>
      pages[0]?.text.includes("Ficticio")
        ? [
            {
              type: "PERSON" as const,
              span: { page: 1, start: 5, end: 12 },
              text: "Ficticio",
              normalized: "FICTICIO",
              source: "ner" as const,
              validated: false,
            },
          ]
        : [],
  };

  test("VER-02 fails a document whose output still holds a known value, and writes nothing", async () => {
    const files = new Map<string, string>();
    // The detector reports "Ficticio" at the wrong offsets, so replacement cuts the wrong text.
    const result = await anonymizeDocuments(
      [input("a.txt", "Hola Ficticio Ficticio")],
      {
        extractor: extractorByExtension({ ".txt": plainTextExtractor }),
        detector: fakeNer,
        hasher: nodeHasher,
        writer: { write: async ({ name, content }) => void files.set(name, content) },
      },
      { key: TEST_KEY, toolVersion: "0.0.0", generatedAt: MORNING },
    );
    expect(result.ok && result.value[0]).toMatchObject({
      status: "failed",
      reason: expect.stringContaining("verification failed"),
    });
    expect(files.size).toBe(0);
  });

  test("VER-04 the message says a value was found only in another document", async () => {
    const files = new Map<string, string>();
    const detector: EntityDetector = {
      detect: async (document) => {
        const text = document.pages[0]?.text ?? "";
        return text.startsWith("Alta")
          ? [
              {
                type: "PERSON" as const,
                span: { page: 1, start: 5, end: 13 },
                text: "Ficticio",
                normalized: "FICTICIO",
                source: "ner" as const,
                validated: false,
              },
            ]
          : [];
      },
    };
    const result = await anonymizeDocuments(
      [input("a.txt", "Alta Ficticio"), input("b.txt", "Baja Ficticio")],
      {
        extractor: extractorByExtension({ ".txt": plainTextExtractor }),
        detector,
        hasher: nodeHasher,
        writer: { write: async ({ name, content }) => void files.set(name, content) },
      },
      { key: TEST_KEY, toolVersion: "0.0.0", generatedAt: MORNING },
    );
    expect(result.ok && result.value.map(({ status }) => status)).toEqual(["done", "failed"]);
    expect(result.ok && result.value[1]).toMatchObject({
      reason: expect.stringContaining("(1 found only in other documents of the run)"),
    });
    expect([...files.keys()].some((name) => name.startsWith("b."))).toBe(false);
  });

  test("NER-08 an entity from a model is replaced like any other", async () => {
    const files = new Map<string, string>();
    const detector: EntityDetector = {
      detect: async (document) =>
        (await fakeNer.detect(document)).map((entity) => ({
          ...entity,
          span: { page: 1, start: 5, end: 13 },
        })),
    };
    const result = await anonymizeDocuments(
      [input("a.txt", "Hola Ficticio")],
      {
        extractor: extractorByExtension({ ".txt": plainTextExtractor }),
        detector,
        hasher: nodeHasher,
        writer: { write: async ({ name, content }) => void files.set(name, content) },
      },
      { key: TEST_KEY, toolVersion: "0.0.0", generatedAt: MORNING, models: ["fake@1"] },
    );
    expect(result.ok && result.value[0]?.status).toBe("done");
    expect(files.get("a.md")).toMatch(/^Hola <PERSON_[0-9a-f]{12}>$/);
    expect(files.get("a.manifest.json")).toContain("fake@1");
  });
});
