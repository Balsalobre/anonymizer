# Phase 8 spike

Throwaway code behind [spike 0005](../../docs/spikes/0005-local-llm-candidates.md). It is not part
of the application; it is kept so the results can be reproduced. It uses the prompts and
verifications of `src/llm/`, so it measures what the product would do.

```sh
# Anonymize four fixtures into out/eval-llm/run (git-ignored), with a key of its own.
mkdir -p out/eval-llm/data
cp test/fixtures/pdf/{payslip,tax-return,utility-bill,deed}.pdf out/eval-llm/data/
docker compose run --rm offline sh -c "bun src/main.ts keygen keys/eval.key && bun src/main.ts run out/eval-llm/data out/eval-llm/run --key keys/eval.key"
# The model the repository ships, then the three jobs against it (needs the GPU).
make llm-fetch && make llm
make llm-eval
```

To compare another model, start any Ollama server and point `OLLAMA_URL` at it:
`OLLAMA_URL=http://host.docker.internal:11434 bun spikes/phase-8/eval.ts <model> [classify|review|ask]`.
