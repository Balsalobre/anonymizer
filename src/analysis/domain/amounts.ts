// An amount has a comma and two decimals, with or without dots between thousands (spec ANA).
const AMOUNT = /(?<![\d.,])-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?![\d,])(?!\s*%)/g;
const RATE = /(?<![\d.,])(\d{1,3}),(\d{1,2})\s*%/;

/** The amounts of a line, left to right, in cents: `-1.883,57 €` is `-188357`. */
export function readAmounts(line: string): number[] {
  return (line.match(AMOUNT) ?? []).map((amount) => {
    const digits = amount.replace(/[-.,]/g, "");
    return amount.startsWith("-") ? -Number(digits) : Number(digits);
  });
}

/** The first rate of a line, in hundredths of a per cent: `15,00 %` is `1500`. */
export function readRate(line: string): number | undefined {
  const found = RATE.exec(line);
  if (found === null) return undefined;
  const [, whole = "0", decimals = "0"] = found;
  return Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
}
