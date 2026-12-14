# Text extraction from PDF

- **Code:** EXT
- **Status:** done
- **Last reviewed:** 2026-12-11

## Goal

Read the text of a PDF in the order a person would, because some personal data is only recognized
next to its label (ADR 0013).

## Rules

### What is read

- `.pdf` files, in upper or lower case, besides `.txt` and `.md`.
- All the text on a page, whatever its color or size: hidden text is text.
- A character that PDFium cannot identify becomes `�`.
- Soft hyphens and zero-width characters are dropped, a non-breaking space becomes a space, and
  letters and accents are joined (Unicode NFC). Otherwise a NIF with one of
  them inside would not be found.
- Metadata (author, title) and attachments are not read, and never reach an output.

### Lines and cells

1. Two characters are on the same **line** if their vertical centers are closer than half the
   height of the taller one. Lines go from top to bottom.
2. In a line, characters go from left to right. The gap between two decides what goes between:

   | Gap, compared with the height of the character | What goes between              |
   | ---------------------------------------------- | ------------------------------ |
   | Up to 15 %                                     | Nothing                        |
   | Up to 100 %                                    | One space                      |
   | More                                           | Three spaces: another **cell** |

   Three, because a rule accepts one space inside a value: two cells never make one value.

3. **One box per character:** five or more single characters in a row, at the same distance from
   each other (± 10 % of their height), are joined with no spaces.
4. Text turned 90°, 180° or 270° goes after the rest of the page, with the same rules.

### Labels above their values

In forms, the label is often above the value:

```
Código postal   Provincia
28013           Madrid
```

A postcode or date is also detected when its label is the **whole cell right above** it: in the
previous line with text, however far up, and overlapping horizontally. Labels are the ones in
`DET`. This goes for `NAF` and `CCC` labels too. With no limit on the distance, a number far below a
label may be replaced by mistake: better than leaving personal data in sight.

### Pages

- Each page is processed on its own. In the Markdown, if there is more than one, each starts with
  `<!-- page 2 -->`.
- The report says which pages have no text: `"pagesWithoutText": [2]`.

### Messages

| When                                    | What happens                                                                    |
| --------------------------------------- | ------------------------------------------------------------------------------- |
| Some page has no text                   | `ok renta.pdf: 12 entities (1 not validated); no text on pages 2, 5`            |
| No page has text, not even with OCR     | Document fails: `no text in this PDF, not even with OCR` (spec `OCR`)           |
| It is password-protected                | Document fails: `the PDF is password-protected; save a copy without a password` |
| It cannot be opened                     | Document fails: `not a valid PDF`                                               |
| Some fillable field has a value         | Document fails: `the PDF has fillable fields; print it to a new PDF first`      |
| Over 5 % of a page's characters are `�` | Document fails: `the text of page 3 cannot be read`                             |

- Since phase 5 a page with no text is read by OCR (spec `OCR`); only what OCR cannot read either
  stays in `pagesWithoutText`. Without a recognizer (tests), the message is
  `no text in this PDF; scanned documents are not supported yet`.
- A fillable field is not part of the page's text. Leaving its value out without saying so would
  give a result that looks complete.
- The message of `CLI` becomes `No .txt, .md or .pdf files in: data`.

### Manifest

- It gains `"textExtractor"`: `"pdfium 2.15.1"`, or `"plain-text"` for `.txt` and `.md`.
- `ruleSetVersion` becomes 2, because labels above change what is detected.

## Scenarios

### EXT-01 · Label and value drawn apart

- **Given** a page that draws `NIF` and `Código postal` first, and `12345678Z` and `28013` to their
  right later
- **When** its text is extracted
- **Then** it is `NIF   12345678Z\nCódigo postal   28013`
- **Test:** `src/extraction/domain/layout/lines.test.ts` and `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-01"

### EXT-02 · Spaces

- **Given** letter-spaced text, two cells in one line, and a line whose baselines differ by 1 point
- **When** it is extracted
- **Then** the first has no extra spaces, the cells are three spaces apart, and the line is one
- **Test:** `src/extraction/domain/layout/lines.test.ts` › "EXT-02"

### EXT-03 · One box per character

- **Given** `87654321X` with one character every 14 points
- **When** it is extracted
- **Then** it is `87654321X`, and `a b c d`, with only four characters, keeps its spaces
- **Test:** `src/extraction/domain/layout/lines.test.ts` › "EXT-03"

### EXT-04 · Rotated text

- **Given** a page with a NIF in the margin, turned 90°
- **When** it is extracted
- **Then** it goes after the rest, and the NIF is detected
- **Test:** `src/extraction/domain/layout/lines.test.ts` and `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-04"

### EXT-05 · Label above its value

- **Given** the form above
- **When** it is scanned
- **Then** `28013` is a validated postcode
- **Test:** `test/pdf/labels-above.test.ts` › "EXT-05"

### EXT-06 · Not the label above

- **Given** the same labels, and below them `Madrid   28013`, or a line of other text and then the
  values
- **When** it is scanned
- **Then** there is no postcode
- **Test:** `test/pdf/labels-above.test.ts` › "EXT-06"

### EXT-07 · Invisible characters

- **Given** a NIF with a soft hyphen inside, and a name with its accent as a separate character
- **When** they are extracted
- **Then** the NIF is detected and the accent is joined to its letter
- **Test:** `src/extraction/domain/layout/lines.test.ts` › "EXT-07"

### EXT-08 · Several pages

- **Given** a PDF with one NIF on page 1 and another on page 3, and page 2 blank
- **When** it is processed
- **Then** the Markdown has the three page marks, the report has the page of each NIF and
  `"pagesWithoutText": [2]`, and the message says `no text on pages 2`
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-08", `src/anonymization/application/anonymize-documents.test.ts` › "EXT-08" and `test/cli/command-line.test.ts` › "EXT-08"

### EXT-09 · No text at all

- **Given** a PDF whose only content is a drawing
- **When** it is processed
- **Then** it fails with its message: with OCR, `no text in this PDF, not even with OCR`; without a
  recognizer, the old one
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-09" (without OCR)
  and `src/extraction/infrastructure/ocr/ocr-extractor.test.ts` › "OCR-08 EXT-09" (with OCR)

### EXT-10 · Cannot be opened

- **Given** a protected PDF, a text file called `renta.pdf`, and an empty file
- **When** they are processed
- **Then** each fails with its message, and the other documents of the run are written
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-10" and `test/cli/command-line.test.ts` › "EXT-10"

### EXT-11 · Fillable fields

- **Given** a PDF with a field that has a value, and one with an empty field
- **When** they are processed
- **Then** the first fails with its message and the second is processed
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-11"

### EXT-12 · Unreadable text

- **Given** pages where 5 % and 6 % of the characters cannot be identified
- **When** they are extracted
- **Then** the first has `�` in their place, and the second fails with its message
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-12" (`isUnreadable`)

### EXT-13 · Metadata stays out

- **Given** a PDF whose author is `Persona Ficticia`
- **When** it is processed
- **Then** no output contains it
- **Test:** `src/extraction/infrastructure/pdf/pdfium-extractor.test.ts` › "EXT-13"

### EXT-14 · Same input, same output

- **Given** the two documents of `FIX`
- **When** they are processed twice
- **Then** the outputs match the files in `test/golden/`, and the same NIF has the same token in both
- **Test:** `test/pdf/pdf-documents.test.ts` › "EXT-14"

## Out of scope / pending

- Scanned pages (phase 5) and reading fillable fields.
- Columns of prose: they come out mixed line by line.
- Values split across two lines, such as a long IBAN in a narrow column: not detected (`DET`).
- A label two or more lines above its value, or beside it in a merged cell.
