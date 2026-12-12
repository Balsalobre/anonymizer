import { describe, expect, test } from "bun:test";
import { draw } from "../../../../test/support/draw.ts";
import { layOut } from "./lines.ts";
import { pageOf } from "./page.ts";

/** Draws the rows (each a list of [text, x]) from the top, 20 points apart. */
function form(...rows: [string, number][][]) {
  return rows.flatMap((cells, index) =>
    cells.flatMap(([text, x]) => draw(text, x, 700 - index * 20)),
  );
}

const LABELS: [string, number][] = [
  ["Código postal", 50],
  ["Provincia", 200],
];

describe("pageOf", () => {
  test("the text has one line per row and the cells three spaces apart", () => {
    const page = pageOf(
      3,
      layOut(
        form(
          [
            ["NIF", 50],
            ["12345678Z", 200],
          ],
          [["Madrid", 50]],
        ),
      ),
    );
    expect(page.number).toBe(3);
    expect(page.text).toBe("NIF   12345678Z\nMadrid");
  });

  test("each cell knows where it is in the text, and which cell is above", () => {
    const page = pageOf(
      1,
      layOut(
        form(LABELS, [
          ["28013", 50],
          ["Madrid", 200],
        ]),
      ),
    );
    const postcode = page.text.indexOf("28013");
    const city = page.text.indexOf("Madrid");
    expect(page.cells).toEqual([
      { start: 0, end: 13 },
      { start: 16, end: 25 },
      { start: postcode, end: postcode + 5, above: "Código postal" },
      { start: city, end: city + 6, above: "Provincia" },
    ]);
  });
});
