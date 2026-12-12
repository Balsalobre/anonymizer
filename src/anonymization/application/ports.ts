import type { InputFile } from "../../extraction/index.ts";
import type { Result } from "../../shared/result.ts";

export interface OutputFile {
  readonly name: string;
  readonly content: string;
}

export interface OutputWriter {
  write(file: OutputFile): Promise<void>;
}

/** What there is to read at a path: the documents of a folder, or one file. */
export interface Input {
  /** Where the documents are: the output must be somewhere else. */
  readonly folder: string;
  /** In file name order. */
  readonly documents: readonly string[];
  /** Files of a type nobody reads, in file name order. */
  readonly skipped: readonly string[];
}

/** The documents of a run, on whatever holds them. A location is whatever the person typed. */
export interface InputFolder {
  /** Looks at what there is to read, without reading it. */
  find(location: string): Promise<Result<Input, "missing">>;
  read(input: Input): Promise<InputFile[]>;
  /** Whether a location, which may not exist yet, is the folder or anything inside it. */
  isInside(location: string, folder: string): Promise<boolean>;
}
