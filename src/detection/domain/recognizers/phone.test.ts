import { describe, expect, test } from "bun:test";
import { scan, valid } from "../../../../test/support/scan.ts";

describe("phone", () => {
  test.each([
    "600000001",
    "600 000 001",
    "600.000.001",
    "910 00 00 01",
    "+34 600 000 001",
    "0034600000001",
    "+44 20 0000 0001",
  ])("DET-40 ways of writing a phone number: %s", (text) => {
    expect(scan(text)).toEqual([valid("PHONE", text)]);
  });

  test.each(["612.345.678,90", "612.345.678 €", "612345678 EUR"])(
    "DET-41 amounts are not phones: %s",
    (text) => {
      expect(scan(text)).toEqual([]);
    },
  );
});
