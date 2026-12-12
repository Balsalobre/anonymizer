# Glossary

The domain vocabulary. Code, specs and docs use these words with exactly these meanings. A new
domain word is added here in the same change that introduces it.

| Term                    | Meaning                                                                                                                                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Document**            | One input file, as pages of text with positions. Its origin (text layer or OCR) is recorded per page.                                                      |
| **Document class**      | What kind of document it is: `tax_return`, `payslip`, `bank_statement`, `utility_bill`, `other`.                                                           |
| **Entity**              | A piece of personal data found in a document: a type, a span and where it came from.                                                                       |
| **Entity type**         | The kind of personal data: `NIF`, `NIE`, `CIF`, `IBAN`, `NAF`, `CUPS`, `PHONE`, `EMAIL`, `POSTCODE`, `DATE_OF_BIRTH`, `PERSON`, `ADDRESS`, `ORGANIZATION`. |
| **Sensitive value**     | What pseudonymization replaces, in its own words: an entity type, a place, the text, its normalized value and whether it was validated. An entity fits it. |
| **Span**                | Where an entity is: page plus start and end offsets in that page's text.                                                                                   |
| **Candidate**           | A match found by a rule before validation.                                                                                                                 |
| **Validated**           | A candidate whose check digit or format has been confirmed. A candidate that fails is an **invalid candidate**, still reported.                            |
| **Label**               | Words that announce a value and confirm what it is, such as `código postal` before a postcode.                                                             |
| **Cell**                | A piece of a line of a PDF page with no big gap inside. Three spaces separate cells in the text; a **label above** is the cell right above another.        |
| **Recognizer**          | A rule that finds candidates of one entity type and validates them.                                                                                        |
| **Detector**            | Anything that produces entities: the set of recognizers, or a NER model.                                                                                   |
| **Overlap resolution**  | The deterministic step that turns possibly overlapping entities into a sorted, non-overlapping list.                                                       |
| **Token**               | The replacement for an entity in the output: `<TYPE_xxxxxxxxxxxx>` (12 hex characters), derived from the value with a keyed HMAC.                          |
| **Normalized value**    | A value in the one form shared by every way of writing it. Detection works it out; tokens are derived from it.                                             |
| **Collision**           | Two different normalized values of one type that get the same token. It fails the run.                                                                     |
| **Run**                 | One execution of the tool, over one or several documents.                                                                                                  |
| **Replacement**         | What takes the place of an entity in the output: a token or a generalized value.                                                                           |
| **Key**                 | The secret used to derive tokens. One per dataset; never stored in the repository or the output.                                                           |
| **Key fingerprint**     | A short hash of the key, recorded in the manifest to tell which key was used without revealing it.                                                         |
| **Dataset**             | A set of documents processed with the same key, whose tokens can be joined.                                                                                |
| **Pseudonymization**    | Replacing identifiers with tokens that cannot be reversed without the key. The result is still personal data under the GDPR.                               |
| **Generalization**      | Replacing a precise attribute with a coarser one (postcode → province, date of birth → decade of birth).                                                   |
| **Quasi-identifier**    | An attribute that does not identify alone but can in combination (age, town, job).                                                                         |
| **Pipeline**            | The ordered, typed steps that turn a document into its outputs.                                                                                            |
| **Step**                | One pure function of the pipeline.                                                                                                                         |
| **Report**              | The JSON output: which entities a document had, where, and what replaced each one.                                                                         |
| **Manifest**            | The record of what produced an output: input hash, versions, configuration, models, key fingerprint.                                                       |
| **Verification**        | The final step that searches the output for any original value and fails the document if one survived.                                                     |
| **Fingerprint (class)** | A keyword or layout feature that identifies a document class without a model.                                                                              |
| **NER**                 | Named-entity recognition: a local model that finds names of people and organizations. A rule always beats it.                                              |
| **Worker**              | The container that runs our code for the web screen, on a network with no way out. A stock proxy is the only thing published.                              |
| **Fixture**             | A synthetic document used in tests. Never a real one.                                                                                                      |
| **Golden file**         | The expected output for a fixture, compared byte for byte.                                                                                                 |
| **Bounded context**     | A part of the code that owns its own words and rules: `extraction`, `detection`, `pseudonymization`, `anonymization`. Its folder holds its own layers.     |
| **Public API**          | What a context lets the orchestrator import: its `index.ts`. Nothing else of it can be imported from outside.                                              |
| **Leaf context**        | A context that imports only the shared kernel: `extraction`, `detection`, `pseudonymization`. It declares the input it needs in its own words (ADR 0017).  |
| **Orchestrator**        | The one context that knows the others, `anonymization`: its use cases pass the output of one leaf to the next.                                             |
| **Shared kernel**       | The few things with no owner, in `src/shared/`: `Result` and the entity types. It imports nothing.                                                         |
