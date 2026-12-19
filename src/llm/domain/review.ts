import { parseObject } from "./classify.ts";
import { isQuoted, normalizeQuote } from "./quote.ts";
import type { Window } from "./windows.ts";

export interface Finding {
  readonly kind: "possible_leak" | "odd_token";
  readonly quote: string;
  /** The line of the whole document where the quotation starts, from 1. */
  readonly line: number;
  readonly reason: string;
}

const TOKEN = /<[A-Z_]+(?:_[0-9a-f]{12}|=[^>]+)>/u;

/**
 * The findings of one window that can be trusted (spec LLM): the quotation is in the window, a
 * leak is not a token, an odd token has one. The rest are counted in `dropped`.
 */
export function readFindings(
  reply: string,
  window: Window,
): { findings: Finding[]; dropped: number } {
  const value = parseObject(reply);
  const raw = value?.["findings"];
  if (!Array.isArray(raw)) return { findings: [], dropped: 0 };
  const findings: Finding[] = [];
  let dropped = 0;
  for (const item of raw as unknown[]) {
    const finding =
      typeof item === "object" && item !== null ? (item as Record<string, unknown>) : {};
    const { kind, quote, reason } = finding;
    const valid =
      (kind === "possible_leak" || kind === "odd_token") &&
      typeof quote === "string" &&
      typeof reason === "string" &&
      isQuoted(quote, window.text) &&
      TOKEN.test(quote) === (kind === "odd_token");
    if (!valid) {
      dropped++;
      continue;
    }
    findings.push({ kind, quote, line: lineOf(quote, window), reason });
  }
  return { findings, dropped };
}

/** Findings of all the windows, a quotation in two of them counted once, in line order. */
export function mergeFindings(all: readonly Finding[]): Finding[] {
  const seen = new Set<string>();
  const merged: Finding[] = [];
  for (const finding of all) {
    const key = `${finding.kind}|${finding.line}|${normalizeQuote(finding.quote)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(finding);
  }
  return merged.sort((a, b) => a.line - b.line);
}

/** The first line of the window that has the quotation; the first line if it spans several. */
function lineOf(quote: string, { firstLine, text }: Window): number {
  const wanted = normalizeQuote(quote);
  const at = text.split("\n").findIndex((line) => normalizeQuote(line).includes(wanted));
  return firstLine + Math.max(at, 0);
}
