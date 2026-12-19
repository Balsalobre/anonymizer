import type { WindowSize } from "./windows.ts";
// What is asked of the model, byte for byte the same every time (spec LLM, LLM-06). The prompts
// are fixed here and have a version; changing one raises PROMPTS_VERSION.

export const PROMPTS_VERSION = 1;
export const SEED = 0;
export const TEMPERATURE = 0;
/** The context the model is loaded with, in tokens. Chosen with the model (ADR 0022). */
export const CONTEXT_TOKENS = 8192;
/** What is kept free for the answer. */
const ANSWER_TOKENS = 1024;

export const CLASSES = [
  "tax_return",
  "payslip",
  "contract",
  "deed",
  "bank_statement",
  "utility_bill",
  "other",
] as const;
export type DocumentClassName = (typeof CLASSES)[number];

export type Job = "classify" | "review" | "ask";

export interface ModelRequest {
  readonly job: Job;
  readonly system: string;
  readonly user: string;
  /** A JSON schema the answer must follow. */
  readonly schema: object;
  readonly seed: number;
  readonly temperature: number;
  readonly contextTokens: number;
}

const SYSTEM: Readonly<Record<Job, string>> = {
  classify: `You classify Spanish documents that were anonymized: personal data were replaced by tokens such as <PERSON_1a2b3c4d5e6f>. Choose the class that best describes the document:
- tax_return: an income tax return or draft (IRPF, declaración de la renta).
- payslip: a payslip or salary receipt.
- contract: any contract or agreement between parties (rent, services, sale, employment).
- deed: a notarial deed or a copy of one.
- bank_statement: a list of the movements of a bank account.
- utility_bill: an invoice or receipt for electricity, gas, water or telecom supply.
- other: anything else, or when you are not sure.
Answer with the class and ONE phrase copied exactly, character by character, from the text, that supports it. If the class is other, the phrase is an empty string.`,
  review: `You review an anonymized Spanish document. Personal data were replaced by tokens such as <PERSON_1a2b3c4d5e6f> or <ADDRESS_1a2b3c4d5e6f>: tokens are correct, never report them as leaks.
Report only what is WRITTEN in the text and should have been replaced:
- possible_leak: still written in the clear: the name of a person with or without a title ("Don Luis Pardo Gil", "la Sra. Ana Mora"), a street address ("calle Sol 7, 3.º A", "Gran Vía 12"), a date of birth ("nacido el 2 de mayo de 1980") or the name of a private company ("Talleres Mora, S.L."). This includes people named only as a notary, witness, contact or signatory.
- odd_token: a token placed where no personal data would be (for example in place of a job title or a heading).
Quote the text exactly, character by character. Do not report public bodies, generic job titles, headings, amounts or dates of the document itself. If there is nothing to report, return an empty list.`,
  ask: `You answer questions about anonymized Spanish documents. Personal data were replaced by tokens such as <ORGANIZATION_1a2b3c4d5e6f>. You get the text of the documents and, as FACTS, figures already worked out by a program: use them as they are and never calculate. In the FACTS amounts are in cents (71185 is 711,85 €) and rates in hundredths of a per cent (1500 is 15,00 %): write them as euros with a comma and two decimals, and as percentages, never as cents. Answer only from the documents and the facts, in the language of the question. For each thing you state, cite the document and quote, exactly and character by character, the line it comes from. If what was asked is not written in the documents or the facts, answerable is false and the answer is empty: do not answer with a related field, and do not explain what is missing.`,
};

const SCHEMA: Readonly<Record<Job, object>> = {
  classify: {
    type: "object",
    properties: { class: { type: "string", enum: CLASSES }, phrase: { type: "string" } },
    required: ["class", "phrase"],
  },
  review: {
    type: "object",
    properties: {
      findings: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["possible_leak", "odd_token"] },
            quote: { type: "string" },
            reason: { type: "string" },
          },
          required: ["kind", "quote", "reason"],
        },
      },
    },
    required: ["findings"],
  },
  ask: {
    type: "object",
    properties: {
      answerable: { type: "boolean" },
      answer: { type: "string" },
      citations: {
        type: "array",
        items: {
          type: "object",
          properties: { document: { type: "string" }, quote: { type: "string" } },
          required: ["document", "quote"],
        },
      },
    },
    required: ["answerable", "answer", "citations"],
  },
};

export interface NamedText {
  readonly name: string;
  readonly text: string;
}

function request(job: Job, user: string): ModelRequest {
  return {
    job,
    system: SYSTEM[job],
    user,
    schema: SCHEMA[job],
    seed: SEED,
    temperature: TEMPERATURE,
    contextTokens: CONTEXT_TOKENS,
  };
}

export const classifyRequest = (text: string): ModelRequest => request("classify", text);

export const reviewRequest = (text: string): ModelRequest => request("review", text);

/** The documents and the facts, then the question. `facts` is the analysis, as JSON, or empty. */
export function askRequest(
  question: string,
  documents: readonly NamedText[],
  facts: string,
): ModelRequest {
  const parts = [
    ...(facts === "" ? [] : [`FACTS (worked out by a program):\n${facts}`]),
    ...documents.map(({ name, text }) => `=== DOCUMENT ${name} ===\n${text}`),
    `QUESTION: ${question}`,
  ];
  return request("ask", parts.join("\n\n"));
}

/** A rough count, on the safe side for Spanish: one token for every three characters. */
export const estimateTokens = (text: string): number => Math.ceil(text.length / 3);

/** The tokens of a request, and the most it may have so the answer still fits. */
export function budgetOf({ system, user, contextTokens }: ModelRequest): {
  tokens: number;
  limit: number;
} {
  return {
    tokens: estimateTokens(system) + estimateTokens(user),
    limit: contextTokens - ANSWER_TOKENS,
  };
}

/** How much of a document one review request may carry: whole lines, with a few repeated. */
export function reviewWindowSize(): WindowSize {
  const { system, contextTokens } = reviewRequest("");
  const userTokens = contextTokens - ANSWER_TOKENS - estimateTokens(system);
  return { maxChars: userTokens * 3, overlapLines: 3 };
}
