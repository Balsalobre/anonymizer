// Composition root (ADR 0007): the only module that imports adapters and wires them to ports.
import packageJson from "../package.json" with { type: "json" };
import { runCli } from "./adapters/inbound/cli/cli.ts";
import { nodeHasher } from "./adapters/outbound/crypto/node-hasher.ts";
import { folderWriter } from "./adapters/outbound/fs/folder-writer.ts";
import { fileKeyStore } from "./adapters/outbound/keystore/file-key-store.ts";
import { plainTextExtractor } from "./adapters/outbound/plain-text/plain-text-extractor.ts";

process.exitCode = await runCli(process.argv.slice(2), {
  extractor: plainTextExtractor,
  hasher: nodeHasher,
  keyStore: fileKeyStore,
  writerFor: folderWriter,
  toolVersion: packageJson.version,
  now: () => new Date().toISOString(),
  out: console.log,
  error: console.error,
});
