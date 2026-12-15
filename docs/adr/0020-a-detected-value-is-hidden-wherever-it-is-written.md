# ADR 0020 · A detected value is hidden wherever it is written

- **Status:** Accepted (2026-12-15)
- **Related:** [ADR 0004](0004-pseudonymization-with-keyed-tokens.md),
  [ADR 0005](0005-layered-detection.md), [ADR 0016](0016-ner-model-and-web-screen.md), specs `DET`,
  `NER`, `VER`.

## Context

Until now a value is replaced only where a detector found it. A rule finds a name after
`Titular:`, but the same name printed again in the address block, with no label, is found only if
the model finds it there too. The last step (spec `VER`) looks for every detected value in the
output and, if one survived, writes nothing for that document.

We measured this on 600 synthetic electricity bills (the public IDSEM set, six layouts). A bill
prints the holder's name, the retailer's name and the addresses several times:

- **543 of 600 bills were rejected** by the verification: a value found in one place was still
  written in another. Most survivors were pieces the model tagged as organizations (`S.L.`,
  `Referencia`), the rest were names and company names found once and missed elsewhere.
- **The 57 bills written leaked parts of names.** The model sometimes tags a piece of a word
  (`MINO` inside `PALOMINO`); the verification looks for the whole value, so
  `LUPE VILLALLOVOS PALO<TOKEN>` does not match `LUPE VILLALLOVOS PALOMINO` and passes.

Rejecting is safe: nothing leaks. But a tool that rejects nine bills out of ten is a tool nobody
uses, and the partial leaks show the verification cannot catch everything on its own.

## Options

1. **Hide every occurrence.** After the detectors and the overlap resolution, each detected value
   is looked for in the whole document, as a whole word, like the verification does; every other
   occurrence becomes an entity of the same type, with the same normalized value, so it gets the
   same token. Overlaps are then resolved again.
   - ✔ What the verification checks is what detection produces: a value found once cannot survive
     elsewhere. Rejections and the partial leaks of the measurement go away. The token is the same
     everywhere, so nothing is lost for analysis.
   - ✘ A false entity is also repeated: if the model tags `Referencia`, every `Referencia` is
     hidden. That costs readability, not privacy. A value written in another way (another case,
     split across lines) is not repeated.
2. **A stricter verification**: also look for each word of a detected value.
   - ✔ Catches `LUPE VILLALLOVOS PALO<TOKEN>`.
   - ✘ Rejects even more documents: it makes the tool safer and less useful at the same time.
3. **Leave it as it is.**
   - ✘ Bills, and any document that repeats a name, keep being rejected or leaking pieces.

## Decision

**Option 1.** It is a detection step: it lives in the detection context, after the layered
detector, and the rest of the pipeline does not change. The repeated entity keeps the source and
the validation of the one it repeats. Values shorter than 3 characters are not repeated, the same
limit the verification uses.

Two changes in the model's entities make it work well (spec `NER`):

- **A model entity covers whole words**: an entity that starts or ends inside a word grows to the
  edges of that word (`MINO` becomes `PALOMINO`). Repeating a piece of a word would hide the same
  piece everywhere.
- **A legal form alone is not an organization**: `S.L.`, `S.A.` and the like, without a name, are
  dropped. Repeated, they would hide every legal form in the document.

The verification stays as it is: it is the last guard, not the main one.

## Consequences

- More entities per document; the report lists each occurrence, as it already does for a value
  found twice by the rules.
- A false entity of the model now costs more readability. The screens of spec `NER` matter more.
- The measurement on IDSEM is repeated after building it; its numbers go in the spec's history.
