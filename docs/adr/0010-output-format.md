# ADR 0010 · Output: anonymized Markdown plus a JSON report

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md),
  [ADR 0004](0004-pseudonymization-with-keyed-tokens.md), spec `PIP`.

## Context

The output is consumed by people (to check what was removed) and by code (the analysis in
phase 7 and the LLM in phase 8). It must never contain original values.

## Options

1. **Redacted PDF** (text removed from the original PDF). Visually convincing, but true redaction
   is hard to get right in TypeScript (drawing a black box over text leaves the text in the
   file), and a PDF is a poor input for analysis.
2. **JSON only.** Ideal for code, impossible to review by eye.
3. **Markdown + JSON report + manifest.**

## Decision

**Option 3.** For each input document `name.pdf`, the output folder gets:

- `name.md`: the text, page by page, with each entity replaced by its token.
- `name.json`: document class and how it was decided; entities as `{type, page, start, end,
  token or generalized, source: rule|ner, validated}`, never the original value; class-specific fields,
  generalized.
- `name.manifest.json`: what produced the output (ADR 0003).

JSON keys are sorted and files end with a newline, for byte-for-byte golden tests.

## Consequences

- Redacted PDF stays out of scope (see roadmap).
- The JSON schema is versioned (`schemaVersion`); a breaking change bumps it and is called out
  in the release notes.
