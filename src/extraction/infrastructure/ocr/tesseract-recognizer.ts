// OCR with tesseract.js: Tesseract compiled to WebAssembly, Spanish data from node_modules, no
// network and no cache (ADR 0018).
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createWorker, OEM } from "tesseract.js";
import type { OcrEngine, TextRecognizer } from "../../application/ports.ts";
import type { Grey } from "../../domain/ocr/image.ts";
import type { OcrLine, PixelBox } from "../../domain/ocr/ocr-line.ts";

/** The versions of the package and of its data: they can change an output. */
export const TESSERACT_VERSION = "7.0.0";
/** Has both engines: `4.0.0_best_int` has only the LSTM one. */
const DATA = "4.0.0";

const LANGUAGES = join(
  dirname(createRequire(import.meta.url).resolve("@tesseract.js-data/spa/package.json")),
  DATA,
);

const ENGINES: Readonly<Record<OcrEngine, OEM>> = {
  lstm: OEM.LSTM_ONLY,
  legacy: OEM.TESSERACT_ONLY,
};

interface Bbox {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

export function tesseractRecognizer(): TextRecognizer {
  return {
    version: `tesseract.js ${TESSERACT_VERSION}, spa ${DATA}`,
    async recognize(images, engine) {
      // One worker per call: it starts in a fraction of a second, and a run leaves nothing behind.
      const worker = await createWorker("spa", ENGINES[engine], {
        langPath: LANGUAGES,
        cacheMethod: "none",
        gzip: true,
      });
      try {
        const read: OcrLine[][] = [];
        for (const image of images) {
          const { data } = await worker.recognize(
            Buffer.from(pgm(image)),
            {},
            { blocks: true, text: false },
          );
          read.push(
            (data.blocks ?? []).flatMap((block) =>
              block.paragraphs.flatMap((paragraph) =>
                paragraph.lines.map((line) => ({
                  box: boxOf(line.bbox),
                  words: line.words
                    .filter((word) => word.text.trim() !== "")
                    .map((word) => ({
                      text: word.text,
                      confidence: word.confidence,
                      box: boxOf(word.bbox),
                      symbols: word.symbols.map((symbol) => ({
                        text: symbol.text,
                        box: boxOf(symbol.bbox),
                      })),
                    })),
                })),
              ),
            ),
          );
        }
        return read;
      } finally {
        await worker.terminate();
      }
    },
  };
}

function boxOf({ x0, y0, x1, y1 }: Bbox): PixelBox {
  return { left: x0, top: y0, right: x1, bottom: y1 };
}

/** A grey image as PGM, which Tesseract reads with no image library. */
function pgm({ width, height, pixels }: Grey): Uint8Array {
  const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const file = new Uint8Array(header.length + pixels.length);
  file.set(header);
  file.set(pixels, header.length);
  return file;
}
