# Development image (ADR 0009). Debian, not Alpine: ONNX Runtime binaries expect glibc.
# Pinned by digest so every environment runs the same bytes; Dependabot proposes upgrades.
FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa AS dev

WORKDIR /app

# Opt out of any telemetry or crash reporting that honours this convention.
ENV DO_NOT_TRACK=1

# The NER model (ADR 0005): fetched here, at build time, because nothing else has network at run
# time. The revision is fixed and every file is checked against models/ner.sha256.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
ARG NER_MODEL=Xenova/bert-base-multilingual-cased-ner-hrl
ARG NER_REVISION=263e82c06569c8c2ac46238a7ae5107598934234
COPY models/ner.sha256 /tmp/ner.sha256
RUN set -eu; \
    for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json \
             onnx/model_quantized.onnx; do \
      mkdir -p "/models/$NER_MODEL/$(dirname "$f")"; \
      curl -fsSL -o "/models/$NER_MODEL/$f" "https://huggingface.co/$NER_MODEL/resolve/$NER_REVISION/$f"; \
    done; \
    cd /models && sha256sum -c /tmp/ner.sha256 || { find . -type f | sort | xargs sha256sum; exit 1; }
