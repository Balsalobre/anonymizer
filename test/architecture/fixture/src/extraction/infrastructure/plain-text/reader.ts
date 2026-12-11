import { readFileSync } from "node:fs";
import type { Reader } from "../../application/reader.ts";

export type Read = { reader: Reader };
export const read = readFileSync;
