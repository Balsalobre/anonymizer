import { FINGERPRINTS_VERSION } from "../../classification/index.ts";
import { RULE_SET_VERSION } from "../../detection/index.ts";
import { type Hasher, type Key, keyFingerprint } from "../../pseudonymization/index.ts";
import { toJson } from "./json.ts";

const SCHEMA_VERSION = 1;

export interface RunOptions {
  readonly key: Key;
  readonly toolVersion: string;
  /** When the run takes place, in ISO 8601. Steps have no clock of their own (ADR 0003). */
  readonly generatedAt: string;
  /** Models that took part in detection, with their revision. */
  readonly models?: readonly string[];
}

/** The record of what produced an output. */
export function renderManifest(
  bytes: Uint8Array,
  hasher: Hasher,
  options: RunOptions,
  textExtractor: string,
): string {
  return toJson({
    configuration: {},
    fingerprintsVersion: FINGERPRINTS_VERSION,
    generatedAt: options.generatedAt,
    inputSha256: hasher.sha256(bytes),
    keyFingerprint: keyFingerprint(hasher, options.key),
    models: options.models ?? [],
    ruleSetVersion: RULE_SET_VERSION,
    schemaVersion: SCHEMA_VERSION,
    textExtractor,
    toolVersion: options.toolVersion,
  });
}
