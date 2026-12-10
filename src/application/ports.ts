/** The secret behind the tokens: 32 bytes (ADR 0004). */
export type Key = Uint8Array;

/** Hashes as lower-case hex. A port because the domain cannot import `node:crypto` (ADR 0007). */
export interface Hasher {
  hmacSha256(key: Key, text: string): string;
  sha256(bytes: Uint8Array): string;
}
