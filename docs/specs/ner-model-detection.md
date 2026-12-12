# Model-based detection

- **Code:** NER
- **Status:** done
- **Last reviewed:** 2026-12-11

## Goal

Find the names of people and organizations, which no rule can recognize, with a small model that
runs on the machine (ADR 0005, ADR 0016).

## Rules

- Model: `Xenova/bert-base-multilingual-cased-ner-hrl` at a fixed revision, downloaded while the
  image is built into `/models` and checked against `models/ner.sha256`. It is never downloaded
  while the tool runs.
- Labels kept: `PER` becomes `PERSON` and `ORG` becomes `ORGANIZATION`. Places, dates and weak
  labels are ignored; addresses are not detected yet.
- Text is cut in chunks that keep every character, so no entity is lost at a border.
- **A rule beats a model**, even when the model span is longer. Between two model spans, the
  longest wins.
- Model entities are never `validated`.

## Scenarios

### NER-01 · Tokens become one entity

- **Given** the labels `B-PER`, `I-PER` and word pieces for one name
- **When** they are decoded
- **Then** one `PERSON` entity covers the whole name
- **Test:** `ner.test.ts` › "joins B and I tokens and word pieces into one entity"

### NER-02 · Two entities, and labels that are ignored

- **Given** two names and a place in one text
- **When** they are decoded
- **Then** two entities are returned and the place is ignored
- **Test:** `ner.test.ts` › "splits two entities and ignores places and weak labels"

### NER-03 · Chunks keep every character

- **Given** a long text
- **When** it is cut in chunks
- **Then** joining the chunks gives the same text
- **Test:** `ner.test.ts` › "chunks keep every character"

### NER-04 · A rule beats a model

- **Given** a model span longer than a NIF that overlaps it
- **When** overlaps are resolved
- **Then** the NIF is kept
- **Test:** `ner.test.ts` › "a rule beats a model even when the model span is longer"

### NER-05 · The real model

- **Given** the model in the image
- **When** a text with a name, an organization and a NIF is scanned
- **Then** the name is `PERSON`, the organization is `ORGANIZATION` and the NIF stays a rule's
- **Test:** `onnx-classifier.test.ts` › "NER the real model finds a name and an organization, and a NIF stays a rule's"

## Out of scope / pending

- Addresses, places and dates found by the model.
- Measuring recall on Spanish text: the model can miss a name.
