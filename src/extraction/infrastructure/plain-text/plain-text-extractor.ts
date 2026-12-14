import { err, ok } from "../../../shared/result.ts";
import type { TextExtractor } from "../../application/ports.ts";

/** A `.txt` or `.md` file in UTF-8: a document with one page. */
export const plainTextExtractor: TextExtractor = {
  async extract({ bytes }) {
    try {
      // `fatal` rejects invalid bytes instead of replacing them. It also drops the byte order mark.
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      return ok({
        document: { pages: [{ number: 1, text }] },
        extractor: "plain-text",
        pagesWithoutText: [],
        pagesReadByOcr: [],
        unreadableWords: 0,
      });
    } catch {
      return err("not valid UTF-8");
    }
  },
};
