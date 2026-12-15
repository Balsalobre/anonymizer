# ADR 0006 · Document classification: fingerprints, then zero-shot

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09. The zero-shot step is superseded by
  [ADR 0019](0019-classification-by-fingerprints-until-the-llm.md): fingerprints only in v0.2, and
  the local LLM of phase 8 for what they leave.
- **Related:** [ADR 0005](0005-layered-detection.md), spec `CLS` (phase 6).

## Context

The tool is generic, but knowing the document class (tax return, payslip, bank statement,
utility bill, other) lets the pipeline extract class-specific fields (for example the boxes of a
tax return) and apply class-specific generalization. New classes should be cheap to add.

## Options

1. **Fingerprints only:** keywords and layouts per class ("Modelo 100", "AEAT", "Liquidación de
   haberes"…). Deterministic and exact, but every unknown layout falls into `other`.
2. **Trained classifier:** local embeddings + logistic regression or k-NN on synthetic examples.
   Teaches dataset building and evaluation, but needs many varied examples per class.
3. **Zero-shot NLI model** (ONNX): scores the text against label descriptions without training.
4. **Local LLM** with a JSON schema. Flexible, least deterministic, needs an LLM from v0.2.
5. **Fingerprints, then zero-shot** when no fingerprint matches.

## Decision

**Option 5.** Fingerprints decide when they match (confidence `rule`). Otherwise the zero-shot
model picks a label if its score passes a threshold set in the spec; below it, the class is
`other`. Adding a class means adding a label description and, optionally, fingerprints.

## Consequences

- The JSON report records how the class was decided (`rule` or `model` with score).
- The threshold is tuned on synthetic fixtures and recorded in the manifest.
- A trained classifier remains a possible later experiment; the `DocumentClassifier` port does
  not change.
