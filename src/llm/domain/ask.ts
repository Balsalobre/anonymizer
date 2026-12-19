import { parseObject } from "./classify.ts";
import { unfoundFigures } from "./figures.ts";
import { isQuoted } from "./quote.ts";
import type { NamedText } from "./request.ts";

export interface Source {
  readonly document: string;
  readonly quote: string;
}

/** What the model answered, after the code checked it (spec LLM). */
export type Answer =
  | { readonly answerable: false }
  | {
      readonly answerable: true;
      readonly answer: string;
      /** The citations that are in the document they name. */
      readonly sources: readonly Source[];
      /** What could not be checked, for people to read. Empty when everything was. */
      readonly unverified: readonly string[];
    };

/** What a citation of the facts is called: they come from `analysis.json`, not from a document. */
const ANALYSIS = "analysis";

export const NOT_SAID = "The documents do not say.";

export function readAnswer(reply: string, documents: readonly NamedText[], facts: string): Answer {
  const value = parseObject(reply);
  const answer = value?.["answer"];
  if (value === undefined || typeof answer !== "string") {
    return {
      answerable: true,
      answer: "",
      sources: [],
      unverified: ["the reply was not an answer"],
    };
  }
  if (value["answerable"] === false) return { answerable: false };

  const sources: Source[] = [];
  const unverified: string[] = [];
  const citations: unknown[] = Array.isArray(value["citations"]) ? value["citations"] : [];
  for (const item of citations) {
    const citation =
      typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const { document, quote } = citation;
    if (typeof document !== "string" || typeof quote !== "string") continue;
    const text = documents.find(({ name }) => name === document)?.text;
    if (text !== undefined && isQuoted(quote, text)) sources.push({ document, quote });
    else if (text === undefined && isQuoted(quote, facts))
      sources.push({ document: ANALYSIS, quote });
    else unverified.push(`the quotation «${quote}» is not in ${document}`);
  }
  if (sources.length === 0 && unverified.length === 0) unverified.push("the answer cites nothing");
  for (const figure of unfoundFigures(
    answer,
    documents.map(({ text }) => text),
    facts,
  )) {
    unverified.push(`${figure} is in no document`);
  }
  return { answerable: true, answer, sources, unverified };
}
