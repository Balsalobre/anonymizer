// Values that our rules accept, from ranges that nobody has been given as far as we know (FIX).
// The check digits are computed here on purpose, not with the code under test: a bug shared by
// both would go unnoticed.

const CONTROL_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const SEED = 20261210;

export interface Person {
  readonly name: string;
  readonly nif: string;
  readonly nie: string;
  readonly birthDate: string;
  readonly postcode: string;
  readonly province: string;
  readonly phone: string;
  readonly email: string;
  readonly naf: string;
  readonly cups: string;
  readonly iban: string;
  /** The same account as `iban`, written the way it was before IBAN. */
  readonly ccc: string;
  readonly employer: string;
  readonly employerCif: string;
  /** The employer's number in the Social Security (código cuenta de cotización). */
  readonly contributionAccount: string;
}

/** The invented person both documents belong to. Always the same. */
export function inventPerson(): Person {
  const digits = digitsFrom(SEED);
  const bank = "9999";
  const branch = "9999";
  const account = digits(10);
  const control = `${cccDigit(`00${bank}${branch}`)}${cccDigit(account)}`;
  const naf = `9${digits(7)}`;
  const cups = `9999${digits(12)}`;
  const nif = `9999${digits(4)}`;
  const nie = `999${digits(4)}`;
  const cif = `9999${digits(3)}`;
  return {
    name: "Persona Ficticia Ejemplar",
    nif: nif + letter(Number(nif)),
    // Z counts as a 2 in front of the number.
    nie: `Z${nie}${letter(Number(`2${nie}`))}`,
    birthDate: "12/03/1980",
    postcode: "28013",
    province: "Madrid",
    phone: `600 000 0${digits(2)}`,
    email: "persona.ficticia@example.com",
    naf: `99/${naf}/${pad(Number(BigInt(`99${naf}`) % 97n), 2)}`,
    cups: `ES${cups}${cupsLetters(cups)}`,
    iban: grouped(iban(`${bank}${branch}${control}${account}`)),
    ccc: `${bank} ${branch} ${control} ${account}`,
    employer: "Empresa Ficticia, S.L.",
    employerCif: `B${cif}${cifDigit(cif)}`,
    // Drawn last, even after the phone, so every value drawn before stays the same.
    contributionAccount: contributionAccount(`99${digits(7)}`),
  };
}

/** Where the invented person lives. Not a value rules recognize, so not in `Person`. */
export const HOME = "Calle Ficticia 12, 3º B, 28013 Madrid";

/** A second invented person, for documents with two parties: a seller of a flat. */
export function inventSeller(): Pick<Person, "name" | "nif"> {
  const nif = `9999${digitsFrom(SEED + 1)(4)}`;
  return { name: "Ficticio Vendedor Ejemplar", nif: nif + letter(Number(nif)) };
}

/** Pseudorandom digits (mulberry32): the same seed always gives the same ones. */
function digitsFrom(seed: number): (count: number) => string {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return Math.floor((((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32) * 10);
  };
  return (count) => Array.from({ length: count }, next).join("");
}

const letter = (number: number) => CONTROL_LETTERS.charAt(number % 23);

const pad = (number: number, length: number) => String(number).padStart(length, "0");

const grouped = (value: string) => value.replace(/(.{4})(?=.)/g, "$1 ");

/** E and S are 14 and 28, and the two check digits start as 00. */
function iban(account: string): string {
  return `ES${pad(Number(98n - (BigInt(`${account}142800`) % 97n)), 2)}${account}`;
}

function cccDigit(digits: string): number {
  // Each weight is the power of 2 of its position, mod 11.
  const sum = [...digits].reduce((total, digit, i) => total + Number(digit) * (2 ** i % 11), 0);
  const result = 11 - (sum % 11);
  return result >= 10 ? 11 - result : result;
}

/** The control is the province and the number, read as one 9-digit number, mod 97. */
function contributionAccount(digits: string): string {
  return `${digits}${pad(Number(BigInt(digits) % 97n), 2)}`;
}

function cupsLetters(digits: string): string {
  const remainder = Number(BigInt(digits) % 529n);
  return letter(Math.floor(remainder / 23)) + letter(remainder);
}

function cifDigit(digits: string): number {
  const sum = [...digits].reduce((total, character, i) => {
    const digit = Number(character);
    if (i % 2 === 1) return total + digit;
    return total + (digit < 5 ? digit * 2 : digit * 2 - 9);
  }, 0);
  return (10 - (sum % 10)) % 10;
}
