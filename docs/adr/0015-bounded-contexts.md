# ADR 0015 · Bounded contexts, each with its own layers

- **Status:** Accepted (2026-12-11); the direction between contexts is superseded by
  [ADR 0017](0017-independent-contexts-and-one-orchestrator.md).
- **Supersedes:** [ADR 0007](0007-hexagonal-architecture.md).
- **Related:** [roadmap](../roadmap.md) (target structure), [GLOSSARY](../../GLOSSARY.md),
  [ADR 0003](0003-deterministic-typed-pipeline.md).

## Context

ADR 0007 chose hexagonal architecture with **one** bounded context: a single `src/domain`, a single
`src/application` and a single `src/adapters`. That was right for phase 1, when everything was
"find a NIF and replace it". Phase 2 added reading PDFs, and the roadmap adds OCR, NER,
classification, analysis and an LLM. The three folders now mix vocabularies that change for
different reasons:

- reading a file (pages, cells, layout) changes when a new format or OCR arrives;
- deciding what is personal data (recognizers, overlaps, NER) changes when a rule or a model does;
- deciding what replaces it (tokens, generalization, keys) changes when the privacy policy does;
- running it all (pipeline, manifest, report, CLI) changes when the outputs do.

Nothing in the folders says which of these a file belongs to, and nothing stops `domain/token.ts`
from depending on `domain/layout/`.

## Options

1. **Keep one context.** No work, and the folders keep growing by phase.
2. **Bounded contexts with a large shared kernel** (`Document`, `Entity`, `Span`, `Result`… in
   `src/shared/`). Contexts do not import each other. Simple, but `shared` becomes the place where
   everything goes and no concept has an owner.
3. **Bounded contexts with a public API and a fixed direction.** Each context owns its concepts and
   exposes some through an `index.ts`; contexts depend on each other in one direction only.
4. **Bounded contexts with their own models and translation between them.** The purest decoupling,
   and a lot of mapping for a project of this size.

## Decision

**Option 3.** Four contexts and a tiny shared kernel:

| Context            | It answers                         | Owns                                                          |
| ------------------ | ---------------------------------- | ------------------------------------------------------------- |
| `extraction`       | what does this file say, and where | Document, Page, cells, layout, `TextExtractor`                |
| `detection`        | what personal data is in it        | Entity, Span, recognizers, overlap resolution, `detect`       |
| `pseudonymization` | what replaces each piece of it     | Token, Replacement, generalization, Key, `Hasher`, `KeyStore` |
| `anonymization`    | the whole run                      | pipeline, manifest, report, `OutputWriter`, CLI, web          |

`src/shared/` holds only what has no owner: `Result`.

Inside each context there are up to three layers, created when they have code:

- `domain/`: pure. Imports its own `domain/` and `shared/`.
- `application/`: use cases and ports. Imports its own `domain/` and `application/`, and `shared/`.
- `infrastructure/`: implements ports (or, for inbound adapters such as the CLI, calls the use
  case). Imports packages and the layers above; two adapters never import each other.

Between contexts:

- **Only through `index.ts`.** A context imports another one's `index.ts`, never its internals. The
  `index.ts` exports domain and application, never `infrastructure/`.
- **One direction:** `anonymization → pseudonymization → detection → extraction → shared`. A
  context may import any context to its right, never one to its left.
- `src/main.ts` stays the composition root: the only module that imports `infrastructure/`, and
  nothing imports it.

**dependency-cruiser** encodes all this, and a fixture proves each rule fails when it should, as
before. Test files may import fakes and adapters of other contexts; end-to-end tests that cross
contexts live in `test/`.

The hexagonal rules of ADR 0007 (ports at real boundaries, domain and application with no I/O, one
composition root) are kept; this ADR moves them inside each context.

## Consequences

- A change to the privacy policy touches `pseudonymization` only; a new file format, `extraction`
  only. Each context can be explained, and later posted about, by itself.
- `detection` depends on the `Document` model of `extraction`. That is accepted: a recognizer
  that uses the label above a value needs to know what a cell is.
- A new context (`classification`, `analysis`, `llm`) is a new folder and a place in the direction
  chain, decided in the ADR of its phase.
- Moving files costs one refactor now, with no change of behaviour; the specs' `Test:` lines
  follow the files.
