// Figures in an answer (spec LLM): amounts and rates, read the way spec ANA reads them.
const AMOUNT = /(?<![\d.,])-?(?:\d{1,3}(?:\.\d{3})+|\d+)[,.]\d{2}(?![\d])(?!\s*%)/gu;
const RATE = /(?<![\d.,])(\d{1,3})(?:[,.](\d{1,2}))?\s*%/gu;

/** The amounts of a text in cents, without sign: `1.883,57 €` and `1883.57` are `188357`. */
export function amountsOf(text: string): Set<number> {
  const found = new Set<number>();
  for (const [amount] of text.matchAll(AMOUNT)) found.add(Number(amount.replace(/[-.,]/gu, "")));
  return found;
}

/** The rates of a text in hundredths of a per cent: `15,00 %` and `15 %` are `1500`. */
export function ratesOf(text: string): Set<number> {
  const found = new Set<number>();
  for (const [, whole = "0", decimals = ""] of text.matchAll(RATE)) {
    found.add(Number(whole) * 100 + Number(decimals.padEnd(2, "0")));
  }
  return found;
}

/** Every whole number written in a text: how a program's facts (cents, hundredths) are found. */
export function integersOf(text: string): Set<number> {
  return new Set([...text.matchAll(/(?<![\d.,])\d+(?!\d|[.,]\d)/gu)].map(([n]) => Number(n)));
}

/** The figures of `answer` that no source and no fact has, as written in the answer. */
export function unfoundFigures(
  answer: string,
  sources: readonly string[],
  facts: string,
): string[] {
  const text = sources.join("\n");
  const known = {
    amounts: new Set([...amountsOf(text), ...integersOf(facts)]),
    rates: new Set([...ratesOf(text), ...integersOf(facts)]),
  };
  const missing: string[] = [];
  for (const [amount] of answer.matchAll(AMOUNT)) {
    if (!known.amounts.has(Number(amount.replace(/[-.,]/gu, "")))) missing.push(amount);
  }
  for (const match of answer.matchAll(RATE)) {
    const [whole = "0", decimals = ""] = [match[1], match[2]];
    if (!known.rates.has(Number(whole) * 100 + Number(decimals.padEnd(2, "0")))) {
      missing.push(match[0]);
    }
  }
  return missing;
}
