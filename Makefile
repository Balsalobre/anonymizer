# Project commands (ADR 0009). Every recipe is a single docker compose command, so the same
# Makefile works from PowerShell, cmd.exe and the CI runner.

DEV = docker compose run --rm dev
OFFLINE = docker compose run --rm offline

.DEFAULT_GOAL := help
.PHONY: help image install shell fmt fmt-check lint typecheck deps guard test audit check fixtures keygen run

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
	$(OFFLINE) bun test

audit:
	$(DEV) bun audit

check: install lint typecheck deps guard test audit

fixtures:
	$(OFFLINE) bun tools/fixtures/main.ts

keygen:
	$(OFFLINE) bun src/main.ts keygen keys/default.key

run:
	$(OFFLINE) bun src/main.ts run data out
