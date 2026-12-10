# Spike 0002 · Reading the text of a PDF in the right order

- **Date:** 2026-12-10.
- **Phase:** 2. **Code:** [`spikes/phase-2/`](../../spikes/phase-2/) (throwaway, kept for reference).
- **Checks:** [ADR 0013](../adr/0013-pdfium-for-reading-pdfs.md).
- **Environment:** image `oven/bun:1.4.5-debian` pinned by digest, no network. `pdfjs-dist` 6.5.438,
  `@hyzyla/pdfium` 3.0.1, `@embedpdf/pdfium` 2.15.1, Poppler 25.03.0, `pdfkit` 0.21.0.

## Questions

1. Which tools read a PDF under Bun, offline, with the same result twice?
2. Do they put a label and its value together? Postcodes and dates of birth are only detected
   right after their label (`DET`), so the wrong order means personal data in the output.

## Setup

A PDF has no lines or columns: it draws pieces of text at coordinates, in any order. The test page
draws all the labels first and their values later, as many form generators do. It also has labels
above their values, one box per character, letter spacing, two columns of prose and rotated text.

## Results

### 1 · All of them run; order is the difference

| Tool                                 | Label next to value      | `CIF: B123`, letter-spaced | Rotated text    | Time, form page |
| ------------------------------------ | ------------------------ | -------------------------- | --------------- | --------------- |
| PDF.js                               | **No**: all labels first | `C I F : B 1 2 3`          | Kept            | 1.1 s           |
| PDFium, its own text                 | **No**: all labels first | Correct                    | Kept            | 0.8 s           |
| Poppler, `pdftotext -layout`         | Yes                      | Correct                    | Kept            | 18 ms           |
| PDFium, characters and our own lines | Yes                      | Correct                    | Set apart by us | Not measured    |

Most of the time of the first three rows is start-up, except Poppler's. PDFium took 0.3 s to start
in the last setup. Two runs gave the same output in every setup that was checked.

PDF.js also prints warnings unless an optional native canvas package is installed.

### 2 · Positions are enough to rebuild lines

PDFium gives each character with its box and its angle. Sorting by height and then from left to
right gives `Código postal   28013`, with about 30 lines of code.

### 3 · What no tool solves

- **A label above its value:** `NIF del declarante   Apellidos y nombre` on one line, the values on
  the next. Knowing which value belongs to which label needs positions.
- **One box per character:** `8 7 6 5 4 3 2 1 X`, which no rule recognizes as a NIF.

### 4 · Errors and fillable fields

- All three tell a protected PDF from a broken one.
- What a person typed into a fillable field **is not in the page's text** with PDFium. It can be
  found among the annotations of the page, so at least it can be noticed.

## Conclusions

Use PDFium for characters and positions, and build the lines ourselves: see
[ADR 0013](../adr/0013-pdfium-for-reading-pdfs.md).
