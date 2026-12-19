// Architecture rules (ADR 0015, 0017). Run by `make deps`; a violation fails `make check` and CI.
// Paths are relative to the folder being checked, so the same rules run against `src/` and
// against the fixture in test/architecture/ that proves each rule fails when it should.
//
// src/<context>/{domain,application,infrastructure}/ and src/<context>/index.ts, plus src/shared/.
// Between contexts: extraction, detection, pseudonymization, classification, analysis and llm are leaves that
// import only src/shared; anonymization is the one orchestrator that imports their index.ts.
// Test files (*.test.ts) may import their test runner, fakes and adapters, so most rules skip
// them; the leaf rule does not: a test that needs two contexts lives in test/.

const TEST = "\\.test\\.ts$";
const SHARED = "^src/shared/";
const ANY_INDEX = "^src/[^/]+/index\\.ts$";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment:
        "A domain imports only its own domain, src/shared and the index of other contexts: no packages, no runtime modules, no I/O.",
      severity: "error",
      from: { path: "^src/([^/]+)/domain/", pathNot: TEST },
      to: { pathNot: ["^src/$1/domain/", SHARED, ANY_INDEX] },
    },
    {
      name: "application-does-not-reach-infrastructure",
      comment:
        "An application imports only its own domain and application, src/shared and the index of other contexts; I/O enters through ports.",
      severity: "error",
      from: { path: "^src/([^/]+)/application/", pathNot: TEST },
      to: { pathNot: ["^src/$1/(domain|application)/", SHARED, ANY_INDEX] },
    },
    {
      name: "adapters-do-not-import-each-other",
      comment: "An adapter talks to others only through ports, wired in src/main.ts.",
      severity: "error",
      from: { path: "^src/([^/]+)/infrastructure/([^/]+)/", pathNot: TEST },
      to: {
        path: "^src/[^/]+/infrastructure/",
        pathNot: "^src/$1/infrastructure/$2/",
      },
    },
    {
      name: "contexts-talk-through-index",
      comment: "A context imports another one's index.ts, never its internals.",
      severity: "error",
      from: { path: "^src/([^/]+)/", pathNot: TEST },
      to: { path: "^src/[^/]+/", pathNot: ["^src/$1/", SHARED, ANY_INDEX] },
    },
    {
      name: "index-is-domain-and-application-only",
      comment:
        "A context's public API never exposes its infrastructure: only src/main.ts wires it.",
      severity: "error",
      from: { path: ANY_INDEX },
      to: { path: "/infrastructure/" },
    },
    {
      name: "shared-is-the-base",
      comment: "src/shared imports only src/shared: no contexts, no packages.",
      severity: "error",
      from: { path: SHARED, pathNot: TEST },
      to: { pathNot: SHARED },
    },
    {
      name: "leaf-contexts-are-independent",
      comment:
        "extraction, detection, pseudonymization, classification, analysis and llm import no other context, not even in their tests: only anonymization puts them together.",
      severity: "error",
      from: { path: "^src/(extraction|detection|pseudonymization|classification|analysis|llm)/" },
      to: {
        path: "^src/(extraction|detection|pseudonymization|classification|analysis|llm|anonymization)/",
        pathNot: "^src/$1/",
      },
    },
    {
      name: "nothing-imports-main",
      comment: "src/main.ts is the composition root: it imports everything, nothing imports it.",
      severity: "error",
      from: {},
      to: { path: "^src/main\\.ts$" },
    },
    {
      name: "no-circular",
      comment: "Circular imports hide the real direction of dependencies.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "not-to-unresolvable",
      comment:
        "Every import must resolve to a file or an installed package. pdfkit is the exception: it is a dev dependency of the tests, and its types package confuses the resolver.",
      severity: "error",
      from: {},
      to: { couldNotResolve: true, pathNot: "^pdfkit$" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    // Count `import type` too: a type from an adapter in the domain is still a dependency.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: {
      extensions: [".ts", ".js", ".json"],
    },
  },
};
