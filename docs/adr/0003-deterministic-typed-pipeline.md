# ADR 0003 · A deterministic, typed pipeline of pure steps

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0004](0004-pseudonymization-with-keyed-tokens.md),
  [ADR 0005](0005-layered-detection.md), specs `PIP`.

## Context

Anonymization is a sequence of transformations: extract text, classify the document, detect
entities, resolve overlaps, pseudonymize, generalize, verify, write. We want to:

- run it locally, in batch, on a folder of documents;
- get **the same output for the same input**, so results can be compared, audited and covered by
  golden-file tests;
- know, for any output, exactly what produced it;
- add or swap a step (OCR, classifier) without touching the others.

## Options

1. **A workflow engine** (Temporal, Inngest, Restate).
   - ✔ Retries, durability, a UI.
   - ✘ Built for long-running distributed processes. Extra services that would also need network
     isolation (ADR 0002). Too much for a local batch job.
2. **Effect-TS.**
   - ✔ Typed errors, resource safety, composable pipelines.
   - ✘ Steep learning curve; the project would be about Effect rather than anonymization.
3. **Our own pipeline:** each step is a typed function `(input: A) => Result<B, StepError>`;
   the pipeline is their composition; side effects (reading files, models) enter only through
   ports.
   - ✔ No dependency, easy to read, easy to test step by step.
   - ✘ We write the small amount of plumbing ourselves.

## Decision

**Option 3.** Rules that make the pipeline deterministic:

- Steps are pure given their inputs; the only inputs are the document, the key, the
  configuration and the model versions. **No clock, no randomness, no environment** inside a
  step (the run timestamp lives in the manifest only).
- Entities are always sorted by `(start, end, type)`; JSON is written with sorted keys and a
  trailing newline.
- ONNX models run with a fixed number of threads, so floating-point sums happen in the same
  order every time.
- Every run writes a **manifest**: input SHA-256, tool version, pipeline configuration, rule-set
  version, model ids with revision and SHA-256, and the key's fingerprint (never the key).

## Consequences

- Golden-file tests: same input + test key → byte-for-byte expected output.
- Changing a rule or a model changes the manifest, and the golden diff shows exactly what moved.
- Errors are values (`Result`), not exceptions, at step boundaries: a document that fails is
  reported and the batch continues.
