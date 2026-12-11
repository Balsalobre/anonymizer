// Composition root (ADR 0015): the only module that imports infrastructure and wires them to ports.
import packageJson from "../package.json" with { type: "json" };
import { runCli } from "./anonymization/infrastructure/cli/cli.ts";
import { folderWriter } from "./anonymization/infrastructure/fs/folder-writer.ts";
import { extractorByExtension } from "./extraction/index.ts";
import { pdfiumExtractor } from "./extraction/infrastructure/pdf/pdfium-extractor.ts";
import { plainTextExtractor } from "./extraction/infrastructure/plain-text/plain-text-extractor.ts";
import { nodeHasher } from "./pseudonymization/infrastructure/crypto/node-hasher.ts";
import { fileKeyStore } from "./pseudonymization/infrastructure/keystore/file-key-store.ts";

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
