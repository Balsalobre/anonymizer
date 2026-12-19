import { describe, expect, test } from "bun:test";
import { windowsOf } from "./windows.ts";

const lines = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`); // 6 or 7 characters each

describe("LLM-35 a long document, in windows", () => {
  test("LLM-35 a text that fits is one window", () => {
    expect(windowsOf("a\nb", { maxChars: 100, overlapLines: 1 })).toEqual([
      { firstLine: 1, text: "a\nb" },
    ]);
  });

  test("LLM-35 windows are whole lines with the same overlap, and cover every line", () => {
    const windows = windowsOf(lines.join("\n"), { maxChars: 30, overlapLines: 1 });
    expect(windows.length).toBeGreaterThan(1);
    for (const { text } of windows) expect(text.length).toBeLessThanOrEqual(30);
    const second = windows[1];
    expect(second?.firstLine).toBe(windows[0]?.text.split("\n").length ?? 0);
    const covered = new Set<number>();
    for (const { firstLine, text } of windows) {
      for (const i of text.split("\n").keys()) covered.add(firstLine + i);
    }
    expect([...covered].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i + 1));
  });

  test("LLM-35 the same text gives the same windows", () => {
    const size = { maxChars: 30, overlapLines: 1 };
    expect(windowsOf(lines.join("\n"), size)).toEqual(windowsOf(lines.join("\n"), size));
  });

  test("LLM-35 a line longer than a window is a window of its own", () => {
    const windows = windowsOf(`short\n${"x".repeat(50)}\nshort`, { maxChars: 20, overlapLines: 0 });
    expect(windows.map(({ text }) => text)).toEqual(["short", "x".repeat(50), "short"]);
  });
});
