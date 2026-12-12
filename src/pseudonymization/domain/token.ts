import type { EntityType } from "../../shared/entity-type.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import type { SensitiveValue } from "./sensitive-value.ts";

const TOKEN_HEX_LENGTH = 12;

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
export function assignTokens<T extends SensitiveValue>(
  entities: readonly T[],
  hash: Hash,
): Result<ReadonlyMap<T, string>, TokenCollision> {
  const tokens = new Map<T, string>();
  const valueOfToken = new Map<string, string>();
  for (const entity of entities) {
    const value = entity.normalized;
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
