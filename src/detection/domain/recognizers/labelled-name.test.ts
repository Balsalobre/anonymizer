import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";
import { detect } from "../detect.ts";

describe("names after a label", () => {
  test("DET-56 a name in capitals after a label", () => {
    expect(scan("TRABAJADOR: GARCIA PEREZ, ANTONIO JOSE")).toEqual([
      invalid("PERSON", "GARCIA PEREZ, ANTONIO JOSE"),
    ]);
    expect(scan("Nombre y apellidos: Nerea Goikoetxea Urrutia\n")).toEqual([
      invalid("PERSON", "Nerea Goikoetxea Urrutia"),
    ]);
    expect(scan("Titular: José Mª Castañeda")).toEqual([invalid("PERSON", "José Mª Castañeda")]);
  });

  test("DET-56 the value may be on the next line", () => {
    expect(scan("Apellidos y nombre\nRUIZ-TAGLE O'NEILL, CARMEN")).toEqual([
      invalid("PERSON", "RUIZ-TAGLE O'NEILL, CARMEN"),
    ]);
  });

  test("DET-57 an organization, and where the value ends", () => {
    expect(scan("EMPRESA: TRANSPORTES HERMANOS QUILES SA        CIF: B12345674")).toEqual([
      invalid("ORGANIZATION", "TRANSPORTES HERMANOS QUILES SA"),
      valid("CIF", "B12345674"),
    ]);
    expect(scan("Razón social: Construcciones Albar S.L.")).toEqual([
      invalid("ORGANIZATION", "Construcciones Albar S.L."),
    ]);
  });

  test.each([
    "Titular: 12345678Z",
    "Empresa:",
    "Pagador   NIF del pagador",
    "Empresa:   \nCIF B12345674",
    "Trabajador: el que figura en el contrato firmado por ambas partes",
  ])("DET-58 what is not a name: %j", (text) => {
    expect(scan(text).filter(({ type }) => type === "PERSON" || type === "ORGANIZATION")).toEqual(
      [],
    );
  });

  test("DET-58 the NIF is found as before", () => {
    expect(scan("Titular: 12345678Z")).toEqual([valid("NIF", "12345678Z")]);
  });

  test("DET-56 a label with a slash", () => {
    expect(scan("Trabajador/a   Persona Ficticia Ejemplar")).toEqual([
      invalid("PERSON", "Persona Ficticia Ejemplar"),
    ]);
  });

  test("DET-58 in a column of labels, the next label is not a name", () => {
    const text = "Empresa   Empresa Ficticia, S.L.\nCIF   B99996316";
    const cif = text.indexOf("CIF");
    const page = {
      number: 1,
      text,
      cells: [
        { start: 0, end: 7 },
        { start: 10, end: cif - 1 },
        { start: cif, end: cif + 3, above: "Empresa" },
        { start: cif + 6, end: text.length, above: "Empresa Ficticia, S.L." },
      ],
    };
    expect(detect({ pages: [page] }).map(({ type, text }) => [type, text])).toEqual([
      ["ORGANIZATION", "Empresa Ficticia, S.L."],
      ["CIF", "B99996316"],
    ]);
  });

  test.each([
    "Remun. total   3.000,00   Grupo   Importe   Aportación del trabajador\nAportación de la empresa",
    "Datos de la empresa contratante",
  ])("DET-59 a label inside a heading: %j", (text) => {
    expect(scan(text).filter(({ type }) => type === "PERSON" || type === "ORGANIZATION")).toEqual(
      [],
    );
  });
});
