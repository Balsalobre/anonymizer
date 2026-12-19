import { parseArgs } from "node:util";

export const USAGE = `Usage:
  anonymizer run <input> <output> [--key <file>]
  anonymizer analyze <input> <output>
  anonymizer ask <input> "<question>" [--docs <pattern>] [--analysis <file>]
  anonymizer classify <input>
  anonymizer review <input>
  anonymizer keygen <file>
  anonymizer serve [--key <file>] [--host <address>] [--port <number>]
  anonymizer --help

--key is keys/default.key if not given. serve listens on 127.0.0.1:8080 if not told otherwise.
analyze reads a folder written by run and writes analysis.json and analysis.md.
ask, classify and review use the local language model on a folder written by run (make llm).`;

const DEFAULT_KEY = "keys/default.key";
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = 8080;

export type Command =
  | { readonly name: "run"; readonly input: string; readonly output: string; readonly key: string }
  | { readonly name: "analyze"; readonly input: string; readonly output: string }
  | { readonly name: "classify" | "review"; readonly input: string }
  | {
      readonly name: "ask";
      readonly input: string;
      readonly question: string;
      readonly docs?: string;
      readonly analysis?: string;
    }
  | { readonly name: "keygen"; readonly key: string }
  | {
      readonly name: "serve";
      readonly key: string;
      readonly host: string;
      readonly port: number;
    }
  | { readonly name: "help" };

/** What the arguments ask for, or undefined if they make no sense. */
export function parseCommand(args: readonly string[]): Command | undefined {
  const parsed = parse(args);
  if (parsed === undefined) return undefined;
  const { values, positionals } = parsed;
  if (values.help) return { name: "help" };
  if ([...positionals, values.key, values.host, values.docs, values.analysis].includes("")) {
    return undefined;
  }

  const [name, first, second] = positionals;
  const ownOptions = [values.key, values.host, values.port];
  if (
    (name === "classify" || name === "review") &&
    positionals.length === 2 &&
    first !== undefined
  ) {
    const unwanted = [...ownOptions, values.docs, values.analysis];
    return unwanted.every((value) => value === undefined) ? { name, input: first } : undefined;
  }
  if (name === "ask" && positionals.length === 3 && first !== undefined && second !== undefined) {
    if (ownOptions.some((value) => value !== undefined)) return undefined;
    return {
      name,
      input: first,
      question: second,
      ...(values.docs === undefined ? {} : { docs: values.docs }),
      ...(values.analysis === undefined ? {} : { analysis: values.analysis }),
    };
  }
  if (values.docs !== undefined || values.analysis !== undefined) return undefined;
  if (name === "run" && positionals.length === 3 && first !== undefined && second !== undefined) {
    if (values.host !== undefined || values.port !== undefined) return undefined;
    return { name, input: first, output: second, key: values.key ?? DEFAULT_KEY };
  }
  if (
    name === "analyze" &&
    positionals.length === 3 &&
    first !== undefined &&
    second !== undefined
  ) {
    const unwanted = [values.key, values.host, values.port];
    return unwanted.every((value) => value === undefined)
      ? { name, input: first, output: second }
      : undefined;
  }
  if (name === "keygen" && positionals.length === 2 && first !== undefined) {
    return values.key === undefined && values.host === undefined && values.port === undefined
      ? { name, key: first }
      : undefined;
  }
  if (name === "serve" && positionals.length === 1) {
    const port = values.port === undefined ? DEFAULT_PORT : Number(values.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) return undefined;
    return {
      name,
      key: values.key ?? DEFAULT_KEY,
      host: values.host ?? DEFAULT_HOST,
      port,
    };
  }
  return undefined;
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      options: {
        key: { type: "string" },
        host: { type: "string" },
        port: { type: "string" },
        docs: { type: "string" },
        analysis: { type: "string" },
        help: { type: "boolean" },
      },
      allowPositionals: true,
    });
  } catch {
    return undefined;
  }
}
