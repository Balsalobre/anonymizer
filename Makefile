# Project commands (ADR 0009). Every recipe is a single docker compose command, so the same
# Makefile works from PowerShell, cmd.exe and the CI runner.

DEV = docker compose run --rm dev
OFFLINE = docker compose run --rm offline

.DEFAULT_GOAL := help
.PHONY: help image install shell fmt fmt-check lint typecheck deps guard test audit check fixtures keygen run analyze web web-stop smoke

help:
	@echo Targets:
	@echo   image       Build the development image
	@echo   install     Install dependencies from the lockfile (network)
	@echo   shell       Open a shell in the development container (network)
	@echo   fmt         Format every file in place
	@echo   lint        Lint and check formatting (no network)
	@echo   typecheck   Type check with tsc (no network)
	@echo   deps        Check the architecture rules (no network)
	@echo   guard       Look for files that could be real documents (no network)
	@echo   test        Run the tests (no network)
	@echo   audit       Look up known vulnerabilities in dependencies (network)
	@echo   check       All of the above except fmt and shell; must pass before a push
	@echo   fixtures    Write the synthetic documents in test/fixtures/pdf/ (no network)
	@echo   keygen      Create keys/default.key, if it does not exist (no network)
	@echo   run         Anonymize data/ into out/ (no network)
	@echo   analyze     Analyse the payslips and tax returns in out/ into analysis/ (no network)
	@echo   web         Start the local web screen on http://127.0.0.1:8787
	@echo   web-stop    Stop the local web screen
	@echo   smoke       Prove the worker has no way out and the proxy reaches it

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

check: install lint typecheck deps guard test audit

fixtures:
	$(OFFLINE) bun tools/fixtures/main.ts

keygen:
	$(OFFLINE) bun src/main.ts keygen keys/default.key

analyze:
	$(OFFLINE) bun src/main.ts analyze out analysis

run:
	$(OFFLINE) bun src/main.ts run data out

web:
	docker compose up -d --build --wait proxy
	@echo Open http://127.0.0.1:8787 (another port: ANONYMIZER_PORT)

web-stop:
	docker compose down

# Spec NET: the worker cannot reach anything outside, and the page gets through the proxy.
smoke:
	docker compose up -d --wait proxy
	docker compose exec -T worker bun tools/smoke/no-egress.ts
	docker compose exec -T worker bun tools/smoke/via-proxy.ts
	docker compose down
