import type { EntityDetector } from "../../../detection/index.ts";
import type { TextExtractor } from "../../../extraction/index.ts";
import { type Hasher, type KeyStore, keyFingerprint } from "../../../pseudonymization/index.ts";
import { err } from "../../../shared/result.ts";
import { anonymizeDocuments, type DocumentResult } from "../../application/anonymize-documents.ts";
import type { OutputWriter } from "../../application/ports.ts";
import { previewDocument } from "../../application/preview.ts";
import type { WebServer } from "../../application/web-server.ts";
import { type Command, parseCommand, USAGE } from "./command.ts";
import { findInput, isInside, readDocuments } from "./input.ts";

export interface CliDependencies {
  readonly extractor: TextExtractor;
  readonly detector: EntityDetector;
  readonly models?: readonly string[];
  readonly hasher: Hasher;
  readonly keyStore: KeyStore;
  readonly writerFor: (folder: string) => OutputWriter;
  readonly webServer: WebServer;
  readonly toolVersion: string;
  readonly now: () => string;
  readonly out: (line: string) => void;
  readonly error: (line: string) => void;
}

export type ExitCode = 0 | 1 | 2;

export async function runCli(args: readonly string[], cli: CliDependencies): Promise<ExitCode> {
  const command = parseCommand(args);
  if (command === undefined) return fail(cli, USAGE);
  try {
    switch (command.name) {
      case "help":
        cli.out(USAGE);
        return 0;
      case "keygen":
        return await keygen(command.key, cli);
      case "run":
        return await run(command, cli);
      case "serve":
        return await serve(command, cli);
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

async function keygen(location: string, cli: CliDependencies): Promise<ExitCode> {
  const created = await cli.keyStore.create(location);
  if (!created.ok) return fail(cli, `Key file already exists: ${location}. It was not changed.`);
  const fingerprint = keyFingerprint(cli.hasher, created.value);
  cli.out(`Key created: ${location} (fingerprint ${fingerprint}). Keep it private and backed up.`);
  return 0;
}

async function run(
  { input: path, output, key: location }: Extract<Command, { name: "run" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const found = await findInput(path);
  if (!found.ok) return fail(cli, `Input not found: ${path}`);
  const input = found.value;
  if (input.documents.length === 0) return fail(cli, `No .txt, .md or .pdf files in: ${path}`);
  if (await isInside(output, input.folder)) {
    return fail(cli, `The output folder must be outside the input folder: ${input.folder}`);
  }

  const key = await readKey(location, cli);
  if (!key.ok) return fail(cli, key.error);

  const results = await anonymizeDocuments(
    await readDocuments(input),
    {
      extractor: cli.extractor,
      detector: cli.detector,
      hasher: cli.hasher,
      writer: cli.writerFor(output),
    },
    {
      key: key.value,
      toolVersion: cli.toolVersion,
      generatedAt: cli.now(),
      ...(cli.models ? { models: cli.models } : {}),
    },
  );
  if (!results.ok) return fail(cli, results.error.message);

  for (const result of results.value) report(result, cli);
  for (const name of input.skipped) cli.out(`skipped ${name}: unsupported file type`);
  cli.out(
    "Names and organizations come from a model that can miss some, and addresses are not detected. Review the output before sharing it.",
  );
  return results.value.some(({ status }) => status === "failed") ? 1 : 0;
}

async function readKey(location: string, cli: CliDependencies) {
  const key = await cli.keyStore.read(location);
  if (key.ok) return key;
  return err(
    key.error === "missing"
      ? `Key file not found: ${location}. Create it with: anonymizer keygen ${location}`
      : `Invalid key file: ${location}. Expected 64 hex characters.`,
  );
}

async function serve(
  { key: location, host, port }: Extract<Command, { name: "serve" }>,
  cli: CliDependencies,
): Promise<ExitCode> {
  const key = await readKey(location, cli);
  if (!key.ok) return fail(cli, key.error);
  cli.webServer.listen({ host, port }, (input) =>
    previewDocument(
      input,
      { extractor: cli.extractor, detector: cli.detector, hasher: cli.hasher },
      {
        key: key.value,
        toolVersion: cli.toolVersion,
        generatedAt: cli.now(),
        ...(cli.models ? { models: cli.models } : {}),
      },
    ),
  );
  cli.out(`Listening on http://${host}:${port}`);
  return 0;
}

function report(result: DocumentResult, cli: CliDependencies): void {
  if (result.status === "failed") cli.error(`failed ${result.name}: ${result.reason}`);
  else {
    const { name, entities, notValidated, pagesWithoutText } = result;
    const blank =
      pagesWithoutText.length > 0 ? `; no text on pages ${pagesWithoutText.join(", ")}` : "";
    cli.out(`ok ${name}: ${entities} entities (${notValidated} not validated)${blank}`);
  }
}
