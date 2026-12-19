import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeFolder } from "../../src/anonymization/application/analyze-folder.ts";
import {
  askFolder,
  classifyFolder,
  type LlmFolderDependencies,
  reviewFolder,
} from "../../src/anonymization/application/llm-folder.ts";
import { fileAnonymizedFolder } from "../../src/anonymization/infrastructure/fs/anonymized-folder.ts";
import { folderWriter } from "../../src/anonymization/infrastructure/fs/folder-writer.ts";
import { fileInputFolder } from "../../src/anonymization/infrastructure/fs/input-folder.ts";
import { ruleDetector } from "../../src/detection/index.ts";
import type { LanguageModel, ModelRequest } from "../../src/llm/index.ts";

// The golden files of the synthetic documents stand for what `run` wrote (spec LLM).

const GOLDEN = join(import.meta.dir, "..", "golden", "pdf");
let folder: string;
let input: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "anonymizer-llm-"));
  input = join(folder, "out");
  await mkdir(input);
});

afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const golden = (file: string) => readFile(join(GOLDEN, file), "utf8");

/** What a run writes for a document: its report, its text and its manifest. */
async function writeDocument(name: string, documentClass: string, text: string): Promise<void> {
  const report = JSON.parse(await golden("payslip.json"));
  report.classification = {
    class: documentClass,
    method: documentClass === "other" ? "none" : "rule",
  };
  await writeFile(join(input, `${name}.json`), `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(join(input, `${name}.md`), text);
  await writeFile(join(input, `${name}.manifest.json`), "{}\n");
}

const LETTER =
  "Estimados vecinos:\nObras en la escalera el sábado.\nEl presidente, <PERSON_2d3e4f5a6b7c>";

interface Fake extends LanguageModel {
  readonly requests: ModelRequest[];
}

/** A model that answers with `reply(request)` and says it is `digest`. */
function fake(reply: (request: ModelRequest) => string, running = true): Fake {
  const requests: ModelRequest[] = [];
  return {
    requests,
    digest: async () =>
      running ? { ok: true, value: "sha256:abc" } : { ok: false, error: "unavailable" },
    complete: async (request) => {
      requests.push(request);
      return running ? { ok: true, value: reply(request) } : { ok: false, error: "unavailable" };
    },
  };
}

const deps = (model: LanguageModel): LlmFolderDependencies => ({
  anonymizedFolder: fileAnonymizedFolder,
  writerFor: folderWriter,
  model,
  gateDetector: ruleDetector,
});

const listing = async () => (await readdir(input)).sort();

describe("LLM-03 only a folder written by run", () => {
  test("LLM-03 only a folder written by run", async () => {
    await writeFile(join(input, "a.json"), "{}");
    await writeFile(join(input, "a.md"), "text");
    const model = fake(() => "{}");
    expect(await classifyFolder({ input }, deps(model))).toEqual({
      ok: false,
      error: `Not a folder written by run: ${input}`,
    });
    const missing = join(folder, "nothing");
    expect(await reviewFolder({ input: missing }, deps(model))).toEqual({
      ok: false,
      error: `Input not found: ${missing}`,
    });
    expect(model.requests).toHaveLength(0);
  });
});

describe("LLM-05 the model is not running", () => {
  test("LLM-05 the model is not running, and nothing is written", async () => {
    await writeDocument("letter", "other", LETTER);
    const done = await classifyFolder({ input }, deps(fake(() => "{}", false)));
    expect(done).toEqual({
      ok: false,
      error: "The language model is not running. Start it with: make llm",
    });
    expect(await listing()).toEqual(["letter.json", "letter.manifest.json", "letter.md"]);
  });
});

describe("LLM-04 the leak gate", () => {
  test("LLM-04 a document with a NIF written is not sent, the other is", async () => {
    await writeDocument("leaky", "other", `${LETTER}\nNIF 12345678Z`);
    await writeDocument("clean", "other", LETTER);
    const model = fake(() => '{"class":"other","phrase":""}');
    const done = await classifyFolder({ input }, deps(model));
    expect(done.ok && done.value.map((outcome) => outcome)).toEqual([
      { name: "clean", done: { class: "other", method: "llm" } },
      { name: "leaky", skipped: "personal data left (NIF)" },
    ]);
    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.user).not.toContain("12345678Z");
  });

  test("LLM-04 the golden outputs, which are anonymized, pass the gate", async () => {
    await writeDocument("payslip", "other", await golden("payslip.md"));
    const model = fake(() => '{"class":"payslip","phrase":"Líquido a percibir"}');
    const done = await classifyFolder({ input }, deps(model));
    expect(done.ok && done.value.map((outcome) => "done" in outcome)).toEqual([true]);
  });
});

describe("LLM-20 a class for what fingerprints left as other", () => {
  test("LLM-20 the class goes to a file of its own, and the report is not touched", async () => {
    await writeDocument(
      "deal",
      "other",
      "CONTRATO DE ALQUILER DE VIVIENDA\nEl arrendador cede el uso.",
    );
    const before = await readFile(join(input, "deal.json"), "utf8");
    const done = await classifyFolder(
      { input },
      deps(fake(() => '{"class":"contract","phrase":"CONTRATO DE ALQUILER"}')),
    );
    expect(done.ok && done.value).toEqual([
      { name: "deal", done: { class: "contract", method: "llm", phrase: "CONTRATO DE ALQUILER" } },
    ]);
    expect(JSON.parse(await readFile(join(input, "deal.llm.json"), "utf8"))).toEqual({
      class: "contract",
      method: "llm",
      phrase: "CONTRATO DE ALQUILER",
      llm: { contextTokens: 8192, model: "sha256:abc", promptsVersion: 1, seed: 0 },
    });
    expect(await readFile(join(input, "deal.json"), "utf8")).toBe(before);
  });
});

describe("LLM-21 only other is asked", () => {
  test("LLM-21 only other is asked", async () => {
    await writeDocument("payslip", "payslip", await golden("payslip.md"));
    await writeDocument("letter", "other", LETTER);
    const model = fake(() => '{"class":"other","phrase":""}');
    await classifyFolder({ input }, deps(model));
    expect(model.requests).toHaveLength(1);
    expect(model.requests[0]?.user).toBe(LETTER);
  });
});

describe("LLM-07 the model's hash travels with what it says", () => {
  test("LLM-07 the sidecar of a review has the llm block, sorted, with a final line break", async () => {
    await writeDocument("letter", "other", LETTER);
    await reviewFolder({ input }, deps(fake(() => '{"findings":[]}')));
    const content = await readFile(join(input, "letter.review.json"), "utf8");
    expect(content.endsWith("}\n")).toBe(true);
    expect(Object.keys(JSON.parse(content))).toEqual(["dropped", "findings", "llm"]);
    expect(JSON.parse(content).llm).toEqual({
      contextTokens: 8192,
      model: "sha256:abc",
      promptsVersion: 1,
      seed: 0,
    });
  });
});

describe("LLM-30 a possible leak", () => {
  test("LLM-30 a possible leak", async () => {
    await writeDocument("note", "other", `${LETTER}\nAbonado a Doña Remedios Castañeda Lozano.`);
    const reply = JSON.stringify({
      findings: [{ kind: "possible_leak", quote: "Remedios Castañeda Lozano", reason: "a name" }],
    });
    const done = await reviewFolder({ input }, deps(fake(() => reply)));
    expect(done.ok && done.value).toEqual([
      {
        name: "note",
        done: {
          findings: [
            {
              kind: "possible_leak",
              quote: "Remedios Castañeda Lozano",
              line: 4,
              reason: "a name",
            },
          ],
          dropped: 0,
        },
      },
    ]);
    expect(
      JSON.parse(await readFile(join(input, "note.review.json"), "utf8")).findings,
    ).toHaveLength(1);
  });
});

describe("LLM-33 nothing of the output is changed", () => {
  test("LLM-33 nothing of the output is changed", async () => {
    await writeDocument("letter", "other", LETTER);
    const before = await Promise.all(
      (await listing()).map((f) => readFile(join(input, f), "utf8")),
    );
    const model = fake(() => '{"class":"other","phrase":""}');
    await classifyFolder({ input }, deps(model));
    await reviewFolder({ input }, deps(fake(() => '{"findings":[]}')));
    await askFolder(
      { input, question: "?" },
      deps(fake(() => '{"answerable":false,"answer":"","citations":[]}')),
    );
    const names = await listing();
    expect(names).toEqual([
      "letter.json",
      "letter.llm.json",
      "letter.manifest.json",
      "letter.md",
      "letter.review.json",
    ]);
    const after = await Promise.all(
      ["letter.json", "letter.manifest.json", "letter.md"].map((f) =>
        readFile(join(input, f), "utf8"),
      ),
    );
    expect(after).toEqual(before);
  });
});

describe("LLM-34 nothing to review", () => {
  test("LLM-34 nothing to review", async () => {
    await writeDocument("letter", "other", LETTER);
    const done = await reviewFolder({ input }, deps(fake(() => '{"findings":[]}')));
    expect(done.ok && done.value).toEqual([{ name: "letter", done: { findings: [], dropped: 0 } }]);
  });
});

describe("LLM-35 a long document, in windows", () => {
  test("LLM-35 a finding in the second window has the line of the whole document", async () => {
    const lines = Array.from(
      { length: 600 },
      (_, i) => `Línea ${i + 1} del documento sin nada que ocultar.`,
    );
    lines[500] = "Atención del Sr. Marcos Villalba Ortega.";
    await writeDocument("long", "other", lines.join("\n"));
    const model = fake((request) =>
      request.user.includes("Marcos Villalba")
        ? JSON.stringify({
            findings: [
              { kind: "possible_leak", quote: "Marcos Villalba Ortega", reason: "a name" },
            ],
          })
        : '{"findings":[]}',
    );
    const done = await reviewFolder({ input }, deps(model));
    expect(model.requests.length).toBeGreaterThan(1);
    expect(done.ok && done.value[0]).toMatchObject({
      done: { findings: [{ quote: "Marcos Villalba Ortega", line: 501 }] },
    });
  });
});

describe("ask", () => {
  async function writePayslips(): Promise<void> {
    await writeDocument("payslip-2026-10", "payslip", await golden("payslip.md"));
    await writeDocument("payslip-2026-11", "payslip", await golden("payslip.md"));
    await writeDocument("tax-return", "tax_return", await golden("tax-return.md"));
  }
  const answer = (body: object) => () => JSON.stringify(body);
  const cites = [{ document: "payslip-2026-11", quote: "Líquido a percibir   1.883,57 €" }];

  test("LLM-10 a question, with its sources", async () => {
    await writePayslips();
    const done = await askFolder(
      { input, question: "¿Líquido?" },
      deps(fake(answer({ answerable: true, answer: "1.883,57 €", citations: cites }))),
    );
    expect(done.ok && done.value.answer).toMatchObject({
      answerable: true,
      sources: [{ document: "payslip-2026-11" }],
      unverified: [],
    });
  });

  test("LLM-12 the analysis goes in as facts, and a figure only in them is verified", async () => {
    await writePayslips();
    const analysis = join(folder, "analysis.json");
    await writeFile(analysis, '{"documents":[],"taxpayers":[{"withholdingCents":71185}]}');
    const model = fake(answer({ answerable: true, answer: "711,85 €", citations: cites }));
    const done = await askFolder({ input, question: "?", analysis }, deps(model));
    expect(model.requests[0]?.user).toContain(
      'FACTS (worked out by a program):\n[{"withholdingCents":71185}]',
    );
    expect(done.ok && done.value.answer).toMatchObject({ unverified: [] });
    expect(
      await askFolder({ input, question: "?", analysis: join(folder, "none.json") }, deps(model)),
    ).toEqual({
      ok: false,
      error: `Input not found: ${join(folder, "none.json")}`,
    });
  });

  test("LLM-13 too much to read at once", async () => {
    await writeDocument("big", "payslip", "x".repeat(40000));
    const model = fake(answer({}));
    const done = await askFolder({ input, question: "?" }, deps(model));
    expect(!done.ok && done.error).toMatch(
      /^Too much to read at once: \d+ tokens, the limit is 7168\. Name fewer documents with --docs$/u,
    );
    expect(model.requests).toHaveLength(0);
  });

  test("LLM-14 choosing documents", async () => {
    await writePayslips();
    const model = fake(answer({ answerable: false, answer: "", citations: [] }));
    await askFolder({ input, question: "?", docs: "payslip-*" }, deps(model));
    const user = model.requests[0]?.user ?? "";
    expect(user).toContain("=== DOCUMENT payslip-2026-10 ===");
    expect(user).not.toContain("=== DOCUMENT tax-return ===");
    expect(await askFolder({ input, question: "?", docs: "nada*" }, deps(model))).toEqual({
      ok: false,
      error: "No documents match: nada*",
    });
  });

  test("LLM-15 the documents do not say", async () => {
    await writePayslips();
    const done = await askFolder(
      { input, question: "¿Hijos?" },
      deps(fake(answer({ answerable: false, answer: "", citations: [] }))),
    );
    expect(done.ok && done.value.answer).toEqual({ answerable: false });
  });

  test("LLM-04 a document with a leak is not sent to a question either", async () => {
    await writePayslips();
    await writeDocument("leaky", "payslip", "NIF 12345678Z");
    const model = fake(answer({ answerable: false, answer: "", citations: [] }));
    const done = await askFolder({ input, question: "?" }, deps(model));
    expect(done.ok && done.value.skipped).toEqual([
      { name: "leaky", reason: "personal data left (NIF)" },
    ]);
    expect(model.requests[0]?.user).not.toContain("12345678Z");
  });
});

describe("LLM-41 sidecar files are not reports", () => {
  test("LLM-41 sidecar files are not reports", async () => {
    await writeDocument("letter", "other", LETTER);
    const options = {
      anonymizedFolder: fileAnonymizedFolder,
      inputFolder: fileInputFolder,
      writerFor: folderWriter,
    };
    const alone = await analyzeFolder({ input, output: join(folder, "a") }, options);
    await classifyFolder({ input }, deps(fake(() => '{"class":"other","phrase":""}')));
    await reviewFolder({ input }, deps(fake(() => '{"findings":[]}')));
    const withSidecars = await analyzeFolder({ input, output: join(folder, "b") }, options);
    expect(withSidecars).toEqual(alone);
    expect(withSidecars.ok && withSidecars.value.documents.map(({ status }) => status)).toEqual([
      "ignored",
    ]);
  });
});
