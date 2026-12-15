# ADR 0019 · Classification by fingerprints only, until the local LLM

- **Status:** Accepted (2026-12-15). A first version, accepted the same day, chose a zero-shot
  model; spike 0004 showed it did not work, and this version replaces it.
- **Related:** [ADR 0006](0006-document-classification.md), [ADR 0003](0003-deterministic-typed-pipeline.md),
  [ADR 0017](0017-independent-contexts-and-one-orchestrator.md),
  [spike 0004](../spikes/0004-zero-shot-classification.md), spec `CLS` (phase 6).

## Context

ADR 0006 decided how a document gets its class: fingerprints first, and a zero-shot model when no
fingerprint decides. This ADR was meant to pick that model.

The classes are `tax_return`, `payslip`, `contract`, `deed`, `bank_statement`, `utility_bill` and
`other`, two more than ADR 0006 listed (contract and deed). A document is `other` when nothing
says what it is. Field extraction per class moves to phase 7, where the fields are used.

A zero-shot model of the NLI kind (natural language inference) reads two texts, a _premise_ and a
_hypothesis_, and says whether the first entails the second. To classify, the premise is the
document and each class becomes a hypothesis such as «Este documento es una nómina.». No training
is needed, and a new class is one sentence.

The first version of this ADR chose `Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` in its
int8 file (317 MB), on the strength of its 0.832 accuracy on the Spanish part of XNLI. Spike 0004
then measured it, and two other files, on the synthetic fixtures and on six texts of no class:

| Model, file                                | Size    | Time per document | Right, of 14 class texts |
| ------------------------------------------ | ------- | ----------------- | ------------------------ |
| mDeBERTa, `model_int8` (the first choice)  | 317 MB  | 0.3–2 s           | about chance             |
| mDeBERTa, `model` (fp32)                   | 1.1 GB  | 1–4 s             | 12                       |
| `MoritzLaurer/bge-m3-zeroshot-v2.0` (fp32) | 2.27 GB | 2–9 s             | 14                       |

What it found:

- **Every quantized file of mDeBERTa is broken for NLI.** The 0.832 belongs to the fp32 model. A
  published score says nothing about a converted file: measure the file you ship.
- **Fingerprints decide 10 of the 14 class texts, all correctly,** reading only the first page.
  The tax return was missed because the phrases that name it are on its second page.
- **No threshold keeps `other` out, with any model.** An insurance policy scores 0.99 as a
  contract, a rental receipt 0.99 as a tax return; right answers go as low as 0.23. Part of that is
  the class list: an insurance policy _is_ a contract.

And one thing changed since ADR 0006: phase 8 brings a local LLM. Asking it for the class of a
document that fingerprints do not decide is the job a zero-shot model would do, done by a model
we will have anyway.

## Options

1. **bge-m3, fp32.** The only one that got every class text right. 2.27 GB more in the image; the
   spike, which also ran the OCR, peaked at 2.1 GiB of memory, more than a quarter of what Docker
   has on this machine, before the NER is loaded. Up to 9 s per document. It still does not solve
   `other`.
2. **mDeBERTa, fp32.** 1.1 GB, 12 of 14: it always reads the electricity bill as a contract. It
   does not solve `other` either.
3. **Fingerprints only in v0.2; the LLM of phase 8 decides what they leave.** No model, no
   seconds, no gigabytes. A document that fingerprints do not decide is `other` until v0.3.

## Decision

**Option 3.**

- **Fingerprints read the whole document,** every page and every page read by OCR, not only the
  first: the limit of 512 tokens was the model's, and the phrases that name a tax return are on
  its second page.
- **The rule:** a class wins when at least **2 distinct phrases** of it are in the document and
  **more than of any other class**. Otherwise the class is `other`. The phrases and the matching
  are fixed in spec `CLS`.
- **Where it runs:** on the original text, inside the worker, after extraction and before anything
  is replaced (ADR 0003). The phrases are not personal data, so the report may name the ones that
  matched; no other text of the document leaves.
- **What it records:** the report says the class, how it was decided (`rule`, or `none` for an
  `other` that nothing decided) and the phrases that matched. The manifest records the version of
  the phrase list, as it does for the detection rules.
- **No port yet.** Classifying by phrases is a pure function of the text, so it lives in the
  domain of a new `classification` context. The `DocumentClassifier` port arrives in phase 8 with
  the first adapter that needs it, the LLM. Phase 8 also decides whether the LLM reads the
  original text or the anonymized one; the class does not depend on names or numbers, so the
  anonymized text may be enough, and the original would never leave the worker.

## Consequences

- ✔ No new model, no new dependency, and the image does not grow. A run takes no more time.
- ✔ Deterministic and explainable: the report names the phrases that decided.
- ✔ A new class is a list of phrases and a fixture.
- ✘ Until v0.3, a document whose wording is not in the list is `other`, even when a person would
  see at once what it is.
- ✘ The phrases are tuned on fixtures we wrote ourselves, so they fit them by construction. A real
  payslip may use other words; when it shows up, the fix is a phrase in the spec and a fixture
  that has it.
- ✘ ADR 0006's zero-shot step is superseded; its threshold, and its `score` in the report, go
  with it.
