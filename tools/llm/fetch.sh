#!/bin/sh
# Step 1 of getting the model (ADR 0022, spec LLM-01): the one step with network. It downloads the
# weights named in models/llm.env at a fixed revision, checks them against models/llm.sha256 and
# keeps them only if they match. FILES and SPEC can point elsewhere, for the test.
set -eu
SPEC="${SPEC:-/app/models}"
FILES="${FILES:-/files}"
. "$SPEC/llm.env"

mkdir -p "$FILES"
if [ -f "$FILES/$LLM_FILE" ] && (cd "$FILES" && sha256sum -c "$SPEC/llm.sha256" >/dev/null 2>&1); then
  echo "ok: $LLM_FILE is already here and matches models/llm.sha256"
  exit 0
fi

curl -fsSL --retry 3 -o "$FILES/$LLM_FILE.part" "$LLM_URL"
mv "$FILES/$LLM_FILE.part" "$FILES/$LLM_FILE"
if ! (cd "$FILES" && sha256sum -c "$SPEC/llm.sha256"); then
  rm -f "$FILES/$LLM_FILE"
  echo "FAIL: $LLM_FILE does not match models/llm.sha256, and it was removed" >&2
  exit 1
fi
echo "ok: $LLM_FILE matches models/llm.sha256"
