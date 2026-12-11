Expected outputs, byte for byte (`PIP-01`). They come from `test/fixtures/plain-text/` with the
public test key. When a change moves one of them on purpose, review the diff before committing it.

`pdf/` has the outputs of the two synthetic PDFs of `test/fixtures/pdf/` (`EXT-14`). To rewrite
them after a change you meant to make: `UPDATE_GOLDEN=1 bun test src/application/pdf-documents`
inside the container, and review the diff.
