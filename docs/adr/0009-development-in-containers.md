# ADR 0009 · Development in containers, commands in a Makefile

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0001](0001-bun-and-typescript.md),
  [ADR 0012](0012-stock-proxy-in-front-of-an-isolated-worker.md).

## Context

The development machine runs Windows 11 with Smart App Control, which blocks unsigned binaries
(native addons, downloaded tools). The production-like runtime (no network, pinned model
weights, Tesseract later) must be identical in development, CI and real use.

## Options

1. **Native Bun on Windows.** Fast feedback, but native addons may be blocked, and the
   environment differs from the one that guarantees isolation.
2. **Dev Containers only.** Editor-centric; CI would need a separate definition.
3. **Docker Compose for everything, wrapped by a Makefile.**

## Decision

**Option 3.** `compose.yaml` defines:

- `dev`: a shell with Bun and network, to install dependencies and run the vulnerability audit;
- `offline`: the same image with `network_mode: none`, which runs every other check, so a check
  that needs the internet fails instead of passing silently;
- later, the `worker` and the `proxy` in front of it (ADR 0012).

The `Makefile` is the command index (`make test`, `make lint`, `make check`,
`make run IN=… OUT=…`, `make web`), with recipes that also work from `cmd.exe`. CI calls the same
targets.

## Consequences

- One image, pinned by digest, for every environment.
- `make check` = format, lint, type check, dependency rules, tests, audit; it must be green
  before every push.
- Slightly slower inner loop than native Bun; acceptable for the guarantee.
