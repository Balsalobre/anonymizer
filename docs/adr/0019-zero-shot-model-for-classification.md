# ADR 0019 · A multilingual zero-shot model for document classification

- **Status:** Accepted (2026-12-15).
- **Related:** [ADR 0006](0006-document-classification.md), [ADR 0016](0016-ner-model-and-web-screen.md),
  [ADR 0017](0017-independent-contexts-and-one-orchestrator.md), spec `CLS` (phase 6).

## Context

ADR 0006 decided how a document gets its class: fingerprints first, and a zero-shot model when no
fingerprint decides. This ADR picks the model and says how it is run.

The classes are `tax_return`, `payslip`, `contract`, `deed`, `bank_statement`, `utility_bill` and
`other`. That is two more than ADR 0006 listed (contract and deed). `other` has no description of
its own: a document is `other` when nothing else is sure enough. Field extraction per class is not
part of this phase. It moves to phase 7, where the fields are used.

A zero-shot model of the NLI kind (natural language inference) has no fixed list of labels. It
reads two texts, a _premise_ and a _hypothesis_, and says whether the first entails the second.
To classify, the premise is the document and each class becomes a hypothesis such as «Este
documento es una nómina.». The class whose hypothesis is most entailed wins. Adding a class means
writing one sentence, and no training is needed.

What we ask of the model:

- **Like the NER (ADR 0016):** local, offline at run time, a fixed revision, files checked by hash,
  and the same output for the same input.
- **Spanish:** documents are Spanish, so the model must read Spanish.
- **Fits this machine:** an i5-11400F with 16 GB, of which Docker gets 7.7 GB. The RTX 3060 stays
  free for the phase 8 LLM, so this model runs on the CPU.

## Options

The candidates were compared on this machine before the phase started.

1. **`Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7`**, `onnx/model_int8.onnx`. This is the
   ONNX export of `MoritzLaurer/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` (MIT), trained on
   XNLI and on 2.7 million NLI pairs in 27 languages.
   - ✔ 317 MB. 0.832 accuracy on the Spanish part of XNLI. It runs on ONNX Runtime, which the NER
     already uses, so it needs no new dependency.
   - ✘ It reads at most 512 tokens, about one page. The model only sees the first page (see the
     decision).
   - The fp16 file is for GPUs: on the CPU it is slower than int8, so it was left out.
2. **`MoritzLaurer/bge-m3-zeroshot-v2.0`**, built on BGE-M3.
   - ✔ It reads up to 8192 tokens, a whole document.
   - ✘ 2.27 GB, and only in fp32, so it would take a third of the memory Docker has and make every
     page slower. A longer reading does not help much: the class of a document is clear from its
     first page.
3. **The phase 8 LLM**, asked for the class (ADR 0006, option 4). It does not exist until v0.3, it
   is the least deterministic choice, and it would put the class step on the GPU that the LLM needs.

## Decision

**Option 1.** Option 2 stays as plan B if the first page turns out not to be enough. It would change
only the adapter, not the `DocumentClassifier` port.

- **Model files:** revision `0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0`, files `config.json`,
  `tokenizer.json`, `tokenizer_config.json`, `special_tokens_map.json`, `added_tokens.json` and
  `onnx/model_int8.onnx` (sha256 `0e00534691cac71d2a9a0319bce19df9d7c6f003acea00bef9967560584c1a77`).
- **Fetched at build time, as with the NER:** the `Dockerfile` downloads them while the image is
  built and checks them against `models/cls.sha256`. If one byte changes, the build fails. At run
  time nothing can be downloaded (`allowRemoteModels = false`, and the worker has no network).
- **How it runs:** ONNX Runtime on the CPU with one thread, and the tokenizer from
  transformers.js, as in `onnx-classifier.ts`. The model is loaded on first use, so a run that
  fingerprints decide never pays for it.
- **What it reads:** the original text of the first page, inside the worker, before anything is
  replaced (ADR 0003). The premise is cut so that premise and hypothesis fit in 512 tokens together.
  Only the end of the premise is cut. The hypothesis is never cut.
- **How it scores:** one inference per class, `other` excepted. Each class is scored by its
  entailment logit, and a softmax across the classes turns those logits into scores that add up
  to 1, as the zero-shot pipelines do for one label per document. The hypothesis template, the
  description of each class and the threshold are set in spec `CLS`, measured on the synthetic
  fixtures.
- **What it records:** the manifest lists the model with its revision in `models`, as the NER
  does, and the threshold in `configuration` (ADR 0006).

## Consequences

- ✔ A new class is one sentence in the spec and its fixture, with no training and no new model.
- ✔ The model cannot change without the build failing, and a run gives the same class twice.
- ✘ The image grows by about 320 MB, and its tests need an explicit time limit, like the NER's.
- ✘ Six inferences per document that fingerprints do not decide, each up to 512 tokens. The OCR
  takes seconds per page, so this cost is small next to it, and the spec measures it.
- ✘ A document whose first page says little (a cover page) can end up as `other`. That is the safe
  side: `other` makes no claim about the document. Plan B covers the case if it shows up often.
