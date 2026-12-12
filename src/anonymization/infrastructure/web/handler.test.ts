import { describe, expect, test } from "bun:test";
import { err, ok } from "../../../shared/result.ts";
import type { Preview } from "../../application/preview.ts";
import { type Analyze, handle } from "./handler.ts";

const preview: Preview = {
  name: "a.txt",
  pages: [{ number: 1, text: "NIF 12345678Z" }],
  entities: [{ page: 1, start: 4, end: 13, type: "NIF", validated: true }],
  pagesWithoutText: [],
  outputs: [{ name: "a.md", content: "NIF <NIF=x>" }],
};
const analyze: Analyze = async () => ok(preview);

const request = (path: string, init: RequestInit = {}, host = "127.0.0.1:8080") =>
  new Request(`http://${host}${path}`, {
    ...init,
    headers: { host, ...(init.headers as Record<string, string> | undefined) },
  });

function upload(name = "a.txt", content = "NIF 12345678Z") {
  const body = new FormData();
  body.append("file", new File([content], name));
  return request("/api/anonymize", { method: "POST", body });
}

describe("local web screen", () => {
  test("WEB-01 serves the page with a policy that allows no outside resource", async () => {
    const response = await handle(request("/"), analyze);
    expect(response.status).toBe(200);
    const policy = response.headers.get("content-security-policy") ?? "";
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("connect-src 'self'");
    expect(await response.text()).toContain("Drop a document");
  });

  test("WEB-02 answers the health check", async () => {
    expect(await (await handle(request("/healthz"), analyze)).text()).toBe("ok");
  });

  test("WEB-03 refuses a host that is not this machine", async () => {
    expect((await handle(request("/", {}, "example.com"), analyze)).status).toBe(421);
    expect((await handle(request("/", {}, "localhost:8080"), analyze)).status).toBe(200);
  });

  test("WEB-04 refuses a request sent from a page of another origin", async () => {
    const hostile = request("/healthz", { headers: { origin: "http://evil.example" } });
    expect((await handle(hostile, analyze)).status).toBe(421);
  });

  test("WEB-05 returns what was found in an uploaded document", async () => {
    const response = await handle(upload(), analyze);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(preview);
  });

  test("WEB-06 passes only the file name, not the folders of its path", async () => {
    let seen = "";
    await handle(upload("C:\\Users\\x\\a.txt"), async (input) => {
      seen = input.name;
      return ok(preview);
    });
    expect(seen).toBe("a.txt");
  });

  test("WEB-07 explains why a document failed", async () => {
    const response = await handle(upload(), async () => err("unsupported file type"));
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ error: "unsupported file type" });
  });

  test("WEB-08 rejects a request with no file, and unknown routes", async () => {
    const empty = request("/api/anonymize", { method: "POST", body: new FormData() });
    expect((await handle(empty, analyze)).status).toBe(400);
    expect((await handle(request("/other"), analyze)).status).toBe(404);
  });
});
