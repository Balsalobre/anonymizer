# Local web interface

- **Code:** WEB
- **Status:** done
- **Last reviewed:** 2026-12-12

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
- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-01"

### WEB-02 · Health check

- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-02"

### WEB-03 · A foreign host is refused

- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-03"

### WEB-04 · A foreign origin is refused

- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-04"

### WEB-05 · Upload

- **Given** a document
- **When** it is posted to `/api/anonymize`
- **Then** the preview is returned
- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-05"; `src/anonymization/application/preview.test.ts` › "WEB-05"

### WEB-06 · Only the file name

- **Given** a file uploaded with the folders of its path in its name (`C:\Users\x\a.txt`)
- **When** it is posted to `/api/anonymize`
- **Then** the document is processed with its base name only (`a.txt`)
- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-06"

### WEB-07 · A failure is explained

- **Given** a document that cannot be processed (a file that cannot be read, a name with personal
  data)
- **When** it is posted to `/api/anonymize`
- **Then** the answer is **422** with `{ "error": "..." }`, a reason for people that quotes nothing
  from the document
- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-07";
  `src/anonymization/application/preview.test.ts` › "WEB-07"

### WEB-08 · No file, unknown route

- **Given** a post to `/api/anonymize` with no `file` part, or a request to any other route
- **When** it is handled
- **Then** the answer is **400** for the first and **404** for the second
- **Test:** `src/anonymization/infrastructure/web/handler.test.ts` › "WEB-08"

## Out of scope / pending

- The 25 MB limit and the upload timeout are not tested.
- Several documents at once, and a button to write the outputs to disk.
