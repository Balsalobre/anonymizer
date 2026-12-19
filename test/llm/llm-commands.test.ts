import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type CliDependencies, runCli } from "../../src/anonymization/infrastructure/cli/cli.ts";
import { parseCommand } from "../../src/anonymization/infrastructure/cli/command.ts";
import { fileAnonymizedFolder } from "../../src/anonymization/infrastructure/fs/anonymized-folder.ts";
import { folderWriter } from "../../src/anonymization/infrastructure/fs/folder-writer.ts";
import { ruleDetector } from "../../src/detection/index.ts";
import type { LanguageModel } from "../../src/llm/index.ts";

let folder: string;
let input: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "anonymizer-llm-cli-"));
  input = join(folder, "out");
  await mkdir(input);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const TEXT = "Líquido a percibir   1.883,57 €\nRetención IRPF 15,00 %   351,85";

async function writeDocument(name: string, documentClass: string, text: string) {
  const report = { classification: { class: documentClass }, entities: [] };
  await writeFile(join(input, `${name}.json`), JSON.stringify(report));
  await writeFile(join(input, `${name}.md`), text);
  await writeFile(join(input, `${name}.manifest.json`), "{}");
}

/** The real CLI around a model that answers `reply`; what it prints and its exit code. */
async function cli(args: string[], reply: string | undefined) {
  const model: LanguageModel = {
    digest: async () => ({ ok: true, value: "sha256:abc" }),
    complete: async () =>
      reply === undefined ? { ok: false, error: "unavailable" } : { ok: true, value: reply },
  };
  const out: string[] = [];
  const error: string[] = [];
  const dependencies = {
    anonymizedFolder: fileAnonymizedFolder,
    writerFor: folderWriter,
    model,
    gateDetector: ruleDetector,
    out: (line: string) => out.push(line),
    error: (line: string) => error.push(line),
  } as unknown as CliDependencies;
  const code = await runCli(args, dependencies);
  return { code, out, error };
}

describe("LLM-40 the commands", () => {
  test("LLM-40 the arguments of each command", () => {
    expect(parseCommand(["ask", "out", "¿Cuánto?"])).toEqual({
      name: "ask",
      input: "out",
      question: "¿Cuánto?",
    });
    expect(parseCommand(["ask", "out", "q", "--docs", "pay*", "--analysis", "a.json"])).toEqual({
      name: "ask",
      input: "out",
      question: "q",
      docs: "pay*",
      analysis: "a.json",
    });
    expect(parseCommand(["classify", "out"])).toEqual({ name: "classify", input: "out" });
    expect(parseCommand(["review", "out"])).toEqual({ name: "review", input: "out" });
  });

  test("LLM-40 no arguments, a missing question, an option of another command", () => {
    for (const args of [
      ["ask"],
      ["ask", "out"],
      ["ask", "out", ""],
      ["classify"],
      ["review", "out", "extra"],
      ["classify", "out", "--docs", "x"],
      ["ask", "out", "q", "--key", "k"],
      ["run", "in", "out", "--docs", "x"],
    ]) {
      expect(parseCommand(args)).toBeUndefined();
    }
  });

  test("LLM-40 a usage error prints the usage and the code is 2", async () => {
    const run = await cli(["ask", "out"], "{}");
    expect(run.code).toBe(2);
    expect(run.error.join("\n")).toContain('anonymizer ask <input> "<question>"');
  });
});

describe("LLM-05 the model is not running", () => {
  test("LLM-05 the message and the code 2", async () => {
    await writeDocument("letter", "other", "hola");
    const run = await cli(["classify", input], undefined);
    expect(run.code).toBe(2);
    expect(run.error).toEqual(["The language model is not running. Start it with: make llm"]);
  });
});

describe("LLM-10 a question, with its sources", () => {
  const cited = JSON.stringify({
    answerable: true,
    answer: "Se retuvieron 351,85 €.",
    citations: [{ document: "payslip", quote: "Retención IRPF 15,00 %   351,85" }],
  });

  test("LLM-10 the answer, then its sources, and the code 0", async () => {
    await writeDocument("payslip", "payslip", TEXT);
    const run = await cli(["ask", input, "¿Retención?"], cited);
    expect(run.code).toBe(0);
    expect(run.out).toEqual([
      "Se retuvieron 351,85 €.",
      "Sources:",
      "  payslip: «Retención IRPF 15,00 %   351,85»",
    ]);
  });

  test("LLM-11 and LLM-12 what could not be checked is said first, and the code is 1", async () => {
    await writeDocument("payslip", "payslip", TEXT);
    const reply = JSON.stringify({
      answerable: true,
      answer: "4.500,00 €",
      citations: [{ document: "payslip", quote: "no está" }],
    });
    const run = await cli(["ask", input, "¿?"], reply);
    expect(run.code).toBe(1);
    expect(run.out).toEqual([
      "Not verified: the quotation «no está» is not in payslip",
      "Not verified: 4.500,00 is in no document",
      "4.500,00 €",
    ]);
  });

  test("LLM-15 the documents do not say, and the code is 0", async () => {
    await writeDocument("payslip", "payslip", TEXT);
    const run = await cli(
      ["ask", input, "¿Hijos?"],
      '{"answerable":false,"answer":"","citations":[]}',
    );
    expect(run.code).toBe(0);
    expect(run.out).toEqual(["The documents do not say."]);
  });

  test("LLM-13 and LLM-14 refusals are errors with the code 2", async () => {
    await writeDocument("payslip", "payslip", TEXT);
    expect((await cli(["ask", input, "?", "--docs", "zzz"], cited)).error).toEqual([
      "No documents match: zzz",
    ]);
    await writeDocument("big", "payslip", "x".repeat(40000));
    const run = await cli(["ask", input, "?"], cited);
    expect(run.code).toBe(2);
    expect(run.error[0]).toStartWith("Too much to read at once: ");
  });
});

describe("LLM-20 and LLM-22 classify", () => {
  test("LLM-20 the class is printed", async () => {
    await writeDocument("deal", "other", "CONTRATO DE ALQUILER");
    const run = await cli(
      ["classify", input],
      '{"class":"contract","phrase":"CONTRATO DE ALQUILER"}',
    );
    expect(run).toMatchObject({ code: 0, out: ["ok deal: contract"] });
  });

  test("LLM-22 a rejected class is printed as other", async () => {
    await writeDocument("deal", "other", "CONTRATO DE ALQUILER");
    const run = await cli(["classify", input], '{"class":"payslip","phrase":"no está"}');
    expect(run).toMatchObject({ code: 0, out: ["ok deal: other"] });
  });

  test("LLM-04 a skipped document makes the code 1", async () => {
    await writeDocument("leaky", "other", "NIF 12345678Z");
    const run = await cli(["classify", input], '{"class":"other","phrase":""}');
    expect(run).toMatchObject({ code: 1, out: ["skipped leaky: personal data left (NIF)"] });
  });
});

describe("LLM-30 and LLM-34 review", () => {
  test("LLM-30 findings are counted, the file is named, and the code is 1", async () => {
    await writeDocument("note", "other", "Abonado a Remedios Castañeda Lozano.");
    const reply = JSON.stringify({
      findings: [{ kind: "possible_leak", quote: "Remedios Castañeda Lozano", reason: "a name" }],
    });
    const run = await cli(["review", input], reply);
    expect(run).toMatchObject({
      code: 1,
      out: ["review note: 1 findings", `Wrote ${input}/note.review.json`],
    });
  });

  test("LLM-34 nothing to review, and the code is 0", async () => {
    await writeDocument("note", "other", "hola");
    const run = await cli(["review", input], '{"findings":[]}');
    expect(run).toMatchObject({ code: 0, out: ["ok note: nothing to review"] });
  });
});
