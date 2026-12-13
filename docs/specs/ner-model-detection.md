# Model-based detection

- **Code:** NER
- **Status:** done
- **Last reviewed:** 2026-12-13

## Goal

Find the names of people and organizations, which no rule can recognize, with a small model that
runs on the machine (ADR 0005, ADR 0016).

## Rules

- Model: `Xenova/bert-base-multilingual-cased-ner-hrl` at a fixed revision, downloaded while the
  image is built into `/models` and checked against `models/ner.sha256`. It is never downloaded
  while the tool runs.
- Labels kept: `PER` becomes `PERSON` and `ORG` becomes `ORGANIZATION`. Places, dates and weak
  labels are ignored; addresses come only from the rules, after a label (spec `DET`).
- Text is cut in chunks that keep every character, so no entity is lost at a border.
- **The model reads every token.** It reads at most 512 tokens at a time, and a chunk of text
  can be longer than that (a table of amounts turns 1000 characters into about 550 tokens). A
  longer chunk is read in windows of at most 510 tokens that overlap by 64; each token keeps the
  label of the window where it is furthest from an edge. Nothing is ever cut off without being read.
- **Capitals are shown to the model as names.** The model learnt names written like `García`, and
  misses most of `GARCIA`. Before the model reads a chunk, each word written in capitals that has
  at least two letters is shown with its first letter in capitals and the rest in lower case
  (`GARCIA PEREZ` becomes `Garcia Perez`). A letter whose lower case has another length is left as
  it is, so offsets never move. The entities keep the original text.
- **A rule beats a model**, even when the model span is longer. Between two model spans, the
  longest wins. What sticks out of the winner is kept as a **remnant** (spec `DET`, DET-63).
- Model entities are never `validated`.

## Scenarios

### NER-01 · Tokens become one entity

- **Given** the labels `B-PER`, `I-PER` and word pieces for one name
- **When** they are decoded
- **Then** one `PERSON` entity covers the whole name
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-01"

### NER-02 · Two entities, and labels that are ignored

- **Given** two names and a place in one text
- **When** they are decoded
- **Then** two entities are returned and the place is ignored
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-02"

### NER-03 · Chunks keep every character

- **Given** a long text
- **When** it is cut in chunks
- **Then** joining the chunks gives the same text
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-03"

### NER-04 · A rule beats a model

- **Given** a model span longer than a NIF that overlaps it
- **When** overlaps are resolved
- **Then** the NIF is kept, and each part of the model span outside it is a remnant
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-04"

### NER-05 · The real model

- **Given** the model in the image
- **When** a text with a name, an organization and a NIF is scanned
- **Then** the name is `PERSON`, the organization is `ORGANIZATION` and the NIF stays a rule's
- **Test:** `src/detection/infrastructure/ner/onnx-classifier.test.ts` › "NER-05"

### NER-06 · A chunk longer than the model's window

- **Given** one chunk of about 1000 characters that is a table of amounts, about 540 tokens, and
  ends with `Firmado por Rosalía Echeverría Llamas.`
- **When** it is scanned with the real model
- **Then** `Rosalía Echeverría Llamas` is a `PERSON`; and a text of 600 tokens is read in the
  windows 0–510 and 446–600, and each token takes its label from exactly one of them
- **Test:** `src/detection/infrastructure/ner/onnx-classifier.test.ts` › "NER-06"; `src/detection/domain/ner/ner.test.ts` › "NER-06"

### NER-07 · Words in capitals

- **Given** `TRABAJADOR: GARCIA PEREZ, ANTONIO JOSE`, and the word `İSTANBUL`
- **When** the text is prepared for the model
- **Then** it reads `Trabajador: Garcia Perez, Antonio Jose`, with the same length, and `İ`, whose
  lower case is two characters long, stays as it is
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-07"; `src/detection/application/detectors.test.ts` › "NER-07"

### NER-08 · A model's entity is replaced like any other

- **Given** `Hola Ficticio`, and a model that finds a `PERSON` in `Ficticio`
- **When** it is processed with the model `fake@1`
- **Then** the document is done, the Markdown reads `Hola <PERSON_…>` with a 12-hex token, and the
  manifest lists `fake@1` in `models`
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "NER-08"

## Out of scope / pending

- Addresses, places and dates found by the model.
- Names written all in lower case (`lucia fernandez`): the model misses most of them.
- Measuring recall on Spanish text: the model can miss a name.
