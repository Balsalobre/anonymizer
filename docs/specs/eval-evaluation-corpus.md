# Evaluation corpus

- **Code:** EVAL
- **Status:** done
- **Last reviewed:** 2026-12-20

## Goal

Measure how much personal data detection finds and how much it leaves written, against documents
where a person marked what is personal. Without it, each change is judged by the leaks somebody
happened to see.

## Rules

- `make eval` runs the same detector as `make run` (rules and model) over a folder and prints, per
  entity type: `gold`, `found`, `partial`, `wrongtype`, `missed`, `recall`, `hidden`, `precision`
  and `unexpected`.
- Each piece of gold ends in one outcome: `found` (something of its type covers all of it),
  `partial` (part of it stays written), `wrong-type` (all of it is covered, by another type) or
  `missed`. `hidden` counts `found` plus `wrong-type`: what matters for privacy.
- `precision` is the share of predictions that overlap anything a person marked, whatever its
  label; a prediction that overlaps nothing is `unexpected`.
- Two formats. **Marked text** (`.txt` with `[[TYPE|value]]`, types as in `ENTITY_TYPES`, plus
  `[[SKIP|value]]` for what is not looked for) and **BRAT** (`.txt` and `.ann`, with
  `--format brat --labels meddocan` mapping the MEDDOCAN labels to ours). A BRAT span whose text
  differs from the annotation is an error.
- The synthetic corpus is in `test/corpus/`, written by `make corpus` from the invented person of
  `FIX` (ADR 0008). It keeps the leaks seen in real runs: names in running text, addresses with no
  label, organizations in bank movements.
- A corpus outside the repository goes in `data/`, which git ignores. Nothing of it is printed
  unless `--details` is given, and `--json` writes counts only.

## Scenarios

### EVAL-01 · Marked text

- **Given** `Titular [[PERSON|Ana Ficticia]]`
- **When** it is read
- **Then** the text is `Titular Ana Ficticia` and the gold covers `Ana Ficticia`
- **Test:** `eval.test.ts` › "marked text: the marks come out…"

### EVAL-02 · BRAT labels

- **Given** a `.ann` with a mapped label and one that is not mapped
- **When** it is read
- **Then** the first has our type and the second is kept with no type, so it is not a false alarm
- **Test:** `eval.test.ts` › "BRAT: labels are mapped…"

### EVAL-03 · Outcomes

- **Given** a prediction that covers part of a name, one of another type over a NIF, and none
  over an address
- **When** scored
- **Then** they are `partial`, `wrong-type` and `missed`
- **Test:** `eval.test.ts` › "partial, wrong type and missed are told apart"

### EVAL-05 · Gaps and mixed types

- **Given** an address covered by `ADDRESS` up to the comma, then `POSTCODE` and `ADDRESS`, and a
  name covered word by word
- **When** scored
- **Then** the address is `wrong-type` (hidden, partly typed otherwise) and the name is `found`:
  spaces and punctuation left between two covers are not a leak
- **Test:** `eval.test.ts` › "spaces and punctuation between two covers are not a leak; two types hide it"

### EVAL-04 · The synthetic corpus does not drift

- **Given** `test/corpus/`
- **When** the generator runs
- **Then** it writes the same bytes, and the rules alone find every structured value in it with no
  unexpected prediction
- **Test:** `eval.test.ts` › "EVAL synthetic corpus"

## Out of scope / pending

- Other BRAT label sets, and dates other than birth dates (not looked for).
- A minimum score that fails a build: first the numbers have to be read and trusted.
