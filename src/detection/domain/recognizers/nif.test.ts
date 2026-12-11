import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";
import { detect } from "../detect.ts";

describe("NIF and NIE", () => {
  test.each(["12345678Z", "12345678z", "12345678-Z", "12345678 Z", "12.345.678-Z", "K1234567L"])(
    "DET-10 ways of writing a NIF: %s",
    (text) => {
      expect(scan(text)).toEqual([valid("NIF", text)]);
    },
  );

  test.each(["12345678A", "12345678-A"])("DET-11 NIF with the wrong letter: %s", (text) => {
    expect(scan(text)).toEqual([invalid("NIF", text)]);
  });

  test("DET-12 a number followed by a word", () => {
    expect(scan("12345678 a pagar")).toEqual([]);
  });

  test.each(["X1234567L", "Y1234567X", "Z1234567R", "X-1234567-L"])("DET-13 NIE: %s", (text) => {
    expect(scan(text)).toEqual([valid("NIE", text)]);
  });

  test("DET-13 NIE with the wrong letter", () => {
    expect(scan("X1234567A")).toEqual([invalid("NIE", "X1234567A")]);
  });

  test("DET-16 VAT prefix", () => {
    const found = detect({ pages: [{ number: 1, text: "ES12345678Z" }] });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ type: "NIF", span: { start: 2, end: 11 }, validated: true });
  });
});
