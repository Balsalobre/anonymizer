# Synthetic fixtures and the no-real-documents guard

- **Code:** FIX
- **Status:** approved
- **Last reviewed:** 2026-12-10

## Goal

Have realistic documents to test with, and make it hard for a real one to enter a public repository
(ADR 0008).

## Rules

### The documents

`make fixtures` writes these to `test/fixtures/pdf/`, always byte for byte the same:

| File             | What it is                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| `payslip.pdf`    | One page: labels to the left of their values, a table of amounts                               |
| `tax-return.pdf` | Two pages, like a Modelo 100: labels above, numbered boxes, one box per character, margin text |

- Both belong to the same invented person, so their tokens must match.
- They imitate the structure of the real forms, not their logos or exact design, and every page
  says `DOCUMENTO SINTÉTICO`.
- The small cases of `EXT` (protected, blank…) are drawn by each test and not committed.

### The values

A made-up NIF with the right letter **may belong to somebody**. Values are valid, so the rules
accept them, but from ranges that, as far as we know, nobody has been given:

| Type         | Values                                  |
| ------------ | --------------------------------------- |
| `NIF`, `NIE` | From `99.990.000` up, and `Z9990000` up |
| `CIF`        | `B9999xxxx`                             |
| `IBAN`       | Bank and branch `9999 9999`             |
| `NAF`        | Province `99`                           |
| `CUPS`       | Distributor `9999`                      |
| `PHONE`      | `600 000 0xx`                           |
| `EMAIL`      | `example.com`                           |
| Name         | With the word `Ficticio` or `Ficticia`  |

Account numbers without IBAN use the same bank and branch. A postcode and a date of birth identify
nobody on their own, so those are ordinary ones. Mobile numbers have no range reserved for
fiction: theirs is only very unlikely.

The last digits come from a fixed seed. Check digits are computed by the generator itself, **not
with the code it tests**: one bug shared by both would go unnoticed.

### The guard

`make check` fails, and says which file it is, if:

- there is a PDF, an image, an Office or OpenDocument file, or an email (`.eml`, `.msg`) outside
  `test/fixtures/pdf/`. Images may also be in `docs/`. The extension **or the first bytes** of the
  file give it away, so `renta.txt` with a PDF inside does not pass;
- a PDF in `test/fixtures/pdf/` is not byte for byte what the generator writes. A real one cannot be
  hidden there either.

`data/`, `out/`, `keys/` and `node_modules/` are not looked at, because they never enter git. CI
also fails if git has any file in the first three, or any `*.key`.

## Scenarios

### FIX-01 · Always the same

- **Given** the generator
- **When** it runs twice, and against the committed files
- **Then** all three are identical, byte for byte
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-01"

### FIX-02 · The whole set of types

- **Given** the two PDFs
- **When** they are scanned
- **Then** between them there is at least one validated entity of every phase 1 type, and exactly the
  ones the generator says it drew
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-02"; it scans each value after its label, and
  reading the PDFs themselves waits for `EXT`

### FIX-03 · Nobody's values

- **Given** the two PDFs
- **When** they are scanned
- **Then** every value, except postcodes and dates of birth, is in the ranges above
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-03"

### FIX-04 · A file that should not be there

- **Given** a folder with `docs/renta.pdf`, `src/foto.jpg`, `test/x.docx` and `notes.txt` with the
  bytes of a PDF
- **When** the guard runs
- **Then** it fails and names the four
- **Test:** `tools/guard/guard.test.ts` › "FIX-04"

### FIX-05 · Files that may be there

- **Given** a folder with `docs/diagram.png`, `data/renta.pdf` and the fixtures
- **When** the guard runs
- **Then** it passes
- **Test:** `tools/guard/guard.test.ts` › "FIX-05"

### FIX-06 · A fixture that was not generated

- **Given** a fixtures folder with one PDF more, or with one changed byte
- **When** the guard runs
- **Then** it fails and names it
- **Test:** `tools/guard/guard.test.ts` › "FIX-06"

### FIX-07 · This repository

- **Given** this repository
- **When** the guard runs
- **Then** it passes
- **Test:** `tools/guard/guard.test.ts` › "FIX-07"

## Out of scope / pending

- Scanned pages with noise (phase 5) and names in context for NER (phase 3).
- The guard cannot recognize a real document pasted as text.
