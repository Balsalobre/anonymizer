/** Remainder of a decimal number of any length, beyond what a `number` can hold. */
export function mod(digits: string, divisor: number): number {
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % divisor;
  return remainder;
}

/** Control letters of NIF, NIE and CUPS, by remainder of dividing by 23. */
export const CONTROL_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
