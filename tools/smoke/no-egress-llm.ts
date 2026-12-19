// Runs inside the `cli` service, which is the only one that talks to the model: it must reach the
// model and nothing outside (spec NET, spec LLM-02).
export {};

const model = process.env["ANONYMIZER_LLM_URL"] ?? "http://llm:11434";
try {
  const response = await fetch(`${model}/api/tags`, { signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(String(response.status));
  console.log("ok: the model answers");
} catch {
  console.error(`FAIL: the model is not reachable at ${model}`);
  process.exit(1);
}

for (const target of ["https://example.com", "http://1.1.1.1"]) {
  try {
    await fetch(target, { signal: AbortSignal.timeout(5000) });
    console.error(`FAIL: the commands reached ${target}`);
    process.exit(1);
  } catch {
    console.log(`ok: ${target} is not reachable`);
  }
}
