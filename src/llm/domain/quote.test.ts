import { describe, expect, test } from "bun:test";
import { isQuoted } from "./quote.ts";

describe("LLM-11 a quotation that is not in the text", () => {
  const text = "Retención IRPF 15,00 %   351,85\nLíquido a percibir   1.883,57 €";

  test("LLM-11 a quotation in the text, however it is spaced or accented", () => {
    expect(isQuoted("Retención IRPF 15,00 % 351,85", text)).toBe(true);
    expect(isQuoted("liquido a percibir", text)).toBe(true);
  });

  test("LLM-11 a quotation that is not in the text, or is empty", () => {
    expect(isQuoted("Retención IRPF 16,00 %", text)).toBe(false);
    expect(isQuoted("  ", text)).toBe(false);
  });
});
