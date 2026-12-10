// Draws PDFs with the shapes that make text extraction hard. Everything is synthetic.
import { createWriteStream } from "node:fs";
import PDFDocument from "pdfkit";

const DATE = new Date("2026-01-01T00:00:00Z");

async function pdf(name: string, options: object, draw: (doc: PDFKit.PDFDocument) => void) {
  const doc = new PDFDocument({ info: { CreationDate: DATE, ModDate: DATE }, ...options });
  const done = new Promise((resolve) => doc.pipe(createWriteStream(name)).on("finish", resolve));
  draw(doc);
  doc.end();
  await done;
}

const form = (doc: PDFKit.PDFDocument) => {
  doc.font("Helvetica").fontSize(10);
  // Drawn column by column: file order is not reading order.
  ["NIF", "Código postal", "Fecha de nacimiento", "IBAN"].forEach(
    (label, i) => void doc.text(label, 60, 100 + i * 20, { lineBreak: false }),
  );
  ["12345678Z", "28013", "12/03/1980", "ES91 2100 0418 4502 0005 1332"].forEach(
    (value, i) => void doc.text(value, 260, 100 + i * 20, { lineBreak: false }),
  );
  // Label above its value, as in official forms.
  doc.fontSize(7).text("NIF del declarante", 60, 220, { lineBreak: false });
  doc.text("Apellidos y nombre", 260, 220, { lineBreak: false });
  doc.fontSize(10).text("00000000T", 60, 231, { lineBreak: false });
  doc.text("Persona Ficticia", 260, 231, { lineBreak: false });
  // One box per character.
  [..."87654321X"].forEach((c, i) => void doc.text(c, 60 + i * 14, 270, { lineBreak: false }));
  // Same line, letter spacing, baseline moved by one point.
  doc.text("CIF: B123", 60, 300, { lineBreak: false, characterSpacing: 1.5 });
  doc.text("Importe: 1.234,56 €", 260, 301, { lineBreak: false });
  // Two columns of prose.
  doc.text("Columna uno, primera línea que sigue en otra y en otra más.", 60, 350, { width: 150 });
  doc.text("Columna dos, primera línea que sigue en otra y en otra más.", 320, 350, { width: 150 });
  doc
    .rotate(90, { origin: [30, 600] })
    .text("Texto girado 11111111H", 30, 600, { lineBreak: false });
};

await pdf("out/form.pdf", {}, form);
await pdf("out/form2.pdf", {}, form);
await pdf("out/blank.pdf", {}, (doc) => {
  doc.text("Página uno").addPage().rect(50, 50, 200, 200).stroke();
});
await pdf("out/locked.pdf", { userPassword: "secreto" }, form);
await Bun.write("out/broken.pdf", "%PDF-1.7\nnot a pdf");

await pdf("out/fields.pdf", {}, (doc) => {
  doc.font("Helvetica").initForm();
  doc.text("NIF", 60, 100);
  doc.formText("nif", 120, 95, 150, 20, { value: "12345678Z" });
});
// A page with /Rotate 90.
await pdf("out/rotated.pdf", {}, (doc) => {
  doc.page.dictionary.data.Rotate = 90;
  doc.text("NIF 12345678Z", 60, 100);
});
