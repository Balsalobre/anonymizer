import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";
import { detect } from "../detect.ts";

describe("IBAN and CCC", () => {
  test.each([
    "ES9121000418450200051332",
    "ES91 2100 0418 4502 0005 1332",
    "ES91-2100-0418-4502-0005-1332",
  ])("DET-20 ways of writing a Spanish IBAN: %s", (text) => {
    expect(scan(text)).toEqual([valid("IBAN", text)]);
  });

  test("DET-21 Spanish IBAN with wrong check digits", () => {
    const text = "ES90 2100 0418 4502 0005 1332";
    expect(scan(text)).toEqual([invalid("IBAN", text)]);
  });

  test("DET-22 foreign IBAN", () => {
    const found = detect({ pages: [{ number: 1, text: "DE89 3704 0044 0532 0130 00 EUR" }] });
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ type: "IBAN", span: { start: 0, end: 27 }, validated: true });
  });

  test("DET-22 foreign IBAN with wrong check digits", () => {
    const types = scan("DE88 3704 0044 0532 0130 00 EUR").map((found) => found.type);
    expect(types).not.toContain("IBAN");
  });

  test.each([
    "21000418450200051332",
    "2100 0418 45 0200051332",
    "2100 0418 4502 0005 1332",
    "2100-0418-45-0200051332",
  ])("DET-23 account number without IBAN: %s", (text) => {
    expect(scan(text)).toEqual([valid("IBAN", text)]);
  });

  test("DET-24 account number with wrong control digits", () => {
    expect(scan("2100 0418 46 0200051332")).toEqual([invalid("IBAN", "2100 0418 46 0200051332")]);
    expect(scan("Cuenta: 21000418460200051332")).toEqual([invalid("IBAN", "21000418460200051332")]);
    expect(scan("Referencia 21000418460200051332")).toEqual([]);
  });

  test.each([
    ["IBAN: ES88262009615393621*****", "ES88262009615393621*****"],
    ["ES12 **** **** **** **** 1234", "ES12 **** **** **** **** 1234"],
  ])("DET-25 masked IBAN: %j", (text, value) => {
    expect(scan(text)).toEqual([invalid("IBAN", value)]);
  });

  test.each(["ES12 **** 1234", "****************1234"])("DET-25 not a masked IBAN: %j", (text) => {
    expect(scan(text).filter(({ type }) => type === "IBAN")).toEqual([]);
  });

  test("DET-23 account number right after another group of digits, with no remnant (DET-63)", () => {
    expect(scan("1234 2100 0418 4502 0005 1332")).toEqual([
      valid("IBAN", "2100 0418 4502 0005 1332"),
    ]);
  });
});
