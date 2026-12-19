import { err, ok, type Result } from "../../../shared/result.ts";
import type { LanguageModel } from "../../application/ports.ts";
import type { ModelRequest } from "../../domain/request.ts";

export interface OllamaOptions {
  /** Where the server is, for example `http://llm:11434`. */
  readonly baseUrl: string;
  /** The name the model was created with (`ollama create <name>`). */
  readonly model: string;
  /** For tests: another `fetch`. */
  readonly fetch?: typeof fetch;
}

/** Ollama's HTTP API (ADR 0022): plain `fetch`, no client library. */
export function ollamaModel({ baseUrl, model, fetch: http = fetch }: OllamaOptions): LanguageModel {
  return {
    async digest() {
      const reply = await send(http, `${baseUrl}/api/tags`, undefined);
      if (!reply.ok) return reply;
      const models =
        (reply.value as { models?: { name?: string; digest?: string }[] }).models ?? [];
      const found = models.find(({ name }) => name === model || name === `${model}:latest`);
      return typeof found?.digest === "string" ? ok(found.digest) : err("unavailable");
    },
    async complete(request: ModelRequest) {
      const reply = await send(http, `${baseUrl}/api/chat`, {
        model,
        stream: false,
        think: false,
        keep_alive: "10m",
        format: request.schema,
        options: {
          temperature: request.temperature,
          seed: request.seed,
          num_ctx: request.contextTokens,
        },
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
      });
      if (!reply.ok) return reply;
      const content = (reply.value as { message?: { content?: unknown } }).message?.content;
      return typeof content === "string" ? ok(content) : err("unavailable");
    },
  };
}

async function send(
  http: typeof fetch,
  url: string,
  body: object | undefined,
): Promise<Result<unknown, "unavailable">> {
  try {
    const response = await http(url, {
      method: body === undefined ? "GET" : "POST",
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return response.ok ? ok(await response.json()) : err("unavailable");
  } catch {
    return err("unavailable");
  }
}
