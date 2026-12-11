import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

describe("CIF", () => {
  test.each(["B12345674", "B-12345674", "P1234567D", "G12345674", "G1234567D"])(
    "DET-14 CIF: %s",
    (text) => {
      expect(scan(text)).toEqual([valid("CIF", text)]);
    },
  );

  test.each(["B12345675", "B1234567D", "P12345674"])(
    "DET-15 CIF with the wrong control: %s",
    (text) => {
      expect(scan(text)).toEqual([invalid("CIF", text)]);
    },
  );
});
