export interface Page {
  /** Starts at 1. */
  readonly number: number;
  readonly text: string;
}

export interface Document {
  readonly pages: readonly Page[];
}
