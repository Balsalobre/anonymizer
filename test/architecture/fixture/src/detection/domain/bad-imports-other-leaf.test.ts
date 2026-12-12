import { expect, test } from "bun:test";
import type { Document } from "../../extraction/index.ts";

// A test of a leaf context is not exempt: it may not import another context either.
test("fixture only: never imported by the application", () => {
  const document: Document = { text: "", result: { ok: true } };
  expect(document.text).toBe("");
});
