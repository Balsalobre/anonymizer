import { describe, expect, test } from "bun:test";
import { despeckle, type Grey, removeLines, turnClockwise, turnCounterclockwise } from "./image.ts";

const INK = 0;
const PAPER = 255;

/** A page from rows of `#` (ink) and `.` (paper). */
function page(rows: readonly string[]): Grey {
  const width = rows[0]?.length ?? 0;
  const pixels = Uint8Array.from(rows.join("").split(""), (c) => (c === "#" ? INK : PAPER));
  return { width, height: rows.length, pixels };
}

function rows({ width, height, pixels }: Grey): string[] {
  return Array.from({ length: height }, (_, y) =>
    Array.from(pixels.slice(y * width, (y + 1) * width), (p) => (p < 128 ? "#" : ".")).join(""),
  );
}

describe("despeckle", () => {
  test("OCR-03 small groups of specks and holes go, strokes and their corners stay", () => {
    const before = page([
      ".#.....",
      ".##....",
      ".......",
      "...####",
      "...#.##",
      "...####",
      "...#...",
    ]);
    expect(rows(despeckle(before, 4))).toEqual([
      ".......",
      ".......",
      ".......",
      "...####",
      "...####",
      "...####",
      "...#...",
    ]);
  });

  test("OCR-03 a group as big as the minimum stays: a full stop is not a speck", () => {
    const dot = page(["....", ".##.", ".##.", "...."]);
    expect(rows(despeckle(dot, 4))).toEqual(rows(dot));
  });
});

describe("removeLines", () => {
  test("OCR-04 box edges go, the characters inside stay", () => {
    const before = page([
      "################",
      "#......#.......#",
      "#..##..#..##...#",
      "#..##..#..##...#",
      "#......#.......#",
      "################",
      "................",
      "..##............",
    ]);
    expect(rows(removeLines(before, 10))).toEqual([
      "................",
      "................",
      "...##.....##....",
      "...##.....##....",
      "................",
      "................",
      "................",
      "..##............",
    ]);
  });

  test("OCR-04 the grey border of a line goes too, up to the margin", () => {
    const before = page([
      "................",
      "################",
      "..............#.",
      "................",
      "....##..........",
    ]);
    // The pixel under the line is light grey: paper for OCR, but not white.
    const grey = {
      ...before,
      pixels: Uint8Array.from(before.pixels, (p, i) => (i === 2 * 16 + 3 ? 200 : p)),
    };
    const after = removeLines(grey, 10, 1);
    expect(after.pixels[2 * 16 + 3]).toBe(255);
    expect(rows(after)[4]).toBe("....##..........");
  });

  test("OCR-04 a short dash is not a line", () => {
    const dash = page(["........", "..####..", "........"]);
    expect(rows(removeLines(dash, 10))).toEqual(rows(dash));
  });
});

describe("turning", () => {
  const original = page(["#..", "..."]);

  test("clockwise, the top left corner goes to the top right", () => {
    expect(rows(turnClockwise(original))).toEqual([".#", "..", ".."]);
  });

  test("counterclockwise, the top left corner goes to the bottom left", () => {
    expect(rows(turnCounterclockwise(original))).toEqual(["..", "..", "#."]);
  });

  test("one and then the other give back the page", () => {
    expect(turnCounterclockwise(turnClockwise(original))).toEqual(original);
  });
});
