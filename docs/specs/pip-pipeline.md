# Pipeline, outputs and manifest

- **Code:** PIP
- **Status:** done
- **Last reviewed:** 2026-12-13

## Goal

Turn documents into anonymized Markdown, a JSON report and a manifest, with the same output for the
same input every time (ADR 0003, ADR 0010).

## Rules

### Steps

1. Extract the text, by the extension of the file (`EXT`). A `.txt` or `.md` file in UTF-8 is a
   document with one page; a byte order mark at the start is dropped. A `.pdf` has one page per
   page. Any other extension fails the document: `unsupported file type`.
2. Detect entities and resolve overlaps (`DET`).
3. Replace them (`PSE`, `GEN`).
4. Build the three outputs.

All documents go through steps 1 to 4 **before anything is written**, because a collision (`PSE`)
must fail the whole run.

### Failures

- A **document** that fails is reported and the others continue:
  - `renta.txt: not valid UTF-8`
  - `nomina-12345678Z.txt: the file name contains personal data; rename the file`. Outputs keep the
    input's name, so it is scanned twice. **As it is**, by the rules, which find a NIF or an email
    in it. **As words**, by the same detector as the text, rules **and** model: the extension is
    left out, `_`, `-` and `.` count as spaces, and every word starts with a capital, because names
    in file names are often in lower case (`nomina_lucia_fernandez.pdf` is shown as
    `Nomina Lucia Fernandez`). The model never sees the name as it is: it finds names in `a.md`.
    As words, **only a `PERSON` counts**: the model reads ordinary words of a file name as
    organizations (`Extracto Banco`, `Contrato Alquiler 2024`, `Carta`), and an employer or a bank
    in a file name (`nomina_mercadona.pdf`) says much less than a person's name. A word that only
    looks like a person's name still fails a document that did not need to; that only asks for a
    rename, while a name that gets through is in every output's name.
- The whole **run** fails, with nothing written, on a token collision or when two inputs would write
  the same file: `renta.txt and renta.md would both write renta.md`. Upper and lower case count as
  the same, as they do on Windows.
- No message contains a value found inside a document.

### Outputs

For `renta.txt`, in the output folder. Files from an earlier run are overwritten.

- **`renta.md`**: the text with its entities replaced. If the document has more than one page, each
  starts with `<!-- page 2 -->` and a blank line separates pages. Nothing else is added.
- **`renta.json`**: the report. Each entity has either `token` or `generalized`. `start` and `end`
  are positions in the **original** text.
- **`renta.manifest.json`**: what produced the output. `generatedAt` is the only field that changes
  between two runs on the same input.

JSON has sorted keys, two-space indentation and a final line break.

```json
{
  "classification": { "class": "other", "method": "none" },
  "entities": [
    {
      "end": 14,
      "page": 1,
      "source": "rule",
      "start": 5,
      "token": "<NIF_6daa784a6ada>",
      "type": "NIF",
      "validated": true
    },
    {
      "end": 25,
      "generalized": "Madrid",
      "page": 1,
      "source": "rule",
      "start": 20,
      "type": "POSTCODE",
      "validated": true
    }
  ],
  "pagesReadByOcr": [],
  "pagesWithoutText": [],
  "schemaVersion": 1,
  "unreadableWords": 0
}
```

```json
{
  "configuration": {},
  "fingerprintsVersion": 1,
  "generatedAt": "2026-12-10T09:00:00.000Z",
  "inputSha256": "…64 hex characters…",
  "keyFingerprint": "630dcd2966c4",
  "models": [],
  "ruleSetVersion": 6,
  "schemaVersion": 1,
  "textExtractor": "plain-text",
  "toolVersion": "0.3.1"
}
```

- `classification` in the report is the class of the document and what decided it (`CLS`).
- `pagesWithoutText` in the report lists the pages that came out with no text (`EXT`), or `[]`;
  `pagesReadByOcr` and `unreadableWords` say what OCR read (`OCR`).
- `inputSha256` is the hash of the file's bytes, before anything is dropped.
- `fingerprintsVersion` goes up whenever a change in the fingerprints of `CLS` can change a class.
- `ruleSetVersion` goes up whenever a change in the rules can change an output.
- `textExtractor` is what read the text: `plain-text`, or `pdfium 2.15.1`. A new version of PDFium can
  change an output.
- `toolVersion` is the version in `package.json`.

## Scenarios

### PIP-01 · Golden files

- **Given** a synthetic text with at least one entity of every phase 1 type, the test key and a
  fixed time
- **When** it is processed
- **Then** the three outputs match the files in `test/golden/`, byte for byte
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-01"

### PIP-02 · Same input, same output

- **Given** one document processed twice, at different times
- **When** the outputs are compared
- **Then** they are identical except for `generatedAt`
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-02"

### PIP-03 · No original value in the output

- **Given** the document of PIP-01
- **When** it is processed
- **Then** none of its entities' original values is in any of the three outputs
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-03"

### PIP-04 · Nothing to replace

- **Given** a text without personal data, and an empty file
- **When** they are processed
- **Then** the Markdown equals the text and the report has `"entities": []`
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-04"

### PIP-05 · One document fails

- **Given** `a.txt` in UTF-8 and `b.txt`, which is not
- **When** they are processed
- **Then** `a` has its three outputs, `b` has none, and `b.txt: not valid UTF-8` is reported
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-05"

### PIP-06 · Byte order mark

- **Given** a file that starts with a byte order mark, then `12345678Z`
- **When** it is processed
- **Then** the NIF goes from 0 to 9 and the Markdown has no byte order mark
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-06"

### PIP-07 · Two inputs, one output

- **Given** `renta.txt` and `renta.md`
- **When** they are processed
- **Then** the run fails with the message above and nothing is written
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-07"

### PIP-08 · Outputs that clash with a manifest

- **Given** `renta.txt` and `renta.manifest.txt`, which both write `renta.manifest.json`
- **When** they are processed
- **Then** the run fails and nothing is written
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-08"

### PIP-09 · Personal data in the file name

- **Given** a file called `nomina-12345678Z.txt`
- **When** it is processed
- **Then** that document fails with the message above and has no outputs
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-09"

### PIP-10 · The manifest identifies the input

- **Given** two files that differ in one byte
- **When** they are processed
- **Then** their `inputSha256` differ, and neither manifest contains the key
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-10"

### PIP-11 · A name in the file name

- **Given** a detector that finds a `PERSON` in `Lucia Fernandez`, and the files
  `Lucia Fernandez carta.txt` and `nomina_lucia_fernandez.pdf`
- **When** they are processed
- **Then** both fail with the message above and have no outputs, and the detector was shown
  `Lucia Fernandez Carta` and `Nomina Lucia Fernandez`; with the real model, `nomina.txt` next to
  them is anonymized as usual
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-11"; with the real
  model, `test/cli/command-line.test.ts` › "PIP-11"

### PIP-12 · A file type nobody reads

- **Given** `a.docx` and `b.txt`
- **When** they are processed
- **Then** `a.docx` fails with `unsupported file type` and has no outputs, and `b.txt` is done
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-12"

### PIP-13 · An organization in the file name

- **Given** a detector that finds an `ORGANIZATION` in `Nomina Mercadona`, and the file
  `nomina_mercadona.txt`; and, with the real model, `extracto_banco.txt`,
  `contrato_alquiler_2024.txt` and `carta.txt`
- **When** they are processed
- **Then** all of them are anonymized as usual, and their outputs keep their names
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-13"; with the real
  model, `test/cli/command-line.test.ts` › "PIP-13"

### PIP-14 · Document words in the file name are not a person

- **Given** a detector that finds a `PERSON` in `Payslip Dense` and in `Nomina Lucia Fernandez`,
  and the files `payslip-dense.pdf` and `nomina_lucia_fernandez.pdf`
- **When** they are processed
- **Then** the first is anonymized as usual, because every word of the name is a word that
  describes a document (`payslip`, `dense`, `scanned`, `nomina`…); the second still fails, because
  `Lucia Fernandez` is not
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "PIP-14"; with the real model, the names `payslip-dense` and `payslip-scanned` in `test/cli/command-line.test.ts` › "PIP-13"

## Out of scope / pending

- Document class and its fields in the report (phase 6), and page marks in the Markdown (phase 2).
- `inputSha256` lets someone who already has the original confirm that it is the same file.
