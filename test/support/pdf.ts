import PDFDocument from "pdfkit";

const DATE = new Date("2026-01-01T00:00:00Z");

/** Draws a PDF in memory. Everything in it is made up (ADR 0008). */
export function makePdf(
  draw: (doc: PDFKit.PDFDocument) => void,
  options: PDFKit.PDFDocumentOptions = {},
): Promise<Uint8Array> {
  const doc = new PDFDocument({ info: { CreationDate: DATE, ModDate: DATE }, ...options });
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array>((resolve) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });
  doc.font("Helvetica").fontSize(10);
  draw(doc);
  doc.end();
  return done;
}

/** One piece of text at a position, with no line breaking. */
export function put(doc: PDFKit.PDFDocument, text: string, x: number, y: number): void {
  doc.text(text, x, y, { lineBreak: false });
}
