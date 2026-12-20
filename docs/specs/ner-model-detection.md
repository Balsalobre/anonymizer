# Model-based detection

- **Code:** NER
- **Status:** done
- **Last reviewed:** 2026-12-15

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

### What a model's entity cannot be

The model tags too much on forms: a job title in capitals (`FULLSTACK DEVELOPER`, after `Puesto`)
or a heading (`Centro de trabajo`) becomes an `ORGANIZATION`. Hiding them leaks nothing, but it
hides data to analyse and fills the report with false entities. And a value found once is now hidden
wherever it is written (ADR 0020, spec `DET`), so a false entity costs more. Five checks run on each
model entity, in this order, before overlaps are resolved:

1. **Whole words.** The model reads pieces of words, and sometimes tags only some of them: `MINO`
   inside `PALOMINO`, `Pine` for `Pineda`. An entity that starts or ends inside a word (a letter or
   digit on both sides of its edge) grows to the edges of that word, so no piece of a word is left
   in sight, and the value repeated elsewhere is the whole word.
2. **One line, one entity.** A model entity that crosses a line break is cut at each one, without
   spaces at either end, and each piece is judged on its own. Form fields do not run on to the next
   line, and judging the whole would let a heading on one line drop a name on the line above.
3. **A name does not end in lower case.** A piece whose last word has letters and none of them in
   capitals (`Centro de trabajo`, `Aportación de la empresa`) is dropped. Names and organizations end
   with a capitalized word, or one all in capitals (`Banco de España`, `GARCIA PEREZ`).
4. **A legal form alone is not an organization.** An `ORGANIZATION` piece whose letters, without
   dots, spaces or commas, are only a legal form (`SL`, `SA`, `SLU`, `SAU`, `SLL`, `SLNE`, `SC`,
   `SCOOP`, `CB`) or a single letter (`.L.`) is dropped. With the name before it, it is kept
   (`Ficticia Energía, S.L.`).
5. **Kept fields.** After the labels `puesto`, `puesto de trabajo`, `puesto trabajo`, `categoría`,
   `categoría profesional`, `grupo profesional` and `ocupación`, the value, taken as for names in
   spec `DET` (the rest of the line or cell, the label starting its line or cell), is a **kept
   field**: a model entity inside it is dropped. Rules still apply there, so a NIF in it is hidden.

The pieces of 2 keep the model's type; each gets its own token, as a remnant does.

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

### NER-09 · An entity across lines

- **Given** the text `Trabajador/a   FICTICIA EJEMPLAR, PERSONA\nCentro de trabajo   1`, and a
  model that finds one `PERSON` from `FICTICIA` to `trabajo`
- **When** it is scanned
- **Then** there is one `PERSON` covering `FICTICIA EJEMPLAR, PERSONA`, and `Centro de trabajo` is in
  sight
- **Test:** `src/detection/application/detectors.test.ts` › "NER-09"

### NER-10 · A heading is not a name

- **Given** model entities over `Centro de trabajo`, `Aportación de la empresa`, `Banco de España`,
  `GARCIA PEREZ` and `Gestoría Ficticia Asesores, S.L.`
- **When** they are checked
- **Then** the first two are dropped and the other three are kept
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-10"

### NER-11 · A job title is kept

- **Given** `Puesto trabajo   FULLSTACK DEVELOPER   Cód. trab.   430`, `Categoría: TÉCNICO SUPERIOR` and
  `Puesto: Analista 12345678Z`, and a model that finds an `ORGANIZATION` in each value
- **When** it is scanned
- **Then** no `ORGANIZATION` is found, and the `NIF` in the third is found as before
- **Test:** `src/detection/application/detectors.test.ts` › "NER-11"

### NER-12 · An entity inside a word

- **Given** the text `Por potencia   26,36 €   LUPE FICTICIA PALOMINO` and a model that finds a
  `PERSON` in `MINO`; and the text `Lyla Ejemplo Pineda   Contador: 1` and a model that finds a
  `PERSON` in `Lyla Ejemplo Pine`
- **When** it is scanned
- **Then** the first `PERSON` covers `PALOMINO` and the second covers `Lyla Ejemplo Pineda`
- **Test:** `src/detection/application/detectors.test.ts` › "NER-12"

### NER-13 · A legal form alone

- **Given** model `ORGANIZATION` entities over `S.L.`, `S.A`, `.L.`, `s.l.u.`, `SCOOP` and
  `Ficticia Energía, S.L.`
- **When** they are checked
- **Then** the first five are dropped and the last one is kept
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-13"

### NER-14 · A hospital unit is not an organization

- **Given** model `ORGANIZATION` entities over `Servicio de Urgencias del Hospital Ficticio Ejemplo`,
  `UCI`, `Medicina Interna`, `Unidad de Nefrología`, `Clínica Ficticia de Ejemplo` and
  `Banco Ficticio, S.A.`
- **When** they are checked
- **Then** the first is cut to `Hospital Ficticio Ejemplo`, the next three are dropped and the last
  two are kept
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-14"

### NER-15 · An eponym or a test acronym is not a person

- **Given** model `PERSON` entities over `Ziehl Neelsen` (after `Tinción de`), `Foley` (after
  `sonda de`), `TAC`, a name after `Grado IV de`, `Crohn`, `Lucía Ficticia Ejemplo` and `Ramos`
  (after `hija de`)
- **When** they are checked
- **Then** only `Lucía Ficticia Ejemplo` and `Ramos` are kept
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-15"

### NER-16 · A title, a label or a letter alone

- **Given** model entities over `Dra.`, `H`, `Correo Electrónico`, `Email` and `Dra. Ana Ficticia`
- **When** they are checked
- **Then** only `Dra. Ana Ficticia` is kept
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-16"

### NER-17 · An organization grows over a hyphen and its legal form

- **Given** model `ORGANIZATION` entities over `Ficti` in `Ficti-Ejemplar`, `Ejemplo` in
  `Ejemplo S.A.` and `Ficticia` in `Ficticia, SA.`, and a model `PERSON` over `Ejemplo` in
  `Tinción de Ziehl-Ejemplo`
- **When** they are checked
- **Then** the organizations grow to `Ficti-Ejemplar`, `Ejemplo S.A.` and `Ficticia, SA.`; the
  person does not grow over the hyphen, which would join an eponym to a name and keep it
- **Test:** `src/detection/domain/ner/ner.test.ts` › "NER-17"

The words of medicine are lists in `src/detection/domain/ner/clinical.ts`. An eponym there is
never a Spanish surname; a surname that is also an eponym (`Paget`, `Murphy`) is dropped only after
a noun of medicine and `de` (`enfermedad de Paget`). Measured on MEDDOCAN (`make eval`, see
`docs/backlog.md`).

## Out of scope / pending

- A name written with its last word in lower case (`Ana García de la torre`) is dropped by NER-10.
  The model misses most of those anyway; a name after a label is still found by the rule (`DET`).
- A real name written inside a kept field is left in sight, unless a rule finds it.
- An organization written with a lower-case ending (`Ficticia asesores`, `Empresa Ficticia, s.l.`)
  is dropped by NER-10 too; after `Empresa`, `Razón social` or `Pagador` the rule still finds it.

- Addresses, places and dates found by the model.
- Names written all in lower case (`lucia fernandez`): the model misses most of them.
- Measuring recall on Spanish text: the model can miss a name.
