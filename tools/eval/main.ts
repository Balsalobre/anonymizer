// `make eval`: measures detection against a corpus whose personal data a person marked.
//   bun tools/eval/main.ts <folder> [--format marked|brat] [--labels meddocan] [--rules-only]
//                          [--details] [--json <file>]
// The default folder is the synthetic corpus of the repository. A corpus outside the repository
// (MEDDOCAN, for instance) is mounted or copied under data/, which git ignores.
import { layeredDetector, nerDetector, ruleDetector } from "../../src/detection/index.ts";
import { onnxClassifier } from "../../src/detection/infrastructure/ner/onnx-classifier.ts";
import { type Format, LABEL_SETS, loadCorpus } from "./load.ts";
import { renderReport } from "./report.ts";
import { belowFloor, score } from "./score.ts";

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(`--${name}`);
const option = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const valueOptions = new Set(["--format", "--labels", "--json", "--floor"]);
const folders = args.filter(
  (arg, i) => !arg.startsWith("--") && !valueOptions.has(args[i - 1] ?? ""),
);

const format = (option("format") ?? "marked") as Format;
const labels = LABEL_SETS[option("labels") ?? "meddocan"];
if ((format !== "marked" && format !== "brat") || labels === undefined) {
  console.error(
    "Usage: eval <folder>... [--format marked|brat] [--labels meddocan] [--rules-only] [--details] [--json <file>]",
  );
  process.exit(2);
}

const detector = flag("rules-only")
  ? ruleDetector
  : layeredDetector(ruleDetector, nerDetector(onnxClassifier()));

const documents = [];
for (const folder of folders.length > 0 ? folders : ["test/corpus"]) {
  documents.push(...(await loadCorpus(folder, format, labels)));
}
if (documents.length === 0) {
  console.error("No .txt documents found.");
  process.exit(2);
}

const detected = new Map();
for (const { name, text } of documents) {
  detected.set(name, await detector.detect({ pages: [{ number: 1, text }] }));
}
const result = score(documents, detected);
console.log(`${documents.length} documents, ${result.total.gold} pieces of gold\n`);
console.log(renderReport(result, flag("details")));

const json = option("json");
if (json !== undefined) {
  // Counts only: no value of any document is written (EVAL-10).
  const documentRows = documents.map(({ name }) => {
    const mine = result.results.filter(({ document }) => document === name);
    const count = (outcome: string) => mine.filter((r) => r.outcome === outcome).length;
    return {
      document: name,
      gold: mine.length,
      found: count("found"),
      partial: count("partial"),
      wrongType: count("wrong-type"),
      missed: count("missed"),
      unexpected: result.unexpected.filter(({ document }) => document === name).length,
    };
  });
  await Bun.write(
    json,
    `${JSON.stringify({ byType: result.byType, total: result.total, documents: documentRows }, null, 2)}\n`,
  );
}

// A floor (EVAL-08): a file `{ "recall": 1, "hidden": 1, "precision": 1 }`; a type below any of them
// fails the run, so `make check` notices a drop. Only types that have gold or predictions count.
const floor = option("floor");
if (floor !== undefined) {
  const minimum = (await Bun.file(floor).json()) as Record<string, number>;
  const below = belowFloor(result, minimum);
  if (below.length > 0) {
    console.error(`Below the floor (${floor}):\n  ${below.join("\n  ")}`);
    process.exit(1);
  }
}
