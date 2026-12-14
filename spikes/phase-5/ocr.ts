// Reads every image in out/images with tesseract.js, offline, and compares it with the text of the
// same page read by PDFium. Usage: bun ocr.ts <data> where <data> is 4.0.0_best_int or 4.0.0.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { createWorker, OEM } from "tesseract.js";

const DATA = process.argv[2] ?? "4.0.0_best_int";
const IN = "out/images";
const langPath = `${dirname(Bun.resolveSync("@tesseract.js-data/spa/package.json", "."))}/${DATA}`;

const started = performance.now();
const worker = await createWorker("spa", OEM.LSTM_ONLY, {
  langPath,
  cacheMethod: "none",
  gzip: true,
});
console.log(`data ${DATA}: worker ready in ${ms(started)}`);

type Row = {
  image: string;
  ms: number;
  cer: number;
  tokens: number;
  confidence: number;
  hash: string;
};
const rows: Row[] = [];
const images = (await readdir(IN)).filter((name) => name.endsWith(".pgm")).sort();
for (const image of images) {
  const bytes = await readFile(`${IN}/${image}`);
  const begin = performance.now();
  const { data } = await worker.recognize(bytes, {}, { text: true, blocks: true });
  const took = performance.now() - begin;
  const reference = await readFile(
    `${IN}/${image.replace(/-[a-z]+-\d+(-median)?\.pgm$/, ".txt")}`,
    "utf8",
  );
  await writeFile(`out/${image.replace(".pgm", "")}.${DATA}.txt`, data.text);
  rows.push({
    image,
    ms: Math.round(took),
    cer: round(errorRate(squash(reference), squash(data.text))),
    tokens: round(tokenRecall(reference, data.text)),
    confidence: Math.round(data.confidence),
    hash: fingerprint(data),
  });
}
console.table(rows);

// Same output twice: again in this worker, and in a fresh one.
const first = images[0];
const again = await worker.recognize(
  await readFile(`${IN}/${first}`),
  {},
  { text: true, blocks: true },
);
await worker.terminate();
const fresh = await createWorker("spa", OEM.LSTM_ONLY, {
  langPath,
  cacheMethod: "none",
  gzip: true,
});
const anew = await fresh.recognize(
  await readFile(`${IN}/${first}`),
  {},
  { text: true, blocks: true },
);
await fresh.terminate();
console.log(
  `same output: same worker ${fingerprint(again.data) === rows[0].hash}, new worker ${fingerprint(anew.data) === rows[0].hash}`,
);
const sample = anew.data.blocks?.[0]?.paragraphs[0]?.lines[0]?.words[0];
console.log(
  "a word:",
  JSON.stringify({ text: sample?.text, bbox: sample?.bbox, confidence: sample?.confidence }),
);
console.log(
  `total ${ms(started)}, peak memory ${Math.round(process.memoryUsage().rss / 2 ** 20)} MB`,
);

type Data = Awaited<ReturnType<typeof worker.recognize>>["data"];
function fingerprint(data: Data): string {
  const words = (data.blocks ?? []).flatMap((b) =>
    b.paragraphs.flatMap((p) =>
      p.lines.flatMap((l) => l.words.map((w) => [w.text, w.bbox, w.confidence])),
    ),
  );
  return createHash("sha256")
    .update(JSON.stringify([data.text, words]))
    .digest("hex")
    .slice(0, 12);
}

function squash(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, "");
}

/** Character error rate: edit distance over the length of the reference. */
function errorRate(reference: string, read: string): number {
  let previous = Array.from({ length: read.length + 1 }, (_, i) => i);
  for (let i = 1; i <= reference.length; i++) {
    const current = [i];
    for (let j = 1; j <= read.length; j++) {
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + (reference[i - 1] === read[j - 1] ? 0 : 1),
      );
    }
    previous = current;
  }
  return previous[read.length] / Math.max(1, reference.length);
}

/** Share of the reference's words (4+ characters) that come out exactly: what detection needs. */
function tokenRecall(reference: string, read: string): number {
  const found = new Set(read.split(/\s+/));
  const wanted = reference.split(/\s+/).filter((token) => token.length >= 4);
  return wanted.filter((token) => found.has(token)).length / Math.max(1, wanted.length);
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function ms(since: number): string {
  return `${Math.round(performance.now() - since)} ms`;
}
