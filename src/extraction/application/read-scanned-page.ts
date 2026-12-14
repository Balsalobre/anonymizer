import {
  despeckle,
  type Grey,
  removeLines,
  turnClockwise,
  turnCounterclockwise,
} from "../domain/ocr/image.ts";
import { rereadDoubtful } from "../domain/ocr/reread.ts";
import { type ReadPage, readPage } from "../domain/ocr/words.ts";
import type { TextRecognizer } from "./ports.ts";

/** Changes when one of the steps of spec OCR changes: it goes in the manifest. */
export const OCR_RULES_VERSION = 1;

/** Lines from 1 cm long are edges of boxes and tables (spec OCR). */
const LINE_CM = 1;
/** Ink smaller than this is a speck, not part of a character: 0.2 mm across, a quarter of a full stop. */
const SPECK_MM = 0.2;
/** What is left of a drawn line, around it (1/4 mm). */
const LINE_MARGIN_MM = 0.25;

/** Reads a page that is an image: cleans it, reads it upright and turned, and keeps the best. */
export async function readScannedPage(
  recognizer: TextRecognizer,
  image: Grey,
  dpi: number,
): Promise<ReadPage> {
  const clean = removeLines(
    despeckle(image, Math.ceil(((SPECK_MM / 25.4) * dpi) ** 2)),
    Math.round((LINE_CM / 2.54) * dpi),
    Math.round((LINE_MARGIN_MM / 25.4) * dpi),
  );
  const [upright = [], clockwise = [], counterclockwise = []] = await recognizer.recognize(
    [clean, turnClockwise(clean), turnCounterclockwise(clean)],
    "lstm",
  );
  const [legacy = []] = await recognizer.recognize([clean], "legacy");
  return readPage(
    [
      { quarterTurns: 0, lines: rereadDoubtful(upright, legacy) },
      { quarterTurns: 1, lines: clockwise },
      { quarterTurns: 3, lines: counterclockwise },
    ],
    clean,
    dpi,
  );
}
