// Architecture rules (ADR 0007). Run by `make deps`; a violation fails `make check` and CI.
// Paths are relative to the folder being checked, so the same rules run against `src/` and
// against the fixture in test/architecture/ that proves each rule fails when it should.
//
// Test files (*.test.ts) may import their test runner and fakes, so the layer rules skip them.

const TEST = "\\.test\\.ts$";

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "domain-is-pure",
      comment: "src/domain imports only src/domain: no packages, no runtime modules, no I/O.",
      severity: "error",
      from: { path: "^src/domain/", pathNot: TEST },
      to: { pathNot: "^src/domain/" },
    },
    {
      name: "application-depends-on-domain-only",
      comment: "src/application imports only src/domain and itself; I/O enters through ports.",
      severity: "error",
      from: { path: "^src/application/", pathNot: TEST },
      to: { pathNot: "^src/(domain|application)/" },
    },
    {
      name: "adapters-do-not-import-each-other",
      comment: "An adapter talks to others only through ports, wired in src/main.ts.",
      severity: "error",
      from: { path: "^src/adapters/(inbound|outbound)/([^/]+)/" },
      to: { path: "^src/adapters/", pathNot: "^src/adapters/$1/$2/" },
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
