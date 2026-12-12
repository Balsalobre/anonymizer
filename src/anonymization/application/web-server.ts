import type { InputFile } from "../../extraction/index.ts";
import type { Result } from "../../shared/result.ts";
import type { Preview } from "./preview.ts";

/** A screen where a person drops a document and sees it anonymized, without leaving the machine. */
export interface WebServer {
  listen(
    options: { readonly host: string; readonly port: number },
    analyze: (input: InputFile) => Promise<Result<Preview, string>>,
  ): void;
}
