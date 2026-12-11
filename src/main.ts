// Composition root (ADR 0007): the only module that imports adapters and wires them to ports.
import packageJson from "../package.json" with { type: "json" };
import { runCli } from "./adapters/inbound/cli/cli.ts";
import { nodeHasher } from "./adapters/outbound/crypto/node-hasher.ts";
import { folderWriter } from "./adapters/outbound/fs/folder-writer.ts";
import { fileKeyStore } from "./adapters/outbound/keystore/file-key-store.ts";
import { pdfiumExtractor } from "./adapters/outbound/pdf/pdfium-extractor.ts";
import { plainTextExtractor } from "./adapters/outbound/plain-text/plain-text-extractor.ts";
import { extractorByExtension } from "./application/extractor-by-extension.ts";

process.exitCode = await runCli(process.argv.slice(2), {
  extractor: extractorByExtension({
    ".txt": plainTextExtractor,
    ".md": plainTextExtractor,
    ".pdf": pdfiumExtractor,
  }),
  hasher: nodeHasher,
  keyStore: fileKeyStore,
  writerFor: folderWriter,
  toolVersion: packageJson.version,
  now: () => new Date().toISOString(),
  out: console.log,
  error: console.error,
});
