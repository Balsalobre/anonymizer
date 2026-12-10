import type { Entity, EntityType } from "./entity.ts";
import { mod } from "./recognizers/checksum.ts";
import { compact } from "./recognizers/recognizer.ts";
import { err, ok, type Result } from "./result.ts";

const TOKEN_HEX_LENGTH = 12;
const CUPS_SUPPLY_POINT_LENGTH = 20;

export interface TokenCollision {
  readonly kind: "token-collision";
  readonly type: EntityType;
  /** For people. Never shows the values that collided. */
  readonly message: string;
}

/** Computes a keyed hash of a normalized value, in hex. */
export type Hash = (value: string) => string;

/**
 * Gives each entity its token. Takes all the entities of a run, because two different values with
 * the same token must fail the run instead of being merged silently (ADR 0004).
 */
export function assignTokens(
  entities: readonly Entity[],
  hash: Hash,
): Result<ReadonlyMap<Entity, string>, TokenCollision> {
  const tokens = new Map<Entity, string>();
  const valueOfToken = new Map<string, string>();
  for (const entity of entities) {
    const value = normalize(entity);
    const token = `<${entity.type}_${hash(value).slice(0, TOKEN_HEX_LENGTH)}>`;
    if ((valueOfToken.get(token) ?? value) !== value) return err(collision(entity.type));
    valueOfToken.set(token, value);
    tokens.set(entity, token);
  }
  return ok(tokens);
}

function collision(type: EntityType): TokenCollision {
  return {
    kind: "token-collision",
    type,
    message: `Token collision in type ${type}. Nothing was written. A new key fixes it, but breaks linkage with earlier outputs.`,
  };
}

/** One form for every way of writing the same value, so they all get the same token. */
function normalize({ type, text, validated }: Entity): string {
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
