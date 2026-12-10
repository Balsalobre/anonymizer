# Spike 0001 · ONNX under Bun, and a network with no way out

- **Date:** 2026-12-10.
- **Phase:** 0. **Code:** [`spikes/phase-0/`](../../spikes/phase-0/) (throwaway, kept for reference).
- **Checks:** [ADR 0001](../adr/0001-bun-and-typescript.md),
  [ADR 0002](../adr/0002-offline-by-construction.md), [ADR 0005](../adr/0005-layered-detection.md).
- **Environment:** Windows 11, Docker Desktop with engine 29.8.0 (WSL2 kernel 6.6), image
  `oven/bun:1.4.5-debian` pinned by digest, `@huggingface/transformers` 4.3.2
  (`onnxruntime-node` 1.30.0, `onnxruntime-web` 1.31.0-dev).

## Questions

1. Does a NER model in ONNX run under Bun, inside the container, **with no network**, and give
   **byte-for-byte the same output** twice?
2. If the native runtime failed, would the WebAssembly fallback of ADR 0001 work?
3. Can a container publish a port on `127.0.0.1` and still be **unable to reach the internet**,
   as ADR 0002 option 3 assumes?

## Setup

- Model: `Xenova/bert-base-multilingual-cased-ner-hrl` at revision `263e82c0`, quantized weights
  (`model_quantized.onnx`). It was chosen only because it is small and multilingual; the real model
  is chosen in the phase 3 spec. Files are downloaded **at build time** and their SHA-256 recorded
  in the image (`/spike/model.sha256`).
- Input: two synthetic Spanish sentences with invented names, a street, a town and a company.
- One intra-op and one inter-op thread.
- Network probe ([`probe.ts`](../../spikes/phase-0/probe.ts)): a DNS lookup of `example.com`, an
  HTTPS request by name and an HTTP request to `1.1.1.1` by IP, each with a 5 s timeout.

## Results

### 1 · Native ONNX Runtime under Bun: works, and is repeatable

`bun ner.ts cpu` with `--network none`, twice, in two fresh containers: both runs exit 0 and
their outputs have the same SHA-256 (`018f110c…`). `onnxruntime-node` ships its Linux binaries
inside the package; Bun blocked its install script, which only adds GPU support, and nothing
was missing.

### 2 · WebAssembly fallback: works, but not the way ADR 0001 described it

- The Node build of transformers.js rejects `device: "wasm"` (accepted: `cpu`, `cuda`,
  `webgpu`). So "transformers.js on the WASM backend" is **not available** from Bun.
- Calling **`onnxruntime-web` directly** works: transformers.js only tokenizes, the WASM session
  runs the model, and the code takes the most likely label per token
  ([`wasm.ts`](../../spikes/phase-0/wasm.ts)). Two runs give the same SHA-256 (`e8ce89d0…`), and the
  labels are **identical** to the native run.

### 3 · Network: the gateway is not isolated on Docker Desktop

Topology of ADR 0002 option 3: a gateway on a bridge network with
`com.docker.network.bridge.enable_ip_masquerade: "false"` plus an `internal: true` network,
publishing `127.0.0.1:8787`; a worker on the internal network only. Results, as seen from the
host through the gateway:

| Check                                            | Gateway                    | Worker                      |
| ------------------------------------------------ | -------------------------- | --------------------------- |
| Answers from the host on `127.0.0.1`             | yes                        | yes, relayed by the gateway |
| DNS lookup of `example.com`                      | **resolved**               | blocked (`EAI_AGAIN`)       |
| HTTP to `1.1.1.1`                                | **reached, status 200**    | blocked (`ENETUNREACH`)     |
| Container on the default network (control group) | DNS resolved, HTTP reached | n/a                         |

- Disabling IP masquerading does **not** stop outbound traffic on Docker Desktop: the WSL2
  virtual machine forwards it through its own network layer. On Linux the same setting may
  behave differently; that is exactly the assumption ADR 0002 asked to verify.
- A container **only** on an `internal` network cannot publish a port: `127.0.0.1:8788` did not
  answer.
- The `internal` network itself works as promised: the worker has no DNS, no route out, and is
  reachable from the gateway.

### 4 · The replacement: a stock proxy in front of the worker

Same internal network, but the container with the published port is now
`nginxinc/nginx-unprivileged:1.29-alpine` (nginx 1.29.8, pinned by digest), started without its
entrypoint scripts, with a read-only file system, `/tmp` in memory, every capability dropped and
`no-new-privileges` ([`compose.yaml`](../../spikes/phase-0/compose.yaml),
[`nginx.conf`](../../spikes/phase-0/nginx.conf)). The worker also runs read-only, with no
capabilities.

| Check                                        | Result                                         |
| -------------------------------------------- | ---------------------------------------------- |
| Host → `127.0.0.1:8787` → proxy → worker     | `worker ok`                                    |
| 5 MB upload through the proxy                | HTTP 200, streamed (request buffering off)     |
| Worker probe: DNS, HTTPS by name, HTTP by IP | all blocked                                    |
| Proxy: HTTP to `1.1.1.1`                     | reached (expected: the limit ADR 0012 accepts) |
| Proxy user and file system                   | uid 101, writing to `/etc` fails (read-only)   |

## Conclusions

- **ADR 0001 is confirmed.** Bun runs the model offline with repeatable output. The fallback
  is `onnxruntime-web` used directly, with transformers.js only as the tokenizer; the ADR is
  updated to say so.
- **ADR 0002 option 3 fails condition (b)** for the gateway. On Docker Desktop, any container that
  publishes a port can reach the internet. The design has to accept that and make sure that
  container runs **none of our code**. [ADR 0012](../adr/0012-stock-proxy-in-front-of-an-isolated-worker.md)
  replaces ADR 0002 with the design verified in result 4.
- **ADR 0005, a note for phase 3:** this model labelled the company, the street, the town and
  "Doña Muestra Falsa García", but **missed "Don Ficticio Pruebas Ejemplar"** entirely. Recall on
  Spanish names needs measuring on the synthetic fixtures before choosing a model.
