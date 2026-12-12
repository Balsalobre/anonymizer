import type { WebServer } from "../../application/web-server.ts";
import { handle, MAX_UPLOAD_BYTES } from "./handler.ts";

export const bunWebServer: WebServer = {
  listen({ host, port }, analyze) {
    Bun.serve({
      hostname: host,
      port,
      maxRequestBodySize: MAX_UPLOAD_BYTES + 1024 * 1024,
      // Reading a PDF and running the model can take a while on a slow machine.
      idleTimeout: 120,
      fetch: async (request) => {
        try {
          return await handle(request, analyze);
        } catch (error) {
          // The message of an unexpected error could quote a document, so it is not shown.
          console.error(`Unexpected error: ${error instanceof Error ? error.name : "unknown"}`);
          return Response.json({ error: "Unexpected error" }, { status: 500 });
        }
      },
    });
  },
};
