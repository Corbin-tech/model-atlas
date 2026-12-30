.PHONY: check fmt lint types rules test dev db-up db-down

check:
	@pnpm run check

fmt:
	@pnpm run format

lint:
	@pnpm run lint

types:
	@pnpm run typecheck

rules:
	@pnpm run rules

test:
	@pnpm run test

dev:
	@pnpm run dev

db-up:
	@docker compose up -d postgres

db-down:
	@docker compose down
