import { write } from "./anonymization/infrastructure/fs/writer.ts";
import { read } from "./extraction/infrastructure/plain-text/reader.ts";

export const wired = { read, write };
