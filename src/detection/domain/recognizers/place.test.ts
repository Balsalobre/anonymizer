import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

const address = (text: string) => invalid("ADDRESS", text);

describe("addresses with no label", () => {
  test.each([
    ["Vive en C/ Ficticia Ejemplo, 28, 5.º E desde 2010", "C/ Ficticia Ejemplo, 28, 5.º E"],
    ["Avda. Pío XII, 36. Consulta", "Avda. Pío XII, 36"],
    ["en Paseo de la Ficticia, 261 y", "Paseo de la Ficticia, 261"],
    ["Urbanización Montejemplo, 188 A - 6, en", "Urbanización Montejemplo, 188 A - 6"],
    ["Calle Ejemplar, 4 -2º piso", "Calle Ejemplar, 4 -2º piso"],
    ["Travesía Ficticia s/n.", "Travesía Ficticia s/n"],
    ["Paseo Ejemplo", "Paseo Ejemplo"],
  ])("DET-81 a street after its kind: %j", (text, street) => {
    expect(scan(text)).toEqual([address(street)]);
  });

  test("DET-81 a kind of street with no name, and a phone after a street", () => {
    expect(scan("la calle principal, vía oral")).toEqual([]);
    expect(scan("C/ Ejemplo 5, 912345678")).toEqual([
      address("C/ Ejemplo 5"),
      valid("PHONE", "912345678"),
    ]);
  });

  test("DET-82 the town after a postcode, and the postcode", () => {
    expect(scan("28046 Villaejemplo de Arriba E-mail")).toEqual([
      valid("POSTCODE", "28046"),
      address("Villaejemplo de Arriba"),
    ]);
    expect(scan("08950, Ficticia")).toEqual([valid("POSTCODE", "08950"), address("Ficticia")]);
  });

  test.each([
    [
      "Natural de Madrid, reside en Las Palmas de Gran Canaria.",
      ["Madrid", "Las Palmas de Gran Canaria"],
    ],
    ["Villajoyosa (Alicante)", ["Villajoyosa", "Alicante"]],
  ])("DET-83 a province or a large town on its own: %j", (text, towns) => {
    expect(scan(text)).toEqual(towns.map(address));
  });

  test.each([
    "Lucía Toledo Ficticia",
    "en el Hospital Universitario de Salamanca",
    "de la Comunidad de Madrid",
    "Banco de España",
  ])("DET-84 a town inside a name is left to the model: %j", (text) => {
    expect(scan(text)).toEqual([]);
  });
});
