import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FIXTURES_FOLDER, generateFixtures } from "../fixtures/fixtures.ts";
import { findForbiddenFiles } from "./guard.ts";

const REPOSITORY = join(import.meta.dir, "..", "..");
// Split, so that the guard does not take this very file for a PDF.
const PDF = `%${"PDF-1.7"}\n`;
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]);
const fixtures = await generateFixtures();

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "guard-"));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const put = (name: string, content: string | Uint8Array = "x") =>
  Bun.write(join(folder, name), content);
const putFixtures = async () => {
  for (const { name, bytes } of fixtures) await put(`${FIXTURES_FOLDER}/${name}`, bytes);
};
const guard = async () => (await findForbiddenFiles(folder, fixtures)).map(({ path }) => path);

describe("FIX-04 A file that should not be there", () => {
  test("by extension or by first bytes, all are named", async () => {
    await put("docs/renta.pdf");
    await put("src/foto.jpg");
    await put("test/x.docx");
    await put("notes.txt", PDF);
    expect(await guard()).toEqual(["docs/renta.pdf", "notes.txt", "src/foto.jpg", "test/x.docx"]);
  });

  test("a disguised extension in capitals, an email, or a PDF that says it is an image", async () => {
    await put("a.PDF");
    await put("b.eml");
    await put("c.md", JPEG);
    await put("d", "Received: from mail.example.com\n");
    await put("docs/e.png", `\n\n${PDF}`);
    await put("docs/f.png", "PK\x03\x04");
    expect(await guard()).toEqual(["a.PDF", "b.eml", "c.md", "d", "docs/e.png", "docs/f.png"]);
  });
});

describe("FIX-05 Files that may be there", () => {
  test("images in docs, ignored folders and the fixtures", async () => {
    await putFixtures();
    await put("docs/diagram.png", Uint8Array.from([0x89, 0x50, 0x4e, 0x47]));
    for (const ignored of ["data", "out", "keys", "node_modules"]) await put(`${ignored}/x.pdf`);
    await put("src/main.ts", "const name = 'renta.pdf';");
    await put("empty.txt", "");
    expect(await guard()).toEqual([]);
  });
});

describe("FIX-06 A fixture that was not generated", () => {
  test("one PDF more", async () => {
    await putFixtures();
    await put(`${FIXTURES_FOLDER}/renta.pdf`, PDF);
    expect(await guard()).toEqual([`${FIXTURES_FOLDER}/renta.pdf`]);
  });

  test("one changed byte", async () => {
    await putFixtures();
    const changed = Uint8Array.from(fixtures[0]?.bytes ?? []);
    changed[changed.length - 100] = (changed.at(-100) ?? 0) ^ 1;
    const path = `${FIXTURES_FOLDER}/${fixtures[0]?.name}`;
    await put(path, changed);
    expect(await guard()).toEqual([path]);
  });
});

describe("FIX-07 This repository", () => {
  test("passes", async () => {
    expect(await findForbiddenFiles(REPOSITORY, fixtures)).toEqual([]);
  });
});
