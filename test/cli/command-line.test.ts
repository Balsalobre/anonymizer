import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, rm, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { put as draw, makePdf } from "../support/pdf.ts";

// The real program in a process of its own: exit codes and streams are what is being tested.

const MAIN = join(import.meta.dir, "..", "..", "src", "main.ts");
const KEY = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
const WARNING =
  "Names and organizations come from a model, and addresses without a label from a list of street kinds and towns; both can miss some. Review the output before sharing it.";
const NOT_UTF8 = Uint8Array.from([0x41, 0xff, 0xfe, 0x42]);

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "anonymizer-"));
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

async function anonymizer(...args: string[]) {
  const child = Bun.spawn([process.execPath, MAIN, ...args], {
    cwd: folder,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { code, stdout, stderr };
}

const path = (name: string) => join(folder, name);
const put = (name: string, content: string | Uint8Array = "nada") => Bun.write(path(name), content);
const read = (name: string) => Bun.file(path(name)).text();
const putKey = () => put("keys/default.key", `${KEY}\n`);

async function list(name: string): Promise<string[]> {
  try {
    return (await readdir(path(name))).sort();
  } catch {
    return [];
  }
}

describe("run", () => {
  test("PIP-11 a name in the file name, with the real model", async () => {
    await putKey();
    await put("in/Lucia Fernandez carta.txt");
    await put("in/nomina_lucia_fernandez.txt");
    await put("in/nomina.txt");
    const { code, stdout, stderr } = await anonymizer("run", "in", "out");
    const reason = "the file name contains personal data; rename the file";
    expect(code).toBe(1);
    expect(stderr).toContain(`failed Lucia Fernandez carta.txt: ${reason}`);
    expect(stderr).toContain(`failed nomina_lucia_fernandez.txt: ${reason}`);
    expect(stdout).toContain("ok nomina.txt");
    expect(await list("out")).toEqual(["nomina.json", "nomina.manifest.json", "nomina.md"]);
  }, 60000);

  test("PIP-13 ordinary words in the file name, with the real model", async () => {
    await putKey();
    const names = [
      "extracto_banco",
      "contrato_alquiler_2024",
      "carta",
      "payslip-dense",
      "payslip-scanned",
    ];
    for (const name of names) await put(`in/${name}.txt`);
    const { code, stdout, stderr } = await anonymizer("run", "in", "out");
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
    for (const name of names) expect(stdout).toContain(`ok ${name}.txt`);
    expect(await list("out")).toHaveLength(names.length * 3);
  }, 60000);

  test("CLI-01 a folder", async () => {
    await putKey();
    await put("in/b.txt", "NIF 12345678Z y 12345678A");
    await put("in/a.md");
    await put("in/foto.png");
    await put("in/sub/c.txt");
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 0,
      stdout: [
        "ok a.md: 0 entities (0 not validated)",
        "ok b.txt: 2 entities (1 not validated)",
        "skipped foto.png: unsupported file type",
        WARNING,
        "",
      ].join("\n"),
      stderr: "",
    });
    expect(await list("out")).toEqual([
      "a.json",
      "a.manifest.json",
      "a.md",
      "b.json",
      "b.manifest.json",
      "b.md",
    ]);
    expect(await read("out/b.md")).toBe("NIF <NIF_6daa784a6ada> y <NIF_64dcea40ea55>");
  });

  test("CLI-01 the manifest has the version and the time of the run", async () => {
    await putKey();
    await put("in/a.txt");
    const before = new Date().toISOString();
    await anonymizer("run", "in", "out");
    const manifest = JSON.parse(await read("out/a.manifest.json"));
    expect(manifest).toMatchObject({ toolVersion: "0.3.1", keyFingerprint: "630dcd2966c4" });
    expect(manifest.generatedAt >= before).toBe(true);
    expect(manifest.generatedAt <= new Date().toISOString()).toBe(true);
  });

  test("CLI-02 one file, and another key", async () => {
    await put("other.key", KEY.toUpperCase());
    await put("in/renta.TXT", "12345678Z");
    const { code } = await anonymizer("run", "in/renta.TXT", "new/out", "--key", "other.key");
    expect(code).toBe(0);
    expect(await list("new/out")).toEqual(["renta.json", "renta.manifest.json", "renta.md"]);
    expect(await read("new/out/renta.md")).toBe("<NIF_6daa784a6ada>");
  });

  test("CLI-03 one document fails", async () => {
    await putKey();
    await put("in/a.txt");
    await put("in/renta.txt", NOT_UTF8);
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 1,
      stdout: `ok a.txt: 0 entities (0 not validated)\n${WARNING}\n`,
      stderr: "failed renta.txt: not valid UTF-8\n",
    });
    expect(await list("out")).toEqual(["a.json", "a.manifest.json", "a.md"]);
  });

  test("CLI-03 every document fails", async () => {
    await putKey();
    await put("in/renta.txt", NOT_UTF8);
    const { code, stderr } = await anonymizer("run", "in", "out");
    expect(code).toBe(1);
    expect(stderr).toBe("failed renta.txt: not valid UTF-8\n");
    expect(await list("out")).toEqual([]);
  });

  test("CLI-04 no key", async () => {
    await put("in/a.txt");
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 2,
      stdout: "",
      stderr:
        "Key file not found: keys/default.key. Create it with: anonymizer keygen keys/default.key\n",
    });
    expect(await list(".")).toEqual(["in"]);
  });

  test.each([
    ["63 characters", KEY.slice(1)],
    ["not hex", `${KEY.slice(1)}g`],
    ["two line breaks", `${KEY}\n\n`],
    ["empty", ""],
  ])("CLI-05 malformed key: %s", async (_, content) => {
    await put("keys/default.key", content);
    await put("in/a.txt");
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 2,
      stdout: "",
      stderr: "Invalid key file: keys/default.key. Expected 64 hex characters.\n",
    });
    expect(await list("out")).toEqual([]);
  });

  test.each([
    ["in", "in"],
    ["in", "in/out"],
    ["in", "in/new/out"],
    ["in", "out/../in"],
    ["in", "link"],
    ["in/renta.md", "in"],
  ])("CLI-06 output over the input: %s to %s", async (input, output) => {
    await putKey();
    await put("in/renta.md", "12345678Z");
    await symlink(path("in"), path("link"));
    expect(await anonymizer("run", input, output)).toEqual({
      code: 2,
      stdout: "",
      stderr: "The output folder must be outside the input folder: in\n",
    });
    expect(await list("in")).toEqual(["renta.md"]);
    expect(await read("in/renta.md")).toBe("12345678Z");
  });

  test("CLI-06 a folder whose name starts like the input's is outside", async () => {
    await putKey();
    await put("in/renta.md");
    expect((await anonymizer("run", "in", "in-out")).code).toBe(0);
  });

  test.each([
    ["missing", "Input not found: missing"],
    ["empty", "No .txt, .md or .pdf files in: empty"],
    ["photos", "No .txt, .md or .pdf files in: photos"],
    ["photos/foto.png", "No .txt, .md or .pdf files in: photos/foto.png"],
  ])("CLI-07 nothing to process: %s", async (input, message) => {
    await putKey();
    await mkdir(path("empty"));
    await put("photos/foto.png");
    expect(await anonymizer("run", input, "out")).toEqual({
      code: 2,
      stdout: "",
      stderr: `${message}\n`,
    });
    expect(await list("out")).toEqual([]);
  });

  test("CLI-08 whole run fails", async () => {
    await putKey();
    await put("in/renta.txt");
    await put("in/renta.md");
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 2,
      stdout: "",
      stderr: "renta.md and renta.txt would both write renta.md\n",
    });
    expect(await list("out")).toEqual([]);
  });

  test("CLI-11 a system error", async () => {
    await putKey();
    await put("in/a.txt");
    await put("out", "a file, not a folder");
    const { code, stdout, stderr } = await anonymizer("run", "in", "out");
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
    expect(stderr).toMatch(/^Error: E[A-Z]+: .*\n$/);
    expect(await read("out")).toBe("a file, not a folder");
  });
});

describe("keygen", () => {
  test("CLI-09 creating a key", async () => {
    const first = await anonymizer("keygen", "keys/new.key");
    expect(first).toMatchObject({ code: 0, stderr: "" });
    expect(first.stdout).toMatch(
      /^Key created: keys\/new\.key \(fingerprint [0-9a-f]{12}\)\. Keep it private and backed up\.\n$/,
    );
    const key = await read("keys/new.key");
    expect(key).toMatch(/^[0-9a-f]{64}\n$/);
    expect((await stat(path("keys/new.key"))).mode & 0o777).toBe(0o600);

    expect(await anonymizer("keygen", "keys/new.key")).toEqual({
      code: 2,
      stdout: "",
      stderr: "Key file already exists: keys/new.key. It was not changed.\n",
    });
    expect(await read("keys/new.key")).toBe(key);

    await put("in/a.txt");
    expect((await anonymizer("run", "in", "out", "--key", "keys/new.key")).code).toBe(0);
  });

  test("CLI-09 two keys differ", async () => {
    await anonymizer("keygen", "a.key");
    await anonymizer("keygen", "b.key");
    expect(await read("a.key")).not.toBe(await read("b.key"));
  });
});

describe("usage", () => {
  test.each([
    [[]],
    [["delete"]],
    [["run"]],
    [["run", "in"]],
    [["run", "in", "out", "more"]],
    [["run", "", "out"]],
    [["run", "in", "out", "--verbose"]],
    [["run", "in", "out", "--key"]],
    [["run", "in", "out", "--key="]],
    [["keygen"]],
    [["keygen", "a.key", "b.key"]],
    [["keygen", "a.key", "--key", "b.key"]],
  ])("CLI-10 wrong usage: %j", async (args) => {
    const { code, stdout, stderr } = await anonymizer(...args);
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
    expect(stderr).toStartWith("Usage:\n  anonymizer run <input> <output> [--key <file>]\n");
    expect(await list(".")).toEqual([]);
  });

  test.each([[["--help"]], [["run", "--help"]]])("CLI-10 help: %j", async (args) => {
    const { code, stdout, stderr } = await anonymizer(...args);
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
    expect(stdout).toStartWith("Usage:\n  anonymizer run <input> <output> [--key <file>]\n");
  });
});

describe("PDF", () => {
  test("EXT-08 a PDF is read, and the pages without text are said", async () => {
    await putKey();
    await put(
      "in/renta.PDF",
      await makePdf((doc) => {
        draw(doc, "NIF 12345678Z", 60, 100);
        doc.addPage();
        doc.addPage();
        draw(doc, "NIF 00000000T", 60, 100);
      }),
    );
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 0,
      stdout: `ok renta.PDF: 2 entities (0 not validated); no text on pages 2\n${WARNING}\n`,
      stderr: "",
    });
    const markdown = await read("out/renta.md");
    expect(markdown).toContain("<!-- page 1 -->");
    expect(markdown).toContain("<!-- page 3 -->");
    expect(markdown).not.toContain("12345678Z");
    expect(JSON.parse(await read("out/renta.manifest.json")).textExtractor).toStartWith("pdfium ");
    expect(JSON.parse(await read("out/renta.json")).pagesWithoutText).toEqual([2]);
  });

  test("OCR-02 a scanned PDF is read by OCR, and the message says so", async () => {
    await putKey();
    await put(
      "in/nomina.pdf",
      await Bun.file(join(import.meta.dir, "..", "fixtures", "pdf", "payslip-scanned.pdf")).bytes(),
    );
    const { code, stdout, stderr } = await anonymizer("run", "in", "out");
    expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
    expect(stdout).toMatch(
      /^ok nomina\.pdf: \d+ entities \(\d+ not validated\); read by OCR: pages 1\n/,
    );
    expect(JSON.parse(await read("out/nomina.manifest.json")).textExtractor).toContain(
      "tesseract.js",
    );
  }, 120_000);

  test("EXT-10 a PDF that cannot be read does not stop the others", async () => {
    await putKey();
    await put("in/falso.pdf", "esto no es un PDF");
    await put("in/b.txt", "NIF 12345678Z");
    expect(await anonymizer("run", "in", "out")).toEqual({
      code: 1,
      stdout: `ok b.txt: 1 entities (0 not validated)\n${WARNING}\n`,
      stderr: "failed falso.pdf: not a valid PDF\n",
    });
    expect(await list("out")).toEqual(["b.json", "b.manifest.json", "b.md"]);
  });
});

describe("ANA-17 the command", () => {
  const golden = (file: string) =>
    Bun.file(join(import.meta.dir, "..", "golden", "pdf", file)).text();

  async function writeReports(dir: string, withTaxReturn: boolean): Promise<void> {
    await mkdir(dir, { recursive: true });
    await Bun.write(join(dir, "payslip.json"), await golden("payslip.json"));
    await Bun.write(join(dir, "payslip.md"), await golden("payslip.md"));
    if (!withTaxReturn) return;
    await Bun.write(join(dir, "tax-return.json"), await golden("tax-return.json"));
    await Bun.write(join(dir, "tax-return.md"), await golden("tax-return.md"));
  }

  test("ANA-17 the command", async () => {
    await writeReports(join(folder, "in"), true);
    const run = await anonymizer("analyze", "in", "out");
    expect(run.code).toBe(0);
    expect(run.stdout.split("\n")).toEqual([
      "ok payslip: payslip, used",
      "ok tax-return: tax_return, used",
      "analysis: 2 used, 0 not used",
      "Wrote out/analysis.json and analysis.md",
      "",
    ]);
    expect((await readdir(join(folder, "out"))).sort()).toEqual(["analysis.json", "analysis.md"]);
  });

  test("ANA-17 an incomplete document makes the code 1", async () => {
    await writeReports(join(folder, "in"), false);
    const text = (await golden("payslip.md")).replace(/^Líquido.*$/m, "");
    await Bun.write(join(folder, "in", "payslip.md"), text);
    const run = await anonymizer("analyze", "in", "out");
    expect(run.code).toBe(1);
    expect(run.stdout).toContain("ok payslip: payslip, incomplete");
  });

  test("ANA-17 without arguments the usage is printed", async () => {
    const run = await anonymizer("analyze", "in");
    expect(run.code).toBe(2);
    expect(run.stderr).toContain("anonymizer analyze <input> <output>");
  });
});

describe("LLM-40 the commands, in a process of their own", () => {
  test("LLM-40 without arguments the usage is printed", async () => {
    const run = await anonymizer("ask");
    expect(run.code).toBe(2);
    expect(run.stderr).toContain("anonymizer classify <input>");
  });

  test("LLM-05 with no model running, the message and the code 2", async () => {
    await put("out/a.json", '{"classification":{"class":"other"},"entities":[]}');
    await put("out/a.md", "hola");
    await put("out/a.manifest.json", "{}");
    const run = await anonymizer("classify", "out");
    expect(run.code).toBe(2);
    expect(run.stderr).toContain("The language model is not running. Start it with: make llm");
  });
});
