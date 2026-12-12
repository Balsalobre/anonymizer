import type { KeyStore } from "../../pseudonymization/index.ts";
import { err, ok, type Result } from "../../shared/result.ts";
import type { RunOptions } from "./manifest.ts";

/** What every run is told by whoever starts it, apart from the key. */
export interface RunSettings {
  readonly toolVersion: string;
  /** The clock: steps have none of their own (ADR 0003). */
  readonly now: () => string;
  /** Models that take part in detection, with their revision. */
  readonly models?: readonly string[];
}

/** Reads the key and fixes the options of a run. The error says what to do, for people to read. */
export async function loadRunOptions(
  keyStore: KeyStore,
  location: string,
  { toolVersion, now, models }: RunSettings,
): Promise<Result<RunOptions, string>> {
  const key = await keyStore.read(location);
  if (!key.ok) {
    return err(
      key.error === "missing"
        ? `Key file not found: ${location}. Create it with: anonymizer keygen ${location}`
        : `Invalid key file: ${location}. Expected 64 hex characters.`,
    );
  }
  return ok({ key: key.value, toolVersion, generatedAt: now(), ...(models ? { models } : {}) });
}
