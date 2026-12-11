import type { Stats } from "node:fs";
import { readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { InputFile } from "../../../application/ports.ts";
import { err, ok, type Result } from "../../../domain/result.ts";

export interface Input {
  /** Where the documents are: the output must be somewhere else. */
  readonly folder: string;
  /** In file name order. */
  readonly documents: readonly string[];
  readonly skipped: readonly string[];
}

const isSupported = (name: string) => /\.(?:txt|md|pdf)$/i.test(name);

/** Looks at what there is to read, without reading it. */
export async function findInput(path: string): Promise<Result<Input, "missing">> {
  const found = await statOrUndefined(path);
  if (found === undefined) return err("missing");
  if (!found.isDirectory()) {
    return ok({ folder: dirname(path), ...classify([basename(path)], isSupported) });
  }
  const entries = (await readdir(path, { withFileTypes: true })).filter((e) => !e.isDirectory());
  const files = new Set(entries.filter((entry) => entry.isFile()).map(({ name }) => name));
  return ok({
    folder: path,
    ...classify(
      entries.map(({ name }) => name),
      (name) => isSupported(name) && files.has(name),
    ),
  });
}

function classify(names: readonly string[], readable: (name: string) => boolean) {
  const sorted = [...names].sort();
  return {
    documents: sorted.filter((name) => readable(name)),
    skipped: sorted.filter((name) => !readable(name)),
  };
}

export function readDocuments({ folder, documents }: Input): Promise<InputFile[]> {
  return Promise.all(
    documents.map(async (name) => ({ name, bytes: await readFile(join(folder, name)) })),
  );
}

/**
 * Whether a path, which may not exist yet, is a folder or anything inside it. Folders are compared
 * by their identity on disk: on Windows and macOS, `data` and `DATA` are the same one.
 */
export async function isInside(path: string, folder: string): Promise<boolean> {
  const target = await identity(folder);
  let current = await nearestExisting(resolve(path));
  while ((await identity(current)) !== target) {
    const parent = dirname(current);
    if (parent === current) return false;
    current = parent;
  }
  return true;
}

async function identity(path: string): Promise<string> {
  const { dev, ino } = await stat(path, { bigint: true });
  return `${dev}:${ino}`;
}

/** The deepest folder of a path that exists, with symbolic links followed. */
async function nearestExisting(path: string): Promise<string> {
  try {
    return await realpath(path);
  } catch (error) {
    const parent = dirname(path);
    if (!isMissing(error) || parent === path) throw error;
    return nearestExisting(parent);
  }
}

async function statOrUndefined(path: string): Promise<Stats | undefined> {
  try {
    return await stat(path);
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

const isMissing = (error: unknown) =>
  error instanceof Error &&
  "code" in error &&
  (error.code === "ENOENT" || error.code === "ENOTDIR");
