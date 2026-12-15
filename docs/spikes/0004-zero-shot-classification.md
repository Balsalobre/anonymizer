# Spike 0004 · Zero-shot classification on the synthetic fixtures

- **Date:** 2026-12-15
- **Related:** [ADR 0006](../adr/0006-document-classification.md), [ADR 0019](../adr/0019-classification-by-fingerprints-until-the-llm.md), spec `CLS`.
- **Code:** [`spikes/phase-6/`](../../spikes/phase-6/README.md)

## Question

Which model, hypothesis template and threshold should spec `CLS` fix, and do the fingerprints
with the rule "at least 2 distinct phrases of one class, more than any other" decide well?

## Inputs

The first page of each non-scanned fixture, the same page without its title line, the first page
of the two scanned fixtures (read by OCR), and six short texts that belong to no class (`other`):
a letter to neighbours, a recipe, a medical report, a school certificate, a rental receipt and an
insurance policy. 20 texts, between 48 and 290 tokens: all fit in 512.

## Results

### Fingerprints

They decide 10 of the 14 class texts, all correctly, and none of the 6 `other` texts. They miss
the tax return: on its first page only `declaración de la renta` matches, and `CUPS` (the field
`CUPS de la vivienda`) gives `utility_bill` one match too, so there is a tie. The phrases that
would decide it (`rendimientos del trabajo`, `resultado a devolver`) are on page 2.

### The model first chosen in ADR 0019 does not work quantized

Every quantized file of `Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7` (`model_int8`,
`model_uint8`, `model_quantized`) is broken for NLI: for «El gato duerme en el sofá.» →
«Un animal está durmiendo.» the logits are about `0.7 / 0.9 / -1.7` (neutral wins), and on the
fixtures every class scores about 1/6. The fp32 file gives `5.3 / -1.9 / -3.2`, as expected. The
0.832 XNLI accuracy is that of the fp32 model. fp16 gives the same logits as fp32, at twice its
time on the CPU.

### Accuracy on the 14 class texts (best template of each)

| Model, file                                | Size    | Time per document | Right (one label) | Right (each class alone) |
| ------------------------------------------ | ------- | ----------------- | ----------------- | ------------------------ |
| mDeBERTa `model_int8` (first ADR 0019)     | 317 MB  | 0.3–2 s           | about chance      | about chance             |
| mDeBERTa `model` (fp32)                    | 1.1 GB  | 1–4 s             | 12 / 14           | 12 / 14                  |
| `MoritzLaurer/bge-m3-zeroshot-v2.0` (fp32) | 2.27 GB | 2–9 s             | 13 / 14           | **14 / 14**              |

- mDeBERTa fp32 always reads the electricity bill as a contract.
- bge-m3, with the long descriptions and «El tipo de documento es {}.», gets all 14 right when
  each class is scored alone (entailment against not-entailment).
- "One label" is a softmax across the classes; "each class alone" is a softmax of entailment
  against contradiction (or not-entailment) per class.
- Scores are repeatable: the same input twice gives the same numbers.

### `other` cannot be told apart by a threshold

No threshold separates the `other` texts from the right answers, with any model:

- mDeBERTa fp32: the insurance policy scores 0.99 as a contract and the rental receipt 0.99 as a
  tax return, while the right answer for a payslip scores 0.34–0.47.
- bge-m3 (each class alone): the `other` texts score at most 0.72 (rental receipt as contract)
  and 0.33 (insurance as contract), the rest under 0.16; but right answers go as low as 0.23
  (bill) and 0.45–0.49 (payslip without title, tax return).

An insurance policy is, in law, a contract; a rental receipt names one. Part of the "error" is
the class list, not the model.

## Conclusion

- The first version of ADR 0019 cannot stand: its file (`model_int8`) does not work.
- Fingerprints are reliable where they decide; something else is needed for the rest.
- bge-m3 (plan B) is the only model that got every class text right, at 2.27 GB and up to 9 s
  per document.
- A threshold alone will not keep `other` texts out; the spec must accept some wrong classes for
  documents outside the list, or the class list must grow, or `other` must be decided another way.

## Decision

Fingerprints only in v0.2, reading the whole document; what they do not decide is `other` until
the local LLM of phase 8 can be asked. A model of 1.1 to 2.27 GB would be replaced by that LLM,
and it would not solve `other` either. See [ADR 0019](../adr/0019-classification-by-fingerprints-until-the-llm.md).
