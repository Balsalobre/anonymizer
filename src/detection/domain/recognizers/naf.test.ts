import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

describe("NAF", () => {
  test.each(["281234567840", "28/12345678/40", "28 12345678 40", "28-12345678-40", "280123456742"])(
    "DET-30 ways of writing a NAF: %s",
    (text) => {
      expect(scan(text)).toEqual([valid("NAF", text)]);
    },
  );

  test.each([
    ["28/12345678/41", "28/12345678/41"],
    ["NAF: 281234567841", "281234567841"],
    ["Nº AFILIACION 281234567841", "281234567841"],
  ])("DET-31 NAF with wrong check digits: %s", (text, value) => {
    expect(scan(text)).toEqual([invalid("NAF", value)]);
  });

  test("DET-32 any other 12-digit number", () => {
    expect(scan("Referencia 281234567841")).toEqual([]);
  });

  test("DET-34 a NAF written as the province and ten digits", () => {
    expect(scan("28 1234567840")).toEqual([valid("NAF", "28 1234567840")]);
    expect(scan("Nº afiliación a la Seg. Social\n28 1234567841")).toEqual([
      invalid("NAF", "28 1234567841"),
    ]);
    expect(scan("Referencia 28 1234567841")).toEqual([]);
  });

  test.each([
    ["NASS: 281234567841", "281234567841"],
    ["NASS: 28 1234567841", "28 1234567841"],
  ])("DET-37 NASS as a label: %s", (text, value) => {
    expect(scan(text)).toEqual([invalid("NAF", value)]);
  });

  test("DET-37 without a label, still nothing", () => {
    expect(scan("Referencia 281234567841")).toEqual([]);
  });
});
