import { isQuoted } from "./quote.ts";
import { CLASSES, type DocumentClassName } from "./request.ts";

/** The class the model gave, or why it was not accepted (spec LLM, LLM-20, LLM-22). */
export type LlmClass =
  | { readonly class: DocumentClassName; readonly method: "llm"; readonly phrase?: string }
  | {
      readonly class: "other";
      readonly method: "llm";
      readonly rejected: "unreadable" | "class" | "phrase";
    };

/**
 * A named class stands only with a phrase that is in the text. A class outside the list, or one
 * with no support, leaves the document as `other`.
 */
export function readClass(reply: string, text: string): LlmClass {
  const value = parseObject(reply);
  if (value === undefined) return { class: "other", method: "llm", rejected: "unreadable" };
  const { class: given, phrase } = value;
  if (typeof given !== "string" || !(CLASSES as readonly string[]).includes(given)) {
    return { class: "other", method: "llm", rejected: "class" };
  }
  if (given === "other") return { class: "other", method: "llm" };
  if (typeof phrase !== "string" || !isQuoted(phrase, text)) {
    return { class: "other", method: "llm", rejected: "phrase" };
  }
  return { class: given as DocumentClassName, method: "llm", phrase };
}

export function parseObject(reply: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(reply);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}
