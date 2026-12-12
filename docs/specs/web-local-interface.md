# Local web interface

- **Code:** WEB
- **Status:** done
- **Last reviewed:** 2026-12-11

## Goal

Drop a document in a page on this machine and see the original next to the anonymized result,
with what was found highlighted, without using the command line.

## Rules

- `anonymizer serve [--key] [--host] [--port]` listens on `127.0.0.1:8080` by default. In Docker,
  `make web` publishes it only on `127.0.0.1:8787` (`ANONYMIZER_PORT` changes the port).
- Routes: `GET /` (the page), `GET /healthz` (`ok`) and `POST /api/anonymize` (one `file` part).
- The page loads nothing from outside: CSP `default-src 'none'` with a nonce per request, and
  `connect-src 'self'`. It is built with `textContent`, never `innerHTML`.
- A `Host` that is not `localhost`, `127.0.0.1` or `[::1]` gets **421** (DNS rebinding). An `Origin`
  different from `Host` gets 421.
- Upload limit: 25 MB (**413**). No file: **400**. A document that fails: **422** with
  `{ "error": "..." }`. Errors never quote a document.
- Only the base name of the uploaded file is used. Nothing is written to disk: the answer holds
  the pages, the entities and the outputs, and the page offers them as downloads.
- Entities not validated are shown with a dashed outline.

## Scenarios

### WEB-01 · The page and its policy

- **When** `GET /`
- **Then** 200, the page, and a CSP that allows no outside resource
- **Test:** `handler.test.ts` › "serves the page with a policy that allows no outside resource"

### WEB-02 · Health check

- **Test:** `handler.test.ts` › "answers the health check"

### WEB-03 · A foreign host is refused

- **Test:** `handler.test.ts` › "refuses a host that is not this machine"

### WEB-04 · A foreign origin is refused

- **Test:** `handler.test.ts` › "refuses a request sent from a page of another origin"

### WEB-05 · Upload

- **Given** a document
- **When** it is posted to `/api/anonymize`
- **Then** the preview is returned
- **Test:** `handler.test.ts` › "returns what was found in an uploaded document"; `preview.test.ts` › "gives the original, where the data is, and the outputs"

### WEB-06 · Only the file name

- **Test:** `handler.test.ts` › "passes only the file name, not the folders of its path"

### WEB-07 · A failure is explained

- **Test:** `handler.test.ts` › "explains why a document failed"

### WEB-08 · No file, unknown route

- **Test:** `handler.test.ts` › "rejects a request with no file, and unknown routes"

## Out of scope / pending

- The 25 MB limit and the upload timeout are not tested.
- Several documents at once, and a button to write the outputs to disk.
