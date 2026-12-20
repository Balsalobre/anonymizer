import { describe, expect, test } from "bun:test";
import { invalid, scan } from "../../../../test/support/scan.ts";

const organization = (text: string) => invalid("ORGANIZATION", text);

describe("names of institutions with no label", () => {
  test.each([
    ["Servicio de Urología Hospital Dr. Ficticio Avda. Ejemplo, 90", "Hospital Dr. Ficticio"],
    ["Hospital Universitario La Ficticia, Paseo", "Hospital Universitario La Ficticia"],
    ["del Hospital Pediátrico Dr. Ana B. Ejemplo para", "Hospital Pediátrico Dr. Ana B. Ejemplo"],
    ["Centro de Salud Ficticia II. C/", "Centro de Salud Ficticia II"],
    ["Hospital Universitario Vall d´Ejemplo, Torrent", "Hospital Universitario Vall d´Ejemplo"],
    ['Hospital Militar "Dr. Ficticio Ejemplo" Servicio', 'Hospital Militar "Dr. Ficticio Ejemplo"'],
    [
      "Hospital Central de la Ficticia «Ejemplo Ulla».",
      "Hospital Central de la Ficticia «Ejemplo Ulla»",
    ],
    ["Complejo Hospitalario de Ejemplo C/Ficticia, 3", "Complejo Hospitalario de Ejemplo"],
    ["Hospital Virgen del Camino - Ficticia", "Hospital Virgen del Camino"],
  ])("DET-85 the whole name of a hospital or a centre: %j", (text, name) => {
    expect(scan(text).filter((e) => e.type === "ORGANIZATION")).toEqual([organization(name)]);
  });

  test.each([
    "acude a su Centro de Salud",
    "Hospital General Universitario.",
    "Centro de Salud Mental",
    "en el Hospital de Día",
    "el hospital ficticio",
  ])("DET-86 a kind of place with no name of its own: %j", (text) => {
    expect(scan(text)).toEqual([]);
  });
});
