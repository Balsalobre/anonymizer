// Repairs of what OCR reads wrong in a way that would hide personal data from detection (spec OCR).
import type { OcrLine, OcrWord, PixelBox } from "./ocr-line.ts";

const USER = /^[A-Za-z0-9._%+-]+$/u;
const DOMAIN = /^[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,24}$/u;

/**
 * The `@` of an e-mail, read as a letter: one character alone between a word shaped like the
 * start of an e-mail and one shaped like a domain becomes `@`, and the three become one word.
 */
export function repairEmails(line: OcrLine): OcrLine {
  const words: OcrWord[] = [];
  let changed = false;
  for (let index = 0; index < line.words.length; index++) {
    const [user, at, domain] = line.words.slice(index, index + 3);
    if (user && at && domain && isEmail(user, at, domain)) {
      words.push({
        text: `${user.text}@${domain.text}`,
        confidence: Math.min(user.confidence, domain.confidence),
        box: union(user.box, domain.box),
        symbols:
          user.symbols.length > 0 && domain.symbols.length > 0
            ? [...user.symbols, { text: "@", box: at.box }, ...domain.symbols]
            : [],
      });
      changed = true;
      index += 2;
    } else if (user) {
      words.push(user);
    }
  }
  return changed ? { ...line, words } : line;
}

function isEmail(user: OcrWord, at: OcrWord, domain: OcrWord): boolean {
  return USER.test(user.text) && [...at.text].length === 1 && DOMAIN.test(domain.text);
}

function union(a: PixelBox, b: PixelBox): PixelBox {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  };
}
