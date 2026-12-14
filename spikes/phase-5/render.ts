// Draws each page of the synthetic PDFs in /fixtures as a grey image, the way a scanner would,
// and writes the text PDFium reads from the same page as the reference for OCR.
// Variants: clean at 300 dpi, and "scanned" (skewed, noisy) at 300 and 200 dpi.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { init } from "@embedpdf/pdfium";

const IN = "/fixtures";
const OUT = "out/images";

type Variant = {
  name: string;
  dpi: number;
  skewDegrees: number;
  noise: number;
  grain: number;
  median: boolean;
};
const VARIANTS: Variant[] = [
  { name: "clean-300", dpi: 300, skewDegrees: 0, noise: 0, grain: 0, median: false },
  { name: "clean-400", dpi: 400, skewDegrees: 0, noise: 0, grain: 0, median: false },
  { name: "skew-300", dpi: 300, skewDegrees: 0.8, noise: 0, grain: 0, median: false },
  { name: "light-300", dpi: 300, skewDegrees: 0.8, noise: 0.005, grain: 40, median: false },
  { name: "light-200", dpi: 200, skewDegrees: 0.8, noise: 0.005, grain: 40, median: false },
  { name: "heavy-300", dpi: 300, skewDegrees: 0.8, noise: 0.04, grain: 40, median: false },
  { name: "heavy-300-median", dpi: 300, skewDegrees: 0.8, noise: 0.04, grain: 40, median: true },
];

const wasm = createRequire(import.meta.url).resolve("@embedpdf/pdfium/pdfium.wasm");
const lib = await init({ wasmBinary: new Uint8Array(await readFile(wasm)).buffer });
lib.PDFiumExt_Init();
const { malloc, free } = lib.pdfium.wasmExports;
const heap = () => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;

await mkdir(OUT, { recursive: true });
for (const file of (await readdir(IN)).filter((name) => name.endsWith(".pdf")).sort()) {
  const bytes = new Uint8Array(await readFile(`${IN}/${file}`));
  const memory = malloc(bytes.length);
  heap().set(bytes, memory);
  const document = lib.FPDF_LoadMemDocument(memory, bytes.length, "");
  for (let index = 0; index < lib.FPDF_GetPageCount(document); index++) {
    const page = lib.FPDF_LoadPage(document, index);
    const base = `${file.replace(".pdf", "")}-p${index + 1}`;
    await writeFile(`${OUT}/${base}.txt`, textOf(page));
    for (const variant of VARIANTS) {
      const grey = render(page, variant.dpi);
      const scanned = scan(grey, variant, index);
      await writeFile(`${OUT}/${base}-${variant.name}.pgm`, pgm(scanned));
    }
    lib.FPDF_ClosePage(page);
  }
  lib.FPDF_CloseDocument(document);
  free(memory);
  console.log(`rendered ${file}`);
}

type Grey = { width: number; height: number; pixels: Uint8Array };

function render(page: number, dpi: number): Grey {
  const width = Math.round((lib.FPDF_GetPageWidthF(page) / 72) * dpi);
  const height = Math.round((lib.FPDF_GetPageHeightF(page) / 72) * dpi);
  const bitmap = lib.FPDFBitmap_Create(width, height, 0);
  lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
  lib.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0);
  const buffer = lib.FPDFBitmap_GetBuffer(bitmap);
  const stride = lib.FPDFBitmap_GetStride(bitmap);
  const bgra = heap().slice(buffer, buffer + stride * height);
  lib.FPDFBitmap_Destroy(bitmap);
  const pixels = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const at = y * stride + x * 4;
      pixels[y * width + x] = Math.round(
        0.114 * bgra[at] + 0.587 * bgra[at + 1] + 0.299 * bgra[at + 2],
      );
    }
  }
  return { width, height, pixels };
}

/** Skew by rotating around the centre (nearest neighbour), then salt-and-pepper noise. */
function scan(image: Grey, variant: Variant, seed: number): Grey {
  const { width, height } = image;
  const angle = (variant.skewDegrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pixels = new Uint8Array(width * height).fill(255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - width / 2;
      const dy = y - height / 2;
      const sx = Math.round(cos * dx + sin * dy + width / 2);
      const sy = Math.round(-sin * dx + cos * dy + height / 2);
      if (sx >= 0 && sx < width && sy >= 0 && sy < height) {
        pixels[y * width + x] = image.pixels[sy * width + sx];
      }
    }
  }
  // A fixed pseudo-random sequence, so the images are the same on every run.
  let state = 0x9e3779b9 ^ seed;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  for (let index = 0; index < pixels.length; index++) {
    // Grain: every pixel moves a little lighter or darker, as paper and sensor do.
    const grain = (random() - 0.5) * variant.grain;
    pixels[index] = Math.max(0, Math.min(255, Math.round(pixels[index] + grain)));
    if (random() < variant.noise) pixels[index] = random() < 0.5 ? 0 : 255;
  }
  return variant.median ? median({ width, height, pixels }) : { width, height, pixels };
}

/** A 3x3 median filter: the clean-up our adapter would do before OCR. */
function median({ width, height, pixels }: Grey): Grey {
  const out = new Uint8Array(pixels);
  const window = new Uint8Array(9);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) window[n++] = pixels[(y + dy) * width + x + dx];
      window.sort();
      out[y * width + x] = window[4];
    }
  }
  return { width, height, pixels: out };
}

function pgm({ width, height, pixels }: Grey): Uint8Array {
  const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const file = new Uint8Array(header.length + pixels.length);
  file.set(header);
  file.set(pixels, header.length);
  return file;
}

function textOf(page: number): string {
  const text = lib.FPDFText_LoadPage(page);
  let result = "";
  for (let index = 0; index < lib.FPDFText_CountChars(text); index++) {
    result += String.fromCodePoint(lib.FPDFText_GetUnicode(text, index) || 32);
  }
  lib.FPDFText_ClosePage(text);
  return result;
}
