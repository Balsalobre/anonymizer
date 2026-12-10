# ADR 0002 · Offline by construction: no network for whatever reads documents

- **Status:** Superseded by [ADR 0012](0012-stock-proxy-in-front-of-an-isolated-worker.md)
  (2026-12-10), after [spike 0001](../spikes/0001-onnx-and-network.md) showed that the gateway
  can reach the internet on Docker Desktop. Accepted 2026-12-10, proposed 2026-12-09.
- **Related:** [ADR 0009](0009-development-in-containers.md), spec `NET` (phase 4).

## Context

The whole value of the tool is that tax returns, payslips and bank statements never leave the
user's computer. "The code does not call the network" is a promise that a dependency update can
break silently (telemetry, model downloads at runtime, a logging library). We want a guarantee
that does not depend on reading every line of every dependency.

There are two entry points: a **CLI** that processes a folder, and a **local web** UI where you
drop a file. The web needs a port; a container with a published port normally also has outbound
access.

## Options

1. **Trust the code.** No container isolation; review dependencies.
   - ✘ Not a guarantee. Exactly what we want to avoid.
2. **CLI with `network_mode: none`; web in a normal container.**
   - ✔ Absolute guarantee for the CLI.
   - ✘ The web container receives the documents and has full outbound access.
3. **CLI with `network_mode: none`; web split in two containers:** a _worker_ that reads
   documents on an `internal: true` network (no route out), and a _gateway_ that serves the UI
   on `127.0.0.1` and relays files to the worker. The gateway's network has IP masquerading
   disabled (`com.docker.network.bridge.enable_ip_masquerade: "false"`), so it can accept
   connections on the published port but cannot open connections to the internet.
   - ✔ No container that touches a document can reach the internet.
   - ✘ More moving parts. Masquerade-off behaviour on Docker Desktop must be verified.
4. **Web with `network_mode: none` behind a Unix socket and a stock reverse proxy.**
   - ✔ Also strong; the proxy never parses documents.
   - ✘ Socket sharing between containers is awkward on Docker Desktop for Windows.

## Decision

**Option 3.** The CLI always runs with `network_mode: none`. The web runs as gateway + worker as
described. Model weights are **downloaded at build time**, pinned by revision and SHA-256, never
at runtime.

The phase 0 spike verifies on Docker Desktop that (a) the gateway answers on `127.0.0.1` and
(b) an outbound `fetch` from both containers fails. If (a) or (b) fails, we fall back to
option 4, recorded in a new ADR that supersedes this one.

The decision is accepted on the condition of that spike: Docker Desktop runs containers inside
a WSL2 virtual machine with its own network layer, so the masquerade-off behaviour cannot be
taken for granted from Linux documentation.

## Consequences

- A smoke test (spec `NET`) runs an outbound request from inside each container and expects it
  to fail. It runs in CI: the guarantee is tested, not assumed.
- The port is bound to `127.0.0.1` only, never `0.0.0.0`: nobody else on the LAN can reach it.
- Anything that needs the internet (fetching models, installing packages) happens in the image
  build, which never sees a document.
