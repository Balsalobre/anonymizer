// Prints the reference words (4+ characters) that OCR did not give back exactly.
import { readFileSync } from "node:fs";

const [reference, read] = process.argv.slice(2).map((p) => readFileSync(p, "utf8"));
const found = new Set(read.split(/\s+/));
console.log(
  reference
    .split(/\s+/)
    .filter((t) => t.length >= 4 && !found.has(t))
    .join(" | "),
);
