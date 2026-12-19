import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

// What compose.yaml promises about the model (ADR 0022). That nothing gets out is proved by
// `make smoke`, which needs Docker; this reads the file that says how it is run.

const compose = Bun.YAML.parse(
  await readFile(join(import.meta.dir, "..", "..", "compose.yaml"), "utf8"),
) as {
  services: Record<string, Record<string, unknown>>;
  networks: Record<string, { internal?: boolean }>;
};
const service = (name: string) => compose.services[name] ?? {};

describe("LLM-02 no way out", () => {
  test("LLM-02 the model is on the internal network only, with no published port", () => {
    expect(service("llm")["networks"]).toEqual(["internal"]);
    expect(compose.networks["internal"]?.internal).toBe(true);
    expect(service("llm")["ports"]).toBeUndefined();
  });

  test("LLM-02 the commands that use it are on the internal network only", () => {
    expect(service("cli")["networks"]).toEqual(["internal"]);
    expect(service("cli")["network_mode"]).toBeUndefined();
  });

  test("LLM-02 the model's files are read-only, and the image is pinned by digest", () => {
    expect(service("llm")["volumes"]).toEqual(["llm-models:/models:ro"]);
    expect(service("llm")["image"]).toMatch(/@sha256:[0-9a-f]{64}$/u);
    expect(service("llm")["read_only"]).toBe(true);
    expect(service("llm")["cap_drop"]).toEqual(["ALL"]);
    expect(service("llm")["environment"]).toMatchObject({ OLLAMA_NO_CLOUD: "1" });
  });

  test("LLM-02 the step that imports the model has no network at all", () => {
    expect(service("llm-create")["network_mode"]).toBe("none");
  });

  test("LLM-02 no other service gets the GPU", () => {
    const withGpu = Object.entries(compose.services)
      .filter(([, definition]) => JSON.stringify(definition).includes("nvidia"))
      .map(([name]) => name);
    expect(withGpu).toEqual(["llm"]);
  });
});
