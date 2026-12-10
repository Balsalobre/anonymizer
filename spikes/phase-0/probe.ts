// Spike: try to reach the internet three ways and report what happened.
import { lookup } from "node:dns/promises";

async function attempt(what: () => Promise<unknown>): Promise<string> {
  try {
    const value = await what();
    return `REACHED (${String(value).slice(0, 40)})`;
  } catch (error) {
    return `blocked (${error instanceof Error ? error.message : String(error)})`.slice(0, 90);
  }
}

const timeout = () => AbortSignal.timeout(5000);

export async function probe(): Promise<Record<string, string>> {
  return {
    dnsLookup: await attempt(async () => (await lookup("example.com")).address),
    httpsByName: await attempt(
      async () => (await fetch("https://example.com", { signal: timeout() })).status,
    ),
    httpByIp: await attempt(
      async () => (await fetch("http://1.1.1.1", { signal: timeout() })).status,
    ),
  };
}

if (import.meta.main) console.log(JSON.stringify(await probe(), null, 2));
