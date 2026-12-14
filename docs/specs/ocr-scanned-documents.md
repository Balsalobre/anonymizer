# Scanned documents

- **Code:** OCR
- **Status:** proposed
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
2. A **3×3 median filter** removes speckles.
3. **Lines are removed:** horizontal runs of dark pixels at least **1 cm** long (118 pixels), and
   vertical strokes that touch one of them. These are the edges of boxes and tables; read as
   characters, they would split a NIF in boxes into `9|9/9/9|5)…`. Letters do not touch the edges
   of their boxes, so they stay.

### OCR

- tesseract.js, Spanish data `4.0.0_best_int`, LSTM engine only, one worker, no cache and no
  network (ADR 0018).
- The page is read **three times**: upright, turned 90° and turned 270°. A word from a turned
  reading is kept if its confidence is at least the threshold below and it does not overlap a
  kept upright word; it is then text turned 90° or 270°, which `EXT` places after the rest of the
  page. Upright words that overlap a kept turned word are dropped: they were the turned text read
  the wrong way.
- Each word becomes characters with boxes, flipped so `y` grows upwards, and goes through the same
  lines and cells as a page with text (`EXT`). One box per character works the same way.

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
  `"pdfium 2.15.1; tesseract.js 7.0.0, spa 4.0.0_best_int, ocr rules 1"`. `ocr rules` is the
  version of the steps above, and goes up when one of them changes. Otherwise it stays
  `"pdfium 2.15.1"`, so a PDF with text does not change when tesseract.js does.

| When                         | What happens                                                              |
| ---------------------------- | ------------------------------------------------------------------------- |
| Some page was read by OCR    | `ok nomina.pdf: 12 entities; read by OCR: pages 1, 2; 3 unreadable words` |
| No unreadable words          | The same, without `; 3 unreadable words`                                  |
| No readable word on any page | Document fails: `no text in this PDF, not even with OCR`                  |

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
- **Test:** `src/extraction/infrastructure/ocr/ocr-extractor.test.ts` › "OCR-02"

### OCR-03 · Speckles

- **Given** a page with 4 % of its pixels turned black or white
- **When** it goes through the median filter and OCR
- **Then** it reads the same words as the clean page
- **Test:** `src/extraction/domain/ocr/image.test.ts` › "OCR-03" (filter) and `test/pdf/scanned-documents.test.ts` › "OCR-03"

### OCR-04 · A NIF in boxes

- **Given** the tax return as a scan, with its NIF one character per box
- **When** it is processed
- **Then** the box edges are gone, the NIF is `99995627E` and it has the same token as in the
  payslip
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
- **Then** the first is `<UNREADABLE>`, the second is kept, and `unreadableWords` counts 1
- **Test:** `src/extraction/domain/ocr/words.test.ts` › "OCR-07"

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

## Out of scope / pending

- Images as inputs (`.png`, `.jpg`), and pages that have both text and a scanned image.
- A page scanned upside down (180°): it comes out as unreadable words.
- Handwriting, stamps and signatures.
- Native Tesseract, if speed is ever a problem (ADR 0018).
