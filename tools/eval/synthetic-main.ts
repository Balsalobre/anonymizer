// `make corpus`: writes the synthetic corpus to test/corpus/.
import { join } from "node:path";
import { CORPUS_FOLDER, syntheticCorpus } from "./synthetic.ts";

const ROOT = join(import.meta.dir, "..", "..");
for (const { name, content } of syntheticCorpus()) {
  await Bun.write(join(ROOT, CORPUS_FOLDER, name), content);
  console.log(`${CORPUS_FOLDER}/${name}`);
}
