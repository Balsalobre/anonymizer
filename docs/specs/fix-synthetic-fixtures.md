# Synthetic fixtures and the no-real-documents guard

- **Code:** FIX
- **Status:** proposed (phase 3 changes: free text, names, addresses, organizations; phase 6
  changes: one document of each class, FIX-11; v0.2.1: a payslip as payroll software prints it,
  FIX-12)
- **Last reviewed:** 2026-12-15

## Goal

Have realistic documents to test with, and make it hard for a real one to enter a public repository
(ADR 0008).

## Rules

### The documents

`make fixtures` writes these to `test/fixtures/pdf/`, always byte for byte the same:

| File                     | What it is                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `payslip.pdf`            | One page: labels to the left of their values, a table of amounts                                                       |
| `tax-return.pdf`         | Two pages, like a Modelo 100: labels above, numbered boxes, one box per character, margin text                         |
| `notice.pdf`             | One page: a letter in running text, with names, addresses and organizations inside sentences                           |
| `payslip-scanned.pdf`    | The payslip as a light scan: a black-and-white image at 300 dpi, skewed 0.8°, with 0.5 % speckles (`OCR`)              |
| `tax-return-scanned.pdf` | The tax return as a scan: page 1 light, page 2 with 4 % speckles (`OCR`)                                               |
| `contract.pdf`           | One page: an employment contract between the employer of the payslip and the person, in clauses (`CLS`)                |
| `deed.pdf`               | Two pages: a notarial deed of sale of a flat, with the person as buyer and a second invented seller (`CLS`)            |
| `bank-statement.pdf`     | One page: a month of the person's account, with the payslip and a bill among the movements (`CLS`)                     |
| `utility-bill.pdf`       | One page: an electricity bill for the person's home, with its CUPS, period and consumption (`CLS`)                     |
| `payslip-dense.pdf`      | One page: the same month's payslip as payroll software prints it, several labels and values in each row (`DET`, `NER`) |

- All of them belong to the same invented person, so their tokens must match.
- They imitate the structure of the real forms, not their logos or exact design, and every page
  says `DOCUMENTO SINTÉTICO`.
- The small cases of `EXT` (protected, blank…) are drawn by each test and not committed.

### The values

A made-up NIF with the right letter **may belong to somebody**. Values are valid, so the rules
accept them, but from ranges that, as far as we know, nobody has been given:

| Type                   | Values                                                                           |
| ---------------------- | -------------------------------------------------------------------------------- |
| `NIF`, `NIE`           | From `99.990.000` up, and `Z9990000` up                                          |
| `CIF`                  | `B9999xxxx`                                                                      |
| `IBAN`                 | Bank and branch `9999 9999`                                                      |
| `NAF`                  | Province `99`                                                                    |
| `CONTRIBUTION_ACCOUNT` | Province `99`                                                                    |
| `CUPS`                 | Distributor `9999`                                                               |
| `PHONE`                | `600 000 0xx`                                                                    |
| `EMAIL`                | `example.com`                                                                    |
| Name                   | With the word `Ficticio` or `Ficticia`                                           |
| Address                | Street `Calle Ficticia` or `Avenida Ficticia`, postcode `28013` or `28001`       |
| Organization           | With the word `Ficticia` or `Ficticio`, as in `Gestoría Ficticia Asesores, S.L.` |

Account numbers without IBAN use the same bank and branch. A postcode, a town and a date of birth
identify nobody on their own, so those are ordinary ones. Mobile numbers have no range reserved for
fiction: theirs is only very unlikely.

The last digits come from a fixed seed. Check digits are computed by the generator itself, **not
with the code it tests**: one bug shared by both would go unnoticed.

### Names, addresses and organizations

Detectors that read free text (`NER`) are measured against what the generator **says it drew**, so
every person, address and organization on a page is recorded with its type, its text and its page,
like any other value (`PERSON`, `ADDRESS`, `ORGANIZATION`). Rules cannot find them, so FIX-02 keeps
checking only the types rules can recognize.

`notice.pdf` is where they appear **inside sentences**, which is the hard case:

- the invented person's full name in running text, and again written surname first in capitals
  (`FICTICIA EJEMPLAR, PERSONA`), as forms print it;
- two other people, with their `Don` and `Doña` (`Don Ficticio Pruebas Ejemplar` is the name the
  phase 0 spike missed);
- an address with its street, number, floor and postcode in one line, so that a postcode rule and an
  address overlap;
- two organizations, one of them the employer of `payslip.pdf`;
- capitalized words that are none of those (a month, a town used as a place, `Estimada`), so a
  detector that tags too much is seen.

In `payslip.pdf` and `tax-return.pdf` the name, the employer and an address are recorded too.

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
- **Then** all of them are identical, byte for byte
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-01"

### FIX-02 · The whole set of types

- **Given** the PDFs
- **When** they are scanned
- **Then** between them there is at least one validated entity of every type rules can recognize, and
  exactly the ones the generator says it drew
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-02"; it scans each value after its label, and
  then reads the PDFs themselves

### FIX-03 · Nobody's values

- **Given** the PDFs
- **When** they are scanned
- **Then** every value, except postcodes and dates of birth, is in the ranges above, including names,
  addresses and organizations
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-03"

### FIX-08 · Names in running text

- **Given** `notice.pdf`
- **When** it is read
- **Then** every person, address and organization the generator says it drew is in the text, written
  exactly like that, inside a sentence, and the postcode of the address is also found by the rules
- **Test:** No test yet: `notice.pdf` is not generated yet

### FIX-09 · Everything drawn is recorded

- **Given** the three PDFs
- **When** the generator says what it drew
- **Then** it lists the persons, addresses and organizations with their page, and the words that look
  like names but are not any (a month, a town as a place, `Estimada`) are in the document and not in
  the list
- **Test:** No test yet: the generator does not record names, addresses and organizations yet

### FIX-10 · Scanned copies

- **Given** the generator
- **When** it writes `payslip-scanned.pdf` and `tax-return-scanned.pdf`
- **Then** their pages are black-and-white images with no text of their own, drawn from the
  documents they copy with PDFium directly (not with the code under test), and they record the same
  values as those documents
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-10"

### FIX-11 · One document of each class

- **Given** the generator
- **When** it writes `contract.pdf`, `deed.pdf`, `bank-statement.pdf` and `utility-bill.pdf`
- **Then** each has the title and the wording its kind of document uses, and none copies a real
  template, logo or company name; the bank statement also names a payslip and a bill in its
  movements, and the contract names the payslip, so that one word of another class is seen in them;
  every value on them is recorded like those of the other documents and is in the ranges above
  (FIX-02, FIX-03)
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-11"

### FIX-12 · A payslip as payroll software prints it

- **Given** the generator
- **When** it writes `payslip-dense.pdf`
- **Then** its page has, for the same person and employer as `payslip.pdf`: rows with several labels
  and values (`Empresa … Trabajador/a …`, `NIF/CIF … NIF …`); the NAF written 2/10 on the line
  below `Nº afiliación a la Seg. Social`; `Código cuenta cotización` and the employer's contribution
  account; `Población` and the postcode and town joined by a hyphen; `Puesto trabajo` and a job
  title in capitals; `Centro de trabajo`; and the table headings `Aportación del trabajador` and,
  below, `Aportación de la empresa`. Every value on it is recorded and in the ranges above (FIX-02,
  FIX-03); the job title, the category and the headings are listed by the generator as words that
  look like names and are none, and no rule takes any of them for a name
- **Test:** `tools/fixtures/fixtures.test.ts` › "FIX-12"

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

- Scanned copies of the documents of phase 6: OCR is covered by the payslip and the tax return.
- Names inside the movements of the bank statement are only a sender's name in a transfer; more
  varied descriptions wait until phase 7 analyses them.
- The guard cannot recognize a real document pasted as text.
