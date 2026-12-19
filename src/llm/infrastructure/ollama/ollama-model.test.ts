import { afterAll, describe, expect, test } from "bun:test";
import { classifyRequest } from "../../domain/request.ts";
import { ollamaModel } from "./ollama-model.ts";

const seen: { path: string; body: unknown }[] = [];
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const path = new URL(request.url).pathname;
    seen.push({ path, body: request.method === "POST" ? await request.json() : undefined });
    if (path === "/api/tags") {
      return Response.json({ models: [{ name: "anonymizer-llm:latest", digest: "abc123" }] });
    }
    return Response.json({ message: { content: '{"class":"other","phrase":""}' } });
  },
});
afterAll(() => server.stop(true));
const baseUrl = `http://127.0.0.1:${server.port}`;

describe("LLM-05 the model is not running", () => {
  test("LLM-05 nothing answers", async () => {
    const model = ollamaModel({ baseUrl: "http://127.0.0.1:1", model: "anonymizer-llm" });
    expect(await model.digest()).toEqual({ ok: false, error: "unavailable" });
    expect(await model.complete(classifyRequest("x"))).toEqual({ ok: false, error: "unavailable" });
  });

  test("LLM-05 the server does not have the model", async () => {
    expect(await ollamaModel({ baseUrl, model: "other" }).digest()).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});

describe("LLM-06 the same request every time", () => {
  test("LLM-06 the body has the fixed parameters, the schema and the prompts", async () => {
    const model = ollamaModel({ baseUrl, model: "anonymizer-llm" });
    const request = classifyRequest("hola");
    expect(await model.complete(request)).toEqual({
      ok: true,
      value: '{"class":"other","phrase":""}',
    });
    expect(seen.at(-1)).toEqual({
      path: "/api/chat",
      body: {
        model: "anonymizer-llm",
        stream: false,
        think: false,
        keep_alive: "10m",
        format: request.schema,
        options: { temperature: 0, seed: 0, num_ctx: request.contextTokens },
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: "hola" },
        ],
      },
    });
  });
});

describe("LLM-07 the model's hash travels with what it says", () => {
  test("LLM-07 the digest is the one the server reports", async () => {
    expect(await ollamaModel({ baseUrl, model: "anonymizer-llm" }).digest()).toEqual({
      ok: true,
      value: "abc123",
    });
  });
});
