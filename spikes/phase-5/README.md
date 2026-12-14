# Phase 5 spike

Throwaway code behind [spike 0003](../../docs/spikes/0003-ocr-with-tesseract-js.md). It is not part
of the application, its checks or its dependencies; it is kept so the results can be reproduced.

From this folder, with the synthetic PDFs of `test/fixtures/pdf/` mounted read-only:

```sh
docker build -t anonymizer-spike-5 .
docker run --rm --network none -v "$PWD/../../test/fixtures/pdf:/fixtures:ro" anonymizer-spike-5 \
  sh -c "mkdir -p out && bun render.ts && bun ocr.ts 4.0.0_best_int && bun ocr.ts 4.0.0"
```

- `render.ts` draws every page with PDFium as a grey image, clean or "scanned" (skewed, grain,
  speckles, a median filter), and writes the text PDFium reads as the reference.
- `ocr.ts` reads every image with tesseract.js and compares it with the reference.
- `missed.ts <reference> <ocr>` prints the words OCR did not give back exactly.
