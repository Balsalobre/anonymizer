# Architecture decision records

Each ADR records one decision: context, options, decision and consequences. Specs say _what_
the tool does; ADRs say _how and why_. Statuses: **Proposed**, **Accepted**, **Superseded**.

File names: `NNNN-short-title.md`.

| #                                                                 | Decision                                                         | Status                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------- |
| [0001](0001-bun-and-typescript.md)                                | Bun and TypeScript                                               | Accepted                               |
| [0002](0002-offline-by-construction.md)                           | Offline by construction: no network for whatever reads documents | Superseded by 0012                     |
| [0003](0003-deterministic-typed-pipeline.md)                      | A deterministic, typed pipeline of pure steps                    | Accepted                               |
| [0004](0004-pseudonymization-with-keyed-tokens.md)                | Pseudonymization with keyed tokens, plus generalization          | Accepted                               |
| [0005](0005-layered-detection.md)                                 | Layered detection: validated rules first, local NER second       | Accepted                               |
| [0006](0006-document-classification.md)                           | Document classification: fingerprints, then zero-shot            | Accepted; zero-shot superseded by 0019 |
| [0007](0007-hexagonal-architecture.md)                            | Hexagonal architecture, checked by dependency-cruiser            | Superseded by 0015                     |
| [0008](0008-synthetic-fixtures-only.md)                           | Synthetic fixtures only: no real document ever enters git        | Accepted                               |
| [0009](0009-development-in-containers.md)                         | Development in containers, commands in a Makefile                | Accepted                               |
| [0010](0010-output-format.md)                                     | Output: anonymized Markdown plus a JSON report                   | Accepted                               |
| [0011](0011-biome-for-lint-and-format.md)                         | Biome for linting and formatting                                 | Accepted                               |
| [0012](0012-stock-proxy-in-front-of-an-isolated-worker.md)        | A stock proxy in front of an isolated worker                     | Accepted                               |
| [0013](0013-pdfium-for-reading-pdfs.md)                           | PDFium for reading PDFs, and our own reading order               | Accepted                               |
| [0014](0014-asynchronous-extractor-port-and-page-cells.md)        | An asynchronous extractor port, and cells in the page            | Accepted                               |
| [0015](0015-bounded-contexts.md)                                  | Bounded contexts, each with its own layers                       | Accepted; direction superseded by 0017 |
| [0016](0016-ner-model-and-web-screen.md)                          | A multilingual NER model, and a thin local web screen            | Accepted                               |
| [0017](0017-independent-contexts-and-one-orchestrator.md)         | Independent contexts, and one orchestrator that knows them all   | Accepted                               |
| [0018](0018-tesseract-js-for-ocr.md)                              | tesseract.js for OCR                                             | Accepted                               |
| [0019](0019-classification-by-fingerprints-until-the-llm.md)      | Classification by fingerprints only, until the local LLM         | Accepted                               |
| [0020](0020-a-detected-value-is-hidden-wherever-it-is-written.md) | A detected value is hidden wherever it is written                | Accepted                               |
| [0021](0021-analysis-in-plain-typescript.md)                      | Analysis in plain TypeScript, over the anonymized output         | Accepted                               |
| [0022](0022-local-llm-runtime-and-model.md)                       | A local LLM in its own container, reading only anonymized output | Accepted                               |
