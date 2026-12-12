import type { InputFile } from "../../../extraction/index.ts";
import type { Result } from "../../../shared/result.ts";
import type { Preview } from "../../application/preview.ts";
import { renderPage } from "./page.ts";

export type Analyze = (input: InputFile) => Promise<Result<Preview, string>>;

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

// Only the machine's own names: a page on another name (DNS rebinding) must not reach the worker.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

const hostName = (host: string): string => host.replace(/:\d+$/u, "").toLowerCase();

/** Whether the request names this machine and, if a page sent it, that page was ours. */
function isLocal(request: Request): boolean {
  const host = request.headers.get("host");
  if (host === null || !LOCAL_HOSTS.has(hostName(host))) return false;
  const origin = request.headers.get("origin");
  return origin === null || (URL.canParse(origin) && new URL(origin).host === host);
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

/** The routes of the local screen, as a function of a request, so it needs no socket to be tested. */
export async function handle(request: Request, analyze: Analyze): Promise<Response> {
  if (!isLocal(request)) return json({ error: "Unknown host" }, 421);
  const { pathname } = new URL(request.url);

  if (request.method === "GET" && pathname === "/healthz") return new Response("ok");
  if (request.method === "GET" && pathname === "/") {
    const nonce = crypto.randomUUID();
    return new Response(renderPage(nonce), {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
      },
    });
  }
  if (request.method === "POST" && pathname === "/api/anonymize") return upload(request, analyze);
  return json({ error: "Not found" }, 404);
}

async function upload(request: Request, analyze: Analyze): Promise<Response> {
  let file: unknown;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return json({ error: "Send the document as a form field named file" }, 400);
  }
  if (!(file instanceof File)) return json({ error: "No file received" }, 400);
  if (file.size > MAX_UPLOAD_BYTES) return json({ error: "The file is larger than 25 MB" }, 413);

  // Outputs are named after the input, so no folder part of the name may get through.
  const name = file.name.split(/[\\/]/u).pop() ?? "";
  const result = await analyze({ name, bytes: new Uint8Array(await file.arrayBuffer()) });
  return result.ok ? json(result.value, 200) : json({ error: result.error }, 422);
}
