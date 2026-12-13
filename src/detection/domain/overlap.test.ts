import { describe, expect, test } from "bun:test";
import { scan, valid } from "../../../test/support/scan.ts";
import type { EntityType } from "../../shared/entity-type.ts";
import type { Entity } from "./entity.ts";
import { normalize } from "./normalize.ts";
import { resolveOverlaps } from "./overlap.ts";

const entity = (type: EntityType, start: number, end: number, validated: boolean): Entity => ({
  type,
  span: { page: 1, start, end },
  text: "x".repeat(end - start),
  normalized: "X".repeat(end - start),
  source: "rule",
  validated,
});

describe("overlaps", () => {
  test("DET-60 the longest match wins", () => {
    expect(scan("12345678Z@example.com")).toEqual([valid("EMAIL", "12345678Z@example.com")]);
  });

  test("DET-61 length beats validation", () => {
    const iban = entity("IBAN", 0, 24, false);
    const phone = entity("PHONE", 10, 19, true);
    expect(resolveOverlaps([phone, iban])).toEqual([iban]);
  });

  test("DET-62 same span: the validated one wins", () => {
    const wrong = entity("NIF", 0, 9, false);
    const right = entity("PHONE", 0, 9, true);
    expect(resolveOverlaps([wrong, right])).toEqual([right]);
  });

  test("DET-62 same span, both validated: glossary order", () => {
    const nif = entity("NIF", 0, 9, true);
    const phone = entity("PHONE", 0, 9, true);
    expect(resolveOverlaps([phone, nif])).toEqual([nif]);
  });

  test("DET-63 what sticks out of the winner is still hidden", () => {
    const text = "Banco Santander ES91 2100 0418 4502 0005 1332, oficina 12";
    const at = (value: string) => text.indexOf(value);
    const account = "ES91 2100 0418 4502 0005 1332";
    const iban: Entity = {
      type: "IBAN",
      span: { page: 1, start: at(account), end: at(account) + account.length },
      text: account,
      normalized: "ES9121000418450200051332",
      source: "rule",
      validated: true,
    };
    const organization: Entity = {
      type: "ORGANIZATION",
      span: { page: 1, start: 0, end: at(" 12") },
      text: text.slice(0, at(" 12")),
      normalized: text.slice(0, at(" 12")),
      source: "ner",
      validated: false,
    };
    const remnant = (value: string): Entity => ({
      type: "ORGANIZATION",
      span: { page: 1, start: at(value), end: at(value) + value.length },
      text: value,
      normalized: normalize({ type: "ORGANIZATION", text: value, validated: false }),
      source: "ner",
      validated: false,
    });
    expect(resolveOverlaps([organization, iban])).toEqual([
      remnant("Banco Santander"),
      iban,
      remnant("oficina"),
    ]);
  });

  test("DET-63 a loser inside the winner, a part with no letter or digit, or a structured type leaves nothing", () => {
    const winner = entity("IBAN", 2, 20, true);
    const inside = { ...entity("PERSON", 5, 14, false), source: "ner" as const };
    const dashes = {
      ...entity("PERSON", 0, 16, false),
      source: "ner" as const,
      text: `- ${"x".repeat(14)}`,
    };
    const digits = entity("NAF", 10, 26, false);
    expect(resolveOverlaps([inside, dashes, digits, winner])).toEqual([winner]);
  });

  test("entities that only touch, or are on different pages, do not overlap", () => {
    const first = entity("NIF", 0, 9, true);
    const touching = entity("PHONE", 9, 18, true);
    const otherPage = { ...first, span: { ...first.span, page: 2 } };
    expect(resolveOverlaps([otherPage, touching, first])).toEqual([first, touching, otherPage]);
  });
});
