# Specs

One spec per feature, written and approved **before** the code. Each scenario is written as
**Given / When / Then**, has a code (`DET-01`) and a `Test:` line naming the test that covers it
(or `Manual`, or `No test yet`, which is debt to close). When behaviour changes, the spec and its
test change in the same commit. Template: [_template.md](_template.md).

| Code  | Spec                                                                             | Phase | Status      |
| ----- | -------------------------------------------------------------------------------- | ----- | ----------- |
| `DET` | [Rule-based detection](det-rule-based-detection.md) (recognizers and validation) | 1     | done        |
| `PSE` | [Pseudonymization](pse-pseudonymization.md) (tokens, key, collisions)            | 1     | done        |
| `GEN` | [Generalization of quasi-identifiers](gen-generalization.md)                     | 1     | done        |
| `PIP` | [Pipeline, outputs and manifest](pip-pipeline.md)                                | 1     | done        |
| `CLI` | [Command-line interface](cli-command-line.md)                                    | 1     | done        |
| `EXT` | Text extraction from PDF                                                         | 2     | not written |
| `FIX` | Synthetic fixtures and the no-real-documents guard                               | 2     | not written |
| `NER` | Model-based detection                                                            | 3     | not written |
| `VER` | Verification of the output                                                       | 3     | not written |
| `WEB` | Local web interface                                                              | 4     | not written |
| `NET` | Offline guarantee                                                                | 4     | not written |
| `OCR` | Scanned documents                                                                | 5     | not written |
| `CLS` | Document classification                                                          | 6     | not written |
| `ANA` | Analysis of anonymized data                                                      | 7     | not written |
| `LLM` | Local LLM over anonymized output                                                 | 8     | not written |
