import type { Result } from "../../shared/result.ts";

/** The secret behind the tokens: 32 bytes (ADR 0004). */
export type Key = Uint8Array;

/** Hashes as lower-case hex. A port because the domain cannot import `node:crypto` (ADR 0015). */
export interface Hasher {
  hmacSha256(key: Key, text: string): string;
  sha256(bytes: Uint8Array): string;
}

/** Keys kept in files. A location is whatever the person typed. */
export interface KeyStore {
  read(location: string): Promise<Result<Key, "missing" | "malformed">>;
  /** Creates a random key. It never replaces one: losing a key breaks linkage for good. */
  create(location: string): Promise<Result<Key, "exists">>;
}
