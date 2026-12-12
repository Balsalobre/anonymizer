import { describe, expect, test } from "bun:test";
import { scan, valid } from "../../../test/support/scan.ts";
import type { EntityType } from "../../shared/entity-type.ts";
import type { Entity } from "./entity.ts";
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

  test("entities that only touch, or are on different pages, do not overlap", () => {
    const first = entity("NIF", 0, 9, true);
    const touching = entity("PHONE", 9, 18, true);
    const otherPage = { ...first, span: { ...first.span, page: 2 } };
    expect(resolveOverlaps([otherPage, touching, first])).toEqual([first, touching, otherPage]);
  });
});
