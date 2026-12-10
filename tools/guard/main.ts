// `make guard`: fails if a file could be somebody's real document.
import { join } from "node:path";
import { generateFixtures } from "../fixtures/fixtures.ts";
import { findForbiddenFiles } from "./guard.ts";

const ROOT = join(import.meta.dir, "..", "..");

const found = await findForbiddenFiles(ROOT, await generateFixtures());
for (const { path, reason } of found) console.error(`${path}: ${reason}`);
if (found.length > 0) process.exitCode = 1;
