import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { cruise, type IViolation } from "dependency-cruiser";
import extractDepcruiseConfig from "dependency-cruiser/config-utl/extract-depcruise-config";

// The rules of ADR 0007 must fail when they should, not just pass on a clean `src/`.
// The fixture breaks each rule on purpose; see test/architecture/fixture/README.md.

const ROOT = join(import.meta.dir, "..", "..");
const FIXTURE = join(import.meta.dir, "fixture");

async function violationsInFixture(): Promise<string[]> {
  const config = await extractDepcruiseConfig(join(ROOT, ".dependency-cruiser.cjs"));
  const { tsConfig: _ignored, ...options } = config.options ?? {};
  const { output } = await cruise(["src"], {
    ...options,
    baseDir: FIXTURE,
    validate: true,
    ruleSet: { forbidden: config.forbidden ?? [] },
  });
  if (typeof output === "string") throw new Error("expected a cruise result, got a report");
  return output.summary.violations
    .map((v: IViolation) => `${v.rule.name}: ${v.from} -> ${v.to}`)
    .sort();
}

const PLANTED = [
  "adapters-do-not-import-each-other: src/adapters/outbound/pdf/bad-imports-other-adapter.ts -> src/adapters/outbound/fs/writer.ts",
  "application-depends-on-domain-only: src/application/bad-imports-adapter.ts -> src/adapters/outbound/fs/writer.ts",
  "domain-is-pure: src/domain/bad-imports-adapter.ts -> src/adapters/outbound/fs/writer.ts",
  "domain-is-pure: src/domain/bad-imports-package.ts -> fs",
  "no-circular: src/domain/cycle-a.ts -> src/domain/cycle-b.ts",
  "not-to-unresolvable: src/adapters/outbound/fs/bad-unresolvable.ts -> ./missing.ts",
  "nothing-imports-main: src/adapters/inbound/cli/bad-imports-main.ts -> src/main.ts",
];

describe("architecture rules (ADR 0007)", () => {
  test("report exactly the violations planted in the fixture", async () => {
    expect(await violationsInFixture()).toEqual(PLANTED);
  });

  test("every rule has at least one planted violation", async () => {
    const config = await extractDepcruiseConfig(join(ROOT, ".dependency-cruiser.cjs"));
    const ruleNames = (config.forbidden ?? []).map((rule) => rule.name).sort();
    const planted = [...new Set(PLANTED.map((line) => line.split(":")[0]))].sort();
    expect(planted).toEqual(ruleNames);
  });
});
