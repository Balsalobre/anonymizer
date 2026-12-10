# ADR 0011 · Biome for linting and formatting

- **Status:** Accepted (2026-12-10).
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md),
  [ADR 0009](0009-development-in-containers.md).

## Context

`make check` must format, lint and type check the code (ADR 0009). We want one consistent
style without discussions, lint rules that catch real bugs, and as few development dependencies
as possible: this project argues that it controls what runs next to your documents, and every
dev dependency is part of the supply chain that builds the image.

Type checking is done separately by `tsc --noEmit` with `strict`, whatever we pick here.

## Options

1. **ESLint + typescript-eslint + Prettier.**
   - ✔ The de facto standard. typescript-eslint has the richest **type-aware** rules
     (`no-floating-promises`, `no-misused-promises`, `strict-boolean-expressions`).
   - ✘ Two tools, four or five packages and their plugins, two configuration files, and rules
     that overlap between linter and formatter unless configured carefully. Type-aware linting
     is slow, because it builds the whole TypeScript program.
2. **Biome.**
   - ✔ One tool and one package for formatting and linting, one configuration file
     (`biome.json`). Its formatter is Prettier-compatible. Very fast, so `make check` stays
     cheap inside the container.
   - ✘ Fewer type-aware rules than typescript-eslint. Smaller plugin ecosystem.

## Decision

**Option 2: Biome**, pinned to an exact version, with its recommended rules plus a few stricter
ones (no `any`, no non-null assertions, no unused imports or variables). `make fmt` writes the
formatting; `make check` only verifies it and fails on any difference.

The gap in type-aware rules is covered elsewhere:

- `tsc --noEmit` with `strict`, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`;
- errors as `Result` values at step boundaries (ADR 0003), so most failures are part of a
  function's type instead of a promise that could be forgotten.

## Consequences

- Formatting is never discussed in review: the formatter decides.
- If a real bug slips through that a type-aware ESLint rule would have caught, that is the signal
  to revisit this ADR (Biome may also have gained the rule by then).
- Editors need the Biome extension to format on save; without it, `make fmt` does the same.
