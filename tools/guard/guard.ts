import { readdir } from "node:fs/promises";
import { extname, join } from "node:path";
import { FIXTURES_FOLDER, type Fixture } from "../fixtures/fixtures.ts";

export interface ForbiddenFile {
  /** Relative to the folder that was checked, with `/`. */
  readonly path: string;
  readonly reason: string;
}

type Kind = "pdf" | "image" | "office" | "email";

/** They never enter git: `.gitignore` excludes them, and CI checks it. */
const NOT_IN_GIT = new Set([".git", "data", "keys", "node_modules", "out"]);
const IMAGES_FOLDER = "docs/";
const HEAD_BYTES = 1024;

const EXTENSIONS: Record<Kind, readonly string[]> = {
  pdf: [".pdf"],
  image: "bmp gif heic heif jpeg jpg png svg tif tiff webp".split(" ").map((e) => `.${e}`),
  office: "doc docm docx odp ods odt ppt pptm pptx rtf xls xlsm xlsx"
    .split(" ")
    .map((e) => `.${e}`),
  email: [".eml", ".msg"],
};

/** Beginnings of files, in hexadecimal. */
const SIGNATURES: Partial<Record<Kind, RegExp>> = {
  // PNG, JPEG, GIF, TIFF, WebP and HEIC. BMP has only two letters, too few to tell.
  image:
    /^(89504e47|ffd8ff|47494638|49492a00|4d4d002a|52494646.{8}57454250|.{8}66747970(6865|6d6966))/,
  // Any ZIP, which is what modern formats are inside; the older binary format; and RTF.
  office: /^(504b0304|d0cf11e0|7b5c727466)/,
};

const TEXT_SIGNATURES: Partial<Record<Kind, RegExp>> = {
  // A PDF may start with some rubbish: readers accept its header anywhere in the first KB.
  pdf: /%PDF-\d/,
  email: /^(Delivered-To|MIME-Version|Message-ID|Received|Return-Path): /i,
};

/** Files that could be somebody's real document (ADR 0008), in order. */
export async function findForbiddenFiles(
  root: string,
  fixtures: readonly Fixture[],
): Promise<ForbiddenFile[]> {
  const generated = new Map(
    fixtures.map(({ name, bytes }) => [`${FIXTURES_FOLDER}/${name}`, bytes]),
  );
  const found: ForbiddenFile[] = [];
  for (const path of (await filesIn(root)).sort()) {
    const reason = path.startsWith(`${FIXTURES_FOLDER}/`)
      ? await reasonAsFixture(join(root, path), generated.get(path))
      : await reasonElsewhere(join(root, path), path);
    if (reason) found.push({ path, reason });
  }
  return found;
}

async function filesIn(root: string, folder = ""): Promise<string[]> {
  const entries = await readdir(join(root, folder), { withFileTypes: true });
  const files = entries.map(async (entry) => {
    const path = `${folder}${entry.name}`;
    if (entry.isDirectory()) return NOT_IN_GIT.has(entry.name) ? [] : filesIn(root, `${path}/`);
    return entry.isFile() ? [path] : [];
  });
  return (await Promise.all(files)).flat();
}

async function reasonAsFixture(file: string, expected?: Uint8Array): Promise<string | undefined> {
  if (expected && Buffer.from(await Bun.file(file).bytes()).equals(expected)) return undefined;
  return "not what the fixture generator writes";
}

async function reasonElsewhere(file: string, path: string): Promise<string | undefined> {
  const head = Buffer.from(await Bun.file(file).slice(0, HEAD_BYTES).bytes());
  const extension = extname(path).toLowerCase();
  const kinds = (Object.keys(EXTENSIONS) as Kind[]).filter(
    (kind) =>
      EXTENSIONS[kind].includes(extension) ||
      SIGNATURES[kind]?.test(head.toString("hex")) ||
      TEXT_SIGNATURES[kind]?.test(head.toString("latin1")),
  );
  const forbidden = kinds.find((kind) => kind !== "image" || !path.startsWith(IMAGES_FOLDER));
  return forbidden && `it looks like a real document (${forbidden})`;
}
