# Document classification

- **Code:** CLS
- **Status:** approved
- **Last reviewed:** 2026-12-15

## Goal

Say what kind of document each input is (a tax return, a payslip…), so that phase 7 knows which
fields to read from it. Only phrases decide in v0.2 (ADR 0019): the class is exact and explained,
and a document nothing decides is `other`, which makes no claim about it.

## Rules

### The classes

`tax_return`, `payslip`, `contract`, `deed`, `bank_statement`, `utility_bill` and `other`.

### The fingerprints

A fingerprint is a phrase that names a class. They are written here as they are matched: no
accents, lower case, words separated by one space.

| Class            | Phrases                                                                                                                                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tax_return`     | `declaracion de la renta`, `impuesto sobre la renta de las personas fisicas`, `modelo 100`, `rendimientos del trabajo`, `resultado a devolver`, `resultado a ingresar`, `cuota diferencial`, `base liquidable` |
| `payslip`        | `recibo de salario`, `recibo individual justificativo del pago de salarios`, `liquido a percibir`, `total devengado`, `salario base`, `contingencias comunes`, `periodo de liquidacion`                        |
| `contract`       | `contrato de trabajo`, `contrato de arrendamiento`, `reunidos`, `clausulas`, `periodo de prueba`, `en prueba de conformidad`                                                                                   |
| `deed`           | `escritura de`, `ante mi`, `notario`, `comparecen`, `otorgan`, `doy fe`                                                                                                                                        |
| `bank_statement` | `extracto de cuenta`, `extracto bancario`, `saldo anterior`, `saldo final`, `fecha valor`                                                                                                                      |
| `utility_bill`   | `factura de electricidad`, `factura de gas`, `factura de agua`, `cups`, `potencia contratada`, `termino de energia`, `termino de potencia`, `periodo de facturacion`                                           |

- The list has a version, **`fingerprintsVersion` 1**. Any change to a phrase or a class raises it.

### How a document is matched

1. **The whole document is read:** the text of every page, in order, whether it came from a text
   layer or from OCR. It is the original text, before anything is replaced (ADR 0003).
2. **The text is normalized:** accents and other marks are removed (`Í` → `i`, `ñ` → `n`),
   everything is lower case, and every run of characters that are not letters or digits (spaces,
   line breaks, punctuation) becomes one space.
3. **A phrase matches as whole words:** `ante mi` is found in «Ante mí, Don…» but not in
   «ante mínimos». A phrase found many times counts once.

### Which class wins

- A class wins when the document has **at least 2 distinct phrases** of it, and **more than of any
  other class**.
- Otherwise the class is `other`: no class has 2, or two classes tie at the top.

### What is recorded

- The JSON report of each document gains `classification`:
  - a class that won: `{ "class": "payslip", "method": "rule", "phrases": [...] }`, with the
    phrases of that class that matched, in the order of the table above;
  - `other`: `{ "class": "other", "method": "none" }`.
- `method` says what decided. Phase 8 adds the LLM as a second one.
- Nothing else of the document goes into `classification`: the phrases are the ones of the table,
  never text copied from the document.
- The manifest gains `fingerprintsVersion`. `schemaVersion` stays 1: like `textExtractor`, the
  field is added, nothing changes meaning.

## Scenarios

### CLS-01 · Each fixture, its class

- **Given** the synthetic fixtures
- **When** they are classified
- **Then** `tax-return.pdf` and `tax-return-scanned.pdf` are `tax_return`; `payslip.pdf`,
  `payslip-scanned.pdf` and `payslip.txt` are `payslip`; `contract.pdf` is `contract`, `deed.pdf`
  is `deed`, `bank-statement.pdf` is `bank_statement` and `utility-bill.pdf` is `utility_bill`;
  all with method `rule`
- **Test:** `test/classification/fixtures.test.ts` › "CLS-01"

### CLS-02 · Phrases on another page

- **Given** a document whose first page has only `declaración de la renta`, and whose second has
  `rendimientos del trabajo` and `resultado a devolver` (as in `tax-return.pdf`)
- **When** it is classified
- **Then** it is `tax_return`, with the three phrases
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-02"

### CLS-03 · One phrase is not enough

- **Given** a text whose only fingerprint is `líquido a percibir`
- **When** it is classified
- **Then** it is `other`, with method `none`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-03"

### CLS-04 · A tie

- **Given** a text with `salario base` and `total devengado` (payslip) and with `saldo anterior`
  and `saldo final` (bank statement)
- **When** it is classified
- **Then** it is `other`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-04"

### CLS-05 · A phrase of another class

- **Given** a payslip with three payslip phrases that also says `CUPS` once
- **When** it is classified
- **Then** it is `payslip`, and `cups` is not among its phrases
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-05"

### CLS-06 · The same phrase twice

- **Given** a text that says `Saldo final` twice and no other fingerprint
- **When** it is classified
- **Then** it is `other`: one distinct phrase
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-06"

### CLS-07 · Accents, capitals and line breaks

- **Given** a text with «LÍQUIDO A\nPERCIBIR» and «Salario base:»
- **When** it is classified
- **Then** it is `payslip`, with `liquido a percibir` and `salario base`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-07"

### CLS-08 · Whole words only

- **Given** a text with «ante mínimos», «los notarios» and «otorgante»
- **When** it is classified
- **Then** no phrase matches, and it is `other`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-08"

### CLS-09 · Documents of no class

- **Given** six short texts of no class: a letter to neighbours, a recipe, a medical report, a
  school certificate, a rental receipt and an insurance policy (those of spike 0004)
- **When** they are classified
- **Then** all six are `other`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-09"

### CLS-10 · Nothing to read

- **Given** a document with no text, such as an empty `.txt` or a PDF whose pages have no text and
  no words OCR can read
- **When** it is classified
- **Then** it is `other`
- **Test:** `src/classification/domain/classify.test.ts` › "CLS-10"

### CLS-11 · The report

- **Given** `payslip.txt` and a text of no class
- **When** they are anonymized
- **Then** the report of the first has `classification` with class `payslip`, method `rule` and
  its phrases in the order of the table; the second has `{ "class": "other", "method": "none" }`
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "CLS-11"

### CLS-12 · The manifest

- **Given** any input
- **When** it is anonymized
- **Then** the manifest has `fingerprintsVersion` 1, and `schemaVersion` is still 1
- **Test:** `src/anonymization/application/anonymize-documents.test.ts` › "CLS-12"

## Out of scope / pending

- **The LLM as a second method** for what fingerprints leave as `other`: phase 8, with the
  `DocumentClassifier` port and its own ADR.
- **Fields per class** (the boxes of a tax return, the amounts of a payslip): phase 7.
- **Layout fingerprints** (where a phrase sits on the page) and weights per phrase: phrases alone
  decide every fixture.
- **Showing the class** on the web screen or in the CLI summary: it is in the report.
- **Real wording:** the phrases fit fixtures we wrote. A real document that ends up `other` gets
  its phrase added here, with a fixture that has it (ADR 0008), and `fingerprintsVersion` raised.
