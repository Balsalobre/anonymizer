import type { Entity } from "../../detection/index.ts";
import { ok, type Result } from "../../shared/result.ts";
import { generalize } from "./generalize.ts";
import { assignTokens, type Hash, type TokenCollision } from "./token.ts";

/** What takes the place of an entity: never both, since a token keeps the exact value joinable. */
export type Replacement = { readonly token: string } | { readonly generalized: string };

/** Chooses a replacement for each entity of a run: generalize if possible, else a token. */
export function chooseReplacements(
  entities: readonly Entity[],
  hash: Hash,
): Result<ReadonlyMap<Entity, Replacement>, TokenCollision> {
  const replacements = new Map<Entity, Replacement>();
  const toTokenize: Entity[] = [];
  for (const entity of entities) {
    const generalized = generalize(entity);
    if (generalized === undefined) toTokenize.push(entity);
    else replacements.set(entity, { generalized });
  }
  const tokens = assignTokens(toTokenize, hash);
  if (!tokens.ok) return tokens;
  for (const [entity, token] of tokens.value) replacements.set(entity, { token });
  return ok(replacements);
}

/** The text that goes in the output. `=` tells a generalized value from a token. */
export function render(entity: Entity, replacement: Replacement): string {
  return "token" in replacement ? replacement.token : `<${entity.type}=${replacement.generalized}>`;
}
