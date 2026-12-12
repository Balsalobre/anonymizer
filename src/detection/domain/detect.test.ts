import { describe, expect, test } from "bun:test";
import { scan } from "../../../test/support/scan.ts";
import { detect } from "./detect.ts";

const onePage = (text: string) => ({ pages: [{ number: 1, text }] });

describe("detect", () => {
  test("DET-01 position of an entity", () => {
    expect(detect(onePage("NIF: 12345678Z."))).toEqual([
      {
        type: "NIF",
        span: { page: 1, start: 5, end: 14 },
        text: "12345678Z",
        normalized: "12345678Z",
        source: "rule",
        validated: true,
      },
    ]);
  });

  test("DET-02 repeated values", () => {
    const spans = detect(onePage("12345678Z y 12345678Z")).map((entity) => entity.span);
    expect(spans).toEqual([
      { page: 1, start: 0, end: 9 },
      { page: 1, start: 12, end: 21 },
    ]);
  });

  test("DET-03 several types, in order", () => {
    const document = {
      pages: [
        { number: 1, text: "persona@example.com 12345678Z" },
        { number: 2, text: "X1234567L" },
      ],
    };
    const first = detect(document);
    expect(first.map((entity) => [entity.span.page, entity.type])).toEqual([
      [1, "EMAIL"],
      [1, "NIF"],
      [2, "NIE"],
    ]);
    expect(detect(document)).toEqual(first);
  });

  test.each(["", "Total a ingresar: 1.234,56 €"])("DET-04 nothing to find: '%s'", (text) => {
    expect(scan(text)).toEqual([]);
  });

  test("DET-05 a value inside a longer word", () => {
    expect(scan("A12345678Z 912345678Z 12345678ZZ")).toEqual([]);
  });
});
