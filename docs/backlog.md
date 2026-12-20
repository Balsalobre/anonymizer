# Backlog

Work not started, ordered by what it would improve. Each item says where the number comes from, so
it can be measured again with `make eval` ([spec EVAL](specs/eval-evaluation-corpus.md)) when it is
done. The roadmap says what was built; this says what is left.

## Baseline (2026-12-20)

`make eval` on the MEDDOCAN test set (250 clinical cases, 2,938 marked pieces; not in the repo,
see "Corpus" below), with the rules and the model of v0.3.0:

| Type         | Gold | Recall | Hidden | Precision |
| ------------ | ---- | ------ | ------ | --------- |
| PHONE        | 33   | 97 %   | 97 %   | 100 %     |
| EMAIL        | 249  | 99 %   | 99.6 % | 99 %      |
| PERSON       | 1084 | 92 %   | 92 %   | 90 %      |
| ADDRESS      | 1369 | 42 %   | 65 %   | 100 %     |
| ORGANIZATION | 203  | 34 %   | 34.5 % | 36 %      |
| **Total**    | 2938 | 65.5 % | 76 %   | 88 %      |

After items 3 and 4 (`ruleSetVersion` 7, NER-14 to NER-16): recall and hidden unchanged for every
type; precision PERSON 90 % → 98 % (114 → 22 false alarms), ORGANIZATION 36 % → 77 % (265 → 45),
total 88 % → 98 %.

On the synthetic corpus (`test/corpus/`): every structured type 100 %, PERSON 56 %, ADDRESS 50 %,
ORGANIZATION 50 %. A phase of work is done when its items move these numbers and `make check`
stays green.

## Detection

1. **Towns and streets with no label** (`DET`). 449 ADDRESS missed and 34 partial in MEDDOCAN:
   `Alicante`, `Villajoyosa`, `La Palma`, `Urbanización Montiboli, 188 A - 6`. Today addresses
   are found only after a label. Candidates: street prefixes (`C/`, `Avda.`, `Urbanización`,
   `Plaza`…) with number and floor; a list of Spanish municipalities and provinces next to a
   postcode or after `en`/`de`; decide with the numbers which is worth its false alarms.
2. **Organizations cut short** (`NER`). 71 partial: `Hospital Dr. Peset` found without its tail.
   Extend a model entity over the words that are part of a name (`Dr.`, `Universitario`, `de la`…),
   next to what `NER-12` does for whole words.
3. ~~**Clinical words read as organizations**~~ Done (NER-14). Left: drug and brand names
   (`Etanercept`, `Bayer`) and unit acronyms (`BMU`, `UMO`, `HADO`). (`NER`). 265 false alarms, precision 36 %:
   `Servicio de Nefrología`, `Servicio de Urgencias`, `UCI`, `TC`, `TAC`, `EEG`, `Medicina Interna`.
   Drop services, units and test acronyms in `screenModelEntities`, as headings and job titles are
   already dropped. Measure that real hospitals (`Hospital …`, `Clínica …`) are not lost.
4. ~~**Medical eponyms read as people**~~ Done (NER-15, NER-16). Left: eponyms with no noun before
   them and not in the list (`Koch`, `Humphrey`), and acronyms such as `GAFI`, `PIN`. (`NER`). 114 false alarms in PERSON: `Ziehl Neelsen`,
   `Foley`, `Crohn`, `Meckel`, `Fuhrman`, `Lowenstein`. A short list of eponyms and the words
   around them (`sonda de`, `enfermedad de`, `tinción de`).
5. **Relatives written as words** (`DET`/`NER`). `madre`, `padres`, `abuela materna` are marked
   as PERSON in MEDDOCAN (`FAMILIARES_SUJETO_ASISTENCIA`). Decide first whether they are
   personal data for this tool: alone they identify nobody. If not, map them to `SKIP` in
   `MEDDOCAN_LABELS` so they stop counting as misses.
6. **Names in running text** (`NER`). In the synthetic corpus `Ficticio Vendedor Ejemplar` in a
   bank movement and a letter signature are missed, and the first name of a person goes out as
   ORGANIZATION in a contract. Look for what the model needs (case, context) and for a rule that
   follows a name already found elsewhere in the same run.
7. **Postcodes with no label** (`DET`). They are found, but typed `POSTCODE`, so strict recall of
   ADDRESS drops by 308. Decide whether `POSTCODE` next to a town is part of the ADDRESS.
8. **Phone and email stragglers** (`DET`). 1 PHONE and 2 EMAIL missed; read them with `--details`.
9. **File names as people** (`PIP-13`). `payslip-dense.pdf` and `payslip-scanned.pdf` are refused
   because the model reads `Dense` and `Scanned` as a person. Also a measurement: add file names
   to the corpus.

## Verification

10. **Whole run blocked by one leak** (`VER`). A value found in one document and written in another
    stops the second one, which is right, but the message only counts. Say which document, and
    offer a report of the documents that did not leave, so a folder is not an all-or-nothing run.
11. **A document that is not blocked but is leaking.** `bank-statement.pdf` and `contract.pdf`
    leave with names and an address written when processed alone. Items 1 and 6 fix these two; a
    second check (the local LLM `review`) could be offered after `run` by default.

## Corpus

12. **More synthetic documents** (`EVAL`): payslips with two columns, tax returns, a scanned
    bank statement, e-mails and forms with fields in running text. Each leak seen in a real run
    gets a document here first (ADR 0008).
13. **A second external corpus.** MEDDOCAN is clinical; the tool is for payslips, tax returns and
    bills. Look for public Spanish administrative text with marked data (e.g. IDSEM electricity
    bills, already used for `v0.2.2`) and add its label map to `LABEL_SETS`.
14. **Dates and other labels.** MEDDOCAN marks `FECHAS`, ages, professions and IDs; the tool looks
    for none of them. Decide which count and add them to the label map.
15. **A floor in CI.** Once the numbers are trusted, fail `make check` if the synthetic corpus
    falls below the baseline of each type. Today it only reports.
16. **Per-document output and trend.** `--json` writes counts per type; write also a per-document
    row (no values) and keep a dated file per release to see the trend.
17. **Overlapping gold and `SKIP` in BRAT.** BRAT spans that overlap each other count twice. Merge
    them before scoring, and check how many there are in MEDDOCAN.

## Corpus: where MEDDOCAN is

Downloaded from [Zenodo](https://zenodo.org/records/4279323) (CC-BY 4.0) into `data/meddocan/`,
which git ignores. Unzip and run:

```
make eval CORPUS=data/meddocan/meddocan/test/brat ARGS="--format brat --labels meddocan --details"
```
