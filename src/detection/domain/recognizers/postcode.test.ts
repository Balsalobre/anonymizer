import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

describe("postcode", () => {
  test.each(["C.P. 28013", "CP: 28013", "Código Postal 28013", "CODIGO POSTAL:\n28013"])(
    "DET-50 postcode after a label: %j",
    (text) => {
      expect(scan(text)).toEqual([valid("POSTCODE", "28013")]);
    },
  );

  test("DET-50 the line break can be at most one", () => {
    expect(scan("C.P.\r\n28013")).toEqual([valid("POSTCODE", "28013")]);
    expect(scan("C.P.\n\n28013")).toEqual([]);
  });

  test("DET-50 a label with a combining accent", () => {
    expect(scan("Código postal 28013".normalize("NFD"))).toEqual([valid("POSTCODE", "28013")]);
  });

  test.each(["Casilla 28013", "28013 euros", "TCP 28013", "99013 Villaficticia"])(
    "DET-51 five digits without a label: %s",
    (text) => {
      expect(scan(text)).toEqual([]);
    },
  );

  test.each(["99001", "00001", "53001"])("DET-52 postcode of no province: %s", (value) => {
    expect(scan(`C.P. ${value}`)).toEqual([invalid("POSTCODE", value)]);
  });
});
