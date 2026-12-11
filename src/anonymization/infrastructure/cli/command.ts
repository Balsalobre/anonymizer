import { parseArgs } from "node:util";

export const USAGE = `Usage:
  anonymizer run <input> <output> [--key <file>]
  anonymizer keygen <file>
  anonymizer --help

--key is keys/default.key if not given.`;

const DEFAULT_KEY = "keys/default.key";

export type Command =
  | { readonly name: "run"; readonly input: string; readonly output: string; readonly key: string }
  | { readonly name: "keygen"; readonly key: string }
  | { readonly name: "help" };

/** What the arguments ask for, or undefined if they make no sense. */
export function parseCommand(args: readonly string[]): Command | undefined {
  const parsed = parse(args);
  if (parsed === undefined) return undefined;
  const { values, positionals } = parsed;
  if (values.help) return { name: "help" };
  if ([...positionals, values.key].includes("")) return undefined;

  const [name, first, second] = positionals;
  if (name === "run" && positionals.length === 3 && first !== undefined && second !== undefined) {
    return { name, input: first, output: second, key: values.key ?? DEFAULT_KEY };
  }
  if (name === "keygen" && positionals.length === 2 && first !== undefined) {
    return values.key === undefined ? { name, key: first } : undefined;
  }
  return undefined;
}

function parse(args: readonly string[]) {
  try {
    return parseArgs({
      args: [...args],
      options: { key: { type: "string" }, help: { type: "boolean" } },
      allowPositionals: true,
    });
  } catch {
    return undefined;
  }
}
