import type { EntityDetector } from "../../detection/index.ts";
import {
  type Answer,
  askRequest,
  budgetOf,
  CONTEXT_TOKENS,
  classifyRequest,
  type Finding,
  type LanguageModel,
  type LlmClass,
  mergeFindings,
  PROMPTS_VERSION,
  readAnswer,
  readClass,
  readFindings,
  reviewRequest,
  reviewWindowSize,
  SEED,
  windowsOf,
} from "../../llm/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import { toJson } from "./json.ts";
import type { AnonymizedDocument, AnonymizedFolder, OutputWriter } from "./ports.ts";
import { readReport } from "./reports.ts";

// The three jobs of spec LLM over the output of a run (ADR 0022). The model reads anonymized text
// only, and what it says goes to files next to the reports, never into them.

export interface LlmFolderDependencies {
  readonly anonymizedFolder: AnonymizedFolder;
  readonly writerFor: (folder: string) => OutputWriter;
  readonly model: LanguageModel;
  /** Finds what the rules can see in anonymized text: the leak gate. */
  readonly gateDetector: EntityDetector;
}

export const NOT_RUNNING = "The language model is not running. Start it with: make llm";

/** What is said of a document: what the model gave, or why it was not asked. */
export type Outcome<T> =
  | { readonly name: string; readonly done: T }
  | { readonly name: string; readonly skipped: string };

interface Opened {
  readonly documents: readonly {
    readonly name: string;
    readonly text: string;
    readonly documentClass: string | undefined;
  }[];
  readonly llm: LlmBlock;
}

interface LlmBlock {
  readonly [key: string]: string | number;
  readonly contextTokens: number;
  readonly model: string;
  readonly promptsVersion: number;
  readonly seed: number;
}

/** A folder a run wrote, and a model that answers; or what is wrong, for people to read. */
async function open(input: string, deps: LlmFolderDependencies): Promise<Result<Opened, string>> {
  const read = await deps.anonymizedFolder.read(input);
  if (!read.ok) return err(`Input not found: ${input}`);
  if (!(await deps.anonymizedFolder.hasManifest(input))) {
    return err(`Not a folder written by run: ${input}`);
  }
  const digest = await deps.model.digest();
  if (!digest.ok) return err(NOT_RUNNING);
  return ok({
    documents: read.value.flatMap(readable),
    llm: {
      model: digest.value,
      promptsVersion: PROMPTS_VERSION,
      seed: SEED,
      contextTokens: CONTEXT_TOKENS,
    },
  });
}

function readable({ name, report, text }: AnonymizedDocument) {
  if (text === undefined) return [];
  return [{ name, text, documentClass: readReport(report)?.documentClass }];
}

/** The leak gate: the type of a value the rules still see written in the text, if any. */
async function leakOf(
  text: string,
  { gateDetector }: LlmFolderDependencies,
): Promise<string | undefined> {
  const found = await gateDetector.detect({ pages: [{ number: 1, text }] });
  return found.find(({ validated }) => validated)?.type;
}

const skippedFor = (type: string) => `personal data left (${type})`;

const write = (
  folder: string,
  name: string,
  deps: LlmFolderDependencies,
  value: Parameters<typeof toJson>[0],
) => deps.writerFor(folder).write({ name, content: toJson(value) });

// ---- classify

export async function classifyFolder(
  { input }: { readonly input: string },
  deps: LlmFolderDependencies,
): Promise<Result<readonly Outcome<LlmClass>[], string>> {
  const opened = await open(input, deps);
  if (!opened.ok) return opened;
  const outcomes: Outcome<LlmClass>[] = [];
  for (const { name, text, documentClass } of opened.value.documents) {
    if (documentClass !== "other") continue;
    const leak = await leakOf(text, deps);
    if (leak !== undefined) {
      outcomes.push({ name, skipped: skippedFor(leak) });
      continue;
    }
    const reply = await deps.model.complete(classifyRequest(text));
    if (!reply.ok) return err(NOT_RUNNING);
    const done = readClass(reply.value, text);
    await write(input, `${name}.llm.json`, deps, { ...done, llm: opened.value.llm });
    outcomes.push({ name, done });
  }
  return ok(outcomes);
}

// ---- review

export interface Review {
  readonly findings: readonly Finding[];
  readonly dropped: number;
}

export async function reviewFolder(
  { input }: { readonly input: string },
  deps: LlmFolderDependencies,
): Promise<Result<readonly Outcome<Review>[], string>> {
  const opened = await open(input, deps);
  if (!opened.ok) return opened;
  const outcomes: Outcome<Review>[] = [];
  for (const { name, text } of opened.value.documents) {
    const leak = await leakOf(text, deps);
    if (leak !== undefined) {
      outcomes.push({ name, skipped: skippedFor(leak) });
      continue;
    }
    const all: Finding[] = [];
    let dropped = 0;
    for (const window of windowsOf(text, reviewWindowSize())) {
      const reply = await deps.model.complete(reviewRequest(window.text));
      if (!reply.ok) return err(NOT_RUNNING);
      const read = readFindings(reply.value, window);
      all.push(...read.findings);
      dropped += read.dropped;
    }
    const done = { findings: mergeFindings(all), dropped };
    await write(input, `${name}.review.json`, deps, {
      findings: done.findings.map((finding) => ({ ...finding })),
      dropped,
      llm: opened.value.llm,
    });
    outcomes.push({ name, done });
  }
  return ok(outcomes);
}

// ---- ask

export interface AskRequest {
  readonly input: string;
  readonly question: string;
  /** A name or a pattern with `*` and `?`, over the names of the documents. */
  readonly docs?: string;
  /** An analysis written by `analyze`: its figures go in as facts. */
  readonly analysis?: string;
}

export interface Asked {
  readonly answer: Answer;
  /** Documents that were not sent, and why. */
  readonly skipped: readonly { readonly name: string; readonly reason: string }[];
}

export async function askFolder(
  { input, question, docs, analysis }: AskRequest,
  deps: LlmFolderDependencies,
): Promise<Result<Asked, string>> {
  const opened = await open(input, deps);
  if (!opened.ok) return opened;

  const pattern = docs === undefined ? undefined : globToRegExp(docs);
  const chosen = opened.value.documents.filter(({ name }) => pattern?.test(name) ?? true);
  if (chosen.length === 0) return err(`No documents match: ${docs ?? "*"}`);

  const facts = await factsOf(analysis, deps);
  if (!facts.ok) return facts;

  const sent: { name: string; text: string }[] = [];
  const skipped: { name: string; reason: string }[] = [];
  for (const { name, text } of chosen) {
    const leak = await leakOf(text, deps);
    if (leak === undefined) sent.push({ name, text });
    else skipped.push({ name, reason: skippedFor(leak) });
  }

  const request = askRequest(question, sent, facts.value);
  const { tokens, limit } = budgetOf(request);
  if (tokens > limit) {
    return err(
      `Too much to read at once: ${tokens} tokens, the limit is ${limit}. Name fewer documents with --docs`,
    );
  }
  const reply = await deps.model.complete(request);
  if (!reply.ok) return err(NOT_RUNNING);
  return ok({ answer: readAnswer(reply.value, sent, facts.value), skipped });
}

/** The taxpayers of an analysis as one line of JSON, or nothing if none was named. */
async function factsOf(
  path: string | undefined,
  deps: LlmFolderDependencies,
): Promise<Result<string, string>> {
  if (path === undefined) return ok("");
  const file = await deps.anonymizedFolder.readFile(path);
  if (!file.ok) return err(`Input not found: ${path}`);
  try {
    const parsed: unknown = JSON.parse(file.value);
    const taxpayers = (parsed as { taxpayers?: unknown }).taxpayers;
    if (taxpayers === undefined) return err(`Not an analysis: ${path}`);
    return ok(JSON.stringify(taxpayers));
  } catch {
    return err(`Not an analysis: ${path}`);
  }
}

function globToRegExp(pattern: string): RegExp {
  const source = [...pattern]
    .map((char) =>
      char === "*" ? ".*" : char === "?" ? "." : char.replace(/[.+^${}()|[\]\\]/gu, "\\$&"),
    )
    .join("");
  return new RegExp(`^${source}$`, "u");
}
