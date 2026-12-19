import type { Result } from "../../shared/result.ts";
import type { ModelRequest } from "../domain/request.ts";

/** A language model that answers one request at a time (ADR 0022). */
export interface LanguageModel {
  /**
   * The digest of the model that answers, for the files that record what they come from. It is
   * also how the commands find out the model is running: `unavailable` if it is not.
   */
  digest(): Promise<Result<string, "unavailable">>;
  /** The text of the reply, which follows the request's schema. */
  complete(request: ModelRequest): Promise<Result<string, "unavailable">>;
}
