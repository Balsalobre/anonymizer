// Turns characters with a position into lines of text, the way a person would read the page.
// A PDF has no lines: it draws pieces anywhere, in any order. The rules are in spec EXT.

/**
 * One character and the box it occupies. `y` grows upwards, as in PDF; a source that measures
 * downwards (OCR) flips its boxes before calling.
 */
export interface Glyph {
  readonly text: string;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
  /** How far the text is turned, counterclockwise: 0, 90, 180 or 270 degrees. */
  readonly quarterTurns: 0 | 1 | 2 | 3;
}

/** A piece of a line with no cell gap inside. */
export interface Cell {
  readonly text: string;
  readonly left: number;
  readonly right: number;
}

export interface Row {
  readonly cells: readonly Cell[];
  /** Read from text that is not upright. Its cell positions are in the text's own frame. */
  readonly turned: boolean;
}

/** Between two cells. Three, because a rule accepts one space inside a value (spec EXT). */
export const CELL_SEPARATOR = "   ";
const NO_GAP = 0.15;
const SPACE_GAP = 1;
const BOX_RUN = 5;
const BOX_TOLERANCE = 0.1;

const INVISIBLE = /[­​-‍⁠﻿]/gu;
const MARK = /^\p{M}+$/u;

/** A glyph in its own frame: as if its text were upright. */
interface Box {
  readonly text: string;
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
  readonly top: number;
}

export function layOut(glyphs: readonly Glyph[]): readonly Row[] {
  const rows: Row[] = [];
  for (const turns of [0, 1, 2, 3] as const) {
    const group = glyphs.filter((glyph) => glyph.quarterTurns === turns).flatMap(clean);
    for (const line of groupLines(attachMarks(group.map((glyph) => upright(glyph, turns))))) {
      rows.push({ cells: cellsOf(line), turned: turns !== 0 });
    }
  }
  return rows;
}

/** The text of each row, one row per line. */
export function textOf(rows: readonly Row[]): string {
  return rows.map((row) => row.cells.map((cell) => cell.text).join(CELL_SEPARATOR)).join("\n");
}

/** Drops invisible characters, and whitespace: the gap between characters says where it was. */
function clean(glyph: Glyph): Glyph[] {
  const text = glyph.text.replace(INVISIBLE, "");
  return /\S/u.test(text) ? [{ ...glyph, text }] : [];
}

function upright(glyph: Glyph, turns: 0 | 1 | 2 | 3): Box {
  const { text, left, right, bottom, top } = glyph;
  switch (turns) {
    case 0:
      return { text, left, right, bottom, top };
    case 1:
      return { text, left: bottom, right: top, bottom: -right, top: -left };
    case 2:
      return { text, left: -right, right: -left, bottom: -top, top: -bottom };
    case 3:
      return { text, left: -top, right: -bottom, bottom: left, top: right };
  }
}

const centre = (box: Box) => (box.left + box.right) / 2;
const middle = (box: Box) => (box.top + box.bottom) / 2;
const height = (box: Box) => box.top - box.bottom;

/** A combining accent drawn as its own character goes with the letter it sits on. */
function attachMarks(boxes: readonly Box[]): Box[] {
  const bases = boxes.filter((box) => !MARK.test(box.text));
  if (bases.length === 0) return [...boxes];
  const marks = new Map<Box, Box[]>();
  for (const mark of boxes.filter((box) => MARK.test(box.text))) {
    const base = bases.reduce((best, box) =>
      Math.abs(centre(box) - centre(mark)) < Math.abs(centre(best) - centre(mark)) ? box : best,
    );
    marks.set(base, [...(marks.get(base) ?? []), mark]);
  }
  return bases.map((base) => ({
    ...base,
    text: base.text + (marks.get(base) ?? []).map((mark) => mark.text).join(""),
  }));
}

/** Two boxes are on the same line if their centers are closer than half the taller one. */
function groupLines(boxes: readonly Box[]): Box[][] {
  const lines: Box[][] = [];
  const ordered = [...boxes].sort((a, b) => middle(b) - middle(a) || a.left - b.left);
  for (const box of ordered) {
    const line = lines.at(-1);
    const first = line?.[0];
    if (line && first && middle(first) - middle(box) < Math.max(height(first), height(box)) / 2) {
      line.push(box);
    } else {
      lines.push([box]);
    }
  }
  return lines.map((line) => line.sort((a, b) => a.left - b.left));
}

function cellsOf(line: readonly Box[]): Cell[] {
  const separators = separate(line);
  const cells: { text: string; left: number; right: number }[] = [];
  line.forEach((box, index) => {
    const cell = cells.at(-1);
    if (cell && separators[index] !== CELL_SEPARATOR) {
      cell.text += (separators[index] ?? "") + box.text;
      cell.right = box.right;
    } else {
      cells.push({ text: box.text, left: box.left, right: box.right });
    }
  });
  return cells.map((cell) => ({ ...cell, text: cell.text.normalize("NFC") }));
}

/** What goes before each box: nothing, a space or a cell separator. */
function separate(line: readonly Box[]): string[] {
  const separators = line.map((box, index) => {
    const before = line[index - 1];
    if (!before) return "";
    const gap = box.left - before.right;
    const size = Math.max(height(box), height(before));
    if (gap <= size * NO_GAP) return "";
    return gap <= size * SPACE_GAP ? " " : CELL_SEPARATOR;
  });
  joinBoxes(line, separators);
  return separators;
}

/**
 * One box per character: a run of five or more single characters at the same distance from each
 * other is one value, however wide the gaps look. Distances are between centers, because a letter
 * is wider than a digit and the boxes are not.
 */
function joinBoxes(line: readonly Box[], separators: string[]): void {
  const alone = line.map(
    (_, index) =>
      (index === 0 || separators[index] !== "") &&
      (index === line.length - 1 || separators[index + 1] !== ""),
  );
  let start = 0;
  while (start < line.length) {
    const first = line[start] as Box;
    const second = line[start + 1];
    if (!alone[start] || !second || !alone[start + 1]) {
      start += 1;
      continue;
    }
    const pitch = centre(second) - centre(first);
    let end = start + 1;
    while (
      end + 1 < line.length &&
      alone[end + 1] &&
      Math.abs(centre(line[end + 1] as Box) - centre(line[end] as Box) - pitch) <=
        BOX_TOLERANCE * height(first)
    ) {
      end += 1;
    }
    if (end - start + 1 >= BOX_RUN) {
      for (let index = start + 1; index <= end; index++) separators[index] = "";
    }
    start = end;
  }
}
