import { RULE_SET_VERSION } from "../domain/detect.ts";
import { toJson } from "./json.ts";
import { keyFingerprint } from "./key-fingerprint.ts";
import type { Hasher, Key } from "./ports.ts";

const SCHEMA_VERSION = 1;

export interface RunOptions {
  readonly key: Key;
  readonly toolVersion: string;
  /** When the run takes place, in ISO 8601. Steps have no clock of their own (ADR 0003). */
  readonly generatedAt: string;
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
    generatedAt: options.generatedAt,
    inputSha256: hasher.sha256(bytes),
    keyFingerprint: keyFingerprint(hasher, options.key),
    models: [],
    ruleSetVersion: RULE_SET_VERSION,
    schemaVersion: SCHEMA_VERSION,
    textExtractor,
    toolVersion: options.toolVersion,
  });
}
