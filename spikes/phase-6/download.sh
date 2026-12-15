#!/bin/sh
# Downloads the zero-shot model first chosen in ADR 0019 into out/models (git-ignored), checked by hash.
# Needs network: run it in the `dev` service, from the root of the repository.
set -eu
MODEL=Xenova/mDeBERTa-v3-base-xnli-multilingual-nli-2mil7
REVISION=0864ced79bf1ef851bfaf9dd9de0aa54d735d9d0
TARGET=out/models
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json \
         added_tokens.json onnx/model_int8.onnx; do
  if [ ! -f "$TARGET/$MODEL/$f" ]; then
    mkdir -p "$TARGET/$MODEL/$(dirname "$f")"
    curl -fsSL -o "$TARGET/$MODEL/$f" "https://huggingface.co/$MODEL/resolve/$REVISION/$f"
  fi
done
cd "$TARGET" && sha256sum -c "$OLDPWD/spikes/phase-6/cls.sha256"
