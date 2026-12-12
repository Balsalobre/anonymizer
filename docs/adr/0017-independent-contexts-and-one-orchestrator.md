# ADR 0017 · Independent contexts, and one orchestrator that knows them all

- **Status:** Accepted (2026-12-12).
- **Supersedes:** the direction between contexts in [ADR 0015](0015-bounded-contexts.md); its
  layers and its `index.ts` rule stay.
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md), [ADR 0004](0004-pseudonymization-with-keyed-tokens.md),
  [ADR 0005](0005-layered-detection.md).

## Context

ADR 0015 split the code into four contexts in one direction:
`anonymization → pseudonymization → detection → extraction → shared`. It works, and
dependency-cruiser enforces it, but the arrows go **through the domains**:

- `detection/domain` imports `Document` and `labelAbove` from `extraction`.
- `pseudonymization/domain` imports `Entity` and `normalize` from `detection`.

So a change to how a page is modelled can break a recognizer, and a change to `Entity` can break
token assignment, although neither context cares about the other's reasons to change. The chain
also gets longer with every phase: OCR, classification and analysis would each have to find a place
in a line where everything to their left can see them.

ADR 0015 looked at "each context with its own model and a translation between them" (its option 4)
and set it aside as too much mapping. TypeScript makes it cheaper than it looked: types are
**structural**, so a context can declare the shape it needs and the caller passes its own object if
it fits. No mapping code is needed, and the compiler still checks the fit.

## Options

1. **Keep ADR 0015.** A one-way, documented dependency is a valid relationship between contexts
   (customer and supplier). No work, but the domains stay coupled.
2. **An event bus.** Each context publishes what it found and the next one listens. The run is
   synchronous and needs the whole of it at once (a token collision between any two documents
   fails the run; nothing is written until every output has passed verification). A bus would hide
   that order, and the contexts would still share the schemas of the events, so they would not be
   any less coupled.
3. **Independent contexts and one orchestrator.** `extraction`, `detection` and `pseudonymization`
   import only `shared`. Each declares, in its own words, the input it needs. `anonymization` is the
   only context that knows the others: it runs the use case and passes the output of one to the
   next. `main.ts` still wires the adapters to the ports.

## Decision

**Option 3.**

```
                 anonymization  (orchestrator: run, preview, CLI, web)
                /       |        \
       extraction   detection   pseudonymization
                \       |        /
                      shared     (Result, and the names of the entity types)
```

- **Leaf contexts import only `shared`.** `extraction`, `detection` and `pseudonymization` never
  import each other, not even their `index.ts`.
- **Each leaf declares its own input.** `detection` declares the page it reads (a number, the text
  and, if there are any, the cells with the text above them) and owns `labelAbove`. `extraction`'s
  `Page` fits that shape, so the orchestrator passes it as it is. `pseudonymization` declares the
  value it replaces (type, text, place, whether it was validated, and its normalized form).
  `detection`'s `Entity` fits it.
- **Normalizing a value is detection's job.** Knowing that `ES91 2100…` and `ES9121…` are one IBAN,
  or that a CCC is an IBAN without its prefix, is knowledge of the formats. `detection` adds the
  normalized form to each entity, and `pseudonymization` hashes it without knowing any format.
- **A small shared kernel**: `shared/` gets the list of entity types (`NIF`, `PERSON`,
  `POSTCODE`…), the words that every context and the outputs use. It holds nothing else but
  `Result`.
- **`anonymization` is the orchestrator.** It may import the `index.ts` of every leaf. Its use
  cases (`anonymize a run`, `preview one document`) live in `application/`; the CLI and the web
  are inbound adapters that only parse input and call them.
- **dependency-cruiser** encodes the new rules, and the fixture in `test/architecture/` gets a
  planted violation for each (for example, `extraction` importing `detection`, and a leaf's test
  importing another leaf).
- **Tests that cross contexts live in `test/`**, as before; a leaf's unit tests build their inputs
  by hand.

## Consequences

- Each leaf can be read, tested and explained by itself: the posts can show one context without the
  rest.
- A new context (OCR inside `extraction`, `classification`, `analysis`) is a new leaf; only the
  orchestrator learns about it.
- If two shapes stop fitting, the compiler fails in `anonymization`, the one place where the
  contexts meet, and that is where the translation goes.
- `shared` grows by one list. If it ever starts to hold behaviour, this ADR has failed.
- Moving `labelAbove` and `normalize`, and the scenarios that test them, costs one refactor with no
  change of behaviour. The golden files must not change.
