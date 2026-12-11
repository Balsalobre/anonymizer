import type { Document } from "../domain/document.ts";

export type Reader = (input: string) => Document;
