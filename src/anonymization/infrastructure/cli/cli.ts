import { NOT_SAID } from "../../../llm/index.ts";
import { type AnalyzeFolderDependencies, analyzeFolder } from "../../application/analyze-folder.ts";
import type { DocumentResult } from "../../application/anonymize-documents.ts";
import {
  type AnonymizeFolderDependencies,
  anonymizeFolder,
} from "../../application/anonymize-folder.ts";
import { type CreateKeyDependencies, createKey } from "../../application/create-key.ts";
import {
  askFolder,
  classifyFolder,
  type LlmFolderDependencies,
  reviewFolder,
} from "../../application/llm-folder.ts";
import { type ServeScreenDependencies, serveScreen } from "../../application/serve-screen.ts";
import { type Command, parseCommand, USAGE } from "./command.ts";

// An inbound adapter (ADR 0017): it parses the arguments, calls a use case and prints the answer.

export type CliDependencies = AnonymizeFolderDependencies &
  AnalyzeFolderDependencies &
  LlmFolderDependencies &
  ServeScreenDependencies &
  CreateKeyDependencies & {
    readonly out: (line: string) => void;
    readonly error: (line: string) => void;
  };

export type ExitCode = 0 | 1 | 2;

const WARNING =
  "Names and organizations come from a model, and addresses without a label from a list of street kinds and towns; both can miss some. Review the output before sharing it.";

export async function runCli(args: readonly string[], cli: CliDependencies): Promise<ExitCode> {
  const command = parseCommand(args);
  if (command === undefined) return fail(cli, USAGE);
  try {
    switch (command.name) {
      case "help":
        cli.out(USAGE);
        return 0;
      case "keygen":
        return await keygen(command, cli);
      case "run":
        return await run(command, cli);
      case "serve":
        return await serve(command, cli);
      case "analyze":
        return await analysis(command, cli);
      case "classify":
        return await classifyCommand(command.input, cli);
      case "review":
        return await reviewCommand(command.input, cli);
      case "ask":
        return await askCommand(command, cli);
    }
  } catch (error) {
    return fail(cli, describe(error));
  }
}

function fail(cli: CliDependencies, message: string): ExitCode {
  cli.error(message);
  return 2;
}

/** System errors name a file. The message of any other could quote a document, so it is left out. */
function describe(error: unknown): string {
  if (!(error instanceof Error)) return "Unexpected error";
  return "code" in error && "syscall" in error
    ? `Error: ${error.message}`
    : `Unexpected error: ${error.name}`;
}

async function keygen(
  { key }: Extract<Command, { name: "keygen" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const fingerprint = await createKey(key, cli);
  if (!fingerprint.ok) return fail(cli, fingerprint.error);
  cli.out(`Key created: ${key} (fingerprint ${fingerprint.value}). Keep it private and backed up.`);
  return 0;
}

async function run(
  command: Extract<Command, { name: "run" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const done = await anonymizeFolder(command, cli);
  if (!done.ok) return fail(cli, done.error);
  const { results, skipped } = done.value;
  for (const result of results) report(result, cli);
  for (const name of skipped) cli.out(`skipped ${name}: unsupported file type`);
  cli.out(WARNING);
  return results.some(({ status }) => status === "failed") ? 1 : 0;
}

/** What the CLI says of an analysis (spec ANA). */
async function analysis(
  command: Extract<Command, { name: "analyze" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const done = await analyzeFolder(command, cli);
  if (!done.ok) return fail(cli, done.error);
  const { documents } = done.value;
  for (const { name, class: kind, status } of documents) cli.out(`ok ${name}: ${kind}, ${status}`);
  const used = documents.filter(({ status }) => status === "used").length;
  cli.out(`analysis: ${used} used, ${documents.length - used} not used`);
  cli.out(`Wrote ${command.output}/analysis.json and analysis.md`);
  const problem = documents.some(({ status }) =>
    ["incomplete", "conflict", "unreadable"].includes(status),
  );
  return problem ? 1 : 0;
}

/** What the CLI says of the language model's three jobs (spec LLM). */
async function classifyCommand(input: string, cli: CliDependencies): Promise<ExitCode> {
  const done = await classifyFolder({ input }, cli);
  if (!done.ok) return fail(cli, done.error);
  for (const outcome of done.value) {
    cli.out(
      "skipped" in outcome
        ? `skipped ${outcome.name}: ${outcome.skipped}`
        : `ok ${outcome.name}: ${outcome.done.class}`,
    );
  }
  return done.value.some((outcome) => "skipped" in outcome) ? 1 : 0;
}

async function reviewCommand(input: string, cli: CliDependencies): Promise<ExitCode> {
  const done = await reviewFolder({ input }, cli);
  if (!done.ok) return fail(cli, done.error);
  let problem = false;
  for (const outcome of done.value) {
    if ("skipped" in outcome) {
      problem = true;
      cli.out(`skipped ${outcome.name}: ${outcome.skipped}`);
    } else if (outcome.done.findings.length === 0) {
      cli.out(`ok ${outcome.name}: nothing to review`);
    } else {
      problem = true;
      cli.out(`review ${outcome.name}: ${outcome.done.findings.length} findings`);
      cli.out(`Wrote ${input}/${outcome.name}.review.json`);
    }
  }
  return problem ? 1 : 0;
}

async function askCommand(
  command: Extract<Command, { name: "ask" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const done = await askFolder(command, cli);
  if (!done.ok) return fail(cli, done.error);
  const { answer, skipped } = done.value;
  for (const { name, reason } of skipped) cli.out(`skipped ${name}: ${reason}`);
  if (!answer.answerable) {
    cli.out(NOT_SAID);
    return skipped.length > 0 ? 1 : 0;
  }
  for (const issue of answer.unverified) cli.out(`Not verified: ${issue}`);
  cli.out(answer.answer);
  if (answer.sources.length > 0) {
    cli.out("Sources:");
    for (const { document, quote } of answer.sources) cli.out(`  ${document}: «${quote}»`);
  }
  return answer.unverified.length > 0 || skipped.length > 0 ? 1 : 0;
}

async function serve(
  command: Extract<Command, { name: "serve" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const started = await serveScreen(command, cli);
  if (!started.ok) return fail(cli, started.error);
  cli.out(`Listening on http://${command.host}:${command.port}`);
  return 0;
}

function report(result: DocumentResult, cli: CliDependencies): void {
  if (result.status === "failed") cli.error(`failed ${result.name}: ${result.reason}`);
  else cli.out(doneLine(result));
}

/** What the CLI says of a document it anonymized (specs CLI, EXT and OCR). */
export function doneLine(result: Extract<DocumentResult, { status: "done" }>): string {
  const { name, entities, notValidated, pagesWithoutText, pagesReadByOcr, unreadableWords } =
    result;
  const blank =
    pagesWithoutText.length > 0 ? `; no text on pages ${pagesWithoutText.join(", ")}` : "";
  const ocr = pagesReadByOcr.length > 0 ? `; read by OCR: pages ${pagesReadByOcr.join(", ")}` : "";
  const unreadable =
    unreadableWords > 0
      ? `; ${unreadableWords} unreadable word${unreadableWords === 1 ? "" : "s"}`
      : "";
  return `ok ${name}: ${entities} entities (${notValidated} not validated)${blank}${ocr}${unreadable}`;
}
