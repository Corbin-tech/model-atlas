# Architecture

Atlas is a strict TypeScript monorepo. Fastify serves tRPC, Drizzle owns Postgres access, pg-boss owns asynchronous ingestion, Zod validates input at the transport boundary, and Vue 3 consumes backend procedure types directly through `@trpc/client`.

## Layers

| Layer                     | Job                                                                   | May depend on            |
| ------------------------- | --------------------------------------------------------------------- | ------------------------ |
| `packages/shared`         | Pure domain schemas, derived metric helpers, constants                | nothing in apps          |
| `apps/api/src/domain`     | Pure benchmark normalization and scoring logic                        | shared                   |
| `apps/api/src/db`         | Drizzle schema, queries, migrations, seed adapters                    | shared, domain           |
| `apps/api/src/connectors` | Source manifests, rate-limited fetches, normalizers, snapshot diffing | db, shared               |
| `apps/api/src/queue`      | pg-boss lifecycle and ingestion jobs                                  | db, domain, connectors   |
| `apps/api/src/trpc`       | Zod-validated procedures that compose domain services                 | shared, domain           |
| `apps/api/src/index.ts`   | Fastify composition root, CORS, adapter registration                  | all API layers           |
| `apps/web/src/ui`         | Accessible Reka UI wrappers and tokenized primitives                  | Reka only                |
| `apps/web/src/api`        | One typed tRPC client factory                                         | API router type          |
| `apps/web/src/views`      | Screens composed from UI primitives and typed data                    | ui, api, components      |
| `apps/web/src/components` | D3-backed data visualization and domain presentation                  | shared types, tokens, D3 |

`tools/check-rules.mjs` enforces these boundaries, the design-token rules, file size limits, and validation expectations. It lists `.ts`, `.vue`, and `.css` files with a Node `fs` walk, normalizes path separators, and fails if a walk errors or a required file list is empty. `make check` mirrors the reference-project gate: format, lint, strict types, custom rules, tests. Root `tools/*.test.mjs` cases run with `pnpm run test`.

## Decisions

- **Fastify over Hono:** mature tRPC adapter, explicit composition root, production plugin ecosystem.
- **tRPC over generated REST client:** backend return types flow directly into Vue without schema drift.
- **Drizzle:** checked schema in TypeScript plus explicit SQL migrations. A failed migration runs inside a transaction where Postgres supports transactional DDL.
- **pg-boss:** ingestion jobs stay in Postgres rather than adding another broker. Failed jobs retain attempts and can be retried operationally.
- **Zod:** all external input is rejected by default at procedure boundaries; internal domain types infer from schemas.

## Data quality contract

Every normalized benchmark row stores source, benchmark version, sample count, measured-at time, ingested-at time, and a raw payload hash. UI states must expose stale or low-sample data instead of hiding uncertainty.

Source documents and review decisions are append-only. Confirmation and withdrawal timestamps can advance. Connectors register `evidence_sources`, store immutable content-hashed `source_documents`, record each successful fetch in `source_fetches`, normalize typed `observations`, and write `evidence_changes` only when the source states a new value for the same subject, metric, and methodology. A value that differs only because of a new parser version is stored, but it is not published as a source change. One transaction stores a complete import, so a failure stores no part of it. An existing observation changes only in `last_confirmed_at` and `withdrawn_at`. Invalid connector payloads fail closed into `failed` or `quarantined` ingestion jobs rather than partially importing bad data. The OpenRouter Models connector normalizes only records explicitly marked open-weight, treats its negative price sentinel as unavailable, and rejects malformed non-sentinel prices. The Hugging Face Models connector imports author-declared hub metadata as lower-confidence machine-extracted evidence; missing license or artifact facts are omitted rather than inferred.

Observations do not change the catalog on their own. `apps/api/src/domain/catalogEvidence.ts` applies one only after an approval in `evidence_reviews` and only if its extraction confidence is high enough. `docs/EVIDENCE_API.md` gives the rules and the API fields.

The catalog domain is scoped to open-weight models. License, alignment (`base`, `aligned`, `abliterated`, `uncensored`, or `unknown`), parameter counts, context length, hardware envelopes, and niche-fit scores are first-class typed fields. Alignment labels are descriptive rather than evaluative. A figure without a source stays empty. When a sourced or derived parameter count exists, the catalog estimates memory as `ceil(parameters × bytes/param × 1.15 + 2 GB)` using 0.5, 1 and 2 bytes per parameter for INT4, INT8 and BF16. Those rows are labeled estimates. Card-stated parameter counts are labeled sourced. Counts computed from weights metadata use the distinct source type `derived-from-weights-metadata` and keep the method plus the index, header or config URL. Connector-derived parameter and hardware observations carry low confidence because repository names are heuristics rather than verified measurements. The portfolio snapshot reads author-declared model cards and `config.json` files from repositories whose license is Apache-2.0, MIT, or BSD. `tools/derive-param-counts.mjs` fills missing counts from permitted repositories without downloading weights.
