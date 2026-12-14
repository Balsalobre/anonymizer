import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { makePdf, put } from "../../../../test/support/pdf.ts";
import { isUnreadable, PDFIUM_VERSION, pdfiumExtractor } from "./pdfium-extractor.ts";

async function read(bytes: Uint8Array) {
  return pdfiumExtractor.extract({ name: "renta.pdf", bytes });
}

async function pages(bytes: Uint8Array): Promise<string[]> {
  const extraction = await read(bytes);
  if (!extraction.ok) throw new Error(extraction.error);
  return extraction.value.document.pages.map(({ text }) => text);
}

describe("pdfiumExtractor", () => {
  test("EXT-01 a label and a value drawn apart read as one line", async () => {
    const bytes = await makePdf((doc) => {
      // Drawn column by column: file order is not reading order.
      put(doc, "NIF", 60, 100);
      put(doc, "Código postal", 60, 120);
      put(doc, "12345678Z", 260, 100);
      put(doc, "28013", 260, 120);
    });
    expect(await pages(bytes)).toEqual(["NIF   12345678Z\nCódigo postal   28013"]);
  });

  test("EXT-02 letter spacing and a baseline one point off", async () => {
    const bytes = await makePdf((doc) => {
      doc.text("CIF: B123", 60, 100, { lineBreak: false, characterSpacing: 1.5 });
      put(doc, "Importe: 1.234,56", 260, 101);
    });
    expect(await pages(bytes)).toEqual(["CIF: B123   Importe: 1.234,56"]);
  });

  test("EXT-03 one box per character", async () => {
    const bytes = await makePdf((doc) => {
      [..."87654321X"].forEach((character, index) => {
        put(doc, character, 60 + index * 14, 100);
      });
      [..."abcd"].forEach((character, index) => {
        put(doc, character, 60 + index * 14, 140);
      });
    });
    expect(await pages(bytes)).toEqual(["87654321X\na b c d"]);
  });

  test.each([90, 270])("EXT-04 text turned %d degrees goes after the rest", async (degrees) => {
    const bytes = await makePdf((doc) => {
      doc.rotate(degrees, { origin: [30, 500] });
      put(doc, "NIF 11111111H", 30, 500);
      doc.rotate(-degrees, { origin: [30, 500] });
      put(doc, "Renta 2025", 100, 100);
    });
    expect(await pages(bytes)).toEqual(["Renta 2025\nNIF 11111111H"]);
  });

  test("hidden text is text", async () => {
    const bytes = await makePdf((doc) => {
      doc.fillColor("white");
      put(doc, "NIF 12345678Z", 60, 100);
    });
    expect(await pages(bytes)).toEqual(["NIF 12345678Z"]);
  });

  test("EXT-08 several pages, one of them blank", async () => {
    const bytes = await makePdf((doc) => {
      put(doc, "NIF 12345678Z", 60, 100);
      doc.addPage();
      doc.addPage();
      put(doc, "NIF 00000000T", 60, 100);
    });
    const extraction = await read(bytes);
    expect(extraction).toMatchObject({ ok: true, value: { pagesWithoutText: [2] } });
    expect(await pages(bytes)).toEqual(["NIF 12345678Z", "", "NIF 00000000T"]);
  });

  test("EXT-09 without OCR, a page with only a drawing has no text", async () => {
    const bytes = await makePdf((doc) => {
      doc.rect(50, 50, 200, 200).stroke();
    });
    // The application always reads with OCR, and then the message is that of OCR-08.
    expect(await read(bytes)).toEqual({
      ok: false,
      error: "no text in this PDF; scanned documents are not supported yet",
    });
  });

  test("EXT-10 a password-protected PDF", async () => {
    const bytes = await makePdf((doc) => put(doc, "NIF 12345678Z", 60, 100), {
      userPassword: "secreto",
    });
    expect(await read(bytes)).toEqual({
      ok: false,
      error: "the PDF is password-protected; save a copy without a password",
    });
  });

  test.each([
    ["a text file", new TextEncoder().encode("NIF 12345678Z")],
    ["a broken PDF", new TextEncoder().encode("%PDF-1.7\nnot a pdf")],
    ["an empty file", new Uint8Array()],
  ])("EXT-10 %s is not a valid PDF", async (_, bytes) => {
    expect(await read(bytes)).toEqual({ ok: false, error: "not a valid PDF" });
  });

  test("EXT-11 a fillable field with a value", async () => {
    const bytes = await makePdf((doc) => {
      doc.initForm();
      put(doc, "NIF", 60, 100);
      doc.formText("nif", 120, 95, 150, 20, { value: "12345678Z" });
    });
    expect(await read(bytes)).toEqual({
      ok: false,
      error: "the PDF has fillable fields; print it to a new PDF first",
    });
  });

  test("EXT-11 a fillable field with no value", async () => {
    const bytes = await makePdf((doc) => {
      doc.initForm();
      put(doc, "NIF", 60, 100);
      doc.formText("nif", 120, 95, 150, 20);
    });
    expect(await pages(bytes)).toEqual(["NIF"]);
  });

  test("EXT-13 the metadata is not read", async () => {
    const bytes = await makePdf((doc) => put(doc, "Renta 2025", 60, 100), {
      info: { Author: "Persona Ficticia", Title: "Renta de Persona Ficticia" },
    });
    expect(new TextDecoder("latin1").decode(bytes)).toContain("Persona Ficticia");
    const extraction = await read(bytes);
    expect(JSON.stringify(extraction)).not.toContain("Persona Ficticia");
  });

  test("the version it reports is the one installed", async () => {
    const root = join(import.meta.dir, "..", "..", "..", "..");
    const installed = JSON.parse(
      await readFile(join(root, "node_modules/@embedpdf/pdfium/package.json"), "utf8"),
    );
    expect(installed.version).toBe(PDFIUM_VERSION);
    const bytes = await makePdf((doc) => put(doc, "Renta", 60, 100));
    expect(await read(bytes)).toMatchObject({
      ok: true,
      value: { extractor: `pdfium ${PDFIUM_VERSION}` },
    });
  });
});

describe("isUnreadable", () => {
  const withUnknown = (unknown: number) => [
    ...Array<string>(100 - unknown).fill("a"),
    ...Array<string>(unknown).fill("�"),
  ];

  test.each([
    [0, false],
    [5, false],
    [6, true],
  ])("EXT-12 %d of 100 characters cannot be identified", (unknown, expected) => {
    expect(isUnreadable(withUnknown(unknown))).toBe(expected);
  });

  test("a page with no characters is readable", () => {
    expect(isUnreadable([])).toBe(false);
  });
});
