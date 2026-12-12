# Offline guarantee

- **Code:** NET
- **Status:** done
- **Last reviewed:** 2026-12-11

## Goal

Prove that the code that reads documents cannot reach the network, even with the web screen
running (ADR 0012).

## Rules

- The CLI runs with `network_mode: none`.
- The web `worker` is only on an `internal: true` network: no DNS, no route out. It is read-only,
  with no capabilities and `no-new-privileges`.
- The `proxy` (stock `nginx-unprivileged`, pinned by digest) is the only service with a published
  port, bound to `127.0.0.1`. It does not buffer, and keeps no access log (`deploy/nginx.conf`).

## Scenarios

### NET-01 · The worker has no way out

- **When** `make smoke`
- **Then** `https://example.com` and `http://1.1.1.1` are unreachable from the worker
- **Test:** `tools/smoke/no-egress.ts` (run by `make smoke`)

### NET-02 · The proxy reaches the worker

- **When** `make smoke`
- **Then** `/healthz` through the proxy answers `ok` and `/` holds the page
- **Test:** `tools/smoke/via-proxy.ts` (run by `make smoke`)

## Out of scope / pending

- `make smoke` is not part of `make check` or CI yet.
