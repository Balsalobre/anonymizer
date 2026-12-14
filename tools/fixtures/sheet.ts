import PDFDocument from "pdfkit";
import type { EntityType } from "../../src/shared/entity-type.ts";

/** A personal value drawn on a page: what a detector must find there, and nothing else. */
export interface DrawnValue {
  readonly page: number;
  readonly type: EntityType;
  readonly label: string;
  readonly text: string;
}

export interface DrawnDocument {
  readonly bytes: Uint8Array;
  readonly values: readonly DrawnValue[];
}

/** A value inside a sentence, with the label a reader would put before it. */
export type InlineValue = Omit<DrawnValue, "page">;

type Position = readonly [x: number, y: number];

const MARK = "DOCUMENTO SINTÉTICO";
const FIXED_DATE = new Date("2026-01-01T00:00:00Z");
const TEXT_SIZE = 10;
const LABEL_SIZE = 7;
const BOX_WIDTH = 14;

/** Draws on a PDF and keeps note of the personal values it draws. */
export class Sheet {
  readonly #values: DrawnValue[] = [];
  readonly #pdf = new PDFDocument({
    autoFirstPage: false,
    // Uncompressed: the bytes depend on no compression library, and anyone can read the file.
    compress: false,
    info: { Title: MARK, CreationDate: FIXED_DATE, ModDate: FIXED_DATE },
    margin: 0,
    size: "A4",
  });
  #page = 0;

  page(): void {
    this.#pdf.addPage().font("Helvetica");
    this.#page++;
    this.text(MARK, [50, 30]);
  }

  text(text: string, [x, y]: Position, size = TEXT_SIZE): void {
    this.#pdf.fontSize(size).text(text, x, y, { lineBreak: false });
  }

  label(text: string, position: Position): void {
    this.text(text, position, LABEL_SIZE);
  }

  value(type: EntityType, label: string, text: string, position: Position): void {
    this.#note(type, label, text);
    this.text(text, position);
  }

  /** A line of running text, with values inside the sentence. */
  line(parts: readonly (string | InlineValue)[], position: Position): void {
    for (const part of parts) {
      if (typeof part !== "string") this.#note(part.type, part.label, part.text);
    }
    this.text(
      parts.map((part) => (typeof part === "string" ? part : part.text)).join(""),
      position,
    );
  }

  /** One box per character, as in forms to fill in by hand. */
  boxedValue(type: EntityType, label: string, text: string, [x, y]: Position): void {
    this.#note(type, label, text);
    this.#pdf.fontSize(TEXT_SIZE);
    [...text].forEach((character, i) => {
      const left = x + i * BOX_WIDTH;
      this.#pdf.rect(left, y - 3, BOX_WIDTH, BOX_WIDTH).stroke();
      const indent = (BOX_WIDTH - this.#pdf.widthOfString(character)) / 2;
      this.text(character, [left + indent, y]);
    });
  }

  /** In the left margin, turned 90°. */
  marginValue(type: EntityType, label: string, text: string, position: Position): void {
    this.#note(type, label, text);
    this.#pdf.save().rotate(90, { origin: [...position] });
    this.text(`${label}: ${text}`, position);
    this.#pdf.restore();
  }

  async finish(): Promise<DrawnDocument> {
    const chunks: Uint8Array[] = [];
    const ended = new Promise<void>((resolve, reject) => {
      this.#pdf.on("data", (chunk: Uint8Array) => chunks.push(chunk));
      this.#pdf.on("end", resolve);
      this.#pdf.on("error", reject);
    });
    this.#pdf.end();
    await ended;
    return { bytes: Buffer.concat(chunks), values: this.#values };
  }

  #note(type: EntityType, label: string, text: string): void {
    this.#values.push({ page: this.#page, type, label, text });
  }
}
