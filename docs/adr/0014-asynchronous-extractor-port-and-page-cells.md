# ADR 0014 · An asynchronous extractor port, and cells in the page

- **Status:** Accepted (2026-12-11).
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md),
  [ADR 0007](0007-hexagonal-architecture.md), [ADR 0013](0013-pdfium-for-reading-pdfs.md), spec
  `EXT`.

## Context

Reading PDFs (ADR 0013) broke two assumptions of phase 1:

1. **The extractor port was synchronous, took only bytes and was one per run.** PDFium starts
   asynchronously (WebAssembly), the reader depends on the kind of file, and the manifest must say
   which reader was used.
2. **A page was only its text.** Some personal data is recognized by a label **above** it, in
   another line, and that needs to know where the cells of the page are.

## Decision

### The port

`TextExtractor.extract({ name, bytes })` returns a `Promise` of an `Extraction`: the `Document`, the
name of what read it (`plain-text`, `pdfium 2.15.1`) and the pages that came out with no text. A
small function of the application, `extractorByExtension`, picks the extractor from the file name,
and `main.ts` wires it. PDFium starts the first time a PDF is read, never for `.txt` files.

The alternative was to keep the port synchronous and start PDFium in `main.ts` before anything
else. It changes less today, but every run would pay for WebAssembly even with no PDFs, and OCR
(phase 5) is asynchronous by nature, so the port would change again.

### The page

A `Page` keeps its `text` and may carry `cells`: where each one is in the text and the whole text
of the cell right above it. Recognizers receive a `Context` with `labelAbove(offset)`. Only the
four that depend on a label (`labelMatcher`) use it: first the text just before the value, as
before, and then the cell above.

The alternatives were to write the label into the text before the value (the Markdown would have
words that are not in the document, and offsets would stop matching it) and to give every
recognizer the geometry (it mixes layout and rules in eleven places, and leaves `.txt` out).

## Consequences

- `scan` and `anonymizeDocuments` are `async`. Documents are still all scanned before anything is
  written.
- A page from plain text has no cells and behaves as in phase 1. `ruleSetVersion` is 2 because
  labels above change what is detected on PDFs.
- OCR can produce the same cells from words with positions, through the same `layOut`.
- A recognizer that needs layout beyond labels will have to extend `Context`, not the `Page`.
