import { type Hasher, type KeyStore, keyFingerprint } from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";

export interface CreateKeyDependencies {
  readonly keyStore: KeyStore;
  readonly hasher: Hasher;
}

/** Creates a key, never over an existing one. Gives its fingerprint, which is safe to show. */
export async function createKey(
  location: string,
  { keyStore, hasher }: CreateKeyDependencies,
): Promise<Result<string, string>> {
  const created = await keyStore.create(location);
  if (!created.ok) return err(`Key file already exists: ${location}. It was not changed.`);
  return ok(keyFingerprint(hasher, created.value));
}
