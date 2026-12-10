# ADR 0005 · Layered detection: validated rules first, local NER second

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0001](0001-bun-and-typescript.md), [ADR 0003](0003-deterministic-typed-pipeline.md),
  specs `DET` and `NER`.

## Context

Personal data in Spanish administrative documents comes in two shapes:

- **Structured identifiers** with a check digit or fixed format: NIF/NIE (check letter, mod 23),
  CIF, IBAN (mod 97), Social Security number (NAF, mod 97), CUPS, phone, email, postcode.
- **Free text**: names, street addresses, company names, sometimes inside transaction
  descriptions of a bank statement.

## Options

1. **Rules only.** Deterministic and explainable, but blind to names in free text.
2. **NER model only.** Catches names, but misses or mislabels identifiers that a checksum gets
   right every time, and cannot tell a valid DNI from a random number.
3. **Local LLM.** Understands context, but slow, heavy, and only approximately deterministic.
4. **Layers:** rules with validation, then a small NER model (token classification, ONNX, CPU),
   then a deterministic overlap resolution.

## Decision

**Option 4.** The LLM is kept for later, for review of doubtful cases (phase 8), never as the
primary detector.

- **Rules** (domain code): a regex finds candidates, a validator confirms them. A candidate that
  fails its check digit is reported as `invalid_candidate`, not silently dropped: it may be a
  typo or an OCR error that still identifies someone.
- **NER** (adapter behind the `EntityDetector` port): a multilingual model with Spanish support,
  pinned by revision and SHA-256, run with a fixed thread count. Model choice and licence are
  settled in the phase 3 spec after comparing candidates on the synthetic fixtures.
- **Overlap resolution** (domain code): when spans overlap, validated rules win over NER; among
  rules, the longer span wins, then the validated one, so that a short match never exposes the
  rest of a longer value; among
  NER spans, the longer span wins, then the higher score; ties are broken by type order. The
  result is a sorted, non-overlapping list.
- **Verification**: after replacement, every detected original value is searched for again in
  the output; finding one fails the document.

## Consequences

- Recall on names depends on the model; the write-ups will measure it on synthetic data and say
  so honestly.
- The NER model adds a few hundred MB to the image and seconds per document on CPU.
- Each rule has its own spec scenarios and unit tests with valid, invalid and edge values.
