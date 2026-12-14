# ADR 0018 · tesseract.js for OCR

- **Status:** Accepted (2026-12-14), amended the same day after building it (see the end).
- **Related:** [ADR 0013](0013-pdfium-for-reading-pdfs.md),
  [ADR 0003](0003-deterministic-typed-pipeline.md), [spike 0003](../spikes/0003-ocr-with-tesseract-js.md),
  spec `OCR` (phase 5).

## Context

Today a page without a text layer is listed in `pagesWithoutText`, and a PDF with no text at all is
refused: scanned documents are not supported. Phase 5 reads them with OCR. PDFium already draws a
page as an image (ADR 0013), and our layout functions already turn words with positions into lines,
so what is missing is the engine that turns an image into words with positions.

What we ask of it, as of every step (ADR 0003): local, offline, the same output for the same input,
and a version the manifest can record. And, as with PDFium, as little exposure as possible to files
from strangers.

## Options

1. **tesseract.js** (Apache-2.0): Tesseract 5 compiled to WebAssembly, with its Spanish data as an
   npm package.
   - ✔ It runs inside the WebAssembly sandbox, like PDFium: a malicious image that exploits a bug
     cannot touch files. Code and data are pinned by the lockfile, the same bytes everywhere.
     Words come with boxes and confidences.
   - ✘ Slower than the native program. It runs in a worker, which has to be told where its files
     are so it never tries to download them.
2. **Native Tesseract** (`apt install tesseract-ocr`), called as a program.
   - ✔ The fastest, and the most used.
   - ✘ What ADR 0013 turned down with Poppler: C++ code running on files from strangers outside any
     sandbox, and a version that comes from Debian's packages, so pinning it takes extra work.
3. **OCR models in ONNX** (PaddleOCR) on the ONNX Runtime the NER already uses.
   - ✔ Often better on noisy scans.
   - ✘ Detection and recognition need pre- and post-processing that we would write and test
     ourselves: a project of its own.

## Decision

**Option 1, tesseract.js**, with the `4.0.0_best_int` Spanish data (2.1 MB; the same recall as the
8.4 MB set in the spike), LSTM engine only, `langPath` inside `node_modules` and no cache. Pages
are drawn by PDFium at 300 dpi and cleaned with a 3×3 median filter before OCR. Its words go
through the same layout functions as PDFium's characters.

Spike 0003 checked it: it runs under Bun with no network, gives the same words, boxes and
confidences twice, and reads a page in 0.5 to 1 s with about 170 MB of memory.

## Consequences

- ✔ Scanned pages are read with no new service, no native code and no download at run time.
- ✔ The manifest records the engine and data versions; changing them changes golden files.
- ✘ The spike found misses that would leave personal data readable: characters in boxes read with
  the edges (`9|9/9/9|5)…`), the `@` of an e-mail read as a letter. The `OCR` spec covers them
  before any scanned page reaches an output.
- ✘ Text turned 90° is not read. Pages with rotated text are reported as incomplete, not silently
  passed. (Changed by the amendment: spec `OCR` reads each page turned too.)
- Native Tesseract stays as the alternative if speed becomes a problem; the extractor port does
  not change.

## Amendment (2026-12-14): two engines, and no median filter

Building spec `OCR` on the scanned fixtures changed three things of the decision above.

- **Data `4.0.0` and the legacy engine.** The LSTM engine read the NIF of the tax return, one
  character per box, as `99 9956827E`: it invents characters when they stand far apart. Raising
  the threshold of unreadable words would have hidden it, and also a repaired e-mail and amounts
  that were read right. Tesseract's older legacy engine reads each box as a word and gets it
  right, so the upright page is read a second time with it, and only the words the LSTM engine
  doubts are replaced (spec `OCR`, `OCR-11`). The legacy engine is only in the `4.0.0` data
  (8.4 MB), which is now used for both engines; `4.0.0_best_int` (2.1 MB) has only the LSTM one.
- **One worker per reading.** The legacy engine learns from what it reads. A worker kept from one
  page to the next would read a page differently depending on the pages before it, so each
  reading starts a new worker. With three LSTM readings (upright and turned) and a legacy one, a
  page takes about 5 s instead of 0.5 to 1 s. Native Tesseract is still the way out if that
  becomes a problem.
- **No median filter.** On a black-and-white scan, the 3×3 median filter wore thin strokes down,
  and a letter of the NIE was read wrong. Specks are removed by size instead: groups of dark pixels
  smaller than (0.2 mm)², and light holes inside dark strokes.

One risk to watch: under Bun, tesseract.js picks its WebAssembly build with relaxed SIMD, which may
round differently on other processors. The golden files of the scanned fixtures run in CI; if they
differ there, the build can be pinned.
