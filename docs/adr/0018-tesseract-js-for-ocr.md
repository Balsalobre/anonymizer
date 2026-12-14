# ADR 0018 · tesseract.js for OCR

- **Status:** Accepted (2026-12-14).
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
  passed.
- Native Tesseract stays as the alternative if speed becomes a problem; the extractor port does
  not change.
