export interface OutputFile {
  readonly name: string;
  readonly content: string;
}

export interface OutputWriter {
  write(file: OutputFile): Promise<void>;
}
