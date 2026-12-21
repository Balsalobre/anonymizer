# Roadmap

Work goes **phase by phase**. Each phase starts with its specs (and ADRs when a decision is
needed), is built test-first, and ends with `make check` green and a review before the next one
starts. Three releases close the three parts of the project; each comes with a write-up.

| Release  | Theme                                                                   | Phases |
| -------- | ----------------------------------------------------------------------- | ------ |
| **v0.1** | Anonymize: rules, NER, pseudonymization, CLI and local web, all offline | 0–4    |
| **v0.2** | Read any document: OCR for scanned PDFs and document classification     | 5–6    |
| **v0.3** | Use the data: analysis of anonymized documents and a local LLM          | 7–8    |

## Target structure

Hexagonal architecture inside bounded contexts (ADR 0015). Each context has up to three layers,
created when they have code, and exposes its public API through an `index.ts`. `extraction`,
`detection` and `pseudonymization` are leaves: they import only `shared`, and each declares the
input it needs in its own words. `anonymization` is the one orchestrator that imports them all
(ADR 0017).

```
src/
  shared/                  # Result and the entity types: what has no owner
  extraction/              # what does this file say, and where
    domain/                # Document, Page, cells, layout (lines.ts, page.ts)
    application/           # ports (TextExtractor, InputFile), extractor-by-extension
    infrastructure/        # plain-text/, pdf/ (PDFium), ocr/ (Tesseract, v0.2)
    index.ts
  detection/               # what personal data is in it
    domain/                # PagedText, labelAbove, Entity, Span, recognizers/ (nif, iban…), overlap, normalize
    application/           # EntityDetector port, with NER (phase 3)
    infrastructure/        # ner/ (ONNX token classification, transformers.js)
    index.ts
  pseudonymization/        # what replaces each piece of it
    domain/                # SensitiveValue, token, replacement, replace, generalize
    application/           # ports (Hasher, KeyStore, Key), key-fingerprint
    infrastructure/        # crypto/, keystore/
    index.ts
  anonymization/           # the whole run: the orchestrator
    application/           # use cases (anonymize-folder, serve-screen, create-key), anonymize-documents,
                           # preview, pipeline (ADR 0003), manifest, report, ports (InputFolder, OutputWriter)
    infrastructure/        # cli/ and web/ (inbound: parse, call a use case), fs/ (reads inputs, writes outputs)
    index.ts
  main.ts                  # composition root: the only place that wires infrastructure to ports
  classification/          # phase 6: fingerprints (ADR 0019); leaf context, pure domain
  analysis/                # phase 7: figures from anonymized text (ADR 0021); leaf context, pure domain
  llm/                     # phase 8: prompts, verification of what the model says, Ollama adapter (ADR 0022)
tools/
  fixtures/                # synthetic document generator (ADR 0008)
  guard/                   # refuses files that could be real documents
test/
  architecture/            # fixture that proves each dependency rule fails when it should
  cli/ pdf/                # end-to-end tests that cross contexts
  support/                 # helpers shared by tests
  fixtures/                # generated synthetic documents, committed
  golden/                  # expected outputs, byte for byte
docs/
  adr/  specs/  roadmap.md
compose.yaml               # dev, test, lint, worker (no network), web
Makefile                   # project commands (dev, test, lint, check, run…)
```

## Phases

### Phase 0 · Foundations

- Dev environment in containers (ADR 0009): pinned `oven/bun` image, `compose.yaml`, `Makefile`.
- TypeScript strict, `bun test`, lint and format, dependency-cruiser rules (ADR 0007, then 0015), CI on
  GitHub Actions with actions pinned by SHA, Dependabot.
- **Spike (throwaway, documented):** prove that transformers.js + ONNX Runtime run a small NER
  model inside Bun in the container, with a fixed thread count and repeatable output, and that
  the no-egress network of ADR 0002 blocks outbound traffic while still publishing the web port
  on `127.0.0.1`. If the native ONNX Runtime fails under Bun, the spike tries the WASM backend
  next (ADR 0001). The result confirms or changes ADRs 0001, 0002 and 0005.
  **Done:** [spike 0001](spikes/0001-onnx-and-network.md) confirmed ADR 0001 and replaced
  ADR 0002 with ADR 0012.
- ADR 0011: Biome for linting and formatting. Planned ADR: PDF library.

### Phase 1 · Domain and rule-based detection on plain text

- Domain model: Entity, Span, Token, Document.
- Validated recognizers: NIF/NIE/CIF, IBAN, Social Security number (NAF), CUPS, phone, email,
  postcode, dates.
- Pseudonymization with a keyed HMAC (ADR 0004) and generalization.
- Pipeline with manifest (ADR 0003), `.txt`/`.md` input, Markdown + JSON output (ADR 0010).
- CLI. Golden-file tests.
- Specs: `DET` (detection), `PSE` (pseudonymization), `GEN` (generalization), `PIP` (pipeline),
  `CLI`.

### Phase 2 · PDF with a text layer and synthetic fixtures

- Text extraction with positions, reading order, per-page output.
- Synthetic generator: tax return (Modelo 100-like) and payslip, with valid check digits.
- CI guard: a PDF outside `test/fixtures/` fails the build.
- Specs: `EXT` (extraction), `FIX` (fixtures).
- **Done:** [ADR 0013](adr/0013-pdfium-for-reading-pdfs.md) and [ADR 0014](adr/0014-asynchronous-extractor-port-and-page-cells.md); specs `EXT` and `FIX`.

### Phase 3 · NER and verification

- ONNX NER adapter for names, addresses and organizations, fixed model revision and hash.
- Overlap resolution between rules and NER (ADR 0005); among rules it comes in phase 1.
- Verification step: re-scan the output and fail if any known value survived.
- Specs: `NER`, `VER`. **Done:** [ADR 0016](adr/0016-ner-model-and-web-screen.md).

### Phase 4 · Local web and offline guarantee → **v0.1**

- `Bun.serve` on `127.0.0.1`: upload, original next to anonymized, entities highlighted.
- Worker on an internal network behind a stock proxy (ADR 0012), smoke test that proves no
  egress.
- Release `v0.1.0` and write-up #1 (anonymization).
- Specs: `WEB`, `NET`. **Done:** released as `v0.1.0`, then `v0.1.1` (addresses after a label, remnants of
  overlaps, fewer file names refused); the write-up is pending.

### Phase 5 · OCR for scanned documents

- Detect pages without a text layer; Tesseract with Spanish data, fixed version.
- Synthetic "scanned" fixtures (rasterized PDFs, with noise).
- Planned ADR: OCR engine (tesseract.js vs native binary).
- Specs: `OCR`. **Done:** [ADR 0018](adr/0018-tesseract-js-for-ocr.md) (tesseract.js, two engines),
  [spike 0003](spikes/0003-ocr-with-tesseract-js.md); pages read upright and turned, box edges
  removed, unreadable words hidden and counted.

### Phase 6 · Document classification → **v0.2**

- Fingerprints only (ADR 0019, which supersedes the zero-shot step of ADR 0006): a document they
  do not decide is `other` until the local LLM of phase 8. Class-specific field extraction moves
  to phase 7. [Spike 0004](spikes/0004-zero-shot-classification.md) measured the zero-shot models.
- Release `v0.2.0` and write-up #2 (reading any document).
- Specs: `CLS`. **Done:** [ADR 0019](adr/0019-classification-by-fingerprints-until-the-llm.md); the
  report says the class and the phrases that decided it. Released as `v0.2.0`; the write-up is
  pending.
- **v0.2.1** (released): leaks seen on a payslip printed by payroll software. NAF written 2/10, the
  employer's contribution account, towns after a label, name labels inside headings, and model
  entities that are headings or job titles (`DET`, `NER`, `PSE`, `FIX-12`). `ruleSetVersion` 5.
- **v0.2.2** (released): leaks seen when measuring recall on the MEDDOCAN test set (250 synthetic
  Spanish clinical cases with labelled personal data) and reading the AEAT withholding certificate.
  Addresses written with dashes and loose punctuation, `Localidad/ Provincia`, `Nombre` and
  `Apellidos` as separate fields, the name headings of tax forms, and `NASS` (`DET-37`, `DET-73`
  to `DET-76`). Then 600 synthetic electricity bills (IDSEM): a detected value hidden wherever it is
  written (ADR 0020, `DET-06`), model entities grown to whole words and legal forms alone dropped
  (`NER-12`, `NER-13`), supply address labels and a final comma (`DET-77`), masked IBANs (`DET-25`), and
  `Titular del contrato` (`DET-78`). Then the official forms filled with invented values: the headings
  of the SEPE contract models, a date format hint, and `CCC` before a contribution account
  (`DET-79`, `DET-80`, `DET-38`).
  `ruleSetVersion` 6.

### Phase 7 · Analysis of anonymized data

- Load JSON reports into a local analytical store and answer questions across documents
  (e.g. tax return vs payslips: withholdings, effective tax rate, year over year).
- `anonymizer analyze <input> <output>` reads the output of `run` (never the originals or the key)
  and writes `analysis.json` and `analysis.md`: payslips and tax returns by taxpayer and year,
  withholdings, effective rate, tax return against payslips, year over year.
- [ADR 0021](adr/0021-analysis-in-plain-typescript.md): plain TypeScript, no store. Specs: `ANA`.
- **Done:** leaf context `src/analysis/`; classes without a reader are `ignored`, not guessed.
  Released as `v0.3.0`.

### Phase 8 · Local LLM → **v0.3**

- Ollama in its own container without egress ([ADR 0022](adr/0022-local-llm-runtime-and-model.md)); the
  LLM only ever sees anonymized output, behind a leak gate, and everything it says is checked
  against that output before it is shown.
- Three jobs, each its own command and each writing files next to the reports, never into them:
  `ask` (questions about anonymized documents, with verified sources), `review` (what detection
  may have left written) and `classify` (the documents ADR 0019 leaves as `other`).
- [Spike 0005](spikes/0005-local-llm-candidates.md) measured five candidates on this machine (RTX
  3060, 12 GB): Qwen3 14B, pinned by revision and hash.
- Release `v0.3.0` and write-up #3 (using the data).
- Specs: `LLM`. **Done:** leaf context `src/llm/`; `ask`, `classify` and `review`; the model runs in
  the `llm` service with no way out. Released as `v0.3.0`; the write-up is pending.
- **v0.3.1** (released): an evaluation corpus and its scorer (`make corpus`, `make eval`, a floor in
  `make check`; `EVAL`), measured on MEDDOCAN and fixed by the numbers ([backlog](backlog.md)):
  streets after their kind, towns after a postcode and Spanish towns and provinces with no label
  (`DET-81` to `DET-84`), whole names of hospitals and centres (`DET-85`, `DET-86`), names given
  away by their context (`DET-87`, `DET-88`), clinical units, eponyms and acronyms no longer read
  as names, and organizations grown over hyphens and legal forms (`NER-14` to `NER-17`), what a
  token says is not a survivor and the failure says where a value was found (`VER-03`, `VER-04`),
  document words in a file name are not a person (`PIP-14`). MEDDOCAN hidden 76.7 % → 93.7 %,
  precision 88.1 % → 97.7 %. `ruleSetVersion` 10.

## Next

What is left, with the numbers that justify it: [backlog](backlog.md).

## Out of scope (for now)

- Re-identification service or anything that reverses tokens for third parties.
- Redacted PDF output (removing text from the original PDF).
- DOCX/XLSX input.
- Formal k-anonymity guarantees on datasets.
