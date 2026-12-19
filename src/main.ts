// Composition root (ADR 0015): the only module that imports infrastructure and wires them to ports.
import packageJson from "../package.json" with { type: "json" };
import { runCli } from "./anonymization/infrastructure/cli/cli.ts";
import { fileAnonymizedFolder } from "./anonymization/infrastructure/fs/anonymized-folder.ts";
import { folderWriter } from "./anonymization/infrastructure/fs/folder-writer.ts";
import { fileInputFolder } from "./anonymization/infrastructure/fs/input-folder.ts";
import { bunWebServer } from "./anonymization/infrastructure/web/bun-web-server.ts";
import { layeredDetector, nerDetector, ruleDetector } from "./detection/index.ts";
import { onnxClassifier } from "./detection/infrastructure/ner/onnx-classifier.ts";
import { extractorByExtension } from "./extraction/index.ts";
import { tesseractRecognizer } from "./extraction/infrastructure/ocr/tesseract-recognizer.ts";
import { pdfExtractor } from "./extraction/infrastructure/pdf/pdfium-extractor.ts";
import { plainTextExtractor } from "./extraction/infrastructure/plain-text/plain-text-extractor.ts";
import { ollamaModel } from "./llm/infrastructure/ollama/ollama-model.ts";
import { nodeHasher } from "./pseudonymization/infrastructure/crypto/node-hasher.ts";
import { fileKeyStore } from "./pseudonymization/infrastructure/keystore/file-key-store.ts";

const classifier = onnxClassifier();

process.exitCode = await runCli(process.argv.slice(2), {
  detector: layeredDetector(ruleDetector, nerDetector(classifier)),
  extractor: extractorByExtension({
    ".txt": plainTextExtractor,
    ".md": plainTextExtractor,
    ".pdf": pdfExtractor(tesseractRecognizer()),
  }),
  hasher: nodeHasher,
  keyStore: fileKeyStore,
  inputFolder: fileInputFolder,
  anonymizedFolder: fileAnonymizedFolder,
  writerFor: folderWriter,
  webServer: bunWebServer,
  model: ollamaModel({
    baseUrl: process.env["ANONYMIZER_LLM_URL"] ?? "http://llm:11434",
    model: "anonymizer-llm",
  }),
  gateDetector: ruleDetector,
  settings: {
    toolVersion: packageJson.version,
    now: () => new Date().toISOString(),
    models: [classifier.model],
  },
  out: console.log,
  error: console.error,
});
