# Scanned documents

- **Code:** OCR
- **Status:** done
- **Last reviewed:** 2026-12-14

## Goal

Read the pages of a PDF that are images, such as a scanned payslip, so their personal data is
found and replaced like any other (ADR 0018). What OCR reads badly must not reach an output in a
form a person can still read.

## Rules

### Which pages

- A page of a PDF with no text of its own (today in `pagesWithoutText`) is read by OCR. A page with
  text is never read by OCR, even if it also has images.
- Only `.pdf` files. Images (`.png`, `.jpg`) are not inputs yet.

### Before OCR: the image

1. PDFium draws the page at **300 dpi**, in grey.
2. **Specks are removed:** a group of touching dark pixels smaller than **(0.2 mm)²** (6 pixels at
   300 dpi, a quarter of a full stop) is cleared, and a light pixel with at least 7 dark neighbours
   of its 8 is filled. A 3×3 median filter was tried first: it wore down the thin strokes of a
   black-and-white scan, and the NIE of the tax return was read with a wrong letter.
3. **Lines are removed:** horizontal runs of dark pixels at least **1 cm** long (118 pixels), and
   vertical strokes that touch one of them, with a margin of **0.25 mm** (3 pixels) around them
   for the grey border a scan leaves. These are the edges of boxes and tables; read as characters,
   they would split a NIF in boxes into `9|9/9/9|5)…`. Letters do not touch the edges of their
   boxes, so they stay.

### OCR

- tesseract.js with the Spanish data `4.0.0`, which has both of Tesseract's engines: LSTM, which
  reads most text best, and the older legacy one. No cache and no network (ADR 0018).
- Each reading starts a new worker. The legacy engine learns from what it has read; a worker kept
  between pages would read a page differently depending on the pages before it.
- The page is read by the LSTM engine **three times**: upright, turned 90° and turned 270°. A word
  from a turned reading is kept if its confidence is at least the threshold below (60), it has at
  least **4 characters**, and it does not overlap an upright word of at least 60 and **2
  characters**; it is then text turned 90° or 270°, which `EXT` places after the rest of the page.
  Upright words that overlap a kept turned word are dropped: they were the turned text read the
  wrong way. The lengths keep the noise of a turned reading (`e)`, `[6]`) out.
- Each word becomes characters with boxes, flipped so `y` grows upwards, and goes through the same
  lines and cells as a page with text (`EXT`). One box per character works the same way.

### A second reading for doubtful words

The LSTM engine invents characters when they stand far apart, as in a NIF written one character
per box: `99995627E` comes out as `99 9956827E`, with a confidence of 68. The legacy engine reads
each box as a word and gets it right.

- The upright page is also read by the **legacy engine**.
- An LSTM word with a confidence below **75** is replaced by the legacy words inside its box
  (a quarter of its height of slack) when:
  - the legacy engine is sure of all of them: each has at least **85**; or
  - they spell the same characters: two engines agree, and the legacy words split the characters
    where they stand apart, which `EXT` needs to join one box per character. They keep at least
    the confidence of the LSTM word.
- Otherwise the LSTM word stays. The noise the legacy engine reads stays below 85: in the
  fixtures, at most 81.

### After OCR: repairs and unreadable words

- **The `@` of an e-mail:** in a line read by OCR, one character standing alone between a word
  shaped like the start of an e-mail (`[A-Za-z0-9._%+-]+`) and a word shaped like a domain
  (`name.tld`, with a `tld` of 2 to 24 letters) is replaced by `@`, and the three are joined.
  `persona.ficticia Q example.com` becomes `persona.ficticia@example.com`, which `DET` finds.
- **Unreadable words:** a word with a confidence below **60** is not written: it becomes
  `<UNREADABLE>`. What we could not read we cannot check, and a person might still read it. The
  threshold is checked against the fixtures; changing it changes golden files.
- Repairs come before unreadable words: a repaired e-mail is kept even if the lone character had a
  low confidence.

### Report, manifest and messages

- The report gains `"pagesReadByOcr": [1, 2]` and `"unreadableWords": 3` (over all pages).
  `pagesWithoutText` keeps the pages where OCR found no readable word either.
- When some page was read by OCR, the manifest's `textExtractor` is
  `"pdfium 2.15.1; tesseract.js 7.0.0, spa 4.0.0, ocr rules 1"`. `ocr rules` is the
  version of the steps above, and goes up when one of them changes. Otherwise it stays
  `"pdfium 2.15.1"`, so a PDF with text does not change when tesseract.js does.

| When                         | What happens                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| Some page was read by OCR    | `ok nomina.pdf: 12 entities (1 not validated); read by OCR: pages 1, 2; 3 unreadable words` |
| One unreadable word          | `…; 1 unreadable word`                                                                      |
| No unreadable words          | The same, without `; 3 unreadable words`                                                    |
| Also pages with no text      | `; no text on pages 3` goes before `; read by OCR`                                          |
| No readable word on any page | Document fails: `no text in this PDF, not even with OCR`                                    |

## Scenarios

### OCR-01 · A scanned payslip

- **Given** `payslip-scanned.pdf` (`FIX`): the payslip as a light scan
- **When** it is processed
- **Then** the NIF, CIF, IBAN, NAF, phone and e-mail have the same tokens as in `payslip.pdf`, and
  the report has `"pagesReadByOcr": [1]`
- **Test:** `test/pdf/scanned-documents.test.ts` › "OCR-01"

### OCR-02 · Only the pages without text

- **Given** a PDF whose page 1 has text and page 2 is an image
- **When** it is processed
- **Then** only page 2 is read by OCR, and the message says `read by OCR: pages 2`
- **Test:** `src/extraction/infrastructure/ocr/ocr-extractor.test.ts` › "OCR-02",
  `src/anonymization/infrastructure/cli/cli.test.ts` › "OCR-02" (message) and
  `test/cli/command-line.test.ts` › "OCR-02" (the scanned payslip through the command)

### OCR-03 · Speckles

- **Given** a page with 4 % of its pixels turned black or white
- **When** its specks are removed and it is read by OCR
- **Then** it reads the same words as the clean page
- **Test:** `src/extraction/domain/ocr/image.test.ts` › "OCR-03" (filter) and `test/pdf/scanned-documents.test.ts` › "OCR-03"

### OCR-04 · A NIF in boxes

- **Given** the tax return as a scan, with its NIF one character per box
- **When** it is processed
- **Then** the box edges are gone, the NIF has the same token as in the payslip, and its digits
  are nowhere in the output, not even with spaces between them
- **Test:** `src/extraction/domain/ocr/image.test.ts` › "OCR-04" (lines) and `test/pdf/scanned-documents.test.ts` › "OCR-04"

### OCR-05 · The `@` read as a letter

- **Given** the OCR words `Correo`, `persona.ficticia`, `Q`, `example.com` on one line
- **When** they are repaired
- **Then** the line is `Correo persona.ficticia@example.com`, and `Ver anexo 3 de 5` is not changed
- **Test:** `src/extraction/domain/ocr/repairs.test.ts` › "OCR-05"

### OCR-06 · Text turned in the margin

- **Given** the tax return as a scan, with `Declarante: 99995627E` turned 90° in the margin
- **When** it is processed
- **Then** that NIF is found and replaced, and the noise the upright reading made of it is not in
  the output
- **Test:** `src/extraction/domain/ocr/words.test.ts` › "OCR-06" (merge) and `test/pdf/scanned-documents.test.ts` › "OCR-06"

### OCR-07 · Unreadable words

- **Given** OCR words with confidence 59 and 60
- **When** the page is built
- **Then** the first is `<UNREADABLE>`, the second is kept, and `unreadableWords` counts 1, in the
  report and in the message (`1 unreadable word`)
- **Test:** `src/extraction/domain/ocr/words.test.ts` › "OCR-07",
  `src/anonymization/application/anonymize-documents.test.ts` › "OCR-07" (report) and
  `src/anonymization/infrastructure/cli/cli.test.ts` › "OCR-07" (message)

### OCR-08 · Nothing to read

- **Given** a PDF whose only page is a blank image, and one whose only content is a drawing
- **When** they are processed
- **Then** both fail with `no text in this PDF, not even with OCR`, and `EXT-09` gets this
  message instead of the old one
- **Test:** `src/extraction/infrastructure/ocr/ocr-extractor.test.ts` › "OCR-08"

### OCR-09 · Offline

- **Given** the `offline` service, which has no network
- **When** a scanned PDF is processed
- **Then** it is read: code and data come from `node_modules`
- **Test:** `test/pdf/scanned-documents.test.ts` › "OCR-09" (the whole suite runs with `network_mode: none`)

### OCR-10 · Same input, same output

- **Given** the scanned fixtures
- **When** they are processed twice
- **Then** the outputs match the files in `test/golden/pdf/`, and the manifest has the OCR in
  `textExtractor`
- **Test:** `test/pdf/scanned-documents.test.ts` › "OCR-10"

### OCR-11 · A second reading for doubtful words

- **Given** the LSTM words `99` and `9956827E` (68) and the legacy words `9`, `9`, `9`, `9`, `5`,
  `6`, `2`, `7`, `E` in their boxes
- **When** the doubtful words are read again
- **Then**:
  - with every legacy word at 85 or more, the line has the nine legacy words;
  - with a legacy word below 85, a word whose legacy reading spells other characters
    (`9956827E` against `995627E`) stays, and one that spells the same (`99`) takes the legacy
    words, at least as sure as the LSTM word;
  - an LSTM word of 75 or more, or one with no legacy word in its box, stays
- **Test:** `src/extraction/domain/ocr/reread.test.ts` › "OCR-11" and
  `test/pdf/scanned-documents.test.ts` › "OCR-04"

## Out of scope / pending

- Images as inputs (`.png`, `.jpg`), and pages that have both text and a scanned image.
- A page scanned upside down (180°): it comes out as unreadable words.
- Handwriting, stamps and signatures.
- Native Tesseract, if speed is ever a problem (ADR 0018). Today a page takes about 5 s: three
  LSTM readings and a legacy one, each with a new worker.
- A short noise word left by a table edge (`_` after an amount in the scanned payslip).
