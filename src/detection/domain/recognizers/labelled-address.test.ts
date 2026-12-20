import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";
import { detect } from "../detect.ts";

describe("addresses after a label", () => {
  test("DET-70 an address after a label, with its postcode inside", () => {
    expect(scan("Domicilio fiscal: C/ Mayor, 5, 3º B, 28013 Madrid")).toEqual([
      invalid("ADDRESS", "C/ Mayor, 5, 3º B, 28013 Madrid"),
    ]);
  });

  test("DET-70 the value ends at a gap, and the postcode after it is found as before", () => {
    expect(scan("DIRECCIÓN: AVDA. DE LA CONSTITUCIÓN 12   C.P.: 41001")).toEqual([
      invalid("ADDRESS", "AVDA. DE LA CONSTITUCIÓN 12"),
      valid("POSTCODE", "41001"),
    ]);
  });

  test("DET-70 a label after a gap between cells", () => {
    expect(scan("Titular: Persona Ficticia   Domicilio: Calle Falsa 1")).toEqual([
      invalid("PERSON", "Persona Ficticia"),
      invalid("ADDRESS", "Calle Falsa 1"),
    ]);
  });

  test("DET-70 in a PDF, the label may be the cell above", () => {
    const text = "Domicilio\nPlaza de España 1";
    const value = text.indexOf("Plaza");
    const page = {
      number: 1,
      text,
      cells: [
        { start: 0, end: 9 },
        { start: value, end: text.length, above: "Domicilio" },
      ],
    };
    expect(detect({ pages: [page] }).map(({ type, text }) => [type, text])).toEqual([
      ["ADDRESS", "Plaza de España 1"],
    ]);
  });

  test.each([
    "Domicilio: 5",
    "Domicilio:",
    "Domicilio: calle de la Ermita de San Antonio de la Florida esquina con la ronda de Ejemplo número 12",
    "Dirección de correo electrónico: ana@example.com",
    "Domicilio   Código postal",
    "Domicilio: NIF 12345678Z",
    "Datos del domicilio fiscal de la persona declarante",
  ])("DET-71 what is not an address: %j", (text) => {
    expect(scan(text).filter(({ type }) => type === "ADDRESS")).toEqual([]);
  });

  test("DET-71 the email and the NIF are found as before", () => {
    expect(scan("Dirección de correo electrónico: ana@example.com")).toEqual([
      valid("EMAIL", "ana@example.com"),
    ]);
    expect(scan("Domicilio: NIF 12345678Z")).toEqual([valid("NIF", "12345678Z")]);
  });

  test("DET-72 a town after a label", () => {
    expect(scan("Población   28013-MADRID   Categoría   Técnico")).toEqual([
      invalid("ADDRESS", "28013-MADRID"),
    ]);
    expect(scan("Localidad: Madrid")).toEqual([invalid("ADDRESS", "Madrid")]);
  });

  test("DET-72 a label above counts only for a value that starts its cell", () => {
    const text = "Población\nCódigo cuenta cotización   28 123456742";
    const second = text.indexOf("Código");
    const value = text.indexOf("28 ");
    const page = {
      number: 1,
      text,
      cells: [
        { start: 0, end: 9 },
        { start: second, end: second + 24, above: "Población" },
        { start: value, end: text.length },
      ],
    };
    expect(detect({ pages: [page] }).map(({ type, text }) => [type, text])).toEqual([
      ["CONTRIBUTION_ACCOUNT", "28 123456742"],
    ]);
  });

  test.each([
    ["Domicilio: Calle Padre José de Sosa, 22 - 1ª.", "Calle Padre José de Sosa, 22 - 1ª."],
    ["Domicilio: Calle Teodoro Camino, 27 .", "Calle Teodoro Camino, 27"],
    ["Domicilio: C/ Victor de la serna ,43. 10 A", "C/ Victor de la serna ,43. 10 A"],
    ["Domicilio: Plaza Carrera 7 #114-33. Piso 14", "Plaza Carrera 7 #114-33. Piso 14"],
    ["Domicilio: Calle Mayor, 5 – 2º B", "Calle Mayor, 5 – 2º B"],
  ])("DET-73 an address with dashes and loose punctuation: %j", (text, value) => {
    expect(scan(text)).toEqual([invalid("ADDRESS", value)]);
  });

  test("DET-73 a dash is not a word", () => {
    expect(scan("Domicilio: - 5").filter(({ type }) => type === "ADDRESS")).toEqual([]);
  });

  test.each([
    ["Localidad/ Provincia: Albacete", "Albacete"],
    ["Población / Provincia: La Palma", "La Palma"],
    ["MUNICIPIO/PROVINCIA   MADRID", "MADRID"],
  ])("DET-74 town and province in one field: %j", (text, value) => {
    expect(scan(text)).toEqual([invalid("ADDRESS", value)]);
  });

  test.each([
    ["Dirección de suministro: Calle Ejemplo 5 28013 Madrid", "Calle Ejemplo 5 28013 Madrid"],
    ["Dirección suministro: Travesía Ficticia", "Travesía Ficticia"],
    [
      "Dirección de suministro: Calle Ficticia, Villaejemplo,   Su comercializadora: Ficticia, S.L.",
      "Calle Ficticia, Villaejemplo",
    ],
  ])("DET-77 supply address labels, and a comma at the end: %j", (text, value) => {
    expect(scan(text)).toEqual([invalid("ADDRESS", value)]);
  });

  test("DET-77 a comma at the end of a name", () => {
    expect(scan("Titular: Lupe Ficticia Ejemplo,")).toEqual([
      invalid("PERSON", "Lupe Ficticia Ejemplo"),
    ]);
  });

  test("DET-72 in a PDF, the town may be below its label", () => {
    const text = "Municipio\nMADRID";
    const value = text.indexOf("MADRID");
    const page = {
      number: 1,
      text,
      cells: [
        { start: 0, end: 9 },
        { start: value, end: text.length, above: "Municipio" },
      ],
    };
    expect(detect({ pages: [page] }).map(({ type, text }) => [type, text])).toEqual([
      ["ADDRESS", "MADRID"],
    ]);
  });

  test("DET-79 the headings of the SEPE contract models", () => {
    const rows: [string, string][] = [
      ["NOMBRE O RAZÓN SOCIAL DE LA EMPRESA", "TRANSPORTES ALBEDO SL"],
      ["DOMICILIO SOCIAL", "Calle Alfarería 14"],
      ["MUNICIPIO DEL DOMICILIO", "ALBACETE"],
    ];
    let text = "";
    const cells: { start: number; end: number; above?: string }[] = [];
    for (const [heading, value] of rows) {
      cells.push({ start: text.length, end: text.length + heading.length });
      text += `${heading}\n`;
      cells.push({ start: text.length, end: text.length + value.length, above: heading });
      text += `${value}\n`;
    }
    text += "Domicilio social: Calle Alfarería 14";
    expect(
      detect({ pages: [{ number: 1, text, cells }] }).map(({ type, text, validated }) => [
        type,
        text,
        validated,
      ]),
    ).toEqual([
      ["ORGANIZATION", "TRANSPORTES ALBEDO SL", false],
      ["ADDRESS", "Calle Alfarería 14", false],
      ["ADDRESS", "ALBACETE", false],
      ["ADDRESS", "Calle Alfarería 14", false],
    ]);
  });
});
