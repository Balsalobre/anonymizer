# Rule-based detection

- **Code:** DET
- **Status:** done (v0.2.2 changes: addresses with dashes and loose punctuation, labels joined
  to `provincia` by a slash, `Nombre` and `Apellidos` as separate fields, the name headings of tax
  forms, `NASS`; then, after measuring 600 synthetic electricity bills: a detected value hidden
  wherever it is written (ADR 0020), supply address labels, a comma at the end of a value, and masked
  IBANs, `Titular del contrato`; then, after filling the official forms: the headings of the SEPE
  contracts, a date format hint, and `CCC` before a contribution account)
- **Last reviewed:** 2026-12-15

## Goal

Find structured personal data in a document's text with rules that can be explained and repeated
(ADR 0005). Detection only says what is where; replacing it belongs to `PSE` and `GEN`.

## Rules

### What an entity says

- Each entity has a type, a span, the text exactly as written, its source (`rule`) and whether it
  is validated. The original text stays in memory and never reaches an output (ADR 0010).
- A span is a page number, starting at 1, plus `start` (inclusive) and `end` (exclusive). Offsets
  count UTF-16 code units, as JavaScript strings do.
- Every occurrence is reported, even when the same value appears twice. A value that one detector
  found once is also reported wherever else it is written (see "A value found once").
- Entities are sorted by page, start, end and type. The same text always gives the same list.

### How a value is matched

- Letters match in upper or lower case, except in foreign IBANs, which must be upper case.
- A value cannot touch another letter or digit: `A12345678Z` contains no NIF. The one exception is
  the VAT prefix `ES` before a NIF, NIE or CIF, which stays outside the span.
- **Separator** below means one space, one non-breaking space or one hyphen. A value split across
  two lines is not matched.
- A candidate that fails its check is an **invalid candidate**: it is reported with
  `validated: false`, never dropped silently. The table says when.

### Recognizers

| Type                   | Candidate                                                                              | Validated when                                             | Reported if invalid                                     |
| ---------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------- |
| `NIF`                  | 8 digits (dots allowed for thousands), or K, L or M and 7 digits; a letter             | The letter matches the digits mod 23                       | Yes, unless a space comes before the letter             |
| `NIE`                  | X, Y or Z, 7 digits and a letter                                                       | Same, reading X, Y, Z as 0, 1, 2                           | Yes, unless a space comes before the letter             |
| `CIF`                  | One of `ABCDEFGHJNPQRSUVW`, 7 digits and a control character (0–9, A–J)                | The control matches, in the form its first letter requires | Yes                                                     |
| `IBAN`                 | `ES` and 22 digits, with optional separators                                           | mod 97 gives 1                                             | Yes                                                     |
| `IBAN`                 | Any other country: 15 to 34 characters, with optional spaces                           | mod 97 gives 1                                             | No: too many ordinary codes look like one               |
| `IBAN`                 | Masked: `ES`, 2 digits and 20 digits or `*`, at least one `*`, with optional spaces    | Never: masked digits cannot be checked                     | Yes                                                     |
| `IBAN`                 | 20 digits (a Spanish account number, CCC), with optional separators                    | Its two control digits match                               | Only if written 4/4/2/10 or 4/4/4/4/4, or after a label |
| `NAF`                  | 12 digits, plain or written 2/8/2 or 2/10 with separators or slashes                   | The last two match the rest mod 97                         | Only if written 2/8/2 or after a label                  |
| `CONTRIBUTION_ACCOUNT` | 11 digits, plain or written 2/7/2 or 2/9 with separators or slashes, **after a label** | The last two match the rest mod 97                         | Yes                                                     |
| `CUPS`                 | `ES`, 16 digits, 2 letters and an optional digit and letter, with separators           | The 2 letters match the digits mod 529                     | Yes                                                     |
| `PHONE`                | 9 digits starting with 6–9, optional `+34` or `0034`; or `+` and 8–15 digits           | Always: the format is the check                            | –                                                       |
| `EMAIL`                | `local@domain.tld`                                                                     | Always: the format is the check                            | –                                                       |
| `POSTCODE`             | 5 digits **after a label**                                                             | The first two are 01–52                                    | Yes                                                     |
| `DATE_OF_BIRTH`        | A date **after a label**                                                               | The date exists and its year has four digits               | Yes                                                     |

- NIF, NIE and CIF allow one separator after the first letter and before the last character.
- CIF control: a letter for N, P, Q, R, S and W; a digit for A, B, E and H; either for the rest.
- CCC: the first control digit covers bank and branch, the second the account. Each is 11 minus
  the sum of the digits by weights 1, 2, 4, 8, 5, 10, 9, 7, 3, 6 (bank and branch padded to 10
  digits with `00`) mod 11; 10 becomes 1 and 11 becomes 0.
- NAF: if the 8-digit number is below 10,000,000, its leading zero is dropped before the mod 97.
  Payroll software often prints it as the province and the other ten digits (`28 1234567840`): a
  2/10 NAF is reported if it is validated, and if it is invalid only after a label, because two
  digits and ten more are a common shape for references.
- Contribution account (código cuenta de cotización): the employer's number in the Social Security,
  on every payslip. Province (2 digits), number (7) and control (2): the control is the province and
  the number, read as one 9-digit number, mod 97. It identifies the employer as well as its CIF
  does. Eleven digits are too common a shape (`34` and a phone number), so it needs a label, like a
  postcode. `CCC` means two things: a bank account (código cuenta cliente, 20 digits) and, on the
  official payslip model, the contribution account (11 digits). After `CCC`, the number of digits
  decides.
- Phone digits may be grouped with separators or dots. A number followed by a decimal part or by
  `€` or `EUR` is an amount, not a phone.
- Dates: `12/03/1980`, `12-03-1980`, `12.03.1980`, `1980-03-12` and `12 de marzo de 1980`. A
  two-digit year (`12/03/80`) is an invalid candidate, because its century is unknown.

### Labels

Postcodes and dates have no check digit: `28013` may be an amount. They count only right after a
**label**, and so does a contribution account. For a NAF or a CCC, the label only decides whether an invalid one is reported.
A label is a whole word, matched ignoring case and accents. Between it and the value
there can be only spaces, `:`, `.`, `-` and at most one line break.

In a PDF, the label may also be the **whole cell right above** the value (spec `EXT`), if the
value starts its own cell: a word in the middle of a cell is not below a label.

A format hint in brackets right after a date label is part of the label
(`Fecha de nacimiento (dd/mm/aaaa)`). Narrow forms print the headings of a row so close together that
they read as one cell (`FECHA NACIMIENTO (dd/mm/aaaa) Nº SEGURIDAD SOCIAL`): a date below such a cell
counts when the cell **starts** with a date of birth label. Only dates: a date has a shape of its own,
and the heading the cell starts with is the one nearest to it.

| Type                   | Labels                                                                                                                                                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POSTCODE`             | `C.P.`, `CP`, `código postal`, `cód. postal`                                                                                                                                                                                                                                                     |
| `DATE_OF_BIRTH`        | `fecha de nacimiento`, `fecha nacimiento`, `f. nacimiento`, `f. nac.`, `nacido el`, `nacida el`, `nacido/a el`                                                                                                                                                                                   |
| `IBAN` (CCC)           | `CCC`, `código cuenta cliente`, `número de cuenta`, `nº de cuenta`, `cuenta`                                                                                                                                                                                                                     |
| `NAF`                  | `NAF`, `NUSS`, `NASS`, `número de afiliación`, `nº afiliación`, `seguridad social`, `seg. social`, `S.S.`                                                                                                                                                                                        |
| `CONTRIBUTION_ACCOUNT` | `CCC` (11 digits only), `código cuenta cotización`, `código cuenta de cotización`, `cód. cuenta cotización`, `cuenta de cotización`, `cuenta cotización`                                                                                                                                         |
| `PERSON`               | `trabajador`, `trabajadora`, `trabajador/a`, `empleado`, `empleada`, `nombre y apellidos`, `apellidos y nombre`, `nombre`, `apellidos`, `apellidos y nombre o razón social`, `apellidos y nombre, denominación o razón social`, `titular`, `titular del contrato`, `contribuyente`, `declarante` |
| `ORGANIZATION`         | `empresa`, `razón social`, `nombre o razón social`, `denominación o razón social`, `nombre o razón social de la empresa`, `entidad`, `pagador`                                                                                                                                                   |
| `ADDRESS`              | `domicilio`, `domicilio fiscal`, `domicilio habitual`, `domicilio social`, `dirección`, `dirección postal`, `dirección de suministro`, `dirección suministro`, `población`, `localidad`, `municipio` (these three also joined to `provincia` by a slash), `municipio del domicilio`              |

### Names after a label

A model can miss a name, above all one in capitals; a form says where the name is. After a
`PERSON` or `ORGANIZATION` label, the **value** is the rest of the line (or of the cell, in a PDF),
up to the end of the line or to two spaces in a row, with no spaces at either end. It is taken
only if it has one to six words of letters, joined by spaces, commas, hyphens, apostrophes and
dots (`GARCIA PEREZ, ANTONIO JOSE`, `José Mª Castañeda`, `TRANSPORTES QUILES SA`). As for
addresses (below), the label must **start its line or its cell**: `trabajador` and `empresa` are
ordinary words too, and in the column headings `Aportación del trabajador` and, on the next line,
`Aportación de la empresa`, the second heading is no name. It is never
`validated`, and as a rule's entity it beats any model's entity it overlaps. A value that is itself a
label of this table, or that starts with the name of a type (`NIF`, `NIE`, `CIF`, `IBAN`, `CCC`,
`NAF`, `NUSS`, `CUPS`), is not a name: in a column of labels the cell below `Empresa` is `CIF`,
and in a row of them the cell after `Pagador` is `NIF del pagador`.

`Nombre` and `Apellidos` are labels on their own, because forms split the name in two fields
(`Nombre: Ignacio.` and, on the next line, `Apellidos: Rico Pedroza.`). Each field gives its own
`PERSON`. Tax forms use one heading for a person or a company: a heading that holds `apellidos`
announces a `PERSON` (`Apellidos y nombre, denominación o razón social`), and one that does not, an
`ORGANIZATION` (`Nombre o razón social`). The longest label that fits is the one that counts.

`Nombre` is also the first word of headings (`Nombre del pagador`, `Nombre de la vía pública`). So
when nothing but spaces separates a label from its value (no `:`, no line break, no gap between
cells), a value whose first word starts in lower case is the rest of a heading, not a name.
`Nombre: lucía fernández` is still a name.

### Addresses after a label

Addresses have no check and no fixed shape, but forms say where they are. After an `ADDRESS` label,
the **value** is taken as for names (the rest of the line or cell, up to two spaces in a row), with
other words: one to twelve, each made of letters, digits and `º ª / . ' - #`
(`C/ Mayor, 5, 3º B`, `Avda. de la Constitución 12, Esc. 2, 4º Izda., 28013 Madrid`). Words are
joined by one space, by a comma with or without a space on either side (`serna ,43`), or by a dash
between spaces (`22 - 1ª`, `5 – 2º B`), which is not a word. A dot after a space at the very end
(`Calle Teodoro Camino, 27 .`) ends the value and stays out of it, and so does a comma at the very
end (`Calle Ficticia, Villaejemplo,`); the same holds for names. One stray character used to make
the whole address fail its shape and stay in sight, so the shape now accepts the punctuation that
people really write.
It must hold at least one letter. It is never `validated`. `domicilio` and `dirección` are
ordinary words of running text, so an address label must also **start its line or its cell** (after
two spaces in a row, or as the cell above in a PDF), as a name label must: in `Datos del domicilio fiscal de la persona
declarante`, the words after it are no address. A postcode inside the value is part of
the address and is not generalized to its province; a postcode in a cell or line of its own, after
its own label, is still a `POSTCODE`. As with names, a value that is itself a label of this spec, or
that starts with the name of a type, is not an address.

A town is an address too: `población`, `localidad` and `municipio` announce one. Payroll software
prints it with its postcode (`Población 28013-MADRID`), and many forms ask for the town and the
province in one field (`Localidad/ Provincia: Albacete`, `Población / Provincia`); as inside any address, that postcode is
tokenized with the rest, not generalized. A town is a weaker clue than a street, but next to a
province, an employer and a salary it narrows the person down; and generalizing the postcode while
the town stays in sight would make the generalization pointless.

### Rule set version

Every change in the rules that can change an output raises `ruleSetVersion` (spec `PIP`). The v0.2.1
changes (2/10 NAF, contribution account, name labels at the start of a line or cell, towns, and the
checks on model entities of spec `NER`) raise it from 4 to 5. The v0.2.2 changes (address
punctuation, `/ provincia`, `Nombre` and `Apellidos`, form headings, `NASS`, and the changes after
the electricity bills) raise it to **6**: v0.2.2 is released once, so it is raised once.

### A value found once

A document often writes a value more than once: a bill prints the holder's name after `Titular:`
and again in the address block, with no label. Each detector finds what it can, and a value found
in one place could stay in sight in another (ADR 0020). So, after the detectors and the overlap
resolution, each detected value at least 3 characters long is looked for in every page, written
exactly the same way (same characters, same case) and as a whole word, as the verification does
(spec `VER`). Every other occurrence becomes a **repeated entity**: the same type, normalized value,
source and validation as the entity it repeats, so it gets the same token. Overlaps are then
resolved again, with the same rules.

### Overlaps between rules

Only one entity survives where several overlap: the **longest** wins, then the validated one, then
the first in glossary order. Length goes first because the aim is to hide: a short valid match must
not leave the rest of a longer value in sight.

The loser of an overlap may stick out of the winner: a model's `Banco Santander ES91…` loses to the
rule's IBAN (spec `NER`), and `Banco Santander` would be left in sight. When the loser is a
`PERSON`, an `ORGANIZATION` or an `ADDRESS`, each part of it that no kept entity covers, without
spaces or punctuation at either end, is kept as a **remnant**: an entity of the loser's type and
source, with `validated: false`, which gets its own replacement. A part with no letter or digit is
dropped. A loser fully inside a winner leaves nothing. Other types leave no remnant: a piece of a
NIF or an account is a few loose digits, and hiding them would only hide amounts and references
next to it (`1234` before `2100 0418 4502 0005 1332`).

## Scenarios

All values are synthetic (ADR 0008).

### Entities

#### DET-01 · Position of an entity

- **Given** the text `NIF: 12345678Z.`
- **When** it is scanned
- **Then** there is one validated `NIF` on page 1, from 5 to 14, with the text `12345678Z`
- **Test:** `src/detection/domain/detect.test.ts` › "DET-01"

#### DET-02 · Repeated values

- **Given** the text `12345678Z y 12345678Z`
- **When** it is scanned
- **Then** there are two `NIF` entities, from 0 to 9 and from 12 to 21
- **Test:** `src/detection/domain/detect.test.ts` › "DET-02"

#### DET-03 · Several types, in order

- **Given** page 1 `persona@example.com 12345678Z` and page 2 `X1234567L`
- **When** the document is scanned twice
- **Then** both runs give `EMAIL` and `NIF` on page 1, then `NIE` on page 2
- **Test:** `src/detection/domain/detect.test.ts` › "DET-03"

#### DET-04 · Nothing to find

- **Given** an empty text, or `Total a ingresar: 1.234,56 €`
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/detect.test.ts` › "DET-04"

#### DET-05 · A value inside a longer word

- **Given** the text `A12345678Z 912345678Z 12345678ZZ`
- **When** it is scanned
- **Then** there is no `NIF`
- **Test:** `src/detection/domain/detect.test.ts` › "DET-05"

#### DET-06 · A value found once is hidden everywhere

- **Given** the page with the lines `Titular: Lupe Ficticia Ejemplo`,
  `Lupe Ficticia Ejemplo   Calle Mayor 5`, `Lupe Ficticia Ejemplos` and `Al`, where only the label
  finds the name, and a model that finds a `PERSON` in `Al`
- **When** it is scanned by the layered detector
- **Then** there are two `PERSON` entities covering `Lupe Ficticia Ejemplo`, the second one on line 2
  with the same normalized value, source `rule` and `validated: false`; `Lupe Ficticia Ejemplos` is
  not covered (not a whole word), and `Al` is not repeated (shorter than 3 characters)
- **Test:** `src/detection/application/detectors.test.ts` › "DET-06"

### NIF, NIE and CIF

#### DET-10 · Ways of writing a NIF

- **Given** each of `12345678Z`, `12345678z`, `12345678-Z`, `12345678 Z`, `12.345.678-Z`,
  `K1234567L`
- **When** it is scanned
- **Then** there is one validated `NIF` covering the whole value
- **Test:** `src/detection/domain/recognizers/nif.test.ts` › "DET-10"

#### DET-11 · NIF with the wrong letter

- **Given** each of `12345678A` and `12345678-A`
- **When** it is scanned
- **Then** there is one `NIF` with `validated: false`
- **Test:** `src/detection/domain/recognizers/nif.test.ts` › "DET-11"

#### DET-12 · A number followed by a word

- **Given** the text `12345678 a pagar`
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/recognizers/nif.test.ts` › "DET-12"

#### DET-13 · NIE

- **Given** each of `X1234567L`, `Y1234567X`, `Z1234567R`, `X-1234567-L`
- **When** it is scanned
- **Then** there is one validated `NIE`; with `X1234567A` it has `validated: false`
- **Test:** `src/detection/domain/recognizers/nif.test.ts` › "DET-13"

#### DET-14 · CIF

- **Given** each of `B12345674`, `B-12345674`, `P1234567D`, `G12345674`, `G1234567D`
- **When** it is scanned
- **Then** there is one validated `CIF`
- **Test:** `src/detection/domain/recognizers/cif.test.ts` › "DET-14"

#### DET-15 · CIF with the wrong control

- **Given** each of `B12345675` (wrong digit), `B1234567D` and `P12345674` (wrong form)
- **When** it is scanned
- **Then** there is one `CIF` with `validated: false`
- **Test:** `src/detection/domain/recognizers/cif.test.ts` › "DET-15"

#### DET-16 · VAT prefix

- **Given** the text `ES12345678Z`
- **When** it is scanned
- **Then** there is one validated `NIF`, from 2 to 11
- **Test:** `src/detection/domain/recognizers/nif.test.ts` › "DET-16"

### IBAN

#### DET-20 · Ways of writing a Spanish IBAN

- **Given** each of `ES9121000418450200051332`, `ES91 2100 0418 4502 0005 1332`,
  `ES91-2100-0418-4502-0005-1332`
- **When** it is scanned
- **Then** there is one validated `IBAN` covering the whole value, and nothing else
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-20"

#### DET-21 · Spanish IBAN with wrong check digits

- **Given** the text `ES90 2100 0418 4502 0005 1332`
- **When** it is scanned
- **Then** there is one `IBAN` with `validated: false`
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-21"

#### DET-22 · Foreign IBAN

- **Given** the text `DE89 3704 0044 0532 0130 00 EUR`
- **When** it is scanned
- **Then** there is one validated `IBAN`, from 0 to 27; with `DE88` instead of `DE89` there is no
  `IBAN`
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-22"

#### DET-23 · Account number without IBAN

- **Given** each of `21000418450200051332`, `2100 0418 45 0200051332`, `2100 0418 4502 0005 1332`,
  `2100-0418-45-0200051332`
- **When** it is scanned
- **Then** there is one validated `IBAN` covering the whole value
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-23"

#### DET-24 · Account number with wrong control digits

- **Given** each of `2100 0418 46 0200051332` and `Cuenta: 21000418460200051332`
- **When** it is scanned
- **Then** there is one `IBAN` with `validated: false`; with `Referencia 21000418460200051332` there
  are no entities
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-24"

#### DET-25 · Masked IBAN

- **Given** each of `IBAN: ES88262009615393621*****` and `ES12 **** **** **** **** 1234`
- **When** it is scanned
- **Then** there is one `IBAN` with `validated: false` covering the whole value, asterisks included;
  `ES12 **** 1234` (too short) and `****************1234` (no `ES`) give no `IBAN`
- **Test:** `src/detection/domain/recognizers/iban.test.ts` › "DET-25"

### NAF and CUPS

#### DET-30 · Ways of writing a NAF

- **Given** each of `281234567840`, `28/12345678/40`, `28 12345678 40`, `28-12345678-40` and
  `280123456742` (number below 10,000,000)
- **When** it is scanned
- **Then** there is one validated `NAF` covering the whole value
- **Test:** `src/detection/domain/recognizers/naf.test.ts` › "DET-30"

#### DET-31 · NAF with wrong check digits

- **Given** each of `28/12345678/41` and `NAF: 281234567841`
- **When** it is scanned
- **Then** there is one `NAF` with `validated: false`
- **Test:** `src/detection/domain/recognizers/naf.test.ts` › "DET-31"

#### DET-32 · Any other 12-digit number

- **Given** the text `Referencia 281234567841`
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/recognizers/naf.test.ts` › "DET-32"

#### DET-33 · CUPS

- **Given** each of `ES0021000000000001RK`, `ES0021000000000001RK1F`, `ES 0021 0000 0000 0001 RK 1F`
- **When** it is scanned
- **Then** there is one validated `CUPS` covering the whole value; with `RR` instead of `RK` it has
  `validated: false`
- **Test:** `src/detection/domain/recognizers/cups.test.ts` › "DET-33"

#### DET-34 · A NAF written as the province and ten digits

- **Given** each of `28 1234567840` and, on the line below `Nº afiliación a la Seg. Social`,
  `28 1234567841`
- **When** it is scanned
- **Then** the first is one validated `NAF` covering the whole value, and the second one `NAF` with
  `validated: false`; `Referencia 28 1234567841` gives no entities
- **Test:** `src/detection/domain/recognizers/naf.test.ts` › "DET-34"

#### DET-35 · The employer's contribution account

- **Given** `Código cuenta cotización` followed by each of `28123456742`, `28/1234567/42`,
  `28 1234567 42` and `28 123456742`, with two spaces or a line break between label and value
- **When** it is scanned
- **Then** there is one validated `CONTRIBUTION_ACCOUNT` covering the whole value; with `43` as the
  control it has `validated: false`
- **Test:** `src/detection/domain/recognizers/contribution-account.test.ts` › "DET-35"

#### DET-36 · Eleven digits without a label

- **Given** each of `Referencia 28123456742` and `Cuenta: 28 123456742`
- **When** it is scanned
- **Then** there is no `CONTRIBUTION_ACCOUNT`
- **Test:** `src/detection/domain/recognizers/contribution-account.test.ts` › "DET-36"

#### DET-37 · NASS as a label

- **Given** each of `NASS: 281234567841` and `NASS: 28 1234567841`
- **When** it is scanned
- **Then** there is one `NAF` with `validated: false` covering the number; `Referencia 281234567841`
  still gives no entities
- **Test:** `src/detection/domain/recognizers/naf.test.ts` › "DET-37"

#### DET-38 · CCC before a contribution account

- **Given** `CCC: ` followed by each of `28123456742`, `28/1234567/42` and `28 1234567 42`, as the
  official payslip model prints it; and `CCC: 2812345674`, with ten digits
- **When** it is scanned
- **Then** each of the first three is one validated `CONTRIBUTION_ACCOUNT` covering the whole value
  (with `43` as the control it has `validated: false`); ten digits give no entities; a 20-digit
  account after `CCC` is still an `IBAN`, as in DET-23 and DET-24
- **Test:** `src/detection/domain/recognizers/contribution-account.test.ts` › "DET-38"

### Phone and email

#### DET-40 · Ways of writing a phone number

- **Given** each of `600000001`, `600 000 001`, `600.000.001`, `910 00 00 01`, `+34 600 000 001`,
  `0034600000001`, `+44 20 0000 0001`
- **When** it is scanned
- **Then** there is one validated `PHONE` covering the whole value, prefix included
- **Test:** `src/detection/domain/recognizers/phone.test.ts` › "DET-40"

#### DET-41 · Amounts are not phones

- **Given** each of `612.345.678,90`, `612.345.678 €`, `612345678 EUR`
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/recognizers/phone.test.ts` › "DET-41"

#### DET-42 · Email

- **Given** the text `Escribe a Nombre.Apellido+renta@correo.example.com.`
- **When** it is scanned
- **Then** there is one validated `EMAIL`, without the final full stop
- **Test:** `src/detection/domain/recognizers/email.test.ts` › "DET-42"

### Postcode and date of birth

#### DET-50 · Postcode after a label

- **Given** each of `C.P. 28013`, `CP: 28013`, `Código Postal 28013`, `CODIGO POSTAL:` and `28013`
  on the next line
- **When** it is scanned
- **Then** there is one validated `POSTCODE` covering only `28013`
- **Test:** `src/detection/domain/recognizers/postcode.test.ts` › "DET-50"

#### DET-51 · Five digits without a label

- **Given** each of `Casilla 28013`, `28013 euros`, `TCP 28013`, and `99013 Villaficticia` (no province)
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/recognizers/postcode.test.ts` › "DET-51"

#### DET-52 · Postcode of no province

- **Given** the text `C.P. 99001`
- **When** it is scanned
- **Then** there is one `POSTCODE` with `validated: false`
- **Test:** `src/detection/domain/recognizers/postcode.test.ts` › "DET-52"

#### DET-53 · Date of birth after a label

- **Given** `Fecha de nacimiento: ` followed by each of `12/03/1980`, `12-03-1980`, `12.03.1980`,
  `1980-03-12`, `12 de marzo de 1980`; and `nacida el 12/03/1980`
- **When** it is scanned
- **Then** there is one validated `DATE_OF_BIRTH` covering only the date
- **Test:** `src/detection/domain/recognizers/birth-date.test.ts` › "DET-53"

#### DET-54 · Other dates

- **Given** the text `Fecha de la nómina: 30/11/2026`
- **When** it is scanned
- **Then** there are no entities
- **Test:** `src/detection/domain/recognizers/birth-date.test.ts` › "DET-54"

#### DET-55 · Doubtful date of birth

- **Given** `Fecha de nacimiento: ` followed by `31/02/1980` or `12/03/80`
- **When** it is scanned
- **Then** there is one `DATE_OF_BIRTH` with `validated: false`
- **Test:** `src/detection/domain/recognizers/birth-date.test.ts` › "DET-55"

#### DET-80 · A date of birth with a format hint, below a row of headings

- **Given** the line `Fecha de nacimiento (dd/mm/aaaa): 12/03/1980`; and, in a PDF, the cell
  `12/03/1980` below the cell `FECHA NACIMIENTO (dd/mm/aaaa) Nº SEGURIDAD SOCIAL`, and the same date
  below the cell `FECHA NACIMIENTO (dd/mm/aaaa)`
- **When** they are scanned
- **Then** each gives one validated `DATE_OF_BIRTH` covering `12/03/1980`; the cell `12/03/1980` below
  the cell `Fecha de la nómina Nº SEGURIDAD SOCIAL` gives no entities, as in DET-54
- **Test:** `src/detection/domain/recognizers/birth-date.test.ts` › "DET-80"

### Names after a label

#### DET-56 · A name in capitals after a label

- **Given** `TRABAJADOR: GARCIA PEREZ, ANTONIO JOSE` and, on its own line,
  `Nombre y apellidos: Nerea Goikoetxea Urrutia`
- **When** they are scanned
- **Then** there is one `PERSON` with `validated: false` covering `GARCIA PEREZ, ANTONIO JOSE`, and
  another covering `Nerea Goikoetxea Urrutia`
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-56"

#### DET-57 · An organization, and where the value ends

- **Given** `EMPRESA: TRANSPORTES HERMANOS QUILES SA        CIF: B12345674`
- **When** it is scanned
- **Then** there is one `ORGANIZATION` covering `TRANSPORTES HERMANOS QUILES SA`, and the `CIF` is
  found as before
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-57"

#### DET-58 · What is not a name

- **Given** `Titular: 12345678Z`; `Empresa:` with nothing after it;
  `Trabajador: el que figura en el contrato firmado por ambas partes`, which has more than six
  words; the row of labels `Pagador   NIF del pagador`; and, in a PDF, a column of labels where
  `CIF` is in the cell below `Empresa`
- **When** they are scanned
- **Then** no `PERSON` or `ORGANIZATION` is found, and the NIF is found as before
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-58"

#### DET-59 · A label inside a heading

- **Given** the row `Remun. total   3.000,00   Grupo   Importe   Aportación del trabajador` followed by
  the line `Aportación de la empresa`; and the heading `Datos de la empresa contratante`
- **When** they are scanned
- **Then** no `PERSON` or `ORGANIZATION` is found: in neither does the label start its line or its
  cell
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-59"

#### DET-75 · Name and surnames in separate fields

- **Given** the lines `Nombre:  Ignacio.` and `Apellidos: Rico Pedroza.`; the line
  `Nombre: lucía fernández`; the line `Nombre: Rosario .`; and the headings `Nombre del pagador`
  and `Nombre de la vía pública`
- **When** they are scanned
- **Then** there is one `PERSON` with `validated: false` covering `Ignacio.`, one covering
  `Rico Pedroza.`, one covering `lucía fernández` and one covering `Rosario` (a dot after a space
  at the very end is left out, as in DET-73); the headings give no `PERSON`
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-75"

#### DET-76 · The name headings of tax forms

- **Given** in a PDF the cell `TRANSPORTES QUILES SA` below the cell
  `Apellidos y nombre, denominación o razón social`; the cell `GARCIA PEREZ, ANTONIO` below the cell
  `Apellidos y nombre o razón social`; the line `Nombre o razón social: FICTICIA ASESORES SL`; and
  the row of labels `NIF   Apellidos y nombre, denominación o razón social` and the heading
  `Apellidos y nombre o razón social` with nothing below them
- **When** they are scanned
- **Then** there is one `PERSON` with `validated: false` covering `TRANSPORTES QUILES SA`, one
  covering `GARCIA PEREZ, ANTONIO`, and one `ORGANIZATION` covering `FICTICIA ASESORES SL`; the
  headings on their own give no entities (today the second one gives a `PERSON` `o razón social`)
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-76"

#### DET-78 · The holder of a contract

- **Given** the line `Titular del contrato: LUPE FICTICIA EJEMPLO   Número de contador: 123456789`;
  the line `Titular del contrato: Vera Ejemplo Guillén`; the heading `Titular del contrato` with
  nothing after it; and the running text `El titular del contrato podrá darse de baja`
- **When** they are scanned
- **Then** there is one `PERSON` with `validated: false` covering `LUPE FICTICIA EJEMPLO` and one
  covering `Vera Ejemplo Guillén`; the heading and the running text give no `PERSON` (today the
  first two give none either: `del contrato` starts in lower case, so `titular` is read as a heading)
- **Test:** `src/detection/domain/recognizers/labelled-name.test.ts` › "DET-78"

#### DET-79 · The headings of the SEPE contract models

- **Given** in a PDF the cell `TRANSPORTES ALBEDO SL` below the cell
  `NOMBRE O RAZÓN SOCIAL DE LA EMPRESA`, the cell `Calle Alfarería 14` below the cell
  `DOMICILIO SOCIAL`, and the cell `ALBACETE` below the cell `MUNICIPIO DEL DOMICILIO`; and the line
  `Domicilio social: Calle Alfarería 14`
- **When** they are scanned
- **Then** there is one `ORGANIZATION` with `validated: false` covering `TRANSPORTES ALBEDO SL`, one
  `ADDRESS` covering `Calle Alfarería 14` (in the cell and in the line) and one covering `ALBACETE`;
  the headings give no entities (today they give the `PERSON` `O RAZÓN SOCIAL DE LA EMPRESA`, and the
  `ADDRESS` `SOCIAL`, which ADR 0020 then hides everywhere, and `DEL DOMICILIO`)
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-79"

### Addresses after a label

#### DET-70 · An address after a label

- **Given** `Domicilio fiscal: C/ Mayor, 5, 3º B, 28013 Madrid`; on its own line,
  `DIRECCIÓN: AVDA. DE LA CONSTITUCIÓN 12   C.P.: 41001`;
  `Titular: Persona Ficticia   Domicilio: Calle Falsa 1`; and, in a PDF, the cell
  `Plaza de España 1` below the cell `Domicilio`
- **When** they are scanned
- **Then** there is one `ADDRESS` with `validated: false` covering `C/ Mayor, 5, 3º B, 28013 Madrid`,
  with no `POSTCODE` inside it; one covering `AVDA. DE LA CONSTITUCIÓN 12`, followed by the
  `POSTCODE` `41001` as before; one covering `Calle Falsa 1`, after the `PERSON`; and one covering
  `Plaza de España 1`
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-70"

#### DET-71 · What is not an address

- **Given** `Domicilio: 5`, which has no letter; `Domicilio:` with nothing after it; a value of more
  than twelve words; `Dirección de correo electrónico: ana@example.com`; the row of labels
  `Domicilio   Código postal`; `Domicilio: NIF 12345678Z`; and the running text
  `Datos del domicilio fiscal de la persona declarante`
- **When** they are scanned
- **Then** no `ADDRESS` is found; the email and the NIF are found as before
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-71"

#### DET-72 · A town after a label

- **Given** `Población   28013-MADRID   Categoría   Técnico`; `Localidad: Madrid`; and, in a PDF, the
  cell `MADRID` below the cell `Municipio`
- **When** they are scanned
- **Then** there is one `ADDRESS` with `validated: false` covering `28013-MADRID`, with no `POSTCODE`
  inside it; one covering `Madrid`; and one covering `MADRID`; and the cell
  `Código cuenta cotización` below the cell `Población` gives no `ADDRESS`: its last word does not
  start the cell
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-72"

#### DET-73 · An address written with dashes and loose punctuation

- **Given** each of these lines: `Domicilio: Calle Padre José de Sosa, 22 - 1ª.`,
  `Domicilio: Calle Teodoro Camino, 27 .`, `Domicilio: C/ Victor de la serna ,43. 10 A`,
  `Domicilio: Plaza Carrera 7 #114-33. Piso 14` and `Domicilio: Calle Mayor, 5 – 2º B`
- **When** they are scanned
- **Then** each gives one `ADDRESS` with `validated: false` covering the whole value after the
  label, except the last ` .` of `Calle Teodoro Camino, 27 .`; `Domicilio: - 5` gives no `ADDRESS`
  (a dash is not a word, and `5` has no letter)
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-73"

#### DET-74 · Town and province in one field

- **Given** each of `Localidad/ Provincia: Albacete`, `Población / Provincia: La Palma` and
  `MUNICIPIO/PROVINCIA   MADRID`
- **When** they are scanned
- **Then** each gives one `ADDRESS` with `validated: false` covering the town (`Albacete`,
  `La Palma`, `MADRID`), and no `ADDRESS` starts inside the label
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-74"

#### DET-77 · Supply address labels, and a comma at the end

- **Given** each of `Dirección de suministro: Calle Ejemplo 5 28013 Madrid`,
  `Dirección suministro: Travesía Ficticia`,
  `Dirección de suministro: Calle Ficticia, Villaejemplo,   Su comercializadora: Ficticia, S.L.` and
  `Titular: Lupe Ficticia Ejemplo,`
- **When** it is scanned
- **Then** there is one `ADDRESS` with `validated: false` covering `Calle Ejemplo 5 28013 Madrid`, one
  covering `Travesía Ficticia` and one covering `Calle Ficticia, Villaejemplo` (the final comma stays
  out); the last gives one `PERSON` covering `Lupe Ficticia Ejemplo`
- **Test:** `src/detection/domain/recognizers/labelled-address.test.ts` › "DET-77"

### Overlaps

#### DET-60 · The longest match wins

- **Given** the text `12345678Z@example.com`
- **When** it is scanned
- **Then** there is one `EMAIL` and no `NIF`
- **Test:** `src/detection/domain/overlap.test.ts` › "DET-60"

#### DET-61 · Length beats validation

- **Given** an invalid `IBAN` from 0 to 24 and a validated `PHONE` from 10 to 19
- **When** the overlap is resolved
- **Then** only the `IBAN` remains
- **Test:** `src/detection/domain/overlap.test.ts` › "DET-61"

#### DET-62 · Same span

- **Given** two entities with the same span, one validated; or both validated, `NIF` and `PHONE`
- **When** the overlap is resolved
- **Then** the validated one remains; or the `NIF`, which comes first in the glossary
- **Test:** `src/detection/domain/overlap.test.ts` › "DET-62"

#### DET-63 · What sticks out of the winner is still hidden

- **Given** the text `Banco Santander ES91 2100 0418 4502 0005 1332, oficina 12`, a validated
  rule `IBAN` over the account, and a model `ORGANIZATION` from `Banco` to `oficina`
- **When** the overlap is resolved
- **Then** the `IBAN` is kept, and two remnants of type `ORGANIZATION`, source `ner` and
  `validated: false` cover `Banco Santander` and `oficina`; the `, ` between them is left out; and
  `1234 2100 0418 4502 0005 1332` still gives one `IBAN` and no remnant of the invalid account
  `1234 2100 0418 4502 0005`
- **Test:** `src/detection/domain/overlap.test.ts` › "DET-63"; `iban.test.ts` › "DET-23"

### Addresses with no label

Measured on MEDDOCAN (`make eval`, `docs/backlog.md`): ADDRESS hidden from 65 % to 89 %, with 99 %
precision. None of these is validated.

#### DET-81 · A street after its kind

- **Given** each of `C/ Ficticia Ejemplo, 28, 5.º E`, `Avda. Pío XII, 36`, `Paseo de la Ficticia, 261`,
  `Urbanización Montejemplo, 188 A - 6`, `Calle Ejemplar, 4 -2º piso`, `Travesía Ficticia s/n` and
  `Paseo Ejemplo`, in a sentence
- **When** it is scanned
- **Then** there is one `ADDRESS` covering the kind, the name, the number and the floor and door; a
  kind with no capitalized name after it (`la calle principal`, `vía oral`) gives nothing, and a
  phone after a street is still a `PHONE`
- **Test:** `src/detection/domain/recognizers/place.test.ts` › "DET-81"

#### DET-82 · The town after a postcode

- **Given** `28046 Villaejemplo de Arriba E-mail` and `08950, Ficticia`
- **When** they are scanned
- **Then** the five digits are a validated `POSTCODE` with no label, and the capitalized words after
  them, up to a label such as `E-mail` or `Tel`, are an `ADDRESS`
- **Test:** `src/detection/domain/recognizers/place.test.ts` › "DET-82"

#### DET-83 · A province or large town on its own

- **Given** `Natural de Madrid, reside en Las Palmas de Gran Canaria.` and `Villajoyosa (Alicante)`
- **When** they are scanned
- **Then** each town is an `ADDRESS`; the longest name of the list wins
- **Test:** `src/detection/domain/recognizers/place.test.ts` › "DET-83"

#### DET-84 · A town inside a name

- **Given** `Lucía Toledo Ficticia`, `la Escuela Ficticia de Salamanca`,
  `de la Comunidad de Madrid` and `Banco de España`
- **When** they are scanned
- **Then** there are no entities: a town next to a capitalized word, or after one and `de`, is part
  of a name, and the model finds it (`NER`). A capitalized word that starts the text, a line or a
  sentence does not count: `Natural de Madrid` gives `Madrid`
- **Test:** `src/detection/domain/recognizers/place.test.ts` › "DET-84"

### Names of institutions with no label

The model often stops halfway through the name of a hospital (`Hospital Universitario` of
`Hospital Universitario La Paz`) or finds only its last word (`Peset` of `Hospital Dr. Peset`).
Measured on MEDDOCAN: ORGANIZATION hidden from 40 % to 82 %. A rule beats the model and the longest
match wins, so the whole name replaces the model's piece. Never validated.

#### DET-85 · The whole name of a hospital or a centre

- **Given** each of `Hospital Dr. Ficticio`, `Hospital Universitario La Ficticia`,
  `Hospital Pediátrico Dr. Ana B. Ejemplo`, `Centro de Salud Ficticia II`,
  `Hospital Universitario Vall d´Ejemplo`, `Hospital Militar "Dr. Ficticio Ejemplo"`,
  `Hospital Central de la Ficticia «Ejemplo Ulla»`, `Complejo Hospitalario de Ejemplo` and
  `Hospital Virgen del Camino`, followed by a street, a unit, a comma or a full stop
- **When** it is scanned
- **Then** there is one `ORGANIZATION` from the first word (`Hospital`, `Clínica`, `Complejo`,
  `Centro`, `Universidad`, `Instituto`, `Fundación`…) over the capitalized words, the small words
  between them, titles, initials and a name in quotes; it ends before a kind of street (`Avda.`,
  `C/`), a label (`E-mail`, `Tel`) or a unit (`Servicio`, `Unidad`)
- **Test:** `src/detection/domain/recognizers/institution.test.ts` › "DET-85"

#### DET-86 · A kind of place with no name of its own

- **Given** `acude a su Centro de Salud`, `Hospital General Universitario.`, `Centro de Salud Mental`,
  `en el Hospital de Día` and `el hospital ficticio`
- **When** they are scanned
- **Then** there are no entities: every word after the first says what kind of place it is
  (`General`, `Universitario`, `Salud`, `Día`), not which one, or nothing after it is capitalized
- **Test:** `src/detection/domain/recognizers/institution.test.ts` › "DET-86"

### Names given away by their context

The model reads the names it has seen. An uncommon one, in a letter, a signature or a bank movement,
goes unread (`Ficticio Vendedor Ejemplar` has no `B-PER` in any context; `María García López` has in
all of them). The words around it say what it is. A rule beats the model, so it also stops the model
typing the name as an organization. Never validated.

#### DET-87 · A name after a greeting, a closing, a movement or before its ID

- **Given** `Estimada Persona Ficticia Ejemplar:`, `Estimado Sr. Ficticio Ejemplar,`, a name alone in
  the line after `Un saludo,` or `Atentamente,`, `Transferencia de Ficticio Vendedor Ejemplar`,
  `Bizum a Ficticia Ejemplar` and `Persona Ficticia Ejemplar, con NIF …`
- **When** they are scanned
- **Then** there is one `PERSON` over the capitalized words (small words such as `de`, `la`, `y`
  between them), without the title; a name after a greeting may be one word, the others have two to
  five
- **Test:** `src/detection/domain/recognizers/context-name.test.ts` › "DET-87"

#### DET-88 · What is not a name, and the payer of a payroll

- **Given** `Estimados Señores:`, `Estimado cliente,`, `Un saludo,` with `El equipo de atención` or a
  single word below, `Transferencia de fondos`, `Transferencia de Ficticia Energía, S.A.` and
  `Pago a plazos`
- **When** they are scanned
- **Then** there are no entities
- **Given** `Nómina Empresa Ficticia, S.L.` and `Nómina de Ejemplo Ficticio SA`
- **Then** there is one `ORGANIZATION` after `Nómina`, with its legal form; `Nómina del mes` and
  `Nómina Lucía Ficticia` give none: with no legal form it may be a person's payslip (PIP-11)
- **Test:** `src/detection/domain/recognizers/context-name.test.ts` › "DET-88"

## Out of scope / pending

- Names of people and of companies with no label come from the model (`NER`), and so does the
  name of an institution that does not start with one of the words of DET-85. An address with no label and
  no kind of street (`vivo en Mayor 5`), and a town that is not in the list of
  `src/detection/domain/recognizers/place.ts` and has no postcode before it, are not detected.
- Values split across lines, and forms where the label and the value are in different table cells
  (phase 2, `EXT`).
- Not recognized, so **left in sight**: partly masked IBANs, a DNI without its letter or leading
  zero, a contribution account after `C.C.C.` written with dots, cadastral references, licence plates and passports.
- Also left in sight on a payslip, on purpose: the employee number (`Cód. trab.`), the seniority
  date and the job title (spec `NER`, kept fields). Each is weak alone and useful to analyse.
- A postcode or date of birth without a label is also left in sight.
- A remnant has its own token, taken from its own text, so it does not join with the whole value
  in another document.
