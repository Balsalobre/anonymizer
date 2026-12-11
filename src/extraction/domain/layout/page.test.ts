import { describe, expect, test } from "bun:test";
import { draw } from "../../../../test/support/draw.ts";
import { detect } from "../../../detection/index.ts";
import { labelAbove } from "../document.ts";
import { layOut } from "./lines.ts";
import { pageOf } from "./page.ts";

/** Draws the rows (each a list of [text, x]) from the top, 20 points apart. */
function form(...rows: [string, number][][]) {
  return rows.flatMap((cells, index) =>
    cells.flatMap(([text, x]) => draw(text, x, 700 - index * 20)),
  );
}

const found = (glyphs: ReturnType<typeof form>) =>
  detect({ pages: [pageOf(1, layOut(glyphs))] }).map(({ type, text }) => [type, text]);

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
    const start = page.text.indexOf("28013");
    expect(page.text.slice(start, start + 5)).toBe("28013");
    expect(labelAbove(page, start)).toBe("Código postal");
    expect(labelAbove(page, page.text.indexOf("Madrid"))).toBe("Provincia");
    expect(labelAbove(page, 0)).toBeUndefined();
  });

  test("a page of plain text has no cells above", () => {
    expect(labelAbove({ number: 1, text: "Código postal\n28013" }, 14)).toBeUndefined();
  });

  test("EXT-05 the label is above its value", () => {
    expect(
      found(
        form(LABELS, [
          ["28013", 50],
          ["Madrid", 200],
        ]),
      ),
    ).toEqual([["POSTCODE", "28013"]]);
  });

  test("EXT-05 the label is above, however far up", () => {
    const above = [
      ...form([
        ["Otro", 50],
        ["Código postal", 200],
      ]),
      ...draw("28013", 200, 300),
    ];
    expect(found(above)).toEqual([["POSTCODE", "28013"]]);
  });

  test("EXT-05 a label above works for dates of birth, NAF and CCC too", () => {
    const labels: [string, string, string, string][] = [
      ["Fecha de nacimiento", "01/02/1980", "DATE_OF_BIRTH", "01/02/1980"],
      ["NAF", "123456789012", "NAF", "123456789012"],
      ["Cuenta", "12345678901234567890", "IBAN", "12345678901234567890"],
    ];
    for (const [label, value, type, text] of labels) {
      expect(
        found(
          form(
            [
              ["Otro", 50],
              [label, 200],
            ],
            [
              ["x", 50],
              [value, 200],
            ],
          ),
        ),
      ).toEqual([[type, text]]);
    }
  });

  test("EXT-06 the label is above another column", () => {
    expect(
      found(
        form(LABELS, [
          ["Madrid", 50],
          ["28013", 200],
        ]),
      ),
    ).toEqual([]);
  });

  test("EXT-06 a line of other text is between the label and the value", () => {
    const glyphs = form(
      LABELS,
      [["Datos del domicilio fiscal de la persona declarante", 50]],
      [["28013", 50]],
    );
    expect(found(glyphs)).toEqual([]);
  });

  test("EXT-06 the label must be the whole cell above", () => {
    expect(found(form([["Código postal del declarante", 50]], [["28013", 50]]))).toEqual([]);
  });

  test("EXT-06 the same number with no label above is not detected", () => {
    expect(found(form([["Provincia", 50]], [["28013", 50]]))).toEqual([]);
  });

  test("EXT-06 turned text has no label above", () => {
    const turned = draw("Código postal", 0, 100).map((glyph) => ({
      ...glyph,
      quarterTurns: 1 as const,
      left: 20,
      right: 30,
      bottom: 100 + glyph.left,
      top: 100 + glyph.right,
    }));
    expect(found([...turned, ...draw("28013", 50, 700)])).toEqual([]);
  });
});
