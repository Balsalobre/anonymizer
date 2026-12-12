// These scenarios check normalization (detection) and tokens (pseudonymization) together, so they
// live outside src/: a leaf context imports no other one, not even in its tests (ADR 0017).
import { describe, expect, test } from "bun:test";
import type { Entity } from "../../src/detection/index.ts";
import { detect } from "../../src/detection/index.ts";
import { generalize } from "../../src/pseudonymization/domain/generalize.ts";
import { replaceEntities } from "../../src/pseudonymization/domain/replace.ts";
import {
  chooseReplacements,
  type Replacement,
  render,
} from "../../src/pseudonymization/domain/replacement.ts";

const FAKE_HASH = () => "abcdef012345".padEnd(64, "0");

const entitiesOf = (text: string): Entity[] => detect({ pages: [{ number: 1, text }] });

function replacementsOf(entities: Entity[]): ReadonlyMap<Entity, Replacement> {
  const result = chooseReplacements(entities, FAKE_HASH);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function process(text: string): string {
  const entities = entitiesOf(text);
  const replacements = replacementsOf(entities);
  return replaceEntities(text, entities, (entity) => {
    const replacement = replacements.get(entity);
    return replacement === undefined ? "MISSING" : render(entity, replacement);
  });
}

function provinceOf(prefix: number): string | undefined {
  const [entity] = entitiesOf(`C.P. ${String(prefix).padStart(2, "0")}001`);
  return entity && generalize(entity);
}

// As in the spec, so that a slip in the code's own list shows up.
const PROVINCES = `01 Álava · 02 Albacete · 03 Alicante · 04 Almería · 05 Ávila · 06 Badajoz ·
07 Illes Balears · 08 Barcelona · 09 Burgos · 10 Cáceres · 11 Cádiz · 12 Castellón ·
13 Ciudad Real · 14 Córdoba · 15 A Coruña · 16 Cuenca · 17 Girona · 18 Granada ·
19 Guadalajara · 20 Gipuzkoa · 21 Huelva · 22 Huesca · 23 Jaén · 24 León · 25 Lleida ·
26 La Rioja · 27 Lugo · 28 Madrid · 29 Málaga · 30 Murcia · 31 Navarra · 32 Ourense ·
33 Asturias · 34 Palencia · 35 Las Palmas · 36 Pontevedra · 37 Salamanca ·
38 Santa Cruz de Tenerife · 39 Cantabria · 40 Segovia · 41 Sevilla · 42 Soria ·
43 Tarragona · 44 Teruel · 45 Toledo · 46 Valencia · 47 Valladolid · 48 Bizkaia ·
49 Zamora · 50 Zaragoza · 51 Ceuta · 52 Melilla`
  .split("·")
  .map((item) => item.trim());

describe("generalization", () => {
  test("GEN-01 postcode to province", () => {
    expect(process("C.P. 28013")).toBe("C.P. <POSTCODE=Madrid>");
  });

  test("GEN-01 a generalized entity has no token", () => {
    const entities = entitiesOf("C.P. 28013");
    expect([...replacementsOf(entities).values()]).toEqual([{ generalized: "Madrid" }]);
  });

  test("GEN-02 every province", () => {
    const actual = Array.from(
      { length: 52 },
      (_, index) => `${String(index + 1).padStart(2, "0")} ${provinceOf(index + 1)}`,
    );
    expect(actual).toEqual(PROVINCES);
  });

  test.each([
    ["12/03/1980", "1980-1989"],
    ["1989-12-31", "1980-1989"],
    ["1 de enero de 1985", "1980-1989"],
    ["01/01/1990", "1990-1999"],
  ])("GEN-03 date of birth to decade: %s", (date, decade) => {
    expect(process(`Fecha de nacimiento: ${date}.`)).toBe(
      `Fecha de nacimiento: <DATE_OF_BIRTH=${decade}>.`,
    );
  });

  test.each([
    ["C.P. 99001", "C.P. <POSTCODE_abcdef012345>"],
    ["Fecha de nacimiento: 31/02/1980", "Fecha de nacimiento: <DATE_OF_BIRTH_abcdef012345>"],
    ["Fecha de nacimiento: 12/03/80", "Fecha de nacimiento: <DATE_OF_BIRTH_abcdef012345>"],
  ])("GEN-04 invalid values get a token: %s", (text, expected) => {
    expect(process(text)).toBe(expected);
  });

  test("GEN-05 what is kept", () => {
    const text = "Nómina de 30/11/2026. Líquido: 1.234,56 €";
    expect(process(text)).toBe(text);
  });
});
