import { describe, expect, test } from "bun:test";
import { readAnswer } from "./ask.ts";

const documents = [
  {
    name: "payslip-2025-01",
    text: "Retención IRPF 15,00 %   351,85\nLíquido a percibir   1.883,57 €",
  },
];
const facts = '{"withholdingCents":422220}';
const reply = (body: object) => JSON.stringify(body);

describe("LLM-10 a question, with its sources", () => {
  test("LLM-10 a cited, found answer has its sources and nothing unverified", () => {
    const got = readAnswer(
      reply({
        answerable: true,
        answer: "Se retuvieron 351,85 €.",
        citations: [{ document: "payslip-2025-01", quote: "Retención IRPF 15,00 % 351,85" }],
      }),
      documents,
      facts,
    );
    expect(got).toEqual({
      answerable: true,
      answer: "Se retuvieron 351,85 €.",
      sources: [{ document: "payslip-2025-01", quote: "Retención IRPF 15,00 % 351,85" }],
      unverified: [],
    });
  });
});

describe("LLM-11 a quotation that is not in the text", () => {
  test("LLM-11 it is not a source, and it is said", () => {
    const got = readAnswer(
      reply({
        answerable: true,
        answer: "351,85 €",
        citations: [
          { document: "payslip-2025-01", quote: "Retención 999" },
          { document: "other", quote: "x" },
        ],
      }),
      documents,
      facts,
    );
    expect(got).toMatchObject({
      sources: [],
      unverified: [
        "the quotation «Retención 999» is not in payslip-2025-01",
        "the quotation «x» is not in other",
      ],
    });
  });

  test("LLM-11 an answer that cites nothing is unverified", () => {
    const got = readAnswer(
      reply({ answerable: true, answer: "351,85 €", citations: [] }),
      documents,
      facts,
    );
    expect(got).toMatchObject({ unverified: ["the answer cites nothing"] });
  });
});

describe("LLM-12 figures come from the analysis", () => {
  const cited = [{ document: "payslip-2025-01", quote: "Líquido a percibir" }];

  test("LLM-12 a figure of the facts is verified", () => {
    const got = readAnswer(
      reply({ answerable: true, answer: "4.222,20 €", citations: cited }),
      documents,
      facts,
    );
    expect(got).toMatchObject({ unverified: [] });
  });

  test("LLM-12 a quotation of the facts is a source, called analysis", () => {
    const got = readAnswer(
      reply({
        answerable: true,
        answer: "4.222,20 €",
        citations: [{ document: "FACTS", quote: '"withholdingCents":422220' }],
      }),
      documents,
      facts,
    );
    expect(got).toEqual({
      answerable: true,
      answer: "4.222,20 €",
      sources: [{ document: "analysis", quote: '"withholdingCents":422220' }],
      unverified: [],
    });
  });

  test("LLM-12 a figure that is nowhere is not", () => {
    const got = readAnswer(
      reply({ answerable: true, answer: "4.500,00 €", citations: cited }),
      documents,
      facts,
    );
    expect(got).toMatchObject({ unverified: ["4.500,00 is in no document"] });
  });
});

describe("LLM-15 the documents do not say", () => {
  test("LLM-15 not answerable", () => {
    expect(
      readAnswer(reply({ answerable: false, answer: "", citations: [] }), documents, facts),
    ).toEqual({
      answerable: false,
    });
  });
});
