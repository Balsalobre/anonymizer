import type { Entity } from "./entity.ts";
import { mod } from "./recognizers/checksum.ts";
import { compact } from "./recognizers/recognizer.ts";

const CUPS_SUPPLY_POINT_LENGTH = 20;

/** One form for every way of writing the same value, so they all get the same token (ADR 0004). */
export function normalize({
  type,
  text,
  validated,
}: Pick<Entity, "type" | "text" | "validated">): string {
  switch (type) {
    case "EMAIL":
      return text.toLowerCase();
    case "PHONE":
      return withPrefix(compact(text));
    case "IBAN": {
      const id = compact(text);
      return validated && /^\d/.test(id) ? accountToIban(id) : id;
    }
    case "CUPS":
      return compact(text).slice(0, CUPS_SUPPLY_POINT_LENGTH);
    case "DATE_OF_BIRTH":
      return compact(text).toLowerCase();
    default:
      return compact(text);
  }
}

function withPrefix(phone: string): string {
  if (phone.startsWith("+")) return phone;
  return phone.startsWith("0034") ? `+${phone.slice(2)}` : `+34${phone}`;
}

/** Adds the country and its check digits. `142800` is `ES00` with its letters as numbers. */
function accountToIban(account: string): string {
  const check = 98 - mod(`${account}142800`, 97);
  return `ES${String(check).padStart(2, "0")}${account}`;
}
