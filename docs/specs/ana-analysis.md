# Analysis of anonymized data

- **Code:** ANA
- **Status:** done
- **Last reviewed:** 2026-12-19

## Goal

Answer questions across documents using only the anonymized output of `run`: what a payslip
withheld, what a tax return says, whether they agree, and how one year compares with the last. The
originals and the key are never read (ADR 0021).

## Rules

### What is read

- A folder written by `anonymizer run`: every `name.json` report with its `name.md`. The files
  `*.manifest.json` and `analysis.json` are not reports.
- Only two classes have a reader: `payslip` and `tax_return`. Any other class is `ignored`.
- **Whose a document is:** the token of the first `NIF` entity of its report (`<NIF_e5c79e87c452>`).
  The same person has the same token in every document of one key.
- **The payer:** the token of the first `ORGANIZATION` entity.

### Amounts and rates

- Money is read as integer cents: `2.100,00` → `210000`, `1.883,57 €` → `188357`, `-312,45` →
  `-31245`. An amount has a comma and two decimals; `0003`, `28` or `2025` are not amounts.
- A rate is read in hundredths of a per cent: `15,00 %` → `1500`.
- A line's label is the text before its first number (case, accents and punctuation do not matter): `Retención IRPF 15,00 %` has the label `retencion irpf`, and a code before it (`100-SALARIO BASE`) is ignored. A field is the first line whose whole label is one of those in the tables below. The
  amounts of that line, left to right, are the values.
- A field in cents ends in `Cents` (`grossCents`); a rate or a change, in hundredths of a per cent, is named `withholdingRate`, `effectiveRate` or `grossChange`.

### The payslip

| Field            | Label                         | Value                            |
| ---------------- | ----------------------------- | -------------------------------- |
| `period`         | `Periodo`                     | the first two dates `dd/mm/yyyy` |
| `gross`          | `Total devengado`, or `Total` | first amount                     |
| `deductions`     | `Total` (second amount)       | second amount                    |
| `withholding`    | `Retención IRPF`, `IRPF`      | last amount; the `%` is `rate`   |
| `socialSecurity` | `Contingencias comunes`       | last amount (optional)           |
| `net`            | `Líquido a percibir`          | last amount                      |

A payslip needs `subject`, `period`, `gross`, `withholding` and `net`. `deductions`, `rate` and
`socialSecurity` are kept when found. Its year is the year the period ends in.

### The tax return

| Field            | Label                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| `year`           | the four digits of the line `Declaración de la renta`                                                |
| `gross`          | `Retribuciones dinerarias`                                                                           |
| `socialSecurity` | `Cotizaciones a la Seguridad Social` (optional)                                                      |
| `netIncome`      | `Rendimiento neto` (optional)                                                                        |
| `withholdings`   | `Retenciones por rendimientos del trabajo`                                                           |
| `result`         | `Resultado a devolver` (a refund) or `Resultado a ingresar` (a payment): the amount without its sign |

A tax return needs `subject`, `year`, `gross`, `withholdings` and `result`.

### What is worked out

For each taxpayer and year:

- **From payslips:** how many, the months they cover, and the sums of `gross`, `withholding` and
  `net`. `withholdingRate` = withholding ÷ gross, in hundredths of a per cent, rounded.
- **From the tax return:** `taxPaid` = `withholdings` − refund, or `withholdings` + payment;
  `effectiveRate` = `taxPaid` ÷ `gross`.
- **Both together (`comparison`):** return minus payslips, for `gross` and for withholdings. A
  difference of zero with twelve months covered means the payslips explain the return.
- **Income of the year:** the tax return's `gross` if there is one (`source: "tax_return"`),
  else the payslips' (`source: "payslips"`).
- **A rate needs a gross above zero:** with a `gross` of `0` (or less) the `withholdingRate`, the
  `effectiveRate` or the `grossChange` that would divide by it is left out, never `0` or an error.
- **Year over year:** each year after the first of a taxpayer carries `grossChange`, in hundredths
  of a per cent against the previous year with data, only when both have the same `source`.

### How a document ends up

`status` of each document in `analysis.json`:

| Status       | Meaning                                                                              |
| ------------ | ------------------------------------------------------------------------------------ |
| `used`       | its figures are in the analysis                                                      |
| `duplicate`  | the same figures as a document already used (`of` names it): counted once            |
| `conflict`   | the same taxpayer and period (or year) as a used document, with other figures (`of`) |
| `incomplete` | a field is missing (`missing` lists them, in table order); nothing of it is used     |
| `ignored`    | a class with no reader                                                               |
| `unreadable` | the report or its text could not be read                                             |

Documents are taken in file name order, so the first of two equal ones is the one used.

### The files

- `analysis.json`: `{ analysisVersion: 1, documents, taxpayers }`, sorted keys, final line break.
  Only tokens, class names, numbers, dates and the file names appear; no text of a document.
- `analysis.md`: the same, for people: a table per taxpayer and year, amounts as `2345.67` and
  rates as `15.00 %`.
- Both are written to a folder outside the input, created with the first file.

### The command

`anonymizer analyze <input> <output>`:

- Prints `ok <name>: <class>, <status>` for each document, then `analysis: <n> used, <n> not used`
  and `Wrote <output>/analysis.json and analysis.md`.
- Exit code `0`; `1` if any document is `incomplete`, `conflict` or `unreadable`; `2` for a
  usage error or an input that cannot be analysed.

## Scenarios

### ANA-01 · Amounts and rates

- **Given** `2.100,00`, `1.883,57 €`, `-312,45`, `0,50`, `15,00 %`, and `0003`, `28`, `2025`
- **When** they are read
- **Then** the first four are `210000`, `188357`, `-31245`, `50`; `15,00 %` is a rate of `1500`
  and not an amount; the last three are not amounts
- **Test:** `amounts.test.ts` › "ANA-01 amounts and rates"

### ANA-02 · A payslip

- **Given** the anonymized text and report of the synthetic payslip
- **When** it is read
- **Then** the period is 2026-11-01 to 2026-11-30, `gross` 234567, `deductions` 46210,
  `withholding` 35185 at a rate of 1500, `socialSecurity` 11025, `net` 188357, and the subject
  and the payer are the tokens of the report
- **Test:** `payslip.test.ts` › "ANA-02 a payslip"

### ANA-03 · A payslip with a missing field

- **Given** a payslip with no `Líquido a percibir` and no `Periodo`
- **When** it is analysed
- **Then** it is `incomplete`, `missing` is `["period", "net"]`, and no figure of it is used
- **Test:** `payslip.test.ts` › "ANA-03 a payslip with a missing field"

### ANA-04 · A tax return

- **Given** the anonymized text and report of the synthetic tax return
- **When** it is read
- **Then** the year is 2025, `gross` 2814804, `socialSecurity` 132300, `netIncome` 2682504,
  `withholdings` 422220, and the result is a refund of 31245
- **Test:** `tax-return.test.ts` › "ANA-04 a tax return"

### ANA-05 · A tax return with a payment

- **Given** a tax return whose line is `Resultado a ingresar   0695   1.200,00`
- **When** it is read
- **Then** the result is a payment of 120000
- **Test:** `tax-return.test.ts` › "ANA-05 a tax return with a payment"

### ANA-06 · A tax return with a missing field

- **Given** a tax return with no `Resultado a …` line and no year
- **When** it is analysed
- **Then** it is `incomplete` and `missing` is `["year", "result"]`
- **Test:** `tax-return.test.ts` › "ANA-06 a tax return with a missing field"

### ANA-07 · The payslips of a year

- **Given** twelve payslips of 2025 of one taxpayer, each with gross 234567, withholding 35185
  and net 188357
- **When** they are analysed
- **Then** that year has 12 payslips covering months 1 to 12, gross 2814804, withholding 422220,
  net 2260284 and a `withholdingRate` of 1500
- **Test:** `analyze.test.ts` › "ANA-07 the payslips of a year"

### ANA-08 · A tax return against the payslips

- **Given** the twelve payslips of ANA-07 and the tax return of ANA-04 of the same taxpayer
- **When** they are analysed
- **Then** the year has `taxPaid` 390975 (4.222,20 − 312,45 = 3.909,75), an `effectiveRate` of
  1389, and a `comparison` with both differences at 0; the income `source` is `tax_return`
- **Test:** `analyze.test.ts` › "ANA-08 a tax return against the payslips"

### ANA-09 · One year against the last

- **Given** a taxpayer with a tax return of 2024 (gross 2500000) and one of 2025 (gross 2814804)
- **When** they are analysed
- **Then** 2025 has `grossChange` 1259 (+12,59 %) and 2024 has none; had one year only payslips
  and the other a tax return, there would be none
- **Test:** `analyze.test.ts` › "ANA-09 one year against the last"

### ANA-10 · The same document twice

- **Given** a payslip and its scanned copy, which give the same figures, and so the same period
- **When** they are analysed
- **Then** the first is `used`, the second is `duplicate` with `of` naming the first, and the
  figures are counted once
- **Test:** `analyze.test.ts` › "ANA-10 the same document twice"

### ANA-11 · Two documents that disagree

- **Given** two payslips of one taxpayer and period with different `net`
- **When** they are analysed
- **Then** the first is `used` and the second is `conflict` with `of` naming the first; the same
  holds for two tax returns of one year
- **Test:** `analyze.test.ts` › "ANA-11 two documents that disagree"

### ANA-12 · Two taxpayers

- **Given** payslips with two different NIF tokens
- **When** they are analysed
- **Then** there are two taxpayers, each with their own years, ordered by token
- **Test:** `analyze.test.ts` › "ANA-12 two taxpayers"

### ANA-13 · Other documents, and a document with no owner

- **Given** a `contract`, a `payslip` whose report has no `NIF` entity, and a document whose
  report could not be read
- **When** they are analysed
- **Then** the contract is `ignored`, the payslip is `incomplete` with `missing` `["subject"]`, and
  the other is `unreadable`
- **Test:** `analyze.test.ts` › "ANA-13 other documents, and a document with no owner"

### ANA-14 · What the analysis contains

- **Given** the analysis of the synthetic documents
- **When** `analysis.json` is written
- **Then** its keys are sorted, it ends with a line break, and every string in it is a token, a
  class, a status, a field name, a date or a file name: no line of any document
- **Test:** `analyze-folder.test.ts` › "ANA-14 what the analysis contains"

### ANA-15 · A folder written by `run`

- **Given** a folder with the reports and texts of twelve payslips of 2025 and a tax return,
  and a manifest
- **When** the folder is analysed
- **Then** `analysis.json` and `analysis.md` are written to the output, the manifest is not read as
  a report, and the figures are those of ANA-08
- **Test:** `analyze-folder.test.ts` › "ANA-15 a folder written by run"

### ANA-16 · Folders that cannot be analysed

- **Given** an input that does not exist; a folder with no reports; an output inside the input
- **When** they are analysed
- **Then** each is refused with its message, and nothing is written:
  `Input not found: <path>`, `No reports (.json with .md) in: <path>`, `The output folder must be
outside the input folder: <path>`
- **Test:** `analyze-folder.test.ts` › "ANA-16 folders that cannot be analysed"

### ANA-17 · The command

- **Given** a folder with the reports of ANA-15
- **When** `anonymizer analyze in out` runs
- **Then** the lines of «The command» are printed, the files exist and the exit code is 0; with
  an incomplete document it is 1; with no arguments the usage is printed and the code is 2
- **Test:** `command-line.test.ts` › "ANA-17 the command"

### ANA-18 · The Markdown

- **Given** the analysis of ANA-08
- **When** it is written as Markdown
- **Then** the taxpayer's table shows `2814804` as `28148.04`, `1500` as `15.00 %` and the
  differences as `0.00`
- **Test:** `render.test.ts` › "ANA-18 the Markdown"

### ANA-19 · A gross of zero

- **Given** a tax return of one year with `Retribuciones dinerarias   0003   0,00`, and another of
  the next year with gross 2814804
- **When** they are analysed
- **Then** the first year has no `effectiveRate`, the second has no `grossChange` (it would divide
  by zero), and both are `used`
- **Test:** `analyze.test.ts` › "ANA-19 a gross of zero"

## Out of scope / pending

- Classes other than `payslip` and `tax_return` (contracts, bank statements, bills).
- Several payers in one tax return: the first `ORGANIZATION` is the payer, and the comparison is by
  taxpayer and year, not by payer.
- Two payers in the same period: the second payslip is a `conflict`, which is visible, rather than a guess.
- Layouts with labels the readers do not know: they are `incomplete`, never guessed.
- Free-form questions (phase 8) and a store with SQL (ADR 0021).
