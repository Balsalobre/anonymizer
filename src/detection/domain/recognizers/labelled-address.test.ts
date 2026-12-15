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
    "Domicilio: calle de la Ermita de San Antonio de la Florida esquina con la ronda de Segovia número 12",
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
});
