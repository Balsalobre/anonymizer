# Command-line interface

- **Code:** CLI
- **Status:** done
- **Last reviewed:** 2026-12-11

## Goal

Process one document or a folder with one command, and create the key it needs.

## Rules

### Commands

```
anonymizer run <input> <output> [--key <file>]
anonymizer keygen <file>
anonymizer --help
```

- `--key` is `keys/default.key` if not given.
- `make keygen` creates `keys/default.key`, and `make run` processes `data/` into `out/` with it.
  Both run in the container without network (ADR 0009).

### run

- `<input>` is a file or a folder. Subfolders are not visited. Documents go in file name order.
- Only `.txt`, `.md` and `.pdf`, in upper or lower case, are read. In a folder, other files are skipped and
  do not count as failures.
- `<output>` is created if missing. It cannot be the input folder, the folder of the input file or
  anything inside them: a `.md` input would be overwritten. Links are followed, and `data` and `DATA`
  are one folder where the disk does not tell them apart.
- If the key is missing, `run` **never creates one**: a mistyped path would break linkage with
  earlier outputs without anyone noticing.

### Messages

Results go to standard output and errors to standard error. Neither shows a value found in a
document, nor the key.

| When                    | Message                                                                                                                                                                    |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document done           | `ok renta.txt: 12 entities (1 not validated)`                                                                                                                              |
| Some page has no text   | `ok renta.pdf: 12 entities (1 not validated); no text on pages 2, 5`                                                                                                       |
| File skipped            | `skipped foto.png: unsupported file type`                                                                                                                                  |
| Document failed         | `failed renta.txt: not valid UTF-8`                                                                                                                                        |
| End of a run            | `Names and organizations come from a model, and addresses without a label from a list of street kinds and towns; both can miss some. Review the output before sharing it.` |
| Key missing             | `Key file not found: keys/default.key. Create it with: anonymizer keygen keys/default.key`                                                                                 |
| Key malformed           | `Invalid key file: keys/default.key. Expected 64 hex characters.`                                                                                                          |
| Input missing           | `Input not found: data`                                                                                                                                                    |
| Nothing to read         | `No .txt, .md or .pdf files in: data`                                                                                                                                      |
| Output inside the input | `The output folder must be outside the input folder: data`                                                                                                                 |
| Key created             | `Key created: keys/default.key (fingerprint 630dcd2966c4). Keep it private and backed up.`                                                                                 |
| Key already there       | `Key file already exists: keys/default.key. It was not changed.`                                                                                                           |
| System error            | `Error: ` and what the system says, such as a full disk or a file that cannot be read                                                                                      |

### Exit codes

| Code | Meaning                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------- |
| 0    | Everything went well                                                                                    |
| 1    | Some document failed; any others were written                                                           |
| 2    | Wrong usage or the whole run failed; no document was written, except perhaps some before a system error |

### keygen

- Writes 32 random bytes as 64 hex characters, readable only by their owner (mode `600`; it has no
  effect on a Windows folder). It creates the parent folder if missing.
- It **never overwrites** a file: losing a key breaks linkage for good.

## Scenarios

### CLI-01 · A folder

- **Given** a key and a folder with `b.txt`, `a.md` and `foto.png`
- **When** `anonymizer run in out` runs
- **Then** `out` has the six outputs, `a.md` is reported before `b.txt`, `foto.png` is skipped, the
  closing warning is shown, and the exit code is 0
- **Test:** `test/cli/command-line.test.ts` › "CLI-01"

### CLI-02 · One file

- **Given** a key and the file `in/renta.TXT`
- **When** `anonymizer run in/renta.TXT out` runs
- **Then** `out` has `renta.md`, `renta.json` and `renta.manifest.json`, and the exit code is 0
- **Test:** `test/cli/command-line.test.ts` › "CLI-02"

### CLI-03 · One document fails

- **Given** a folder with one valid file and one that is not UTF-8
- **When** `run` is executed
- **Then** the valid one is written, the other is reported as failed, and the exit code is 1
- **Test:** `test/cli/command-line.test.ts` › "CLI-03"

### CLI-04 · No key

- **Given** no file in `keys/default.key`
- **When** `anonymizer run in out` runs
- **Then** the "Key missing" message is shown, no key is created, nothing is written, and the exit
  code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-04"

### CLI-05 · Malformed key

- **Given** a key file with 63 characters, or with one that is not hex
- **When** `run` is executed
- **Then** the "Key malformed" message is shown, without the content, and the exit code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-05"

### CLI-06 · Output over the input

- **Given** a folder `in` with `renta.md`
- **When** `anonymizer run in in`, `anonymizer run in in/out` or `anonymizer run in/renta.md in` runs
- **Then** the "Output inside the input" message is shown, `renta.md` does not change, and the exit
  code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-06". The upper and lower case part: Manual, on
  Windows

### CLI-07 · Nothing to process

- **Given** an input that does not exist, an empty folder, or the file `foto.png`
- **When** `run` is executed
- **Then** the "Input missing" message is shown for the first and "Nothing to read" for the others,
  and the exit code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-07"

### CLI-08 · Whole run fails

- **Given** a folder with `renta.txt` and `renta.md`
- **When** `run` is executed
- **Then** the message of `PIP-07` is shown, nothing is written, and the exit code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-08"

### CLI-09 · Creating a key

- **Given** a folder that does not exist
- **When** `anonymizer keygen keys/new.key` runs twice
- **Then** the first run creates a valid key and exits with 0; the second leaves it unchanged, shows
  the "Key already there" message and exits with 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-09"

### CLI-10 · Wrong usage

- **Given** no arguments, an unknown command, an unknown option or a missing argument
- **When** the tool runs
- **Then** the usage is shown on standard error and the exit code is 2; with `--help` it goes to
  standard output and the exit code is 0
- **Test:** `test/cli/command-line.test.ts` › "CLI-10"

### CLI-11 · A system error

- **Given** an output path that is a file
- **When** `run` is executed
- **Then** the "System error" message is shown, the file does not change, and the exit code is 2
- **Test:** `test/cli/command-line.test.ts` › "CLI-11"

## Out of scope / pending

- Subfolders, a progress bar and choosing which types to detect.
- If a document fails, outputs of an earlier run stay in the folder.
