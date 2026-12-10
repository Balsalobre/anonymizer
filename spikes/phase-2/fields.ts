// Are the values of fillable fields read? Before and after flattening the page in memory.
import { createRequire } from "node:module";
import { init } from "@embedpdf/pdfium";

const wasm = createRequire(import.meta.url).resolve("@embedpdf/pdfium/pdfium.wasm");
const pdfium = await init({ wasmBinary: await Bun.file(wasm).arrayBuffer() });
pdfium.PDFiumExt_Init();

for (const name of ["fields", "rotated"]) {
  const bytes = await Bun.file(`out/${name}.pdf`).bytes();
  const at = pdfium.pdfium.wasmExports.malloc(bytes.length);
  pdfium.pdfium.HEAPU8.set(bytes, at);
  const doc = pdfium.FPDF_LoadMemDocument(at, bytes.length, "");
  const read = () => {
    const page = pdfium.FPDF_LoadPage(doc, 0);
    const text = pdfium.FPDFText_LoadPage(page);
    let out = "";
    for (let i = 0; i < pdfium.FPDFText_CountChars(text); i++) {
      out += String.fromCodePoint(pdfium.FPDFText_GetUnicode(text, i));
    }
    const angle = pdfium.FPDFText_GetCharAngle(text, 0).toFixed(2);
    pdfium.FPDFText_ClosePage(text);
    return { page, out, angle };
  };
  const before = read();
  console.log(name, JSON.stringify(before.out), "angle", before.angle);
  console.log("flatten", pdfium.FPDFPage_Flatten(before.page, 0));
  pdfium.FPDF_ClosePage(before.page);
  console.log("flattened", JSON.stringify(read().out));
  const { page } = read();
  for (let i = 0; i < pdfium.FPDFPage_GetAnnotCount(page); i++) {
    const annot = pdfium.FPDFPage_GetAnnot(page, i);
    const size = 256;
    const buffer = pdfium.pdfium.wasmExports.malloc(size);
    const length = pdfium.FPDFAnnot_GetStringValue(annot, "V", buffer, size);
    const raw = pdfium.pdfium.HEAPU8.slice(buffer, buffer + Math.max(0, length - 2));
    console.log(
      "annotation subtype",
      pdfium.FPDFAnnot_GetSubtype(annot),
      new TextDecoder("utf-16le").decode(raw),
    );
  }
}
