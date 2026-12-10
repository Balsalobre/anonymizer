// Spike: a gateway that publishes a port and relays to a worker on an internal network.
// Usage: bun server.ts <gateway|worker>
import { probe } from "./probe.ts";

const role = process.argv[2] === "gateway" ? "gateway" : "worker";
const port = role === "gateway" ? 8787 : 8788;

Bun.serve({
  hostname: "0.0.0.0",
  port,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (role === "gateway" && pathname.startsWith("/worker")) {
      const relayed = await fetch(`http://worker:8788${pathname.slice("/worker".length) || "/"}`);
      return new Response(await relayed.text(), { status: relayed.status });
    }
    if (pathname === "/probe") return Response.json({ role, ...(await probe()) });
    return new Response(`${role} ok\n`);
  },
});
console.log(`${role} listening on ${port}`);
