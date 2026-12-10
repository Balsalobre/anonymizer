import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { KeyStore } from "../../../application/ports.ts";
import { err, ok } from "../../../domain/result.ts";

const KEY_FILE = /^[0-9a-f]{64}(?:\r?\n)?$/i;

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && "code" in error && error.code === code;

/** A key per file: 64 hex characters and an optional final line break (PSE). */
export const fileKeyStore: KeyStore = {
  async read(location) {
    let content: string;
    try {
      content = await readFile(location, "utf8");
    } catch (error) {
      if (hasCode(error, "ENOENT")) return err("missing");
      throw error;
    }
    return KEY_FILE.test(content) ? ok(Buffer.from(content.slice(0, 64), "hex")) : err("malformed");
  },

  async create(location) {
    const key = randomBytes(32);
    await mkdir(dirname(location), { recursive: true });
    try {
      // `wx` fails if the file exists. Checking first would leave a gap between the two.
      await writeFile(location, `${key.toString("hex")}\n`, { flag: "wx", mode: 0o600 });
    } catch (error) {
      if (hasCode(error, "EEXIST")) return err("exists");
      throw error;
    }
    return ok(key);
  },
};
