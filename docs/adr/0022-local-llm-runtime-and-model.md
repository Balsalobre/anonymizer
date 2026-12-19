# ADR 0022 · A local LLM in its own container, reading only anonymized output

- **Status:** Accepted (2026-12-19). The runtime and the rules were decided first; the model was
  named after [spike 0005](../spikes/0005-local-llm-candidates.md) measured the candidates (the
  way ADR 0019 followed spike 0004).
- **Related:** [ADR 0002](0002-offline-by-construction.md), [ADR 0003](0003-deterministic-typed-pipeline.md),
  [ADR 0012](0012-stock-proxy-in-front-of-an-isolated-worker.md),
  [ADR 0016](0016-ner-model-and-web-screen.md), [ADR 0017](0017-independent-contexts-and-one-orchestrator.md),
  [ADR 0019](0019-classification-by-fingerprints-until-the-llm.md),
  [ADR 0021](0021-analysis-in-plain-typescript.md), spec `LLM` (phase 8).

## Context

Phase 8 adds a language model that can read. Three jobs are on the table (spec `LLM`): answer
questions about anonymized documents, review an anonymized text for what detection may have left
in it, and classify the documents that fingerprints leave as `other` (ADR 0019).

A language model is the first component of the project that is big, non-deterministic in
practice and able to produce text nobody wrote. That changes three promises, and this ADR says
how each one is kept:

- **Nothing leaves the computer** (ADR 0012). The model must run where our code runs: with no
  route out.
- **Deterministic output** (ADR 0003). A GPU does not promise the same bytes twice, so the model's
  output can never be part of the anonymized output or of what `run` writes.
- **Explainable** (ADR 0005). An answer has to be checkable against the text it came from.

The machine that decides the size: an RTX 3060 with 12 GB of VRAM, an i5-11400F, 16 GB of RAM and
Docker Desktop on Windows (WSL2), where Docker has about 7.7 GB of memory today.

## Decisions

### 1. Ollama, in its own container, on the internal network

A service `llm` in `compose.yaml`: the official `ollama/ollama` image **pinned by digest**, on the
`internal` network of ADR 0012 only. It has no DNS and no route out, and it publishes no port.
Whoever needs it (the commands of phase 8) runs in a service on the same internal network, and
reaches it by name. Hardening as for the worker: every capability dropped, `no-new-privileges`,
read-only root file system, `/tmp` in memory, Ollama's cloud features switched off, and
telemetry or update checks off wherever the image has them.

The GPU is given to this container only, with a Compose device reservation (NVIDIA, WSL2). Nothing
else gets it.

Ollama is not reachable from the browser or from the LAN. The `proxy` of ADR 0012 does not know it.

### 2. Models are fetched at build time, never at run time

A model is not downloaded by the container that runs it: that container cannot reach anything.
Two one-off steps. `llm-fetch` (with network, like `dev`) downloads the file at the fixed revision
into a volume and **checks it against `models/llm.sha256`**, as ADR 0016 does for the NER model;
the file is deleted if the hash does not match. `llm-create` (no network at all) checks it again
and imports it with the `Modelfile` of the repository into the store that `llm` mounts
**read-only**.

### 3. How the model is pinned: a file at a fixed revision, not a registry tag

| Option                                                                                                                       | Pins by                         | In favour                                                                                                                   | Against                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **A. `ollama pull name:tag`**, then check the digests of the blobs                                                           | the registry's tag, then a hash | one command; the template and parameters come with it                                                                       | a tag can move; we check after the fact; we cannot read the template as a diff                        |
| **B. A GGUF file from Hugging Face at a fixed commit, plus its SHA-256, imported with a `Modelfile` kept in the repository** | revision and hash, as for NER   | same mechanism as ADR 0016; template, system prompt and parameters are in git and reviewable; `ollama create` works offline | we write the chat template ourselves; the weights take disk space twice until the original is deleted |

**B.** It is the only one where _what runs_ is fully described by files in the repository and a
hash. A moved tag under A would fail the check, but it would fail late and say little.

### 4. What the model may see, and what it may do

- **It reads only the output of `run`:** the anonymized Markdown, its report and `analysis.json`
  (ADR 0021). Never the originals, never the key. The commands take the folder written by `run`
  and refuse any other (spec `LLM`).
- **A gate before each document:** the same rule recognizers that `run` uses are run over the
  anonymized text. A document where a validated NIF, IBAN, phone or e-mail is still in the
  clear is not sent. The model never sees a leak that the rules can see.
- **ADR 0019's open question is closed:** the LLM classifies from the **anonymized** text. A class
  does not depend on names or numbers, and the original text never leaves the worker.
- **What it says is untrusted.** Every answer is checked before it is shown: a quotation must be
  in the text it names, a figure must be in the text or in `analysis.json`, a class must be one
  of the list. What cannot be checked is dropped or marked, never presented as fact.
- **The code counts, the model reads.** Sums, rates and differences come from the analysis; the
  model is given them as facts and told not to compute.
- **It decides nothing by itself.** Its output goes to **files next to the reports**
  (`name.llm.json`, `name.review.json`), never into a report, a Markdown or a manifest. `run`
  stays byte-for-byte deterministic and does not need the model at all.

### 5. Fixed parameters, and an honest limit on determinism

Temperature 0, a fixed seed, a fixed context size and a structured-output schema in every request.
The sidecar files record the model's hash, the prompts' version and the parameters. A GPU may still
give another answer on another driver, so the promise is **repeatable on this stack**, not
byte-for-byte; that is one more reason the model's output stays out of `run`.

### 6. Where it lives in the code

A leaf context `src/llm/` (ADR 0017) that imports only `shared`: the port `LanguageModel`, the
prompts, the checks of what comes back, and the Ollama adapter (`infrastructure/ollama/`, plain
HTTP). `anonymization` is the orchestrator: it reads the folder, applies the gate, calls the
context and writes the sidecars. The `DocumentClassifier` port that ADR 0019 postponed arrives
here, with its first adapter.

## The model

**Qwen3 14B, `Q4_K_M`:** the file `Qwen3-14B-Q4_K_M.gguf` of `Qwen/Qwen3-14B-GGUF` at revision
`530227a7d994db8eca5ab5ced2fb692b614357fd`, 9.0 GB, Apache 2.0, SHA-256
`500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0`. The revision and the URL are in
`models/llm.env`, the hash in `models/llm.sha256`, and the way Ollama serves it (chat template with
thinking off, sampling) in `models/llm/Modelfile`.

The rule for the choice was the one that, in spike 0005, gets the most right on the three jobs
over synthetic and anonymized documents in Spanish, with the structured-output schema, within
12 GB of VRAM and Docker's 7.7 GB of memory, and with a license we can name. Five candidates were
measured:

| Candidate        | Size at 4-bit | What the spike found                                                                     |
| ---------------- | ------------- | ---------------------------------------------------------------------------------------- |
| **Qwen3 14B**    | 9.3 GB        | Most right overall; the only one that refuses what the documents do not say              |
| Gemma 4 12B      | 8.0 GB        | The best reviewer, but untidy answers and it answers a related field instead of refusing |
| Qwen3.5 9B       | 6.6 GB        | Does sums itself; its quotations are not in the documents                                |
| Gemma 3 12B      | 8.2 GB        | Noisy review (39 wrong findings)                                                         |
| Mistral Nemo 12B | 7.1 GB        | Finds 4 of 9 leaks, and is the slowest                                                   |

The file that is shipped was measured again, not the one of the library (the lesson of ADR 0019):
it gets the same answers twice on this machine. With a context of 8192 tokens it takes 10.9 GB of
VRAM and 2.8 GiB of RAM, so Docker's memory is enough and `.wslconfig` is not touched.

Gemma 4 12B is the one to measure next if the review matters more than the questions.

## Consequences

- ✔ No container that reads a document or runs the model can reach the internet, and the test of
  spec `NET` covers the new service too.
- ✔ The model cannot change without the check failing; the prompts and parameters are in git.
- ✔ `run` is untouched: same bytes, no GPU, no model.
- ✘ The first `make llm-fetch` downloads 9 GB, and the store keeps a copy of the file next to the
  original (18 GB in two volumes) until the original volume is removed.
- ✘ The Docker VM is shared with whatever else runs in Docker Desktop: the `llm` service loads one
  model at a time and unloads it after 5 minutes, because two models and a download once took the
  engine down (spike 0005).
- ✘ A context of 8192 tokens is what fits next to this model in 12 GB; longer documents are read in
  windows, and a question over more than fits is refused.
- ✘ A GPU answer is repeatable, not guaranteed identical.
- ✘ The model reads only what detection left, so it can find **leaks** (what is still written) but
  not **false positives** whose original text is gone (spec `LLM`, review).
