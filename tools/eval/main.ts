// `make eval`: measures detection against a corpus whose personal data a person marked.
//   bun tools/eval/main.ts <folder> [--format marked|brat] [--labels meddocan] [--rules-only]
//                          [--details] [--json <file>]
// The default folder is the synthetic corpus of the repository. A corpus outside the repository
// (MEDDOCAN, for instance) is mounted or copied under data/, which git ignores.
import { layeredDetector, nerDetector, ruleDetector } from "../../src/detection/index.ts";
import { onnxClassifier } from "../../src/detection/infrastructure/ner/onnx-classifier.ts";
import { type Format, LABEL_SETS, loadCorpus } from "./load.ts";
import { renderReport } from "./report.ts";
import { score } from "./score.ts";

const args = process.argv.slice(2);
const flag = (name: string): boolean => args.includes(`--${name}`);
const option = (name: string): string | undefined => {
  const at = args.indexOf(`--${name}`);
  return at === -1 ? undefined : args[at + 1];
};
const valueOptions = new Set(["--format", "--labels", "--json"]);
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
  // Counts only: no value of any document is written.
  await Bun.write(
    json,
    `${JSON.stringify({ byType: result.byType, total: result.total }, null, 2)}\n`,
  );
}
