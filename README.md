# anonymizer

[![check](https://github.com/Balsalobre/anonymizer/actions/workflows/check.yml/badge.svg)](https://github.com/Balsalobre/anonymizer/actions/workflows/check.yml)

Remove personal data from **Spanish** documents **on your own machine**, so you can analyse them
afterwards without exposing who they belong to. The rules, the labels it reads and the document
classes are those of Spanish paperwork (DNI/NIE, NAF, IBAN, `Domicilio:`, nóminas, la renta).

Feed it a tax return, a payslip, a bank statement or any other PDF, and it produces:

- an **anonymized Markdown** version, where every personal datum is replaced by a stable token
  (`<NIF_7f3a91c2e05d>`, `<PERSON_2c91e0b4a7f3>`),
- a **JSON report** with the entities found (type, position and token, never the original value),
  with the useful ones already generalized (province instead of postcode, decade of birth instead
  of date of birth), and the class of the document (tax return, payslip, contract…), and
- a **manifest** that says exactly what produced the output.

The same person gets the same token in every document of a dataset, so a tax return and a
payslip can still be joined, without anyone knowing whose they are.

A synthetic bank statement (`test/fixtures/pdf/bank-statement.pdf`), before and after:

```
Titular      Persona Ficticia Ejemplar
NIF          99995627E
IBAN         ES30 9999 9999 5777 1233 5618
12/11/2026   Transferencia de Ficticio Pruebas Ejemplar   150,00     3.131,51
28/11/2026   Nómina Empresa Ficticia, S.L.                1.883,57   4.991,98
```

```
Titular      <PERSON_499f3a02aa3c>
NIF          <NIF_eabda9acd83d>
IBAN         <IBAN_f207591cc4f9>
12/11/2026   Transferencia de <PERSON_1646d290b27d>   150,00     3.131,51
28/11/2026   Nómina <ORGANIZATION_d213a6640918>       1.883,57   4.991,98
```

Amounts, dates and concepts stay, so the output can still be analysed. The tokens depend on your
key.

> **Status:** v0.3.1: NIF, IBAN, Social Security numbers, phone and other structured data in
> `.txt`, `.md` and PDF files, scanned ones included (local OCR); names and organizations found by a
> local model and by rules for the contexts it misses; addresses after a label, streets after their
> kind (`C/`, `Avda.`…) and Spanish towns and provinces; the class of each document from the phrases
> it uses; a local web screen. A document whose wording the tool does not know is classed `other`.
> Measured on MEDDOCAN (250 synthetic Spanish clinical cases): 93.7 % of the personal data hidden,
> 97.7 % precision (v0.3.0: 76.7 % and 88.1 %; [backlog](docs/backlog.md)). What it misses is still
> written in the output: review it before sharing.
> `make analyze` reads payslips and tax returns from the output (never the originals) and works out
> withholdings, effective rate and year-over-year change. A local LLM answers questions about the
> anonymized output, classifies `other` and reviews what detection may have left written; see the
> [roadmap](docs/roadmap.md) and the [architecture decisions](docs/adr/README.md).

## Try it

You need Docker and `make` (on Windows: Docker Desktop, and `make` from Git Bash, MSYS2 or
`winget install GnuWin32.Make`). Everything runs in containers, nothing is installed on the host.
Put your `.txt`, `.md` or `.pdf` files in `data/`, then:

```
make install
make keygen
make run
```

The results are in `out/`. Git ignores `data/`, `out/` and `keys/`. Keep the key: without it, new
outputs cannot be joined with earlier ones.

Then `make analyze` writes `analysis/analysis.json` and `analysis.md`: payslips and tax returns by
taxpayer and year, whether the payslips explain the return, and how one year compares with the last
([spec ANA](docs/specs/ana-analysis.md)). It reads only `out/`, never the originals or the key.

Then a local language model can read what `run` wrote (never the originals or the key):

```
make llm-fetch                       # once: downloads the model, checks its hash, imports it
make ask Q="¿Cuánto se retuvo en la nómina de noviembre?"   # add ARGS="--docs 'payslip-*'"
make classify                        # a class for the documents fingerprints left as `other`
make review                          # personal data that may still be written in the output
```

It needs an NVIDIA GPU with 12 GB. The model runs in its own container with no way out, a
document with personal data still written is not sent to it, and every quotation and figure in an
answer is checked against the documents before it is shown
([ADR 0022](docs/adr/0022-local-llm-runtime-and-model.md), [spec LLM](docs/specs/llm-local-llm.md)).

To measure detection, `make corpus` writes marked synthetic documents to `test/corpus/` and
`make eval` scores them (recall and precision per type, `ARGS="--details"` lists each miss). An
outside corpus works too, for example MEDDOCAN in BRAT format under `data/`:
`make eval CORPUS=data/meddocan/test ARGS="--format brat --labels meddocan"`
([spec EVAL](docs/specs/eval-evaluation-corpus.md)).

Prefer a screen? `make web` and open http://127.0.0.1:8787: drop a document and see the original
next to the anonymized text. `make web-stop` stops it, and `make smoke` proves the worker has no
way out to the network.

## Principles

- **Nothing leaves your computer.** The container that reads documents has no route to the
  internet. Not "we promise not to send it": Docker gives it no way out
  ([ADR 0012](docs/adr/0012-stock-proxy-in-front-of-an-isolated-worker.md)).
- **Deterministic.** Same input, same key and same model versions give byte-for-byte the same
  output. Every run writes a manifest that says exactly what produced it.
- **Explainable detection.** Validated rules first (Spanish DNI/NIE check letter, IBAN mod 97,
  Social Security number…), then a small local NER model for what rules cannot see (names and
  companies in free text).
- **No real documents in this repository, ever.** Every fixture is synthetic.

## Pseudonymized is not anonymous

Replacing identifiers with keyed tokens is **pseudonymization**: under the GDPR the result is
still personal data while someone holds the key. This tool pseudonymizes _and_ generalizes to
lower the risk of re-identification, and says so plainly in its reports. Read
[ADR 0004](docs/adr/0004-pseudonymization-with-keyed-tokens.md) before relying on it.

## Documentation

- [Roadmap](docs/roadmap.md): phases, releases and target structure.
- [Architecture decisions](docs/adr/README.md): the how and the why.
- [Specs](docs/specs/README.md): the what, as Given / When / Then scenarios.
- [Glossary](GLOSSARY.md): the domain vocabulary.

## License

[MIT](LICENSE).
