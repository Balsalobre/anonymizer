/** One form for comparing a quotation with a text: no accents, lower case, one space (spec LLM). */
export function normalizeQuote(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/gu, " ").trim();
}

/** Whether `quote` is, character for character after normalizing, in `text`. Empty is never. */
export function isQuoted(quote: string, text: string): boolean {
  const wanted = normalizeQuote(quote);
  return wanted !== "" && normalizeQuote(text).includes(wanted);
}
