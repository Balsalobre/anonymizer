import type { EntityDetector } from "../../detection/index.ts";
import type { TextExtractor } from "../../extraction/index.ts";
import type { Hasher, KeyStore } from "../../pseudonymization/index.ts";
import { ok, type Result } from "../../shared/result.ts";
import { previewDocument } from "./preview.ts";
import { loadRunOptions, type RunSettings } from "./run-options.ts";
import type { WebServer } from "./web-server.ts";

export interface ServeScreenRequest {
  readonly key: string;
  readonly host: string;
  readonly port: number;
}

export interface ServeScreenDependencies {
  readonly keyStore: KeyStore;
  readonly webServer: WebServer;
  readonly extractor: TextExtractor;
  readonly detector: EntityDetector;
  readonly hasher: Hasher;
  readonly settings: RunSettings;
}

/** Starts the local screen, where each document dropped is previewed with the same key. */
export async function serveScreen(
  { key, host, port }: ServeScreenRequest,
  dependencies: ServeScreenDependencies,
): Promise<Result<void, string>> {
  const { keyStore, webServer, settings } = dependencies;
  const options = await loadRunOptions(keyStore, key, settings);
  if (!options.ok) return options;
  webServer.listen({ host, port }, (input) => previewDocument(input, dependencies, options.value));
  return ok(undefined);
}
