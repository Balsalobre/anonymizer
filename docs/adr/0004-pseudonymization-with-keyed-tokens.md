# ADR 0004 · Pseudonymization with keyed tokens, plus generalization

- **Status:** Accepted (2026-12-10). Proposed 2026-12-09.
- **Related:** [ADR 0003](0003-deterministic-typed-pipeline.md), specs `PSE` and `GEN`.

## Context

After detection, each personal datum has to be replaced. The output must stay useful for
analysis (phase 7): we want to join a tax return with the payslips of the same person, and keep
coarse attributes such as province or decade of birth.

Legal framing (GDPR, Art. 4(5) and Recital 26): **pseudonymized data is still personal data**
as long as additional information (here, the key) allows re-identification. Only data that can
no longer be linked to a person, by any reasonably likely means, is anonymous.

## Options

1. **Suppression:** replace with a label (`[NIF]`).
   - ✔ Irreversible and simple.
   - ✘ Documents of the same person can no longer be joined.
2. **Random tokens with a lookup table.**
   - ✔ Joinable within a run.
   - ✘ Not deterministic; the table is a file full of personal data that must be protected.
3. **Keyed hash tokens:** `token = type + HMAC-SHA256(key, normalize(value))`, truncated.
   - ✔ Deterministic and joinable across documents and runs that share a key. No lookup table
     needed. Without the key, the token cannot be brute-forced the way a plain hash of a DNI
     (only ~10⁸ possibilities) can.
   - ✘ Whoever holds the key can confirm a guess. Losing the key only breaks future linkage.

## Decision

**Option 3, combined with generalization.**

- Token format: `<TYPE_xxxxxxxxxxxx>`, 12 hex characters (48 bits) of the HMAC. By the birthday
  bound, the chance of a collision among _n_ distinct values of one type is about n²/2⁴⁹:
  roughly 2 × 10⁻⁷ for 10,000 values. With 8 hex characters (32 bits) it would be about 1 %,
  and a collision can only be fixed by changing the key, which breaks linkage.
- A collision between two different values of the same type **within one run** is detected and
  fails the run; it is not silently merged. Collisions across runs are not checked, because that
  would need a stored registry of tokens; at 48 bits they are negligible.
- Values are normalized before hashing (upper case, no spaces or hyphens, canonical IBAN), so
  `12345678-z` and `12345678Z` get the same token.
- The key is 32 random bytes in a local file outside the repository (`keys/`, git-ignored),
  one key per **dataset**. Using a new key deliberately breaks linkage with earlier outputs.
- Invalid candidates (ADR 0005) are replaced too: a mistyped DNI still identifies someone.
- No token → value map is stored by default.
- Generalization for quasi-identifiers: postcode → province, date of birth → decade of birth
  (not age: it would need today's date, and ADR 0003 allows no clock),
  street address → municipality, amounts kept (they are the data to analyse) unless a spec says
  otherwise.

## Consequences

- Reports and documentation call the output **pseudonymized**, never "anonymous".
- Re-identification risk from combined attributes (rare job + small town + exact salary) is
  reduced, not removed. Formal k-anonymity is out of scope.
- Tests use a fixed, public test key; real keys never appear in fixtures.
