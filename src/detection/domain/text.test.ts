import { describe, expect, test } from "bun:test";
import { labelAbove, type TextPage } from "./text.ts";

describe("labelAbove", () => {
  const page: TextPage = {
    number: 1,
    text: "Código postal\n28013",
    cells: [
      { start: 0, end: 13 },
      { start: 14, end: 19, above: "Código postal" },
    ],
  };

  test("the label of the cell that holds the offset", () => {
    expect(labelAbove(page, 14)).toBe("Código postal");
    expect(labelAbove(page, 18)).toBe("Código postal");
  });

  test("no label for a cell with nothing above, or past the end of a cell", () => {
    expect(labelAbove(page, 0)).toBeUndefined();
    expect(labelAbove(page, 13)).toBeUndefined();
  });

  test("a page of plain text has no labels", () => {
    expect(labelAbove({ number: 1, text: page.text }, 14)).toBeUndefined();
  });
});
