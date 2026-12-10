// `make fixtures`: writes the synthetic documents.
import { join } from "node:path";
import { FIXTURES_FOLDER, generateFixtures } from "./fixtures.ts";

const ROOT = join(import.meta.dir, "..", "..");

for (const { name, bytes } of await generateFixtures()) {
  await Bun.write(join(ROOT, FIXTURES_FOLDER, name), bytes);
  console.log(`${FIXTURES_FOLDER}/${name}`);
}
