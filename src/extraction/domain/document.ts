/** A piece of the page's text with no cell gap inside, and the label above it, if any. */
export interface PageCell {
  /** Offsets in the page's text. */
  readonly start: number;
  readonly end: number;
  /** The whole text of the cell right above this one. Only pages read from a layout have it. */
  readonly above?: string;
}

export interface Page {
  /** Starts at 1. */
  readonly number: number;
  readonly text: string;
  /** Where the cells are. Plain text has none. */
  readonly cells?: readonly PageCell[];
}

export interface Document {
  readonly pages: readonly Page[];
}

/** The cell above the one that holds this offset (spec EXT). */
export function labelAbove(page: Page, offset: number): string | undefined {
  return page.cells?.find((cell) => cell.start <= offset && offset < cell.end)?.above;
}
