import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Step 1 of getting the model, with a file on disk standing for the download (spec LLM-01).

const SCRIPT = join(import.meta.dir, "..", "..", "tools", "llm", "fetch.sh");
let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "anonymizer-fetch-"));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

async function fetchModel(content: string, expected: string) {
  const spec = join(folder, "spec");
  const files = join(folder, "files");
  await Bun.write(
    join(spec, "llm.env"),
    `LLM_FILE=model.gguf\nLLM_URL=file://${join(folder, "remote.gguf")}\n`,
  );
  await Bun.write(join(spec, "llm.sha256"), `${expected}  model.gguf\n`);
  await writeFile(join(folder, "remote.gguf"), content);
  const child = Bun.spawn(["sh", SCRIPT], {
    env: { ...process.env, SPEC: spec, FILES: files },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  const kept = await readdir(files).catch(() => []);
  return { code, stdout, stderr, kept };
}

const sha256 = (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex");

describe("LLM-01 the model is the pinned one", () => {
  test("LLM-01 a file that matches is kept", async () => {
    const run = await fetchModel("weights", sha256("weights"));
    expect(run.code).toBe(0);
    expect(run.kept).toEqual(["model.gguf"]);
    expect(run.stdout).toContain("ok: model.gguf matches models/llm.sha256");
  });

  test("LLM-01 a file that does not match fails, names the file and is not kept", async () => {
    const run = await fetchModel("other weights", sha256("weights"));
    expect(run.code).toBe(1);
    expect(run.stderr).toContain("FAIL: model.gguf does not match models/llm.sha256");
    expect(run.kept).toEqual([]);
  });
});
