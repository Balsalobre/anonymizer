# Verification of the output

- **Code:** VER
- **Status:** done
- **Last reviewed:** 2026-12-20

## Goal

Make sure no original value is left in what is written (ADR 0005): the last step re-scans the
outputs and fails the document if anything survived.

## Rules

- A value counts as a survivor only as a **whole word**: a short name inside another word is not.
- Values shorter than 3 characters are not searched.
- When a document fails, **nothing is written** for it, and the message gives only the count
  (`verification failed: N original value(s) survived in the output; nothing was written`),
  never the values.

## Scenarios

### VER-01 · A surviving value is found

- **Given** the outputs and the entities found in the input
- **When** the outputs are checked
- **Then** the number of original values still present as whole words is returned
- **Test:** `src/anonymization/application/verify.test.ts` › "VER-01"

### VER-02 · A failed check writes nothing

- **Given** an output that still holds an original value
- **When** the document is preview-processed or run
- **Then** the result is an error with the count, and no file is written
- **Test:** `src/anonymization/application/preview.test.ts` › "VER-02";
  `src/anonymization/application/anonymize-documents.test.ts` › "VER-02"

### VER-03 · What a token says is not a survivor

- **Given** an `ADDRESS` `Madrid` found in the input, and the outputs `C.P. <POSTCODE=Madrid>` and
  `"generalized": "Madrid"` (JSON)
- **When** the output is checked
- **Then** there are no survivors: a token is written by the tool, and a generalization shows the
  province on purpose (spec GEN); `Madrid` written outside a token is still one
- **Test:** `src/anonymization/application/verify.test.ts` › "VER-03"

## Out of scope / pending

- Values that were changed by generalization (a date turned into a year) are not searched.
