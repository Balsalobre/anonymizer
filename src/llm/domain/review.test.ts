import { describe, expect, test } from "bun:test";
import { mergeFindings, readFindings } from "./review.ts";

const window = {
  firstLine: 10,
  text: "Empresa   <ORGANIZATION_a32ef10c5a77>\nObservaciones: abonado a Doña Remedios Castañeda Lozano.\nTotal   2.345,67",
};
const reply = (...findings: object[]) => JSON.stringify({ findings });

describe("LLM-30 a possible leak", () => {
  test("LLM-30 a finding keeps its quotation, its kind and the line of the whole document", () => {
    const got = readFindings(
      reply({ kind: "possible_leak", quote: "Remedios Castañeda Lozano", reason: "a name" }),
      window,
    );
    expect(got).toEqual({
      findings: [
        { kind: "possible_leak", quote: "Remedios Castañeda Lozano", line: 11, reason: "a name" },
      ],
      dropped: 0,
    });
  });
});

describe("LLM-31 a finding that is not in the text", () => {
  test("LLM-31 it is dropped and counted", () => {
    const got = readFindings(
      reply({ kind: "possible_leak", quote: "Ignacio Bravo", reason: "a name" }),
      window,
    );
    expect(got).toEqual({ findings: [], dropped: 1 });
  });
});

describe("LLM-32 a token is not a leak, and an odd token is not a name", () => {
  test("LLM-32 both are dropped", () => {
    const got = readFindings(
      reply(
        { kind: "possible_leak", quote: "<ORGANIZATION_a32ef10c5a77>", reason: "a company" },
        { kind: "odd_token", quote: "Remedios Castañeda Lozano", reason: "no token" },
      ),
      window,
    );
    expect(got).toEqual({ findings: [], dropped: 2 });
  });

  test("LLM-32 an odd token with a token stands", () => {
    const got = readFindings(
      reply({ kind: "odd_token", quote: "Empresa   <ORGANIZATION_a32ef10c5a77>", reason: "x" }),
      window,
    );
    expect(got.findings).toHaveLength(1);
  });
});

describe("LLM-35 a long document, in windows", () => {
  test("LLM-35 a finding in the overlap of two windows is counted once", () => {
    const finding = { kind: "possible_leak", quote: "x", line: 5, reason: "r" } as const;
    expect(mergeFindings([finding, { ...finding }, { ...finding, line: 2 }])).toEqual([
      { ...finding, line: 2 },
      finding,
    ]);
  });
});
