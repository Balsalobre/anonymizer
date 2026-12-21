# Project commands (ADR 0009). Every recipe is a single docker compose command, so the same
# Makefile works from PowerShell, cmd.exe and the CI runner.

DEV = docker compose run --rm dev
OFFLINE = docker compose run --rm offline

.DEFAULT_GOAL := help
.PHONY: corpus eval eval-floor help image install shell fmt fmt-check lint typecheck deps guard test audit check fixtures keygen run analyze web web-stop smoke smoke-llm llm-fetch llm llm-stop llm-eval ask classify review

help:
	@echo 'Targets:'
	@echo '  image       Build the development image'
	@echo '  install     Install dependencies from the lockfile (network)'
	@echo '  shell       Open a shell in the development container (network)'
	@echo '  fmt         Format every file in place'
	@echo '  lint        Lint and check formatting (no network)'
	@echo '  typecheck   Type check with tsc (no network)'
	@echo '  deps        Check the architecture rules (no network)'
	@echo '  guard       Look for files that could be real documents (no network)'
	@echo '  test        Run the tests (no network)'
	@echo '  audit       Look up known vulnerabilities in dependencies (network)'
	@echo '  check       All of the above except fmt and shell; must pass before a push'
	@echo '  fixtures    Write the synthetic documents in test/fixtures/pdf/ (no network)'
	@echo '  corpus      Write the synthetic evaluation corpus in test/corpus/ (no network)'
	@echo '  eval        Measure detection against a marked corpus: make eval [CORPUS=dir] [ARGS="--details"]'
	@echo '  keygen      Create keys/default.key, if it does not exist (no network)'
	@echo '  run         Anonymize data/ into out/ (no network)'
	@echo '  analyze     Analyse the payslips and tax returns in out/ into analysis/ (no network)'
	@echo '  llm-fetch   Download and check the language model, and import it (network, then none)'
	@echo '  llm         Start the language model, with the GPU and no way out'
	@echo '  llm-stop    Stop it'
	@echo '  llm-eval    Measure the model on the synthetic documents of spike 0005 (needs the GPU)'
	@echo '  ask         Ask about the anonymized documents in out/: make ask Q="..." [ARGS="--docs '\''payslip-*'\''"]'
	@echo '  classify    Give a class to the documents of out/ that fingerprints left as other'
	@echo '  review      Look for personal data left written in the documents of out/'
	@echo '  web         Start the local web screen on http://127.0.0.1:8787'
	@echo '  web-stop    Stop the local web screen'
	@echo '  smoke       Prove the worker has no way out and the proxy reaches it'

image:
	docker compose build dev

install: image
	$(DEV) bun install --frozen-lockfile

shell:
	$(DEV) bash

fmt:
	$(OFFLINE) bun run fmt

lint:
	$(OFFLINE) bun run lint

typecheck:
	$(OFFLINE) bun run typecheck

deps:
	$(OFFLINE) bun run deps

guard:
	$(OFFLINE) bun tools/guard/main.ts

test:
	$(OFFLINE) bun test --timeout 30000

audit:
	$(DEV) bun audit

check: install lint typecheck deps guard test audit eval-floor

fixtures:
	$(OFFLINE) bun tools/fixtures/main.ts

keygen:
	$(OFFLINE) bun src/main.ts keygen keys/default.key

analyze:
	$(OFFLINE) bun src/main.ts analyze out analysis

run:
	$(OFFLINE) bun src/main.ts run data out

# The model (ADR 0022): step 1 has network, step 2 has none, and neither sees a document.
llm-fetch:
	docker compose run --rm llm-fetch sh tools/llm/fetch.sh
	docker compose run --rm llm-create

llm:
	docker compose up -d --wait llm

llm-stop:
	docker compose stop llm

# Spec LLM-42, by hand: the three jobs against the model, on the synthetic documents of the spike.
llm-eval:
	docker compose run --rm -e OLLAMA_URL=http://llm:11434 cli bun spikes/phase-8/eval.ts anonymizer-llm

# These run in the `cli` service: the internal network, so they reach the model and nothing else.
ask:
	docker compose run --rm cli bun src/main.ts ask out "$(Q)" $(ARGS)

classify:
	docker compose run --rm cli bun src/main.ts classify out

review:
	docker compose run --rm cli bun src/main.ts review out

web:
	docker compose up -d --build --wait proxy
	@echo "Open http://127.0.0.1:8787 (another port: ANONYMIZER_PORT)"

web-stop:
	docker compose down

# Spec NET: the worker cannot reach anything outside, and the page gets through the proxy.
smoke:
	docker compose up -d --wait proxy
	docker compose exec -T worker bun tools/smoke/no-egress.ts
	docker compose exec -T worker bun tools/smoke/via-proxy.ts
	docker compose down

# Spec LLM-02: the commands that use the model reach it, and nothing outside. Needs the GPU.
smoke-llm:
	docker compose run --rm cli bun tools/smoke/no-egress-llm.ts
	docker compose exec -T llm bash -c "! getent hosts example.com && ! timeout 5 bash -c 'echo > /dev/tcp/1.1.1.1/80'"
	docker compose stop llm

corpus:
	$(OFFLINE) bun tools/eval/synthetic-main.ts

# make eval [CORPUS=data/meddocan/test] [ARGS="--format brat --labels meddocan --details"]
eval:
	$(OFFLINE) bun tools/eval/main.ts $(CORPUS) $(ARGS)

# Spec EVAL-08: the synthetic corpus must keep every rate of every type at the floor.
eval-floor:
	$(OFFLINE) bun tools/eval/main.ts --floor tools/eval/floor.json
