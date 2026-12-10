# Development image (ADR 0009). Debian, not Alpine: ONNX Runtime binaries expect glibc.
# Pinned by digest so every environment runs the same bytes; Dependabot proposes upgrades.
FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa AS dev

WORKDIR /app

# Opt out of any telemetry or crash reporting that honours this convention.
ENV DO_NOT_TRACK=1
