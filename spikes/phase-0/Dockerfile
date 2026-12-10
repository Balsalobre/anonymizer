# Spike image: same base as the project, plus transformers.js and one NER model.
# Everything that needs the internet happens here, at build time (ADR 0012).
FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa

RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /spike
ENV DO_NOT_TRACK=1

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Model files at a fixed revision. The spike prints their SHA-256; the real adapter pins them.
ARG MODEL=Xenova/bert-base-multilingual-cased-ner-hrl
ARG REVISION=263e82c06569c8c2ac46238a7ae5107598934234
RUN set -eu; \
    for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json \
             onnx/model_quantized.onnx; do \
      mkdir -p "models/$MODEL/$(dirname "$f")"; \
      curl -fsSL -o "models/$MODEL/$f" "https://huggingface.co/$MODEL/resolve/$REVISION/$f"; \
    done; \
    cd models && find . -type f | sort | xargs sha256sum > /spike/model.sha256

COPY *.ts ./
