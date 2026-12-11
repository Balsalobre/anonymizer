import type { Page, PageCell } from "../document.ts";
import { CELL_SEPARATOR, type Cell, type Row, textOf } from "./lines.ts";

/** A page of text, with where each cell is and which one is above it. */
export function pageOf(number: number, rows: readonly Row[]): Page {
  const cells: PageCell[] = [];
  let offset = 0;
  rows.forEach((row, index) => {
    const above = rows[index - 1];
    let start = offset;
    for (const cell of row.cells) {
      const label = row.turned || above?.turned ? undefined : cellAbove(cell, above);
      cells.push({
        start,
        end: start + cell.text.length,
        ...(label === undefined ? {} : { above: label }),
      });
      start += cell.text.length + CELL_SEPARATOR.length;
    }
    offset = start - CELL_SEPARATOR.length + 1;
  });
  return { number, text: textOf(rows), cells };
}

/** The cell of the previous line that overlaps this one the most. */
function cellAbove(cell: Cell, above: Row | undefined): string | undefined {
  let best: { text: string; overlap: number } | undefined;
  for (const candidate of above?.cells ?? []) {
    const overlap = Math.min(cell.right, candidate.right) - Math.max(cell.left, candidate.left);
    if (overlap > 0 && overlap > (best?.overlap ?? 0)) best = { text: candidate.text, overlap };
  }
  return best?.text;
}
