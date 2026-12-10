# Phase 2 spike

Throwaway code behind [spike 0002](../../docs/spikes/0002-reading-pdf-text.md). It is not part of
the application, its checks or its dependencies; it is kept so the results can be reproduced.

From this folder:

```sh
docker build -t anonymizer-spike-2 .
docker run --rm --network none anonymizer-spike-2 sh -c "mkdir out; bun make.ts; bun extract.ts"
docker run --rm --network none anonymizer-spike-2 sh -c "mkdir out; bun make.ts; bun chars.ts"
docker run --rm --network none anonymizer-spike-2 sh -c "mkdir out; bun make.ts; bun fields.ts"
```

- `make.ts` draws the PDFs, `extract.ts` compares three tools on them, `chars.ts` rebuilds lines
  from the position of each character, and `fields.ts` looks at fillable fields.
