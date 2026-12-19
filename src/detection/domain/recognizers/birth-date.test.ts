import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";
import { detect } from "../detect.ts";

describe("date of birth", () => {
  test.each(["12/03/1980", "12-03-1980", "12.03.1980", "1980-03-12", "12 de marzo de 1980"])(
    "DET-53 date of birth after a label: %s",
    (date) => {
      expect(scan(`Fecha de nacimiento: ${date}`)).toEqual([valid("DATE_OF_BIRTH", date)]);
    },
  );

  test.each(["nacida el 12/03/1980", "Nacido/a el 12/03/1980", "F. Nac.: 12/03/1980"])(
    "DET-53 other labels: %s",
    (text) => {
      expect(scan(text)).toEqual([valid("DATE_OF_BIRTH", "12/03/1980")]);
    },
  );

  test("DET-54 other dates", () => {
    expect(scan("Fecha de la nómina: 30/11/2026")).toEqual([]);
  });

  test.each(["31/02/1980", "12/03/80", "29/02/1900", "12/13/1980", "00/01/1980"])(
    "DET-55 doubtful date of birth: %s",
    (date) => {
      expect(scan(`Fecha de nacimiento: ${date}`)).toEqual([invalid("DATE_OF_BIRTH", date)]);
    },
  );

  test("DET-55 leap day", () => {
    expect(scan("Fecha de nacimiento: 29/02/2000")).toEqual([valid("DATE_OF_BIRTH", "29/02/2000")]);
  });

  test("DET-80 a format hint after the label", () => {
    expect(scan("Fecha de nacimiento (dd/mm/aaaa): 12/03/1980")).toEqual([
      valid("DATE_OF_BIRTH", "12/03/1980"),
    ]);
  });

  test.each([
    ["FECHA NACIMIENTO (dd/mm/aaaa) Nº SEGURIDAD SOCIAL", true],
    ["FECHA NACIMIENTO (dd/mm/aaaa)", true],
    ["Fecha de la nómina Nº SEGURIDAD SOCIAL", false],
  ])("DET-80 a date below a row of headings: %j", (heading, expected) => {
    const text = `${heading}\n12/03/1980`;
    const page = {
      number: 1,
      text,
      cells: [
        { start: 0, end: heading.length },
        { start: heading.length + 1, end: text.length, above: heading },
      ],
    };
    expect(detect({ pages: [page] }).map(({ type, text }) => [type, text])).toEqual(
      expected ? [["DATE_OF_BIRTH", "12/03/1980"]] : [],
    );
  });
});
