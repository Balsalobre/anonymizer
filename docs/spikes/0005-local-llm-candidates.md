# Spike 0005 · Local LLM candidates on an RTX 3060

- **Date:** 2026-12-19
- **Related:** [ADR 0022](../adr/0022-local-llm-runtime-and-model.md), [ADR 0019](../adr/0019-classification-by-fingerprints-until-the-llm.md), spec `LLM`.
- **Code:** [`spikes/phase-8/`](../../spikes/phase-8/README.md)

## Question

Which model does the three jobs of spec `LLM` best on this machine (an RTX 3060 with 12 GB, an
i5-11400F, 16 GB of RAM, Docker Desktop with 7.7 GB), does it fit with room for a useful context,
and does what runs from the files of the repository behave like what was measured?

## Inputs

All synthetic (ADR 0008), in [`spikes/phase-8/corpus.ts`](../../spikes/phase-8/corpus.ts) and the
output of `run` over the fixtures:

- **Classify:** 16 short Spanish texts that no fingerprint decides (a rent agreement, a services
  agreement, a car sale, two payslips with other wording, an income tax draft, a list of account
  movements, a water bill, a gas bill, a copy of a deed) or that belong to no class (a recipe, a
  school report, a medical report, a letter to neighbours, an insurance policy, a rental receipt).
- **Review:** the anonymized fixtures (payslip, tax return, electricity bill, deed), clean and
  with 9 leaks planted in the clear (names with and without a title, street addresses, a date of
  birth, private companies).
- **Ask:** two payslips and a tax return, the analysis of spec `ANA` as facts, and 9 questions: 7
  with an answer in the documents (one is a sum that only the facts have) and 2 with none.

Every model got the same prompts, a JSON schema, temperature 0, seed 0 and a context of 8192
tokens. A reply is checked the way spec `LLM` checks it: a quotation must be in the text.

## Results

The candidates came from the Ollama library (4-bit files), one at a time.

| Model            | Size   | Class, of 16 | Leaks found, of 9 | Wrong findings kept | Answers, of 7 | Refusals, of 2 | Valid quotations | Per call |
| ---------------- | ------ | ------------ | ----------------- | ------------------- | ------------- | -------------- | ---------------- | -------- |
| **Qwen3 14B**    | 9.3 GB | **15**       | 7                 | 1                   | **7**         | **2**          | 7 / 9            | 6.2 s    |
| Gemma 4 12B      | 8.0 GB | 14           | **8**             | 1 (a real leak)     | 6             | 1              | 9 / 11           | 5.5 s    |
| Qwen3.5 9B       | 6.6 GB | 15           | 8                 | 5                   | 5             | 1              | 0 / 14           | 9.6 s    |
| Gemma 3 12B      | 8.2 GB | 14           | 7                 | 39                  | 6             | 1              | 10 / 10          | 6.7 s    |
| Mistral Nemo 12B | 7.1 GB | 14           | 4                 | 7                   | 6             | 1              | 10 / 12          | 15.7 s   |

"Wrong findings kept" are the findings that survive the checks of spec `LLM` (a token is never a
leak, a quotation must be in the text) and are not a planted leak.

What stands out:

- **Qwen3 14B gets the most right overall** (31 of 34 checks) and is the only one that refuses both
  questions the documents cannot answer. Gemma 4 answers «what is the worker's address?» with the
  postal code; Qwen3.5 adds numbers itself (`472,50 + 462,10`) and quotes in a way no document has.
- **Gemma 4 is the best reviewer.** It finds the notary and the address in the deed that Qwen3
  misses, and the one «wrong» finding is the address `Calle Ficticia número 12`, which the rules do
  not find and is a real leak of the fixture. Its answers are untidy, though: it pastes document
  lines into the answer and writes JSON that runs on with blank lines.
- Gemma 3 and Mistral Nemo are not competitive: noise in the review, and Nemo is slow.
- **Every model confuses the rental receipt and the insurance policy** with a contract or a bill:
  these classes overlap, as spike 0004 saw.
- **Every model reports tokens** (`<PERSON_…>`) as leaks or odd tokens at times. The check «a token
  is never a possible leak» in spec `LLM` removes those.

## The file that is shipped

ADR 0022 pins a file at a fixed revision, not a registry tag, so the winner was measured again
from the file the repository describes: `Qwen/Qwen3-14B-GGUF`, revision
`530227a7d994db8eca5ab5ced2fb692b614357fd`, `Qwen3-14B-Q4_K_M.gguf` (9.0 GB, Apache 2.0, SHA-256
`500a8806…b81f0`), imported with the `Modelfile` of `models/llm/` and served by the `llm` service
(internal network, files read-only), reached from the `cli` service.

| What                            | Library file | Shipped file, first prompts                     | Shipped file, final prompts |
| ------------------------------- | ------------ | ----------------------------------------------- | --------------------------- |
| Class, of 16                    | 15           | 15                                              | 15                          |
| Leaks found, of 9               | 7            | 6                                               | **8**                       |
| Wrong findings kept             | 1            | 1                                               | **0**                       |
| Answers / refusals, of 7 / of 2 | 7 / 2        | 7 / 2 (then 7 / 1 with the final system prompt) | **7 / 2**                   |
| Valid quotations                | 7 / 9        | 11 / 11                                         | **11 / 11**                 |
| Per call                        | 6.2 s        | 4.8 s                                           | 2.8 s                       |

- The first prompts left the deed untouched (0 of 2). Examples of what counts as a leak, including
  people named only as notary, witness or signatory, took it to 8 of 9. Telling the model that the
  facts are in cents, and not to answer with a related field, fixed the refusals. **The final
  prompts were tuned on this same corpus**, so the final column is optimistic: the figures to trust
  are the ones of the comparison above, and the final prompts must be measured again on any
  document that is not synthetic.
- **Two runs of the final prompts give the same answers**, request by request: repeatable on this
  stack, as ADR 0022 promises (not a promise across drivers or GPUs).
- Imported from a GGUF, the layer of the store has the SHA-256 of the file as its name, so what runs
  can be checked against `models/llm.sha256`.

## Memory

- The model takes 10.9 GB of the 12 GB of VRAM with a context of 8192 tokens (fully on the GPU,
  `100% GPU` in `ollama ps`); the container uses about 2.8 GiB of RAM. Docker's 7.7 GB is enough:
  **no change of `.wslconfig` is needed.**
- The Docker VM is shared with whatever else runs in Docker Desktop. While measuring, two models
  loaded at once (one kept for 30 minutes), a download and a dozen other containers took the
  engine down for a few minutes. The `llm` service therefore loads one model at a time
  (`OLLAMA_MAX_LOADED_MODELS=1`) and unloads it after 5 minutes.
- A context larger than 8192 tokens does not fit next to the model in 12 GB; documents longer than
  the context are read in windows (spec `LLM`, `LLM-35`).

## What the container needed

- The server prunes its store at start, which fails on a read-only volume: `OLLAMA_NOPRUNE=1`.
- `OLLAMA_NO_CLOUD=1` exists in this version (0.40.24), and the server tries to refresh a list of
  recommended models in the background, which fails quietly with no network.
- `HOME` and the temporary files go to `/tmp` (in memory); with them, the root file system can be
  read-only, every capability dropped and `no-new-privileges` on.
- No DNS and no route out from `llm` or from `cli`; the model answers on `llm:11434` only.

## Decision

**Qwen3 14B, `Q4_K_M`, from the revision and hash above.** It is the most right on the three jobs
together, the only one that refuses what the documents do not say, its quotations are valid, it is
Apache 2.0, and it fits with margin. Gemma 4 12B is the runner-up and the better reviewer; if the
review is what matters most, it is the one to measure next. Recorded in ADR 0022.
