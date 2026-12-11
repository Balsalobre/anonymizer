# ADR 0001 · Bun and TypeScript

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0005](0005-layered-detection.md), [ADR 0009](0009-development-in-containers.md).

## Context

The tool reads documents, detects personal data with rules and small ML models, and writes text
and JSON. It must run fully offline, be easy to test, and be explained step by step in public
write-ups. The author is fluent in TypeScript.

The detection ecosystem matters: the most complete toolkits for PII (Microsoft Presidio, spaCy)
are in Python, while the JavaScript side has transformers.js, which runs Hugging Face models
exported to ONNX.

## Options

1. **Python** (Presidio + spaCy + PyMuPDF).
   - ✔ Mature PII recognizers, Spanish models, real PDF redaction.
   - ✘ Much of the work would be configuring Presidio rather than understanding detection.
     Different language from the rest of the author's stack.
2. **Node.js + TypeScript.**
   - ✔ The most battle-tested runtime for ONNX Runtime and transformers.js.
   - ✘ Needs a build step or a loader for TypeScript, plus a separate test runner and bundler.
3. **Bun + TypeScript.**
   - ✔ Runs TypeScript directly, ships a test runner (`bun test`) and an HTTP server
     (`Bun.serve`), so there are fewer moving parts. Fast startup for a CLI.
   - ✘ Native addons such as `onnxruntime-node` rely on Node-API compatibility, which Bun
     implements but which is less proven. This is the main risk.

## Decision

**Option 3: Bun + TypeScript**, with `strict` TypeScript. The phase 0 spike must prove that the
NER model runs under Bun in the container with repeatable output. **Verified** in
[spike 0001](../spikes/0001-onnx-and-network.md): native ONNX Runtime and the WASM fallback both
run offline under Bun with byte-for-byte repeatable output.

**Fallbacks, in order:**

1. **WebAssembly backend.** `onnxruntime-web` (WASM) called directly inside the same Bun
   process, with transformers.js used only as the tokenizer (its Node build does not accept a
   WASM device). No native addon, so no Node-API risk; single-threaded, so repeatable by
   construction. Slower, which is acceptable for a few documents on CPU.
2. **Node.js for the ONNX adapters only** (same TypeScript code, behind the same port), if the
   WASM backend is also unusable. The rest stays on Bun.

The hexagonal design (ADR 0015) keeps either change local to `detection/infrastructure/ner` and
`classification/infrastructure`.

## Consequences

- Detection rules are written by hand (ADR 0005). That is more work than enabling Presidio, and
  also the point: every rule is visible, tested and explainable.
- One runtime for CLI, web and tests.
- Bun version pinned in the container image; upgrades go through Dependabot and CI.
