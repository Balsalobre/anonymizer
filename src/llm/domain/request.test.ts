import { describe, expect, test } from "bun:test";
import {
  askRequest,
  budgetOf,
  CONTEXT_TOKENS,
  classifyRequest,
  PROMPTS_VERSION,
  reviewRequest,
  SEED,
} from "./request.ts";

describe("LLM-06 the same request every time", () => {
  test("LLM-06 the same bytes, with the fixed parameters and no date or path", () => {
    const docs = [{ name: "payslip-2026-11", text: "Líquido a percibir   1.883,57 €" }];
    const one = askRequest("¿Cuánto?", docs, '{"a":1}');
    expect(JSON.stringify(askRequest("¿Cuánto?", docs, '{"a":1}'))).toBe(JSON.stringify(one));
    expect(one).toMatchObject({ seed: SEED, temperature: 0, contextTokens: CONTEXT_TOKENS });
    expect(PROMPTS_VERSION).toBe(1);
    for (const request of [one, classifyRequest("x"), reviewRequest("x")]) {
      expect(`${request.system}${request.user}`).not.toMatch(
        /20\d\d-\d\d-\d\dT|[A-Z]:\\|\/home\//u,
      );
      expect(request.schema).toBeObject();
    }
  });

  test("LLM-06 a request names its documents, the facts and the question in order", () => {
    const { user } = askRequest("¿Q?", [{ name: "a", text: "A" }], "F");
    expect(user).toBe(
      "FACTS (worked out by a program):\nF\n\n=== DOCUMENT a ===\nA\n\nQUESTION: ¿Q?",
    );
  });
});

describe("LLM-13 too much to read at once", () => {
  test("LLM-13 the budget is the context less what the answer needs", () => {
    const small = budgetOf(classifyRequest("hola"));
    expect(small.limit).toBe(CONTEXT_TOKENS - 1024);
    expect(small.tokens).toBeLessThan(small.limit);
    expect(budgetOf(classifyRequest("x".repeat(30000))).tokens).toBeGreaterThan(small.limit);
  });
});
