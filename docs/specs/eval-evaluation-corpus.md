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
- **Then** both are `found`: spaces and punctuation left between two covers are not a leak, and
  a postcode is part of the address (EVAL-06)
- **Test:** `eval.test.ts` › "spaces and punctuation between two covers are not a leak; a postcode is part of an address"

### EVAL-06 · A postcode inside an address

- **Given** an address covered by `ADDRESS` and `POSTCODE`
- **When** scored
- **Then** it is `found`, not `wrong-type`: the postcode has its own type so that it can be
  generalized to its province (VER-03), and it is part of the address for whoever marked it
- **Test:** same as EVAL-05

### EVAL-07 · Kinship words are not counted

- **Given** a BRAT label `FAMILIARES_SUJETO_ASISTENCIA` (`madre`, `padres`)
- **When** it is read
- **Then** it has no type, like an unmapped label: a kinship word alone identifies nobody; what is predicted
  over it is not a false alarm
- **Test:** `eval.test.ts` › "EVAL-07"

### EVAL-08 · A floor for the synthetic corpus

- **Given** a score and a floor `{ recall, hidden, precision }`
- **When** it is checked (`make eval-floor`, part of `make check`)
- **Then** every type, and the total, under the floor is listed with its rates (never values) and
  the run fails; at the floor it passes
- **Test:** `eval.test.ts` › "EVAL-08"

### EVAL-09 · Overlapping BRAT spans are one

- **Given** two BRAT spans of the same type, one inside or across the other
- **When** the corpus is read
- **Then** they are one piece of gold covering both; spans of other types stay apart
- **Test:** `eval.test.ts` › "EVAL-09"

### EVAL-10 · One row per document

- **Given** `--json <file>`
- **When** the eval ends
- **Then** the file holds the counts per type, the total and one row per document (name, gold,
  found, partial, wrong-type, missed, unexpected); no value of any document, so a dated file per
  release can be kept to see the trend
- **Test:** none: `tools/eval/main.ts` is a script; `make eval ARGS="--json out.json"` shows it

### EVAL-04 · The synthetic corpus does not drift

- **Given** `test/corpus/`
- **When** the generator runs
- **Then** it writes the same bytes, and the rules alone find every structured value in it with no
  unexpected prediction
- **Test:** `eval.test.ts` › "EVAL synthetic corpus"

## Out of scope / pending

- Other BRAT label sets, and dates other than birth dates (not looked for).
- A floor for MEDDOCAN: it is not in the repository, so only the synthetic corpus has one.
