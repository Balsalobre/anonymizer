# Spike 0003 · OCR with tesseract.js, offline, under Bun

- **Date:** 2026-12-14.
- **Phase:** 5. **Code:** [`spikes/phase-5/`](../../spikes/phase-5/) (throwaway, kept for reference).
- **Checks:** [ADR 0018](../adr/0018-tesseract-js-for-ocr.md).
- **Environment:** image `oven/bun:1.4.5-debian` pinned by digest, no network. `tesseract.js`
  7.0.0 (`tesseract.js-core` 7.0.0), `@tesseract.js-data/spa` 1.0.0, `@embedpdf/pdfium` 2.15.1.
  Intel i5-11400F (6 cores), Docker Desktop with 12 CPUs and 7.7 GB.

## Questions

1. Does tesseract.js run under Bun with no network, its code and Spanish data installed by the
   package manager?
2. Is the output the same twice, in the same worker and in a new one?
3. Does it read our synthetic documents well enough for detection, clean and "scanned"?
4. How long does a page take, and how much memory?

## Setup

The two synthetic PDFs (`payslip.pdf`, `tax-return.pdf`, three pages) are drawn by PDFium as grey
images, in these variants: clean at 300 and 400 dpi; skewed 0.8°; "light" scan (skew, grain,
0.5 % speckles) at 300 and 200 dpi; "heavy" scan (4 % speckles), with and without a 3×3 median
filter before OCR. The text PDFium reads from the same page is the reference.

The useful measure is **word recall**: the share of the reference's words of 4 or more characters
that come out exactly. Detection needs exact words. The character error rate is also printed, but
it counts a different reading order as errors, so it says little here.

## Results

### 1 · It runs offline

The worker starts in about 0.2 s with `langPath` pointing at the data inside `node_modules`,
`cacheMethod: "none"` and no network. Code (WebAssembly) and data are pinned by the lockfile, like
any other dependency; nothing is downloaded at run time or at image build time.

### 2 · Same output twice

The words, their boxes and their confidences have the same hash in the same worker and in a new
worker, for every image.

### 3 · Quality

| Variant                 | Payslip | Tax return p1 | Tax return p2 |
| ----------------------- | ------- | ------------- | ------------- |
| Clean, 300 dpi          | 0.98    | 0.86          | 0.96          |
| Skewed 0.8°             | 0.98    | 0.90          | 0.96          |
| Light scan, 300 dpi     | 0.95    | 0.86          | 0.88          |
| Light scan, 200 dpi     | 0.97    | 0.86          | 0.90          |
| Heavy scan              | 0.44    | 0.41          | 0.39          |
| Heavy scan + median 3×3 | 0.98    | 0.86          | 0.96          |

The two Spanish data sets in the package (`4.0.0`, 8.4 MB, and `4.0.0_best_int`, 2.1 MB) gave the
same recall. 400 dpi did not read better than 300.

What was missed is what matters, because each miss is a value that detection does not see:

- **A NIF in boxes,** one character per box, comes out as `9|9/9/9|5)6)2|7]|E|`: the box edges
  are read as characters. A person reads the NIF; no rule finds it.
- **The `@` of an e-mail** is read as `Q`, `Y` or `8` at every resolution:
  `persona.ficticia Q example.com`. The local part survives.
- **Text turned 90°** in the margin (`Declarante: 99995627E`) is not read; it becomes a few
  letters of noise. Nothing leaks, but the page is incomplete.
- Accents on capitals are sometimes lost (`DECLARACION`).

### 4 · Time and memory

0.5 to 1 s per clean page at 300 dpi, 2 to 3 s for a heavy scan without filter, in one worker.
About 170 MB of memory for the whole process.

## Conclusions

tesseract.js answers questions 1, 2 and 4 without reservations: see
[ADR 0018](../adr/0018-tesseract-js-for-ocr.md). On question 3 it reads typed documents well, and a
median filter takes care of speckles. The misses above are not about tesseract.js against the
native program (it is the same engine); they are cases the `OCR` spec has to cover: boxes, the `@`,
rotated text and words read with low confidence.
