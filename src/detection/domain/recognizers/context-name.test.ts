import { describe, expect, test } from "bun:test";
import { invalid, scan } from "../../../../test/support/scan.ts";

describe("names given away by their context", () => {
  test.each([
    ["Estimada Persona Ficticia Ejemplar:\n\nLe escribimos", "Persona Ficticia Ejemplar"],
    ["Estimado Sr. Ficticio Ejemplar,\nLe informamos", "Ficticio Ejemplar"],
    ["Estimados Ficticio y Ejemplar:", "Ficticio y Ejemplar"],
  ])("DET-87 a name after a greeting: %j", (text, name) => {
    expect(scan(text)).toEqual([invalid("PERSON", name)]);
  });

  test.each([
    ["Un saludo,\nFicticio Vendedor Ejemplar", "Ficticio Vendedor Ejemplar"],
    ["Atentamente,\n\n  Ficticia de la Ejemplar\n", "Ficticia de la Ejemplar"],
  ])("DET-87 a signature after a closing: %j", (text, name) => {
    expect(scan(text)).toEqual([invalid("PERSON", name)]);
  });

  test.each([
    [
      "12/11/2026   Transferencia de Ficticio Vendedor Ejemplar   150,00",
      "Ficticio Vendedor Ejemplar",
    ],
    ["Bizum a Ficticia Ejemplar\n", "Ficticia Ejemplar"],
    ["De otra parte, Persona Ficticia Ejemplar, con NIF fuera", "Persona Ficticia Ejemplar"],
  ])("DET-87 a name in a bank movement or before its ID: %j", (text, name) => {
    expect(scan(text)).toEqual([invalid("PERSON", name)]);
  });

  test.each([
    "Estimados Señores:",
    "Estimado cliente,\nLe informamos",
    "Un saludo,\nEl equipo de atención",
    "Un saludo,\nFicticio",
    "Transferencia de fondos   150,00",
    "Transferencia de Ficticia Energía, S.A.   150,00",
    "Pago a plazos",
  ])("DET-88 what is not a name: %j", (text) => {
    expect(scan(text)).toEqual([]);
  });

  test("DET-88 the payer of a payroll is an organization", () => {
    expect(scan("28/11/2026   Nómina Empresa Ficticia, S.L.   1.883,57")).toEqual([
      invalid("ORGANIZATION", "Empresa Ficticia, S.L."),
    ]);
    expect(scan("Nómina de Ejemplo Ficticio SA\n")).toEqual([
      invalid("ORGANIZATION", "Ejemplo Ficticio SA"),
    ]);
    expect(scan("Nómina del mes")).toEqual([]);
    expect(scan("Nómina Lucía Ficticia")).toEqual([]);
  });
});
