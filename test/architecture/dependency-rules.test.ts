import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { cruise, type IViolation } from "dependency-cruiser";
import extractDepcruiseConfig from "dependency-cruiser/config-utl/extract-depcruise-config";

// The rules of ADR 0015 and 0017 must fail when they should, not just pass on a clean `src/`.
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
  "adapters-do-not-import-each-other: src/extraction/infrastructure/pdf/bad-imports-other-adapter.ts -> src/extraction/infrastructure/plain-text/reader.ts",
  "application-does-not-reach-infrastructure: src/extraction/application/bad-imports-infrastructure.ts -> src/extraction/infrastructure/plain-text/reader.ts",
  "contexts-talk-through-index: src/anonymization/infrastructure/fs/bad-reaches-into-context.ts -> src/extraction/domain/document.ts",
  "domain-is-pure: src/extraction/domain/bad-imports-infrastructure.ts -> src/extraction/infrastructure/plain-text/reader.ts",
  "domain-is-pure: src/extraction/domain/bad-imports-package.ts -> fs",
  "index-is-domain-and-application-only: src/detection/index.ts -> src/detection/infrastructure/ner/model.ts",
  "leaf-contexts-are-independent: src/classification/domain/bad-imports-other-leaf.ts -> src/detection/index.ts",
  "leaf-contexts-are-independent: src/detection/domain/bad-imports-other-leaf.test.ts -> src/extraction/index.ts",
  "leaf-contexts-are-independent: src/extraction/domain/bad-imports-downstream.ts -> src/detection/index.ts",
  "leaf-contexts-are-independent: src/pseudonymization/domain/bad-imports-downstream.ts -> src/anonymization/index.ts",
  "no-circular: src/extraction/domain/cycle-a.ts -> src/extraction/domain/cycle-b.ts",
  "not-to-unresolvable: src/extraction/infrastructure/plain-text/bad-unresolvable.ts -> ./missing.ts",
  "nothing-imports-main: src/anonymization/infrastructure/cli/bad-imports-main.ts -> src/main.ts",
  "shared-is-the-base: src/shared/bad-imports-context.ts -> src/extraction/index.ts",
];

describe("architecture rules (ADR 0015, 0017)", () => {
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
