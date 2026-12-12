import { describe, expect, test } from "bun:test";
import { type EntityDetector, ruleDetector } from "../../detection/index.ts";
import { plainTextExtractor } from "../../extraction/infrastructure/plain-text/plain-text-extractor.ts";
import { nodeHasher } from "../../pseudonymization/infrastructure/crypto/node-hasher.ts";
import { previewDocument } from "./preview.ts";

const key = Uint8Array.from({ length: 32 }, (_, i) => i);
const options = { key, toolVersion: "0", generatedAt: "2026-01-01T00:00:00.000Z" };
const dependencies = { extractor: plainTextExtractor, detector: ruleDetector, hasher: nodeHasher };
const input = (text: string) => ({ name: "a.txt", bytes: new TextEncoder().encode(text) });

describe("preview of one document", () => {
  test("WEB-05 gives the original, where the data is, and the outputs", async () => {
    const result = await previewDocument(input("NIF 12345678Z fin"), dependencies, options);
    if (!result.ok) throw new Error(result.error);
    expect(result.value.entities).toEqual([
      { page: 1, start: 4, end: 13, type: "NIF", validated: true },
    ]);
    expect(result.value.pages[0]?.text).toBe("NIF 12345678Z fin");
    const markdown = result.value.outputs[0]?.content ?? "";
    expect(markdown).not.toContain("12345678Z");
    expect(result.value.outputs.map(({ name }) => name)).toEqual([
      "a.md",
      "a.json",
      "a.manifest.json",
    ]);
  });

  test("WEB-07 says why a file cannot be read", async () => {
    const result = await previewDocument(
      { name: "a.txt", bytes: Uint8Array.from([0x41, 0xff]) },
      dependencies,
      options,
    );
    expect(result.ok).toBe(false);
  });

  test("VER-02 a value that survived fails the preview", async () => {
    // The detector reports "Ficticio" at the wrong offsets, so replacement cuts the wrong text.
    const detector: EntityDetector = {
      detect: async ({ pages }) =>
        pages[0]?.text.includes("Ficticio")
          ? [
              {
                type: "PERSON",
                span: { page: 1, start: 5, end: 12 },
                text: "Ficticio",
                normalized: "FICTICIO",
                source: "ner",
                validated: false,
              },
            ]
          : [],
    };
    const result = await previewDocument(
      input("Hola Ficticio Ficticio"),
      { ...dependencies, detector },
      options,
    );
    expect(result).toEqual({
      ok: false,
      error: "verification failed: 1 original value(s) survived in the output; nothing was written",
    });
  });
});
