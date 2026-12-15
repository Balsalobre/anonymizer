# Phase 6 spike

Throwaway code behind [spike 0004](../../docs/spikes/0004-zero-shot-classification.md). It is not
part of the application or its checks; it is kept so the results can be reproduced. It uses the
project's own image and dependencies, from the root of the repository.

```sh
# Downloads the model first chosen in ADR 0019 into out/models (git-ignored), checked against cls.sha256.
docker compose run --rm dev sh spikes/phase-6/download.sh
# Measures fingerprints and zero-shot scores, with no network.
docker compose run --rm offline bun spikes/phase-6/classify.ts model_int8
docker compose run --rm offline bun spikes/phase-6/classify.ts model
docker compose run --rm offline bun spikes/phase-6/classify.ts model MoritzLaurer/bge-m3-zeroshot-v2.0
```

The fp32 files (`onnx/model.onnx` of each model, and `model.onnx_data` for bge-m3) are not
downloaded by `download.sh`: fetch them from the same revisions by hand
(`0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0` and `9abf1c8aaeb82a2447809c20753ed0b106b76652`).
