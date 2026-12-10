import type { Hasher, Key } from "./ports.ts";

/** Tells which key was used without revealing it. */
export function keyFingerprint(hasher: Hasher, key: Key): string {
  return hasher.sha256(key).slice(0, 12);
}
