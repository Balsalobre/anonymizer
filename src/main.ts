// Composition root (ADR 0015): the only module that imports infrastructure and wires them to ports.
import packageJson from "../package.json" with { type: "json" };
import { runCli } from "./anonymization/infrastructure/cli/cli.ts";
import { folderWriter } from "./anonymization/infrastructure/fs/folder-writer.ts";
import { bunWebServer } from "./anonymization/infrastructure/web/bun-web-server.ts";
import { layeredDetector, nerDetector, ruleDetector } from "./detection/index.ts";
import { onnxClassifier } from "./detection/infrastructure/ner/onnx-classifier.ts";
import { extractorByExtension } from "./extraction/index.ts";
import { pdfiumExtractor } from "./extraction/infrastructure/pdf/pdfium-extractor.ts";
import { plainTextExtractor } from "./extraction/infrastructure/plain-text/plain-text-extractor.ts";
import { nodeHasher } from "./pseudonymization/infrastructure/crypto/node-hasher.ts";
import { fileKeyStore } from "./pseudonymization/infrastructure/keystore/file-key-store.ts";

const classifier = onnxClassifier();

process.exitCode = await runCli(process.argv.slice(2), {
  detector: layeredDetector(ruleDetector, nerDetector(classifier)),
  models: [classifier.model],
  extractor: extractorByExtension({
    ".txt": plainTextExtractor,
    ".md": plainTextExtractor,
    ".pdf": pdfiumExtractor,
  }),
  hasher: nodeHasher,
  keyStore: fileKeyStore,
  writerFor: folderWriter,
  webServer: bunWebServer,
  toolVersion: packageJson.version,
  now: () => new Date().toISOString(),
  out: console.log,
  error: console.error,
});
