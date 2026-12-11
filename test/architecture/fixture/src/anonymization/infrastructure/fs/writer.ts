import { writeFileSync } from "node:fs";
import type { Run } from "../../application/run.ts";

export type Written = { run: Run };
export const write = writeFileSync;
