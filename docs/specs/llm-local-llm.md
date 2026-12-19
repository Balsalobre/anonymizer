# Local LLM over anonymized output

- **Code:** LLM
- **Status:** done
- **Last reviewed:** 2026-12-19

## Goal

Use a language model, on the user's machine and with no way out, to read what `run` wrote: answer
questions about the documents, point at what detection may have left written, and name the class
of a document that fingerprints did not recognize. The model sees only anonymized output (ADR
0022), and everything it says is checked against that output before it is shown.

## Rules

### What the model reads

- A folder written by `anonymizer run` (it has a `*.manifest.json`), and the `analysis.json` next
  to it if the user names one. Never an original, never the key.
- **The leak gate.** Before a document is sent, the recognizers of `run` are applied to its
  anonymized text. If any finds a validated value written in the clear (NIF, NIE, CIF, IBAN, NAF,
  phone, e-mail…), the document is not sent: `skipped <name>: personal data left (<TYPE>)`.
- Where a document is long, it is sent in windows of whole lines, with the same overlap every time
  (a window is what fits the context of 8192 tokens of the model, with 3 lines repeated; ADR 0022).

### What it is asked, and how

- A request has: the model's hash, a fixed system prompt per job, the text, a JSON schema for the
  answer, temperature 0, a fixed seed and a fixed context size. The prompts have a version
  (`promptsVersion`).
- **The code counts, the model reads.** Figures of `analysis.json` go in as facts, with the
  instruction not to calculate.
- The model runs in the service `llm` (internal network, no route out) and the commands in a
  service on the same network (ADR 0022). If it is not running: `The language model is not
running. Start it with: make llm` and exit code `2`.

### What comes back

- **Quotations are verified:** a quotation must be, character for character, in the text it
  names (after the same normalization as detection). One that is not is dropped and counted.
- **Figures are verified:** an amount or a rate in an answer must be in a document or in the facts
  (`analysis.json`, where amounts are in cents and rates in hundredths of a per cent). A quotation
  of the facts is a source called `analysis`.
- **Classes are verified:** the class is one of the list of `CLS`, and comes with a phrase of the
  text that supports it.
- The output is **advisory** and goes to files next to the reports; no report, anonymized text or
  manifest is ever rewritten:

| File                 | Written by | Holds                                                              |
| -------------------- | ---------- | ------------------------------------------------------------------ |
| `<name>.llm.json`    | `classify` | `{ class, method: "llm", phrase }` and the `llm` block below       |
| `<name>.review.json` | `review`   | `{ findings: [{ kind, quote, line, reason }], dropped }` and `llm` |

- The `llm` block: `{ model: <sha256>, promptsVersion, seed, contextTokens }`. Sorted keys, final
  line break.
- `*.llm.json` and `*.review.json` are not reports: `analyze` and the other commands skip them,
  as they skip `*.manifest.json`.

### The commands

- `anonymizer ask <input> "<question>" [--docs <glob>] [--analysis <file>]`: prints the answer,
  then `Sources:` with `  <name>: «quotation»` lines. What could not be checked is printed before
  the answer, one `Not verified: <what>` line each.
- `anonymizer classify <input>`: asks about each document whose class is `other`; prints
  `ok <name>: <class>` or `ok <name>: other`.
- `anonymizer review <input>`: prints `ok <name>: nothing to review` or `review <name>: <n>
  findings`, and `Wrote <input>/<name>.review.json`.
- Exit code `0`; `1` if a document was skipped, an answer had something unverified, or a review
  has findings; `2` for a usage error, an input that cannot be read or a model that is not running.

### Review: what it can and cannot find

The model sees the anonymized text only, so it can find **what is still written** that should
not be (`possible_leak`) and **tokens that sit where no personal data would** (`odd_token`, e.g.
a token in place of a job title). It cannot tell whether a token hid something that was not
personal: the original is not there.

## Scenarios

### LLM-01 · The model is the pinned one

- **Given** `models/llm.sha256` and a model volume
- **When** `make llm-fetch` ends
- **Then** every file of the volume matches its hash; one that does not makes the step fail and
  names the file, and the volume is not used
- **Test:** `llm-fetch.test.ts` › "LLM-01 a file that matches is kept", "LLM-01 a file that does not match fails, names the file and is not kept"

### LLM-02 · No way out

- **Given** the services `llm` and the one that runs the commands
- **When** `make smoke` runs
- **Then** neither can resolve a name or open a connection to the outside, `llm` publishes no port
  and has the model volume read-only
- **Test:** `net-llm.test.ts` › "LLM-02 the model is on the internal network only, with no published port" and four more; `make smoke-llm` (needs Docker and the GPU)

### LLM-03 · Only a folder written by `run`

- **Given** a folder with no `*.manifest.json`, and one that does not exist
- **When** `anonymizer ask`, `classify` or `review` read them
- **Then** each is refused, nothing is sent: `Not a folder written by run: <path>` and
  `Input not found: <path>`; exit code 2
- **Test:** `llm-folder.test.ts` › "LLM-03 only a folder written by run"

### LLM-04 · The leak gate

- **Given** an anonymized text with a valid NIF written in the clear, and another without
- **When** the folder is asked about
- **Then** the first is not sent (`skipped <name>: personal data left (NIF)`), the second is, and
  the exit code is 1
- **Test:** `llm-folder.test.ts` › "LLM-04 a document with a NIF written is not sent, the other is"

### LLM-05 · The model is not running

- **Given** no answer from the model's address
- **When** any command runs
- **Then** `The language model is not running. Start it with: make llm`, exit code 2, nothing
  written
- **Test:** `ollama-model.test.ts` › "LLM-05 nothing answers"; `llm-folder.test.ts` › "LLM-05 the model is not running, and nothing is written"; `command-line.test.ts` › "LLM-05 with no model running, the message and the code 2"

### LLM-06 · The same request every time

- **Given** a document and a question
- **When** the request is built twice
- **Then** it is the same bytes: temperature 0, the fixed seed and context, the schema, the
  versioned prompt, and nothing of the machine (no date, no path)
- **Test:** `request.test.ts` › "LLM-06 the same bytes, with the fixed parameters and no date or path"; `ollama-model.test.ts` › "LLM-06 the body has the fixed parameters, the schema and the prompts"

### LLM-07 · The model's hash travels with what it says

- **Given** an answer, a class and a review
- **When** their files are written
- **Then** each has the `llm` block with the model's hash and `promptsVersion`; keys sorted, final
  line break
- **Test:** `llm-folder.test.ts` › "LLM-07 the sidecar of a review has the llm block, sorted, with a final line break"

### LLM-10 · A question, with its sources

- **Given** two payslips and a model that answers «Retención IRPF: 351,85 €» quoting the line of
  `payslip-2025-01`
- **When** `anonymizer ask out "¿Cuánto se retuvo en enero?"` runs
- **Then** the answer is printed with `Sources:` and `payslip-2025-01: «Retención IRPF …»`; exit
  code 0
- **Test:** `llm-folder.test.ts` › "LLM-10 a question, with its sources"; `ask.test.ts` › "LLM-10 a cited, found answer has its sources and nothing unverified"

### LLM-11 · A quotation that is not in the text

- **Given** a model that answers with a quotation no document contains
- **When** the answer is checked
- **Then** the quotation is not shown as a source, the answer is printed after `Not verified:`,
  and the exit code is 1
- **Test:** `ask.test.ts` › "LLM-11 it is not a source, and it is said"; `llm-commands.test.ts` › "LLM-11 and LLM-12 what could not be checked is said first, and the code is 1"

### LLM-12 · Figures come from the analysis

- **Given** `analysis.json` with a withholding of 422220 cents and a model that answers 4.222,20 €;
  and another that answers 4.500,00 €
- **When** each answer is checked
- **Then** the first is verified (and a quotation of the facts is a source called `analysis`); the
  second is `Not verified: 4.500,00 is in no document`, and the request told the model not to
  calculate
- **Test:** `ask.test.ts` › "LLM-12 a figure that is nowhere is not"; `figures.test.ts` › "LLM-12 a figure of a document or of the facts is found; any other is not"; `llm-folder.test.ts` › "LLM-12 the analysis goes in as facts, and a figure only in them is verified"

### LLM-13 · Too much to read at once

- **Given** documents that together are over the context
- **When** a question is asked of all of them
- **Then** nothing is sent: `Too much to read at once: <n> tokens, the limit is <m>. Name fewer
  documents with --docs`; exit code 2
- **Test:** `llm-folder.test.ts` › "LLM-13 too much to read at once"

### LLM-14 · Choosing documents

- **Given** documents `payslip-2025-01` … `payslip-2025-12` and `tax-return`
- **When** `--docs 'payslip-*'` is given
- **Then** only those are in the request; a glob that matches none is refused: `No documents match:
  <glob>`
- **Test:** `llm-folder.test.ts` › "LLM-14 choosing documents"

### LLM-15 · The documents do not say

- **Given** a question the documents do not answer, and a model that says so
- **When** the answer is read
- **Then** `The documents do not say.` is printed with no sources, exit code 0
- **Test:** `llm-folder.test.ts` › "LLM-15 the documents do not say"

### LLM-20 · A class for what fingerprints left as `other`

- **Given** a document classed `other` with `method: "none"`, and a model that answers `contract`
  with a phrase that is in the text
- **When** `anonymizer classify out` runs
- **Then** `<name>.llm.json` says `{ class: "contract", method: "llm", phrase }`, the report of the
  document is byte for byte what it was, and `ok <name>: contract` is printed
- **Test:** `llm-folder.test.ts` › "LLM-20 the class goes to a file of its own, and the report is not touched"

### LLM-21 · Only `other` is asked

- **Given** a payslip classed by rule and a document classed `other`
- **When** `classify` runs
- **Then** one request is made, for the second
- **Test:** `llm-folder.test.ts` › "LLM-21 only other is asked"

### LLM-22 · A class outside the list, or with no support

- **Given** a model that answers `insurance`, and another that answers `payslip` with a phrase
  that is not in the text
- **When** the answers are checked
- **Then** both documents stay `other` in their files, with `method: "llm"` and `rejected` saying
  why (`class`, `phrase`)
- **Test:** `classify.test.ts` › "LLM-22 a class that is not in the list", "LLM-22 a phrase that is not in the text"

### LLM-30 · A possible leak

- **Given** an anonymized text with «Don Anselmo Ruiz» written in the clear, and a model that
  reports it with its quotation
- **When** `anonymizer review out` runs
- **Then** `<name>.review.json` has a finding `{ kind: "possible_leak", quote, line, reason }`, the
  line is where the quotation is, and `review <name>: 1 findings` is printed; exit code 1
- **Test:** `llm-folder.test.ts` › "LLM-30 a possible leak"

### LLM-31 · A finding that is not in the text

- **Given** a model that reports a quotation that is not in the text
- **When** the review is checked
- **Then** the finding is dropped and `dropped` counts it
- **Test:** `review.test.ts` › "LLM-31 it is dropped and counted"

### LLM-32 · A token is not a leak, and an odd token is not a name

- **Given** a model that reports a token as a `possible_leak`, and an `odd_token` whose quotation
  has no token
- **When** the review is checked
- **Then** both are dropped
- **Test:** `review.test.ts` › "LLM-32 both are dropped"

### LLM-33 · Nothing of the output is changed

- **Given** a folder written by `run`
- **When** `ask`, `classify` and `review` have run
- **Then** every `.md`, report and manifest of the run is byte for byte what it was; only
  `*.llm.json` and `*.review.json` were added
- **Test:** `llm-folder.test.ts` › "LLM-33 nothing of the output is changed"

### LLM-34 · Nothing to review

- **Given** a clean text and a model that reports nothing
- **When** `review` runs
- **Then** `ok <name>: nothing to review`, an empty `findings`, exit code 0
- **Test:** `llm-folder.test.ts` › "LLM-34 nothing to review"

### LLM-35 · A long document, in windows

- **Given** a text longer than a window and a leak in the second window
- **When** `review` runs
- **Then** the windows are whole lines with the fixed overlap, the finding is found with the line
  number of the whole document, and a finding in the overlap is counted once
- **Test:** `llm-folder.test.ts` › "LLM-35 a finding in the second window has the line of the whole document"; `windows.test.ts` › "LLM-35 windows are whole lines with the same overlap, and cover every line"

### LLM-40 · The commands

- **Given** no arguments, an unknown option, a missing question
- **When** any of the three commands runs
- **Then** the usage is printed and the exit code is 2
- **Test:** `llm-commands.test.ts` › "LLM-40 the arguments of each command", "LLM-40 no arguments, a missing question, an option of another command"

### LLM-41 · Sidecar files are not reports

- **Given** a folder with reports and their `*.llm.json` and `*.review.json`
- **When** `anonymizer analyze` reads it
- **Then** the result is the one it had without the sidecar files: none is `unreadable`
- **Test:** `llm-folder.test.ts` › "LLM-41 sidecar files are not reports"

### LLM-42 · With the real model

- **Given** the pinned model and the synthetic documents
- **When** the three commands run
- **Then** the answers of the spike's table are reproduced (class of each `other` fixture, the
  planted leaks, the figures of ANA-08), twice with the same result on this machine
- **Test:** Manual (`make llm-eval`, needs the GPU; the table is in spike 0005)

## Out of scope / pending

- A question screen in the local web interface.
- Retrieval over many documents (embeddings, a vector store): the limit of LLM-13 is the limit.
- Applying a finding automatically (a new token needs the key and rewrites an output).
- Letting `analyze` use a class given by the model; it still ignores classes it has no reader for.
- A model that sees images; OCR already turns pages into text.
- Real-document evaluation: only synthetic and public corpora are measured (ADR 0008).
