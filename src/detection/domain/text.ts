// What detection reads (ADR 0017): declared here, in its own words. Extraction's `Document` has
// this shape, so the orchestrator passes it as it is and the compiler checks that it fits.

/** A piece of a page with no gap inside, and the whole text of the cell right above it, if any. */
export interface TextCell {
  readonly start: number;
  readonly end: number;
  readonly above?: string;
}

export interface TextPage {
  /** Starts at 1. */
  readonly number: number;
  readonly text: string;
  /** Where the cells are, if the text came from a layout. Plain text has none. */
  readonly cells?: readonly TextCell[];
}

export interface PagedText {
  readonly pages: readonly TextPage[];
}

/** The cell above the one that holds this offset (spec EXT). */
export function labelAbove(page: TextPage, offset: number): string | undefined {
  return page.cells?.find((cell) => cell.start <= offset && offset < cell.end)?.above;
}
