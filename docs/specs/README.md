# Specs

One spec per feature, written and approved **before** the code. Each scenario is written as
**Given / When / Then**, has a code (`DET-01`) and a `Test:` line naming the test that covers it
(or `Manual`, or `No test yet`, which is debt to close). When behaviour changes, the spec and its
test change in the same commit. Template: [_template.md](_template.md).

| Code  | Spec                                                                             | Phase | Status                  |
| ----- | -------------------------------------------------------------------------------- | ----- | ----------------------- |
| `DET` | [Rule-based detection](det-rule-based-detection.md) (recognizers and validation) | 1, 3  | v0.2.1 changes proposed |
| `PSE` | [Pseudonymization](pse-pseudonymization.md) (tokens, key, collisions)            | 1     | v0.2.1 changes proposed |
| `GEN` | [Generalization of quasi-identifiers](gen-generalization.md)                     | 1     | done                    |
| `PIP` | [Pipeline, outputs and manifest](pip-pipeline.md)                                | 1, 3  | done                    |
| `CLI` | [Command-line interface](cli-command-line.md)                                    | 1     | done                    |
| `EXT` | [Text extraction from PDF](ext-text-extraction.md)                               | 2     | done                    |
| `FIX` | [Synthetic fixtures and the no-real-documents guard](fix-synthetic-fixtures.md)  | 2, 3  | in progress             |
| `NER` | [Model-based detection](ner-model-detection.md)                                  | 3     | v0.2.1 changes proposed |
| `VER` | [Verification of the output](ver-verification.md)                                | 3     | done                    |
| `WEB` | [Local web interface](web-local-interface.md)                                    | 4     | done                    |
| `NET` | [Offline guarantee](net-offline-guarantee.md)                                    | 4     | done                    |
| `OCR` | [Scanned documents](ocr-scanned-documents.md) (OCR of pages without text)        | 5     | done                    |
| `CLS` | [Document classification](cls-document-classification.md) (fingerprints)         | 6     | done                    |
| `ANA` | Analysis of anonymized data                                                      | 7     | not written             |
| `LLM` | Local LLM over anonymized output                                                 | 8     | not written             |
