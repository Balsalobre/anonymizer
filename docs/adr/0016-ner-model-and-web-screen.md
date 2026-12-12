# ADR 0016 · A multilingual NER model, and a thin local web screen

- **Status:** Accepted (2026-12-11).
- **Related:** [ADR 0005](0005-layered-detection.md), [ADR 0012](0012-stock-proxy-in-front-of-an-isolated-worker.md), specs `NER`, `VER`, `WEB`, `NET`.

## Context

Rules cannot find a name. ADR 0005 chose a local model for that. Phase 4 also needs a screen,
without breaking the offline guarantee.

## Decision

1. **Model:** `Xenova/bert-base-multilingual-cased-ner-hrl` (ONNX, runs in transformers.js). It
   is multilingual, small, and keeps people and organizations. Its revision is fixed, it is
   downloaded only while the image is built, and its files are checked against `models/ner.sha256`.
   A rule always beats the model.
2. **Verification** re-scans every output and refuses to write a document if an original value
   survived.
3. **Web:** `Bun.serve` with no framework, one page with no outside resource. The handler is a
   pure `Request → Response` function, so it is tested without a server. The use case
   `previewDocument` shares the pipeline with `run`, in memory.
4. **Deploy:** worker on an internal network plus the stock proxy of ADR 0012.

## Consequences

- ✔ Everything runs offline, and the model cannot change without the build failing.
- ✘ Recall on Spanish names is not measured yet, and addresses are not detected.
- ✘ The image is bigger by the model (about 700 MB).
