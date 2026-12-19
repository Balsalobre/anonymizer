#!/bin/sh
# Step 2, with no network (ADR 0022): checks the file again and imports it into Ollama's store
# with the Modelfile of the repository. The server it starts listens on this container's loopback.
set -eu
cd /files && sha256sum -c /app/models/llm.sha256

ollama serve >/tmp/serve.log 2>&1 &
server=$!
until ollama list >/dev/null 2>&1; do sleep 1; done
ollama create anonymizer-llm -f /app/models/llm/Modelfile
ollama list
kill "$server"
wait "$server" || true
