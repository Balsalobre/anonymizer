# ADR 0007 · Hexagonal architecture, checked by dependency-cruiser

- **Status:** Superseded by [ADR 0015](0015-bounded-contexts.md) (2026-12-11). Accepted 2026-12-10, proposed 2026-12-09.
- **Related:** [roadmap](../roadmap.md) (target structure), [GLOSSARY](../../GLOSSARY.md).

## Context

The core logic (what counts as a NIF, how overlaps are resolved, how tokens are built) must not
depend on how text is extracted, which model runs, or whether the caller is a CLI or a web page.
Several adapters will be swapped over time (PDF library, OCR engine, NER model, the WASM or
Node fallback from ADR 0001).

## Options

1. **Layered by technical concern** (`services/`, `utils/`): familiar, but nothing stops the
   domain from importing a PDF library.
2. **Hexagonal (ports and adapters), by convention only.** Clear, but rules erode silently.
3. **Hexagonal, enforced in CI.**

## Decision

**Option 3.** One bounded context, three layers and a composition root:

- `src/domain/`: entities, value objects, recognizers, overlap and generalization rules. Imports
  nothing outside `domain/` and no packages (an allow-list can be opened later by an ADR).
- `src/application/`: use cases, pipeline, ports (interfaces). Imports `domain/` only.
- `src/adapters/inbound/*` and `src/adapters/outbound/*`: implement or call ports. Adapters
  never import each other.
- `src/main.ts`: the only module that imports adapters and wires them.

Ports exist only at real boundaries: `TextExtractor`, `Ocr`, `EntityDetector`,
`DocumentClassifier`, `KeyStore`, `OutputWriter` and `Hasher` (HMAC and SHA-256, which the domain
cannot import).

**dependency-cruiser** encodes these rules and runs in `make check` and CI; a violation fails
the build.

## Consequences

- Domain and application are tested with in-memory fakes, no Docker or models needed.
- Each outbound adapter has contract tests against its port.
- New vocabulary goes to the glossary in the same change.
