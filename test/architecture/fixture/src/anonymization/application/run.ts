import type { Document } from "../../extraction/index.ts";
import type { Token } from "../../pseudonymization/index.ts";

export type Run = (document: Document) => Token;
