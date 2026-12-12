# Architecture rules fixture

A tiny tree shaped like `src/`, where each `bad-*` file (one of them a test, to show tests are not
exempt from the leaf rule) breaks exactly one rule of
`.dependency-cruiser.cjs` on purpose, and the two `cycle-*` files import each other.
`test/architecture/dependency-rules.test.ts` checks that the rules report every one of them and
nothing else, so a rule that silently stops matching fails the build. This tree is never
imported by the application.
