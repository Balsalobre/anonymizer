# ADR 0021 · Analysis in plain TypeScript, over the anonymized output

- **Status:** Accepted (2026-12-19).
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md), [ADR 0010](0010-output-format.md),
  [ADR 0017](0017-independent-contexts-and-one-orchestrator.md),
  [ADR 0019](0019-classification-by-fingerprints-until-the-llm.md), spec `ANA` (phase 7).

## Context

Phase 7 answers questions across documents: a tax return against the payslips of the same year,
withholdings, the effective rate, one year against another. Two things decide how:

- **What it reads.** Only the output of `run`: the anonymized Markdown and its JSON report. The
  originals are never read again, and the key is not needed (ADR 0003, ADR 0010). The same person
  gets the same token in every document of a run, so the NIF token says _whose_ a document is
  without anyone knowing who.
- **How much data there is.** A person's papers: tens of documents, a few hundred rows at most.

## Options for the store

1. **DuckDB.** Real SQL and columnar speed we do not need. A native binary: it does not fit
   Smart App Control, and Docker images grow.
2. **SQLite (`bun:sqlite`).** Built into Bun, no new dependency. SQL is useful for free-form
   questions, but every question we answer today is a sum, a ratio or a comparison of two rows.
3. **Plain TypeScript.** Pure functions over arrays: read fields, group by taxpayer and year, add
   up. Nothing to install, nothing to keep in step with a schema, and every figure is covered by
   a test written as Given/When/Then.

## Decision

**Option 3.** Analysis is a leaf context, `src/analysis/` (ADR 0017), with a pure domain and no
infrastructure: it imports only `shared`. It receives documents in its own words (name, class,
text, entities with their tokens) and returns a value. The orchestrator, `anonymization`, reads
the folder, hands the documents over and writes `analysis.json` and `analysis.md`.

- **Fields are read from the anonymized text,** by the labels each class prints (`Líquido a
percibir`, `Retenciones por rendimientos del trabajo`…), never from the original. Which class a
  document is comes from the report (spec `CLS`); a class with no reader is ignored, not guessed.
- **Money is an integer count of cents,** and percentages are integers in hundredths of a per cent
  (`15,00 %` is `1500`). No floating-point sum ever reaches a file.
- **Amounts are kept exactly.** They are not entities and identify nobody on their own: the
  analysis exists to compare them. The analysis is a different file from the anonymized
  documents and stays on the machine, like them. The phase 8 LLM may read it because it holds
  tokens and numbers, never a name.
- **A reading that cannot be trusted is not used.** A document missing a field is listed with
  what is missing; two documents that say different things about the same period are both
  reported and only the first is used. The analysis never fills a gap with a guess.

## Consequences

- If a later phase needs free-form questions, `bun:sqlite` is the next step: the domain's output is
  already rows. That would be a new ADR, not a rewrite.
- A new class gets a reader in `analysis/domain/` and a section in the spec; nothing else moves.
- Readers match the labels of the fixtures and of the documents measured so far. A layout they
  do not know is `incomplete`, which is visible, rather than wrong.
