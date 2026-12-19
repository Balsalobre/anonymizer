export interface Window {
  /** The line of the whole document where the window starts, from 1. */
  readonly firstLine: number;
  readonly text: string;
}

/** The size of what is sent at a time, and how many lines of a window are repeated in the next. */
export interface WindowSize {
  readonly maxChars: number;
  readonly overlapLines: number;
}

/**
 * Cuts a text into windows of whole lines (spec LLM). A text that fits is one window. A line
 * longer than the window is a window of its own.
 */
export function windowsOf(text: string, { maxChars, overlapLines }: WindowSize): Window[] {
  const lines = text.split("\n");
  if (text.length <= maxChars) return [{ firstLine: 1, text }];
  const windows: Window[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = start;
    let size = 0;
    while (
      end < lines.length &&
      (end === start || size + (lines[end]?.length ?? 0) + 1 <= maxChars)
    ) {
      size += (lines[end]?.length ?? 0) + 1;
      end++;
    }
    windows.push({ firstLine: start + 1, text: lines.slice(start, end).join("\n") });
    if (end >= lines.length) break;
    start = Math.max(start + 1, end - overlapLines);
  }
  return windows;
}
