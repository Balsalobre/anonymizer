# Throwaway spike (docs/spikes/0003). Same base image as the project.
FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa
WORKDIR /spike
COPY package.json bun.lock* ./
RUN bun install --omit=optional
COPY *.ts ./
