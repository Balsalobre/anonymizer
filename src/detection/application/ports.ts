import type { Document } from "../../extraction/index.ts";
import type { Entity } from "../domain/entity.ts";
import type { LabeledToken } from "../domain/ner/ner.ts";

/** Anything that finds entities in a document. */
export interface EntityDetector {
  detect(document: Document): Promise<Entity[]>;
}

/** A token classification model: labels each token of a short text. */
export interface TokenClassifier {
  /** Identifies the model and revision, for the manifest. */
  readonly model: string;
  classify(text: string): Promise<LabeledToken[]>;
}
