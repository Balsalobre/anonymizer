# Pseudonymization

- **Code:** PSE
- **Status:** proposed (v0.2.1: `CONTRIBUTION_ACCOUNT`)
- **Last reviewed:** 2026-12-10

## Goal

Replace each entity with a token that is always the same for the same value and key, so documents
can be joined without showing the value (ADR 0004).

## Rules

- A token is `<TYPE_xxxxxxxxxxxx>`: the first 12 lower-case hex characters of
  HMAC-SHA256(key, normalized value in UTF-8).
- Every entity that survives overlap resolution gets a token, **validated or not**. The only
  exceptions are the ones `GEN` generalizes.
- Only the spans of entities change. The rest of the text stays as it was, character by character.
- **Key:** 32 bytes, stored as a text file with 64 hex characters and an optional final line break.
- **Key fingerprint:** the first 12 hex characters of the SHA-256 of the key's bytes.
- **Collision:** two different normalized values of one type with the same token fail the whole
  run, and nothing is written. The message does not show the values:
  `Token collision in type NIF. Nothing was written. A new key fixes it, but breaks linkage with earlier outputs.`

### Normalization

Two ways of writing one value must give one token. Spaces, hyphens, dots and slashes are removed
from every type except email.

| Type                   | Then                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------ |
| `NIF`, `NIE`, `CIF`    | Upper case                                                                                 |
| `IBAN`                 | Upper case. A validated CCC becomes its full IBAN; an invalid one stays as its 20 digits   |
| `NAF`                  | Nothing more                                                                               |
| `CONTRIBUTION_ACCOUNT` | Nothing more                                                                               |
| `CUPS`                 | Upper case, first 20 characters only: the optional last two do not change the supply point |
| `PHONE`                | `0034` becomes `+34`; a number without a prefix gets `+34`                                 |
| `EMAIL`                | Lower case                                                                                 |
| Invalid ones           | `POSTCODE`: nothing more. `DATE_OF_BIRTH`: lower case                                      |

## Scenarios

The test key is the public one: bytes `00`, `01`… `1f` (ADR 0004).

### PSE-01 · Known tokens

- **Given** the test key
- **When** these values are pseudonymized
- **Then** the tokens are:

  | Value                      | Token                                 |
  | -------------------------- | ------------------------------------- |
  | `12345678Z`                | `<NIF_6daa784a6ada>`                  |
  | `ES9121000418450200051332` | `<IBAN_3fd012231a0c>`                 |
  | `281234567840`             | `<NAF_ac992c024339>`                  |
  | `28123456742`              | `<CONTRIBUTION_ACCOUNT_403452391c43>` |
  | `ES0021000000000001RK`     | `<CUPS_b2a9c55bd42e>`                 |
  | `+34600000001`             | `<PHONE_4fb5ae0f264b>`                |
  | `persona@example.com`      | `<EMAIL_f9d128b60f0e>`                |

- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-01"

### PSE-02 · One value, several spellings

- **Given** each of these groups: `12345678Z`, `12345678-z`, `12.345.678-Z`; `600000001`,
  `600 000 001`, `0034600000001`; `Persona@Example.com`, `persona@example.com`;
  `ES0021000000000001RK`, `ES0021000000000001RK1F`; `28/12345678/40`, `281234567840`
- **When** they are pseudonymized
- **Then** all the values in a group get the same token
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-02"

### PSE-03 · Account number and IBAN

- **Given** `2100 0418 45 0200051332` and `ES91 2100 0418 4502 0005 1332`
- **When** they are pseudonymized
- **Then** both become `<IBAN_3fd012231a0c>`
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-03"

### PSE-04 · Another key

- **Given** the same value and two different keys
- **When** it is pseudonymized with each
- **Then** the tokens differ
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-04"

### PSE-05 · Invalid candidates are hidden too

- **Given** the test key and the text `NIF 12345678A`
- **When** it is pseudonymized
- **Then** the text is `NIF <NIF_64dcea40ea55>`
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-05"

### PSE-06 · The rest of the text is untouched

- **Given** the text `Año\t2026 😀\r\nNIF: 12345678Z, email: persona@example.com.\r\n`
- **When** it is pseudonymized with the test key
- **Then** the text is
  `Año\t2026 😀\r\nNIF: <NIF_6daa784a6ada>, email: <EMAIL_f9d128b60f0e>.\r\n`
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-06"

### PSE-07 · Collision

- **Given** a `Hasher` that always returns the same hash, and two documents with a different NIF each
- **When** the run executes
- **Then** it fails with the message above and nothing is written
- **Test:** `test/pseudonymization/pseudonymization.test.ts` and
  `src/anonymization/application/anonymize-documents.test.ts` › "PSE-07"

### PSE-08 · Not a collision

- **Given** the same `Hasher`, and the same NIF written in two ways
- **When** the run executes
- **Then** it succeeds
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-08"

### PSE-09 · Key fingerprint

- **Given** the test key
- **When** its fingerprint is computed
- **Then** it is `630dcd2966c4`
- **Test:** `test/pseudonymization/pseudonymization.test.ts` › "PSE-09"

## Out of scope / pending

- Collisions across runs (ADR 0004) and reversing tokens.
- Text in the input that already looks like a token is left as it is.
