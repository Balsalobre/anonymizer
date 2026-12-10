# ADR 0013 · PDFium for reading PDFs, and our own reading order

- **Status:** Accepted (2026-12-10).
- **Related:** [spike 0002](../spikes/0002-reading-pdf-text.md),
  [ADR 0005](0005-layered-detection.md), [ADR 0008](0008-synthetic-fixtures-only.md), specs `EXT`
  and `FIX`.

## Context

A PDF has no lines or columns: it draws pieces of text at coordinates, in any order. A form may
draw all its labels first and their values later. That matters here more than in most tools,
because some personal data is only recognized right after its label: in the wrong order, `28013`
is just a number, and it stays in the output.

So the question is not only which library reads text, but **who decides the reading order**.

## Options

1. **PDF.js** (`pdfjs-dist`, Apache-2.0), Mozilla's. The best known, all JavaScript.
   - ✔ No native or WebAssembly code. Gives positions.
   - ✘ Positions are per fragment, and letter-spaced text comes out as `C I F`. 38 MB, and it
     expects a native canvas package for anything beyond text.
2. **Poppler** (`pdftotext -layout`, GPL), as a program inside the container.
   - ✔ The fastest, and the best order without any work from us.
   - ✘ The order is decided by a black box we cannot explain or fix. A C++ parser running
     directly on files from strangers. Its version comes from Debian's packages, so pinning it for
     repeatable output takes extra work.
3. **MuPDF** (`mupdf`). Very good, but its AGPL license reaches whoever distributes or serves this
   tool, which is MIT.
4. **PDFium** (`@embedpdf/pdfium`, MIT), Chrome's engine compiled to WebAssembly, with **our own
   reading order**.
   - ✔ One position per character. It runs inside the WebAssembly sandbox: a malicious PDF that
     exploits a bug in it cannot touch files. It also **draws pages**, which OCR (phase 5) and the
     side-by-side view (phase 4) will need.
   - ✘ A low-level C API, with memory to free by hand. The package has a small team behind it.

## Decision

**Option 4.** The PDFium adapter gives characters with their positions, and nothing else. Turning
them into lines is a **pure function of ours**: explainable, tested without PDFs, and the same for
OCR, which also gives words with positions.

To draw the synthetic documents (ADR 0008): **`pdfkit`** (MIT), as a development dependency. The
alternative, `pdf-lib`, has not been released since 2021.

## Consequences

- This is the project's first runtime dependency, pinned and checked by `make audit`.
- Reading order is our responsibility. It assumes forms: two columns of prose come out mixed line
  by line.
- If the package is abandoned, `@hyzyla/pdfium` has the same engine, behind the same port.
- The PDFium version can change an output, so the manifest records it.
