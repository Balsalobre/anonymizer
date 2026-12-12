// Runs inside the worker: nothing outside may be reachable, by name or by address (spec NET).
export {};

const targets = ["https://example.com", "http://1.1.1.1"];

for (const target of targets) {
  try {
    await fetch(target, { signal: AbortSignal.timeout(5000) });
    console.error(`FAIL: the worker reached ${target}`);
    process.exit(1);
  } catch {
    console.log(`ok: ${target} is not reachable`);
  }
}
