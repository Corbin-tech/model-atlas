# Model Atlas

A portfolio project by [Corbin-tech](https://github.com/Corbin-tech).

Which open-weight models fit a local memory budget, and which figures still have no source? Model Atlas lists real open-weight models, shows sourced license, parameter and context figures, estimates memory from a sourced or derived parameter count, and leaves scores and costs empty until a permitted source states them.

**The portfolio catalog is a snapshot of 68 open-weight models.** Card-stated figures carry a model-card or `config.json` citation. Parameter counts missing from the card are filled only when the repository weights metadata supports a figure; those rows are labeled **derived from weights metadata**. Check current terms and measure your own workload before choosing a model.

![Model Atlas catalog with 68 sourced open-weight models](docs/screenshots/catalog.png)

[Live site](#live-site) · [Run locally](#quick-start) · [Architecture](#architecture) · [Evidence API](docs/EVIDENCE_API.md) · [Production configuration](#production-configuration)

## Live site

The sourced catalog snapshot is prepared for GitHub Pages at [https://corbin-tech.github.io/model-atlas/](https://corbin-tech.github.io/model-atlas/). That address goes live once Pages is enabled for this repository.

One-time repository setting: **Settings → Pages → Source: GitHub Actions**. No paid host, dyno, database or extra CI service is required. After that setting is saved, a push to `main` or a manual run of the [Pages workflow](.github/workflows/pages.yml) publishes `apps/web/dist-static`. Pull requests build the same snapshot and do not deploy it.

The Pages build uses the project-site base path `/model-atlas/`. Catalog JSON is baked into the web bundle, so the published site needs neither Postgres nor the API. Query-string deep links such as `?model=` stay on `/model-atlas/`. `404.html` is the history-mode fallback for unknown paths under that prefix.

To reproduce the snapshot locally, without `DATABASE_URL` or any other database variable:

```bash
pnpm install
pnpm run build:static
pnpm run check:static
```

`pnpm run check:static` rebuilds the snapshot, then confirms the output contains the catalog, asset URLs use `/model-atlas/`, and the bundle does not call `/trpc`. Serve that directory locally with `node tools/serve-static.mjs` and open `http://127.0.0.1:4173/model-atlas/`.

## Try the comparison

Open **Models** to browse the sourced catalog. Filter by name, alignment, or modality. A memory or cost limit keeps rows whose memory or cost is unknown, and those cells show an **unknown** badge. Use **Hide unknown memory** or **Hide unknown cost** to drop those rows. Scores show **no score yet**. With no scores, the table sorts by name.

![Models view of the 68-model sourced catalog](docs/screenshots/models.png)

Select a model name to inspect its details and card evidence. The detail view includes a **Where to run** list of cloud and GPU providers. Copy the address to share the view, or export the filtered rows as CSV for Excel or Google Sheets.

## Where to run and affiliate disclosure

The model detail view lists DigitalOcean, Lambda, Massed Compute, Paperspace, RunPod and Vast.ai in alphabetical order. That list never changes catalog rankings, sorting, filtering or row order.

Referral IDs live in `apps/web/src/affiliateConfig.ts` as obvious placeholders such as `REPLACE_WITH_DIGITALOCEAN_REFERRAL_ID`. The owner has not signed up for the programs yet, so do not commit real IDs. A placeholder or invalid ID never appears in a URL. Those links fall back to the provider's ordinary public page and stay unlabeled. That fallback is the safer default: visitors can still open a working destination, and the site never ships a fake referral code.

When a real ID is configured, the matching link is marked **Affiliate link**, uses `rel="sponsored noopener"`, and may earn Model Atlas a commission or account credit. A disclosure sits next to the links, in **Methodology → Affiliate disclosure**, and in the footer. Lambda and Paperspace stay ordinary links because they have no public self-serve referral ID in this catalog.

## Compare provider offers

**Providers** stays empty in the portfolio snapshot because OpenRouter terms do not allow copying marketplace listings into this catalog. Database mode can still record connector observations when a later review approves a source.

![Providers view with no sourced marketplace offers](docs/screenshots/providers.png)

## Follow a license change

In the portfolio or standalone demo, open **Methodology** and try the three buttons in **How a license reaches the catalog**. Lyra and both license labels are fictional.

| Step          | Latest observation | Catalog license | What happened                                                                                                    |
| ------------- | ------------------ | --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Extract       | License A          | Unreviewed      | A connector read a value. It still needs review.                                                                 |
| Review        | License A          | License A       | The example assumes an exact model match, sufficient confidence and a reviewer who checked an approved citation. |
| Detect change | License B          | License A       | A later fetch disagrees. The last approved value stays visible with a warning.                                   |

![Synthetic example showing License B in the latest observation alongside the previously approved License A](docs/screenshots/review.png)

The walkthrough runs entirely in the browser. It makes no review requests, adds no connector records and leaves scores untouched. In database mode, the evidence panel uses stored observations and review history. See the [field states and review rules](docs/EVIDENCE_API.md#field-states).

## Architecture

```mermaid
flowchart TD
  UI["Vue 3 dashboard"] <-->|Typed queries| API["Fastify + tRPC"]
  UI -.-> Walk["Synthetic walkthrough · demo only"]
  API -->|Portfolio snapshot| Demo["Sourced in-memory catalog"]
  API -->|Catalog reads and authorized reviews| Store["Drizzle ORM"]
  API -->|Authorized ingestion| Queue["pg-boss queue"]
  Queue --> Worker["Ingestion worker"]
  Worker -->|Fetch| Sources["Source connectors and benchmark imports"]
  Worker -->|Store results| Store
  Store --> DB[("PostgreSQL")]
  Queue -->|Job state| DB
```

The web app and API share TypeScript types and Zod schemas. In database mode, workers store source snapshots and observations. The catalog applies eligible reviewed fields when it reads the data. Benchmark evidence stays separate from catalog scores.

The portfolio snapshot is built by `tools/refresh-open-models.mjs`. It reads each candidate repository `README.md` and `config.json`, keeps only cards that declare Apache-2.0, MIT, BSD-2-Clause or BSD-3-Clause, and writes `apps/api/src/domain/openModels.json` plus matching observations. A figure is stored only when the card or config states it. Refreshing the snapshot needs network access to those public files.

[Module boundaries and data flow](docs/ARCHITECTURE.md) · [Design system](docs/DESIGN_SYSTEM.md)

## Quick start

### Standalone demo

With Node.js 26 and pnpm 12.28.0 available, leave `DATABASE_URL` unset and skip the API environment file. From the workspace root run

```bash
pnpm install
pnpm dev
```

Open [the dashboard](http://localhost:5173). The development API runs on `http://localhost:8787`. The walkthrough needs no database or external credentials.

### Local PostgreSQL

For a database-backed catalog, use a fresh local database with Docker Compose and Make available.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
make db-up
pnpm --filter @model-atlas/api db:migrate
pnpm --filter @model-atlas/api db:seed
pnpm dev
```

The seed loads the sourced catalog snapshot. Connector runs are manual.

## Production configuration

For a single Heroku web dyno, follow the [Heroku deployment guide](docs/HEROKU.md). The Procfile serves the portfolio and API on one origin. Use `WEB_ORIGIN` at runtime and leave both Vite URL overrides unset for this target. Run `pnpm run check:heroku` after building to verify the combined service.

Choose **portfolio** for the read-only showcase. It serves the sourced catalog of 68 models, an empty provider table and the synthetic walkthrough without PostgreSQL, connectors or a worker. **Standard** is the production default. It requires PostgreSQL and never substitutes the portfolio snapshot when the database is empty or unreachable.

Build with `pnpm run build` and verify the isolated API with `pnpm run check:portfolio`. Both production entry points force production settings. The API runs with Node alone. Serve the frontend and proxy `/trpc` to the API. Keep local environment files out of both artifacts. See the [deployment guide](docs/DEPLOYMENT.md) for the build, startup, probes and rollback steps.

| Setting                | Production rule                                                                                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `ATLAS_MODE`           | `portfolio` or `standard` (default). In portfolio mode leave `DATABASE_URL`, `INGESTION_TOKEN` and `REVIEW_TOKEN` unset.           |
| `DATABASE_URL`         | Required only in standard mode. Use PostgreSQL with verified TLS and a dedicated role. The local development password is rejected. |
| `WEB_ORIGIN`           | Required. Comma-separated `https` origins without a path or trailing slash.                                                        |
| `REVIEW_TOKEN`         | Optional. Use an independent credential of at least 32 characters to enable reviews in production.                                 |
| `PUBLIC_EVIDENCE_URLS` | Comma-separated, individually approved public HTTPS citations. Leave empty to suppress custom links and disable approvals.         |
| `INGESTION_TOKEN`      | Omit to disable new ingestion requests. If enabled, use at least 32 characters generated with `openssl rand -hex 32`.              |

### PostgreSQL connections for standard mode

Use a TCP URL with the `postgres://` or `postgresql://` scheme, a host and exactly one `sslmode=verify-full`. For example, `postgresql://db.example.org/atlas?sslmode=verify-full` uses the driver's normal certificate verification. The certificate must be trusted and cover the database host, including when using a loopback or private address.

- Use a plain host name. The driver can interpret an encoded host as a Unix socket. The policy rejects percent-encoded hosts, raw spaces and malformed percent escapes.
- Supply `sslrootcert` at most once, as an absolute CA file path. The driver reads the file when connecting. The configuration check does not test readability. The policy rejects `sslrootcert=system`. Without a CA file, Node uses its trust store, which can be extended with `NODE_EXTRA_CA_CERTS`.
- Keep host, port, user and password out of query parameters. The policy rejects other TLS modes, duplicate modes and `NODE_TLS_REJECT_UNAUTHORIZED=0`.
- Use separate credentials for application and migration roles. The URL check only examines a password in the URL. Credentials supplied through `PGPASSWORD` or a `.pgpass` file need separate checks.

### Migrations and local seeds

Only standard mode needs migrations. Use `node src/db/migrate.mjs` inside the built API distribution. For local development, run `db:migrate` before starting the API. It uses the Drizzle migrator with an explicit `DATABASE_URL` and applies the production URL policy unless `NODE_ENV=development`. Drizzle Kit still handles schema generation. Migration 0003 adds review history and fetch tracking. Migration 0004 adds per-source run ordering. Migration 0005 lets unsourced scores, costs and sample counts stay empty and adds context length. Migration 0006 stores the parameter-count source type. Stop older writers before upgrading. Keep a backup and test on a disposable database first. The health query returns 503 if the database or required schema is unavailable or the catalog has no open-weight models.

`db:seed` loads the API configuration and refuses to run in production. Development and test modes can write the sourced snapshot. Check the destination before seeding and use a disposable local database. Older local environment files need `NODE_ENV=development` for the plain local connection.

### Runtime and routing

The API binds to loopback by default. Set `HOST` explicitly if your deployment requires a different interface. Protect the database and queue independently. Workers can still process previously queued jobs when the ingestion token is omitted.

Production web builds call `/trpc` on their own origin. Route that path to the API through your reverse proxy. For a different API address, set `VITE_API_URL` at build time to the full HTTPS endpoint including `/trpc` and allow the frontend origin in `WEB_ORIGIN`. `VITE_` values are public, so never put a secret in one. `docker-compose.yml` is for local development only.

## Ingestion

These operations require standard mode. Portfolio mode rejects all mutations.

Both queue endpoints require `Authorization: Bearer $INGESTION_TOKEN`. Benchmark jobs require an HTTPS source with a hostname listed in `ALLOWED_INGESTION_HOSTS`. An empty list accepts no benchmark sources. Use trusted sources and restrict worker network access. Evidence rows retain the source URL, payload hash, sample count, measurement time, and raw JSON. Keep credentials out of source URLs and payloads.

The catalog is scoped to open-weight models. Alignment labels such as aligned, base, abliterated, and uncensored are descriptive evidence states, not safety endorsements. Hardware requirements are explicit planning envelopes and must remain marked as estimates until measured.

To queue a connector locally, use the Postgres-backed API and set the same generated `INGESTION_TOKEN` in the API environment and your shell.

```bash
curl -X POST http://127.0.0.1:8787/trpc/enqueueConnectorRun \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $INGESTION_TOKEN" \
  -d '{"json":{"connectorKey":"openrouter-models"}}'

curl -X POST http://127.0.0.1:8787/trpc/enqueueConnectorRun \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $INGESTION_TOKEN" \
  -d '{"json":{"connectorKey":"huggingface-models"}}'
```

Connector runs register the source, store immutable content-hashed snapshots, append changed observations, and expose source/change status through the Methodology evidence panel. The OpenRouter connector normalizes only records marked open-weight. The Hugging Face connector currently imports the top 100 text-generation repository records by downloads, including author-declared license, revision, capability, artifact, openness, alignment, parameter-count, and estimated hardware metadata. Volatile download/like counters remain in immutable raw snapshots but are not normalized as diff-feed observations, keeping the public change feed focused on substantive evidence changes.

### Evidence review

See [Evidence API](docs/EVIDENCE_API.md) for review states and citations. Connector runs are manual. A reviewer needs a separate bearer credential. Check every URL before adding it to `PUBLIC_EVIDENCE_URLS`. Reject any URL containing secrets, including in the path. The configured set controls public responses for past and future records. The two built-in connector endpoints and the snapshot model-card URLs are separately approved in code. The ingestion host allowlist grants no public display rights. Hugging Face Hub API bulk metadata, OpenRouter listings, the Open LLM Leaderboard dataset, gated repositories, and model cards with custom or missing licenses are not used for the shipped snapshot.

On SIGINT or SIGTERM the API starts a bounded shutdown. Windows uses Ctrl+C, Ctrl+Break, or an IPC `shutdown` message for the same steps, because SIGTERM cannot be caught there. Interrupted queue jobs can retry, so handle repeated inputs idempotently. A hard kill can delay recovery until heartbeat expiry. Logs and the database should remain private.

Database tests are opt-in. Use `ATLAS_TEST_DATABASE_URL` only with an empty, disposable PostgreSQL database whose name ends in `_test`. Tests create tables, write fixtures and exercise worker shutdown. Run `pnpm --filter @model-atlas/api test` with that variable set.

## Automated checks

The [checks workflow](.github/workflows/checks.yml) runs on pull requests, pushes to `main` and manual dispatch. It creates a disposable PostgreSQL 17 database for the test suite, checks the source, builds both artifacts and exercises the read-only API in isolation. It also builds the static catalog snapshot and does not deploy it. The [Pages workflow](.github/workflows/pages.yml) publishes that snapshot on pushes to `main` and on manual dispatch. Both workflows stay within free GitHub Actions and GitHub Pages for a public repository.

## Commands

```bash
make check      # format, lint, strict types, architecture/design rules, tests
make fmt        # format files
make db-up      # start local Postgres
pnpm run build  # production builds
```

## Contracts

- Architecture boundaries: `docs/ARCHITECTURE.md`
- Semantic tokens and un-slop rules: `docs/DESIGN_SYSTEM.md`
- Product research synthesis: `docs/RESEARCH.md`

Catalog scores, niche scores and task costs stay empty until a permitted source states them. Memory envelopes are estimates from a known parameter count: `ceil(parameters × bytes/param × 1.15 + 2 GB)`, with 0.5, 1 and 2 bytes per parameter for INT4, INT8 and BF16. Rows without a parameter count have no estimate. Card-stated counts stay labeled **sourced**. Counts computed from `model.safetensors.index.json`, safetensors headers or an unambiguous `config.json` architecture formula are a separate source type labeled **derived from weights metadata**, with the method and the exact file URL recorded as the source. When a card states a unique total for that model, the sourced figure wins and any derived count stays available as a secondary note. The catalog stores full precision; the UI formats parameter counts to 3 significant figures. Reproduce those figures with `node tools/derive-param-counts.mjs`. The script reads index metadata and safetensors headers only; it never downloads weights. Production ingestion must persist provenance, benchmark versions, timestamps, sample counts, and raw payload hashes before values are treated as measurements.

## Compare local setups

In **Models**, set a memory limit and precision, then cap cost per task. Unknown memory or cost stays visible and is marked unknown. Turn on **Hide unknown memory** or **Hide unknown cost** to drop those rows. A 20 GB limit keeps models whose estimated INT4, INT8 or BF16 envelope fits, plus models with no estimate unless unknown memory is hidden.

Select a model in the list beside the D3 chart to inspect its setup, sample size and evidence date. Circles show efficient models within the filtered set. A diamond means another model costs no more and scores at least as high, with a strict improvement on one dimension. Exact ties share status. The stepped line follows the best available score as the budget increases. The score axis adjusts to the selection.

**Export CSV** saves the filtered rows locally for Excel or Google Sheets. Each row carries its catalog label, benchmark version, cost, score, hardware estimate, efficiency and evidence flags. With any precision selected, the export uses the smallest available estimate. A missing estimate stays blank. The exporter quotes text and prefixes formula-like strings with an apostrophe.

To independently check the efficiency labels on an unmodified export, run the optional Python 3 standard-library audit from the project root.

```bash
python3 tools/audit_comparison.py ~/Downloads/atlas-catalog-comparison.csv
```

The audit compares each row against all others in an in-memory SQLite database. It exits with an error on a mismatch. The browser uses a sorted scan for the same decision. This check verifies the comparison math only.

## Demo and link previews

The standalone catalog is a sourced snapshot. Generation time is separate from each card fetch date. Portfolio mode serves model-card observations for the snapshot. The database overview distinguishes first storage, latest successful fetch and the last confirmation of a particular observation. The model dialog keeps source reviews separate from scores and provider offers. The observation total is the sum of the source registry counts. Changes have no total in this contract.

The web build includes a 1200 × 630 social image. The Heroku entry point sets absolute preview URLs from its configured HTTPS origin. For the GitHub Pages snapshot, the Pages workflow sets `VITE_PUBLIC_ORIGIN` to `https://corbin-tech.github.io` and serves the app under `/model-atlas/`. For other separate static hosting at the site root, set `VITE_PUBLIC_ORIGIN` to its HTTPS origin without a trailing slash at build time. This converts the local image paths into absolute URLs for social previews. Check the published metadata and image response before sharing. The footer links to the creator’s GitHub and LinkedIn profiles.

## License

Model Atlas is available under the [MIT License](LICENSE). Copyright (c) 2027 Corbin Johnson. Third-party components and fonts retain their own licenses. The [deployment guide](docs/DEPLOYMENT.md) lists the notices included in each build.
