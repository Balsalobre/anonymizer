// Runs inside the worker: the proxy must forward the page and the health check to it.
import { connect } from "node:net";

function get(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = connect(8080, "proxy");
    let received = "";
    socket.setTimeout(5000, () => reject(new Error("timeout")));
    socket.on("error", reject);
    socket.on("data", (chunk) => {
      received += chunk.toString();
    });
    socket.on("close", () => resolve(received));
    socket.write(`GET ${path} HTTP/1.1\r\nHost: 127.0.0.1:8080\r\nConnection: close\r\n\r\n`);
  });
}

const health = await get("/healthz");
if (!health.startsWith("HTTP/1.1 200") || !health.endsWith("ok")) {
  console.error("FAIL: the proxy did not forward /healthz");
  process.exit(1);
}
const page = await get("/");
if (!page.includes("Anonymizer")) {
  console.error("FAIL: the proxy did not forward the page");
  process.exit(1);
}
console.log("ok: the proxy forwards the page to the worker");
