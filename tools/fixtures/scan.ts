// Turns a synthetic PDF into a "scanned" one: every page becomes a black-and-white image, as many
// document scanners save them, skewed and with speckles. It draws with PDFium directly, not with the
// code under test: one bug shared by both would go unnoticed (spec FIX).
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { deflateSync } from "node:zlib";
import { init } from "@embedpdf/pdfium";
import PDFDocument from "pdfkit";

/** How a page is scanned. */
export interface Scan {
  readonly skewDegrees: number;
  /** Share of pixels turned black or white. */
  readonly speckles: number;
}

const DPI = 300;
const FIXED_DATE = new Date("2026-01-01T00:00:00Z");

type Pdfium = Awaited<ReturnType<typeof init>>;
let started: Promise<Pdfium> | undefined;

function pdfium(): Promise<Pdfium> {
  started ??= (async () => {
    const wasm = createRequire(import.meta.url).resolve("@embedpdf/pdfium/pdfium.wasm");
    const lib = await init({ wasmBinary: new Uint8Array(await readFile(wasm)).buffer });
    lib.PDFiumExt_Init();
    return lib;
  })();
  return started;
}

/** A PDF whose pages are images of the pages of `source`, one scan setting per page. */
export async function scanPdf(source: Uint8Array, scans: readonly Scan[]): Promise<Uint8Array> {
  const lib = await pdfium();
  const heap = () => (lib.pdfium as unknown as { HEAPU8: Uint8Array }).HEAPU8;
  const { malloc, free } = lib.pdfium.wasmExports;
  const memory = malloc(source.length);
  heap().set(source, memory);
  const document = lib.FPDF_LoadMemDocument(memory, source.length, "");
  const out = new PDFDocument({
    autoFirstPage: false,
    compress: false,
    info: { Title: "DOCUMENTO SINTÉTICO", CreationDate: FIXED_DATE, ModDate: FIXED_DATE },
    margin: 0,
    size: "A4",
  });
  const chunks: Uint8Array[] = [];
  out.on("data", (chunk: Uint8Array) => chunks.push(chunk));
  const ended = new Promise<void>((resolve) => out.on("end", resolve));
  try {
    for (let index = 0; index < lib.FPDF_GetPageCount(document); index++) {
      const page = lib.FPDF_LoadPage(document, index);
      const width = lib.FPDF_GetPageWidthF(page);
      const height = lib.FPDF_GetPageHeightF(page);
      const ink = render(lib, heap, page, width, height);
      lib.FPDF_ClosePage(page);
      const scan = scans[index] ?? scans[scans.length - 1];
      if (!scan) throw new Error("no scan setting");
      const scanned = speckle(skew(ink, scan.skewDegrees), scan.speckles, index + 1);
      out.addPage({ size: [width, height], margin: 0 });
      out.image(Buffer.from(png(scanned)), 0, 0, { width, height });
    }
  } finally {
    lib.FPDF_CloseDocument(document);
    free(memory);
  }
  out.end();
  await ended;
  return Buffer.concat(chunks);
}

/** One bit per pixel: `true` is ink. */
interface Bilevel {
  readonly width: number;
  readonly height: number;
  readonly ink: Uint8Array;
}

function render(
  lib: Pdfium,
  heap: () => Uint8Array,
  page: number,
  pageWidth: number,
  pageHeight: number,
): Bilevel {
  const width = Math.round((pageWidth / 72) * DPI);
  const height = Math.round((pageHeight / 72) * DPI);
  const bitmap = lib.FPDFBitmap_Create(width, height, 0);
  try {
    lib.FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
    lib.FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0);
    const buffer = lib.FPDFBitmap_GetBuffer(bitmap);
    const stride = lib.FPDFBitmap_GetStride(bitmap);
    const pixels = heap().slice(buffer, buffer + stride * height);
    const ink = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const at = y * stride + x * 4;
        const [blue = 255, green = 255, red = 255] = pixels.subarray(at, at + 3);
        const grey = 0.114 * blue + 0.587 * green + 0.299 * red;
        ink[y * width + x] = grey < 128 ? 1 : 0;
      }
    }
    return { width, height, ink };
  } finally {
    lib.FPDFBitmap_Destroy(bitmap);
  }
}

/** Turns the page around its centre, as a sheet put in a little crooked. */
function skew(image: Bilevel, degrees: number): Bilevel {
  const { width, height } = image;
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const ink = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - width / 2;
      const dy = y - height / 2;
      const sx = Math.round(cos * dx + sin * dy + width / 2);
      const sy = Math.round(-sin * dx + cos * dy + height / 2);
      if (sx >= 0 && sx < width && sy >= 0 && sy < height)
        ink[y * width + x] = image.ink[sy * width + sx] ?? 0;
    }
  }
  return { width, height, ink };
}

/** Turns a share of the pixels black or white, from a fixed seed. */
function speckle(image: Bilevel, share: number, seed: number): Bilevel {
  let state = (0x9e3779b9 ^ seed) >>> 0;
  const random = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  const ink = Uint8Array.from(image.ink);
  for (let index = 0; index < ink.length; index++) {
    if (random() < share) ink[index] = random() < 0.5 ? 1 : 0;
  }
  return { ...image, ink };
}

/** A black-and-white PNG: one bit per pixel, 0 is black. */
function png({ width, height, ink }: Bilevel): Uint8Array {
  const rowBytes = Math.ceil(width / 8);
  const raw = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1);
    // Filter 0 (none), then the pixels. Paper is 1, ink is 0.
    for (let x = 0; x < width; x++) {
      if (!ink[y * width + x])
        raw[row + 1 + (x >> 3)] = (raw[row + 1 + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([1, 0, 0, 0, 0], 8); // 1 bit, greyscale, deflate, no filter method, no interlace
  return concat([
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const typed = concat([new TextEncoder().encode(type), data]);
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  out.set(typed, 4);
  view.setUint32(8 + data.length, crc32(typed));
  return out;
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
