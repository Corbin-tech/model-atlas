# Deploying Model Atlas

For the single-dyno portfolio, use [Heroku hosting](HEROKU.md) instead of the split hosting instructions below. Heroku serves both artifacts together and sets preview URLs at startup.

For a zero-cost public snapshot, use GitHub Pages. Enable **Settings → Pages → Source: GitHub Actions**, then let the Pages workflow build `apps/web/dist-static` with base path `/model-atlas/`. That artifact contains the sourced catalog and does not need the API, Postgres or a paid host. The expected URL is `https://corbin-tech.github.io/model-atlas/` once Pages is enabled.

## Build two artifacts for separate hosting

Use Node.js 26 and pnpm 12.28.0 in a clean Linux or macOS workspace with the locked build dependencies available. The API targets Node 24. Set `VITE_PUBLIC_ORIGIN` to the approved HTTPS site origin without a path or trailing slash before building. Default routing assumes the web app lives at the site root and the API uses the same origin. Never expose credentials through Vite variables.

```sh
pnpm run check
pnpm run build
pnpm run check:portfolio
```

The last command launches a temporary copy of the built API with a fresh environment on loopback, checks the demo data, CORS, denied writes and graceful shutdown, then removes the copy. Database tests require a separate empty test database as described in the README.

| Output           | Destination                                                                                     |
| ---------------- | ----------------------------------------------------------------------------------------------- |
| `apps/web/dist/` | Static site root. Keep `THIRD-PARTY.md`, which includes the three font licenses.                |
| `apps/api/dist/` | Private Node service working directory. Keep `src/`, `drizzle/` and `THIRD-PARTY.txt` together. |

No package manager, TypeScript loader or dependency directory is needed at runtime. Use a clean working directory without a local `.env`. The bundled entry points select production even if the caller sets a development environment. Keep the API files outside the public web directory.

## Start the portfolio

1. Set `ATLAS_MODE=portfolio` and `WEB_ORIGIN` to the site's HTTPS origin. Remove `DATABASE_URL`, `INGESTION_TOKEN` and `REVIEW_TOKEN` entirely. Check automatic database integrations if startup fails. No database commands are needed.
2. Run `node src/index.mjs` from the API artifact. The default is `127.0.0.1:8787`. Set `PORT` as required. Change `HOST` only if the platform needs an internal interface accessible from its proxy.
3. Serve the web artifact over HTTPS. Forward `/trpc/*` including query strings to the service without stripping the prefix. Keep API responses out of static caches. Configure request limits at the proxy. A separate API origin requires an HTTPS `VITE_API_URL` ending in `/trpc` at build time.
4. Use `GET /trpc/health` for readiness. Expect HTTP 200. Confirm the sourced snapshot shows at least 50 models, the provider table is empty until sourced offers exist, and Methodology shows the synthetic walkthrough. Mutations return 403. Check a shared model URL, the preview image and the notice file.

## Standard database mode

Leave `ATLAS_MODE` unset or use `standard`. Set `WEB_ORIGIN` and a PostgreSQL `DATABASE_URL` with verified TLS. Follow the [database requirements](../README.md#postgresql-connections-for-standard-mode). Prepare permissions for pg-boss, which creates and maintains its queue schema at startup.

Back up the database and stop old writers. Run `node src/db/migrate.mjs` once from the API artifact using migration credentials. Start `node src/index.mjs` with runtime credentials. The readiness endpoint returns 503 until the schema is available and at least one open-weight model exists. Migrations do not populate the catalog. Arrange an approved data load before routing traffic. The development seed command is for disposable local databases only.

The portfolio walkthrough is absent in standard database mode. Ingestion and review endpoints need separate credentials. Confirm source permissions and approved citations before enabling them. Existing queued jobs can still run without an ingestion token.

## Operations and rollback

Keep logs private. Monitor readiness, API errors, latency and queue failures where applicable. Rate-limit public traffic and avoid logging authorization headers or full query strings. Send SIGTERM to the Node process and allow at least ten seconds before a forced stop. Keep the last working pair of artifacts and their environment settings. If checks fail, stop routing new traffic and restore that pair. For database mode, verify schema compatibility before restarting older writers. Rehearse recovery from backup before any incompatible migration.
