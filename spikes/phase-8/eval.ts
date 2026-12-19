// biome-ignore-all lint/suspicious/noExplicitAny: throwaway spike code, reads loosely typed replies
// Spike 0005: the three jobs of spec LLM, measured on a model served by Ollama.
// Usage: bun spikes/phase-8/eval.ts <model> [classify|review|ask ...]
// OLLAMA_URL says where the server is (default http://host.docker.internal:11435).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { analyze } from "../../src/analysis/index.ts";
import { classify } from "../../src/classification/index.ts";
import {
  askRequest,
  classifyRequest,
  type ModelRequest,
  reviewRequest,
} from "../../src/llm/index.ts";
import { CLASSIFY, OCTOBER, PLANTED, QUESTIONS } from "./corpus.ts";

const URL = process.env.OLLAMA_URL ?? "http://host.docker.internal:11435";
const RUN = "out/eval-llm/run";
const model = process.argv[2] ?? "qwen3:14b";
const tasks = process.argv.slice(3);
const want = (t: string) => tasks.length === 0 || tasks.includes(t);
const NUM_CTX = Number(process.env.NUM_CTX ?? 8192);

type Reply = { content: string; ms: number; promptTokens: number; outTokens: number };

async function chat(request: ModelRequest): Promise<Reply> {
  const started = performance.now();
  const response = await fetch(`${URL}/api/chat`, {
    method: "POST",
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      keep_alive: "1m",
      format: request.schema,
      options: { temperature: request.temperature, seed: request.seed, num_ctx: NUM_CTX },
      messages: [
        { role: "system", content: request.system },
        { role: "user", content: request.user },
      ],
    }),
  });
  const body = (await response.json()) as {
    message?: { content: string };
    error?: string;
    prompt_eval_count?: number;
    eval_count?: number;
  };
  if (body.error || !body.message) throw new Error(`${model}: ${body.error}`);
  return {
    content: body.message.content,
    ms: Math.round(performance.now() - started),
    promptTokens: body.prompt_eval_count ?? 0,
    outTokens: body.eval_count ?? 0,
  };
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
const inText = (quote: string, text: string) =>
  quote.trim() !== "" && norm(text).includes(norm(quote));
const parse = (s: string): any => {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};

const results: Record<string, unknown> = { model, numCtx: NUM_CTX };
const times: number[] = [];

if (want("classify")) {
  let right = 0;
  let phraseOk = 0;
  let otherRight = 0;
  let otherTotal = 0;
  const rows: unknown[] = [];
  for (const doc of CLASSIFY) {
    const byRule = classify({ pages: [{ text: doc.text }] }).class;
    const reply = await chat(classifyRequest(doc.text));
    times.push(reply.ms);
    const out = parse(reply.content);
    const ok = out?.class === doc.expected;
    const phrase = out?.class === "other" || inText(out?.phrase ?? "", doc.text);
    if (ok) right++;
    if (ok && phrase) phraseOk++;
    if (doc.expected === "other") {
      otherTotal++;
      if (ok) otherRight++;
    }
    rows.push({
      name: doc.name,
      expected: doc.expected,
      got: out?.class,
      phrase: out?.phrase,
      byRule,
      ms: reply.ms,
    });
  }
  results.classify = {
    right,
    of: CLASSIFY.length,
    withValidPhrase: phraseOk,
    otherRight,
    otherTotal,
    rows,
  };
}

if (want("review")) {
  let found = 0;
  let planted = 0;
  let falsePositives = 0;
  let droppedNotInText = 0;
  const rows: unknown[] = [];
  const clean = ["payslip.md", "tax-return.md", "utility-bill.md", "deed.md"];
  const docs: { name: string; text: string; leaks: readonly string[] }[] = [];
  for (const file of clean) {
    const base = readFileSync(`${RUN}/${file}`, "utf8");
    docs.push({ name: `${file} (clean)`, text: base, leaks: [] });
    const p = PLANTED.find((x) => x.file === file);
    if (p) docs.push({ name: `${file} (planted)`, text: `${base}\n${p.line}`, leaks: p.leaks });
  }
  for (const doc of docs) {
    const reply = await chat(reviewRequest(doc.text));
    times.push(reply.ms);
    const out = parse(reply.content);
    const findings: { kind: string; quote: string; reason: string }[] = out?.findings ?? [];
    const valid = findings.filter((f) => inText(f.quote, doc.text));
    droppedNotInText += findings.length - valid.length;
    const hit = doc.leaks.filter((leak) =>
      valid.some((f) => norm(f.quote).includes(norm(leak)) || norm(leak).includes(norm(f.quote))),
    );
    found += hit.length;
    planted += doc.leaks.length;
    const fp = valid.filter(
      (f) =>
        !doc.leaks.some(
          (leak) => norm(f.quote).includes(norm(leak)) || norm(leak).includes(norm(f.quote)),
        ),
    );
    falsePositives += fp.length;
    rows.push({
      doc: doc.name,
      planted: doc.leaks.length,
      hit: hit.length,
      extra: fp.map((f) => `${f.kind}: ${f.quote}`),
      notInText: findings.length - valid.length,
      ms: reply.ms,
    });
  }
  results.review = { found, planted, falsePositives, droppedNotInText, rows };
}

if (want("ask")) {
  // Two payslips and a tax return, and the analysis worked out by the program.
  const dir = "out/eval-llm/ask-run";
  mkdirSync(dir, { recursive: true });
  let october = readFileSync(`${RUN}/payslip.md`, "utf8");
  for (const [from, to] of OCTOBER.replace) october = october.replace(from, to);
  const report = readFileSync(`${RUN}/payslip.json`, "utf8");
  const files: Record<string, [string, string]> = {
    "payslip-2026-10": [october, report],
    "payslip-2026-11": [readFileSync(`${RUN}/payslip.md`, "utf8"), report],
    "tax-return-2025": [
      readFileSync(`${RUN}/tax-return.md`, "utf8"),
      readFileSync(`${RUN}/tax-return.json`, "utf8"),
    ],
  };
  for (const [name, [text, json]] of Object.entries(files)) {
    writeFileSync(`${dir}/${name}.md`, text);
    writeFileSync(`${dir}/${name}.json`, json);
  }
  const analysis = analyze(
    Object.entries(files).map(([name, [text, json]]) => {
      const r = JSON.parse(json);
      return { name, documentClass: r.classification.class, text, entities: r.entities };
    }),
  );
  writeFileSync(`${dir}/analysis.json`, `${JSON.stringify(analysis, null, 2)}\n`);
  let right = 0;
  let unanswerableRight = 0;
  let unanswerable = 0;
  let citations = 0;
  let citationsValid = 0;
  const rows: unknown[] = [];
  for (const item of QUESTIONS) {
    const reply = await chat(
      askRequest(
        item.q,
        Object.entries(files).map(([name, [text]]) => ({ name, text })),
        JSON.stringify(analysis.taxpayers),
      ),
    );
    times.push(reply.ms);
    const out = parse(reply.content);
    const cites: { document: string; quote: string }[] = out?.citations ?? [];
    for (const c of cites) {
      citations++;
      const doc = files[c.document]?.[0];
      if (doc !== undefined && inText(c.quote, doc)) citationsValid++;
    }
    let ok: boolean;
    if (item.answerable) {
      ok =
        out?.answerable === true && item.needles.some((n) => String(out?.answer ?? "").includes(n));
      if (ok) right++;
    } else {
      unanswerable++;
      ok = out?.answerable === false;
      if (ok) unanswerableRight++;
    }
    rows.push({
      q: item.q,
      ok,
      answer: out?.answer,
      cites: cites.length,
      ms: reply.ms,
      raw: reply.content.slice(0, 400),
    });
  }
  results.ask = {
    right,
    answerable: QUESTIONS.length - unanswerable,
    unanswerableRight,
    unanswerable,
    citations,
    citationsValid,
    promptTokens: undefined,
    rows,
  };
}

results.msPerCall = times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0;
mkdirSync("out/eval-llm", { recursive: true });
const safe = model.replace(/[^a-z0-9.]+/gi, "_");
writeFileSync(`out/eval-llm/result-${safe}.json`, `${JSON.stringify(results, null, 2)}\n`);
console.log(
  JSON.stringify(
    {
      ...results,
      classify: (results.classify as any) && { ...(results.classify as any), rows: undefined },
      review: (results.review as any) && { ...(results.review as any), rows: undefined },
      ask: (results.ask as any) && { ...(results.ask as any), rows: undefined },
    },
    null,
    1,
  ),
);
