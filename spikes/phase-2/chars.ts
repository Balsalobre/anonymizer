// PDFium's C API through @embedpdf/pdfium: one box per character, then lines built from the boxes.
import { createRequire } from "node:module";
import { init } from "@embedpdf/pdfium";

const started = performance.now();
const wasm = createRequire(import.meta.url).resolve("@embedpdf/pdfium/pdfium.wasm");
const pdfium = await init({ wasmBinary: await Bun.file(wasm).arrayBuffer() });
pdfium.PDFiumExt_Init();
const malloc = (n: number) => pdfium.pdfium.wasmExports.malloc(n);
console.log("init ms", Math.round(performance.now() - started));

for (const name of ["form", "blank", "locked", "broken"]) {
  const bytes = await Bun.file(`out/${name}.pdf`).bytes();
  const at = malloc(bytes.length);
  pdfium.pdfium.HEAPU8.set(bytes, at);
  const doc = pdfium.FPDF_LoadMemDocument(at, bytes.length, "");
  if (!doc) {
    console.log("\n#####", name, "FPDF_GetLastError", pdfium.FPDF_GetLastError());
    continue;
  }
  for (let n = 0; n < pdfium.FPDF_GetPageCount(doc); n++) {
    const page = pdfium.FPDF_LoadPage(doc, n);
    const text = pdfium.FPDFText_LoadPage(page);
    const box = malloc(16);
    const chars = [];
    for (let i = 0; i < pdfium.FPDFText_CountChars(text); i++) {
      if (pdfium.FPDFText_IsGenerated(text, i) === 1) continue;
      pdfium.FPDFText_GetLooseCharBox(text, i, box);
      const [left, top, right, bottom] = [0, 4, 8, 12].map((o) =>
        new DataView(pdfium.pdfium.HEAPU8.buffer).getFloat32(box + o, true),
      ) as [number, number, number, number];
      const c = String.fromCodePoint(pdfium.FPDFText_GetUnicode(text, i));
      if (c.trim())
        chars.push({ c, left, top, right, bottom, angle: pdfium.FPDFText_GetCharAngle(text, i) });
    }
    console.log("\n#####", name, "page", n + 1, "chars", chars.length);
    const upright = chars.filter(({ angle }) => Math.abs(angle) < 0.1);
    const lines: (typeof chars)[] = [];
    const middle = (c: (typeof chars)[0]) => (c.top + c.bottom) / 2;
    for (const c of upright.sort((a, b) => middle(b) - middle(a) || a.left - b.left)) {
      const line = lines.at(-1);
      const first = line?.[0];
      if (line && first && middle(first) - middle(c) < (first.top - first.bottom) / 2) line.push(c);
      else lines.push([c]);
    }
    for (const line of lines) {
      line.sort((a, b) => a.left - b.left);
      let out = "";
      line.forEach((c, i) => {
        const gap = i ? c.left - (line[i - 1]?.right ?? 0) : 0;
        const height = c.top - c.bottom;
        out += (gap > height ? "   " : gap > height * 0.15 ? " " : "") + c.c;
      });
      console.log(out);
    }
    console.log(
      "not upright:",
      chars
        .filter((c) => !upright.includes(c))
        .map(({ c }) => c)
        .join(""),
    );
  }
}
