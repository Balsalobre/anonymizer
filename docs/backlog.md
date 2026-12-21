# Backlog

Work not started, ordered by what it would improve. Each item says where the number comes from, so
it can be measured again with `make eval` ([spec EVAL](specs/eval-evaluation-corpus.md)) when it is
done. The roadmap says what was built; this says what is left.

## Baseline and progress (2026-12-20)

`make eval` on the MEDDOCAN test set (250 clinical cases, 2,938 marked pieces; not in the repo,
see "Corpus" below). Both columns are measured with the same scorer (EVAL-05: spaces and
punctuation between two covers are not a leak), so they compare:

| Type         | Gold | v0.3.0 recall / hidden / precision | `ruleSetVersion` 9 recall / hidden / precision |
| ------------ | ---- | ---------------------------------- | ---------------------------------------------- |
| PHONE        | 33   | 97 % / 97 % / 100 %                | 97 % / 97 % / 100 %                            |
| EMAIL        | 249  | 99.2 % / 99.6 % / 99.2 %           | 99.2 % / 99.6 % / 99.2 %                       |
| PERSON       | 1084 | 92.5 % / 92.6 % / 90.4 %           | 92.5 % / 92.6 % / 97.9 %                       |
| ADDRESS      | 1369 | 42.2 % / 64.8 % / 100 %            | 60.9 % / 89.7 % / 99.6 %                       |
| ORGANIZATION | 203  | 37.4 % / 40.4 % / 36.1 %           | 81.3 % / 82.3 % / 78.9 %                       |
| **Total**    | 2938 | 65.9 % / 76.7 % / 88.1 %           | 77.6 % / 91.2 % / 97.7 %                       |

What moved them: items 3 and 4 (`ruleSetVersion` 7, NER-14 to NER-16) took false alarms from 381
to 73; item 1 (`ruleSetVersion` 8, DET-81 to DET-84) took missed addresses from 449 to 116; item 2
(`ruleSetVersion` 9, DET-85, DET-86, NER-17) took organizations cut short from 64 to 7 and missed
ones from 57 to 29.

On the synthetic corpus (`test/corpus/`): every structured type 100 %; PERSON 56 % recall (67 %
hidden), ADDRESS 50 % (100 % hidden), ORGANIZATION 75 %. A phase of work is done when its items
move these numbers and `make check` stays green.

## Detection

1. ~~**Towns and streets with no label**~~ Done (DET-81 to DET-84; VER-03 so that a postcode
   generalized to its province is not a survivor). Left: 116 missed, mostly foreign towns and
   streets with no kind (`Teseo, 5 3-N`, `Varela 1301`), and towns that are not in the list.
   Was: **Towns and streets with no label** (`DET`). 449 ADDRESS missed and 34 partial in MEDDOCAN:
   `Alicante`, `Villajoyosa`, `La Palma`, `Urbanización Montiboli, 188 A - 6`. Today addresses
   are found only after a label. Candidates: street prefixes (`C/`, `Avda.`, `Urbanización`,
   `Plaza`…) with number and floor; a list of Spanish municipalities and provinces next to a
   postcode or after `en`/`de`; decide with the numbers which is worth its false alarms.
2. ~~**Organizations cut short**~~ Done (DET-85, DET-86: the whole name of a hospital or centre
   by rule; NER-17: an organization grows over a hyphen and its legal form). Left: 7 partial
   (`Merck Sharp & Dohme`, a unit written as the institution, `H.` for `Hospital`), and a street
   with no kind written right after a hospital's name is now partly inside the organization.
   Was: **Organizations cut short** (`NER`). 71 partial: `Hospital Dr. Peset` found without its tail.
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
5. ~~**Relatives written as words**~~ Done (EVAL-07): decided that a kinship word alone is not personal data, so `FAMILIARES_SUJETO_ASISTENCIA` is no longer looked for. Gold PERSON goes 1084 → 1003 and MEDDOCAN recall of PERSON 92.5 → 99.8 % (hidden 99.9 %): a change of measurement, not of detection. Was: **Relatives written as words** (`DET`/`NER`). `madre`, `padres`, `abuela materna` are marked
   as PERSON in MEDDOCAN (`FAMILIARES_SUJETO_ASISTENCIA`). Decide first whether they are
   personal data for this tool: alone they identify nobody. If not, map them to `SKIP` in
   `MEDDOCAN_LABELS` so they stop counting as misses.
6. ~~**Names in running text**~~ Done (DET-87, DET-88; `ruleSetVersion` 10): synthetic PERSON 56 → 100 % detected, ORGANIZATION 75 → 100 %; MEDDOCAN unchanged. The model reads real names (`María García López`) in every context and no invented one (`Ficticio Vendedor Ejemplar`), so the cause was the corpus names, and the rules cover names the model has not seen: after a greeting, under a closing, after `Transferencia de`/`Bizum a`, before `, con NIF`, and `Nómina` + a company with its legal form. Left: a name already found in another document of the same run is not followed (the eval reads each document alone), and `Nómina` + a name with no legal form is not read. Was: **Names in running text** (`NER`). In the synthetic corpus `Ficticio Vendedor Ejemplar` in a
   bank movement and a letter signature are missed, and the first name of a person goes out as
   ORGANIZATION in a contract. Look for what the model needs (case, context) and for a rule that
   follows a name already found elsewhere in the same run.
7. ~~**Postcodes with no label**~~ Done (EVAL-06): decided that `POSTCODE` stays its own type (VER-03 generalizes it to its province) and the scorer counts it as part of an ADDRESS. ADDRESS recall 60.9 → 89.2 %, total 93.3 % recall / 93.7 % hidden / 97.7 % precision on MEDDOCAN (ADDRESS hidden unchanged, 89.7 %). Was: **Postcodes with no label** (`DET`). A postcode right before a town is now found (DET-82). They are found, but typed `POSTCODE`, so strict recall of
   ADDRESS drops by 308. Decide whether `POSTCODE` next to a town is part of the ADDRESS.
8. ~~**Phone and email stragglers**~~ Closed with no rule (2026-12-20): the 3 are not worth one. One email is written without its dot (`…@gmailcom`), one gold EMAIL is a street the annotators typed wrongly, and the phone is a lab figure. Was: **Phone and email stragglers** (`DET`). 1 PHONE and 2 EMAIL missed; read them with `--details`.
9. ~~**File names as people**~~ Done (PIP-14): a name found in a file name that is made only of document words (`payslip`, `dense`, `scanned`, `nomina`…) is not a person; `Lucia Fernandez` still is. Left: file names in the corpus. Was: **File names as people** (`PIP-13`). `payslip-dense.pdf` and `payslip-scanned.pdf` are refused
   because the model reads `Dense` and `Scanned` as a person. Also a measurement: add file names
   to the corpus.

## Verification

10. ~~**Whole run blocked by one leak**~~ Done (VER-04): a run already goes on with the other documents; the message now says how many survivors were found only in other documents. Left: a report of the documents that did not leave. Was: **Whole run blocked by one leak** (`VER`). A value found in one document and written in another
    stops the second one, which is right, but the message only counts. Say which document, and
    offer a report of the documents that did not leave, so a folder is not an all-or-nothing run.
11. ~~**A document that is not blocked but is leaking**~~ Done (items 1 and 6): processed alone,
    `bank-statement.pdf` and `contract.pdf` leave with the holder, the transfer, the payer, the
    company, the person, the address and the town tokenized; the bank and the energy supplier stay
    written (not personal data). Left: offer the local LLM `review` after `run` by default.
    Was: `bank-statement.pdf` and `contract.pdf` leave with names and an address written when
    processed alone.

## Corpus

12. **More synthetic documents** (`EVAL`): payslips with two columns, tax returns, a scanned
    bank statement, e-mails and forms with fields in running text. Each leak seen in a real run
    gets a document here first (ADR 0008).
13. **A second external corpus.** MEDDOCAN is clinical; the tool is for payslips, tax returns and
    bills. Look for public Spanish administrative text with marked data (e.g. IDSEM electricity
    bills, already used for `v0.2.2`) and add its label map to `LABEL_SETS`.
14. **Dates and other labels.** MEDDOCAN marks `FECHAS`, ages, professions and IDs; the tool looks
    for none of them. Decide which count and add them to the label map.
15. ~~**A floor in CI**~~ Done (EVAL-08: `make eval-floor`, part of `make check`, floor in `tools/eval/floor.json`). Was: **A floor in CI.** Once the numbers are trusted, fail `make check` if the synthetic corpus
    falls below the baseline of each type. Today it only reports.
16. ~~**Per-document output and trend**~~ Done (EVAL-10): `--json` writes one row per document. Left: keeping a dated file per release. Was: **Per-document output and trend.** `--json` writes counts per type; write also a per-document
    row (no values) and keep a dated file per release to see the trend.
17. ~~**Overlapping gold in BRAT**~~ Done (EVAL-09): spans of one type that overlap are merged. Was: **Overlapping gold and `SKIP` in BRAT.** BRAT spans that overlap each other count twice. Merge
    them before scoring, and check how many there are in MEDDOCAN.

## Corpus: where MEDDOCAN is

Downloaded from [Zenodo](https://zenodo.org/records/4279323) (CC-BY 4.0) into `data/meddocan/`,
which git ignores. Unzip and run:

```
make eval CORPUS=data/meddocan/meddocan/test/brat ARGS="--format brat --labels meddocan --details"
```
