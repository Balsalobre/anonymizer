# ADR 0012 · A stock proxy in front of an isolated worker

- **Status:** Accepted (2026-12-10).
- **Supersedes:** [ADR 0002](0002-offline-by-construction.md).
- **Related:** [ADR 0009](0009-development-in-containers.md),
  [spike 0001](../spikes/0001-onnx-and-network.md), spec `NET` (phase 4).

## Context

The goal of ADR 0002 stands: tax returns, payslips and bank statements never leave the user's
computer, and that must be **guaranteed by the container setup**, not promised by the code. A
dependency update can add telemetry or a runtime download without anyone noticing.

ADR 0002 chose a gateway that publishes the web port with IP masquerading disabled, so it could
accept connections but not open any. The phase 0 spike proved that this does not hold on Docker
Desktop:

- with masquerading disabled, the gateway still resolved DNS and reached `1.1.1.1`;
- a container that is only on an `internal` network cannot publish a port;
- the `internal` network itself works: a container on it has no DNS and no route out.

So on Docker Desktop, **the container that publishes the port can always reach the internet**.
The design has to accept that and make sure that container runs none of our code.

## Options

1. **Stock reverse proxy as the gateway; worker on an `internal` network.** The only container
   with a published port is an official nginx image, pinned by digest, with a fixed
   configuration file. The worker, which runs our code and reads documents, is on an `internal`
   network only.
   - ✔ Our code and our dependencies never have a route out. Plain TCP between proxy and
     worker. Verified in the spike, and works the same on Linux and macOS.
   - ✘ The proxy has outbound access and sees the bytes it forwards.
2. **Worker with `network_mode: none`, reached through a Unix socket in a shared volume by the
   same stock proxy** (ADR 0002 option 4).
   - ✔ The worker has no network interface at all.
   - ✘ The proxy still publishes the port, so it still has outbound access: in practice the same
     guarantee as option 1, with socket plumbing added and not yet verified.
3. **No web interface; CLI only**, always with `network_mode: none`.
   - ✔ Absolute guarantee.
   - ✘ Loses the drop-a-file interface, which is half of how the tool is meant to be used.

## Decision

**Option 1.**

- The **CLI** keeps running with `network_mode: none`.
- The **worker** runs the project's code (the web UI and the pipeline) on an `internal: true`
  network only. It is never published.
- The **proxy** is `nginxinc/nginx-unprivileged` pinned by digest. It runs as a non-root user,
  with its entrypoint scripts bypassed, a read-only file system, `/tmp` in memory, every
  capability dropped and `no-new-privileges`. Its whole configuration is one file in the
  repository. It forwards requests to the worker with request and response buffering
  turned off, so uploads are not written to disk, and it keeps no access log.
- The port is bound to `127.0.0.1` only.
- Model weights and packages are downloaded at **image build time**, never at runtime.

## Consequences

- The promise becomes precise: **no container that runs the project's code or its dependencies
  can reach the internet.** The only container that can is a stock nginx that forwards bytes
  between `127.0.0.1` and the worker, with a configuration anyone can read in one screen.
- The smoke test (spec `NET`) runs in CI and checks both sides: the worker cannot resolve or
  reach anything outside, and the proxy runs the pinned image with the expected configuration.
- Upgrading nginx goes through Dependabot and CI like any other dependency.
- If Docker Desktop ever lets a container on an `internal` network publish a port, the proxy
  could go; a new ADR would record that.
