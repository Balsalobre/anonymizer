import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

describe("contribution account", () => {
  test.each(["28123456742", "28/1234567/42", "28 1234567 42", "28 123456742"])(
    "DET-35 the employer's contribution account: %s",
    (value) => {
      for (const gap of ["  ", "\n"]) {
        expect(scan(`Código cuenta cotización${gap}${value}`)).toEqual([
          valid("CONTRIBUTION_ACCOUNT", value),
        ]);
      }
    },
  );

  test("DET-35 a wrong control", () => {
    expect(scan("Código cuenta cotización  28 1234567 43")).toEqual([
      invalid("CONTRIBUTION_ACCOUNT", "28 1234567 43"),
    ]);
  });

  test.each(["Referencia 28123456742", "Cuenta: 28 123456742"])(
    "DET-36 eleven digits without a label: %s",
    (text) => {
      expect(scan(text).filter(({ type }) => type === "CONTRIBUTION_ACCOUNT")).toEqual([]);
    },
  );
});
