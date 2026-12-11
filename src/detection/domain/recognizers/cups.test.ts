import { describe, expect, test } from "bun:test";
import { invalid, scan, valid } from "../../../../test/support/scan.ts";

const WRITTEN = ["ES0021000000000001RK", "ES0021000000000001RK1F", "ES 0021 0000 0000 0001 RK 1F"];

describe("CUPS", () => {
  test.each(WRITTEN)("DET-33 CUPS: %s", (text) => {
    expect(scan(text)).toEqual([valid("CUPS", text)]);
  });

  test.each(WRITTEN.map((text) => text.replace("RK", "RR")))(
    "DET-33 CUPS with the wrong letters: %s",
    (text) => {
      expect(scan(text)).toEqual([invalid("CUPS", text)]);
    },
  );
});
