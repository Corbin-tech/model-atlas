# Heroku portfolio deployment

This is a plan for the existing US app `model-atlas` on Cedar Common Runtime. No app creation, GitHub integration or database is needed. Use the existing account. The deployment is separate from any decision about publishing source. **A deployed web app is publicly accessible even when its source stays private.**

## Resources and budget

- Use one [Basic web dyno](https://devcenter.heroku.com/articles/dyno-sizes) with 0.5 GB of RAM. Budget USD 7 per full month before taxes or account credits. There is no second frontend dyno.
- [Eco](https://devcenter.heroku.com/articles/eco-dyno-hours) is an alternative for eligible accounts. USD 5 per month buys 1,000 hours shared across the account. Web dynos sleep after 30 idle minutes. Check for an existing subscription before making a billing decision.
- Use the assigned Heroku HTTPS domain. No custom domain, worker, Postgres, Redis, scheduler, file storage, API key or paid add-on is required. Check account-specific rates and current charges before the first push. No cost estimate here includes existing subscriptions.
- This configuration serves the sourced open-weight catalog snapshot. It refuses a database connection, ingestion credentials and review credentials. It cannot import data, run migrations or accept reviews. The API serves the built web files from memory and exposes only registered routes.

## Local release gate

Use only the curated project root with the root Procfile, workspace lockfile and both apps. Keep private planning files, Git identity settings, old repositories and environment files outside that root. The normal build uses Node.js 26.x and pnpm 12.28.0. In a clean release workspace with build dependencies available and Vite overrides unset, run the following.

```sh
pnpm run check
pnpm run build
pnpm run check:portfolio
pnpm run check:heroku
```

The last check simulates router headers on loopback with only the built artifacts and confirms that the Procfile starts the combined service. PostgreSQL regression tests remain opt-in for development. Never set a test database URL on Heroku.

## Deployment steps after approval

These instructions assume an authenticated Heroku CLI, Git and permission to deploy and incur charges. Use the existing account. No long-lived API key is needed. The commands below are for a later release only.

### 1. Confirm the target

```sh
APP=model-atlas
heroku auth:whoami
heroku apps:info -a "$APP"
heroku buildpacks -a "$APP"
heroku ps -a "$APP"
heroku addons -a "$APP"
```

Confirm ownership, US, Cedar Common Runtime, intended billing account, existing plan and that this is still the empty app. Pause on a different generation, existing workloads or unexpected integrations. Check the dashboard for unexpected config variable names without printing secret values. Copy the exact Web URL from app information. [Heroku domains](https://devcenter.heroku.com/articles/app-names-and-subdomains) can include a random identifier. Do not infer the domain from the app name.

```sh
printf 'Paste the assigned HTTPS Web URL: '
read -r ORIGIN
ORIGIN=${ORIGIN%/}
```

Verify that the value is the one HTTPS origin shown for this app, with no trailing slash or path. Keep the shell variables in this terminal for the remaining commands.

### 2. Prepare the source

Use a reviewed, clean, single-root release checkout on `main` with Corbin-tech as author and committer and the correct account-linked noreply email. First create that local release commit only after separate approval. Confirm the current directory, the intended file inventory, author, clean status and absence of private history. Do not use the historic repository. The [Heroku Git remote](https://devcenter.heroku.com/articles/git) needs no GitHub remote.

```sh
git status --short --branch
git rev-list --count HEAD
git log -1 --format='%h %an / %cn'
git ls-files Procfile package.json pnpm-lock.yaml
```

For the initial release expect a clean branch, one commit, Corbin-tech for both names and all three listed files.

### 3. Configure the existing app

If no buildpack is set, select the official Node.js buildpack. Skip that command when it is already the sole buildpack. Review any other existing configuration before replacing anything.

```sh
heroku buildpacks:set heroku/nodejs -a "$APP"
heroku config:set ATLAS_MODE=portfolio HOST=0.0.0.0 WEB_ORIGIN="$ORIGIN" -a "$APP"
```

Heroku sets [PORT](https://devcenter.heroku.com/articles/dyno-startup-behavior). Do not set it yourself. Leave `DATABASE_URL`, `INGESTION_TOKEN`, `REVIEW_TOKEN`, `ATLAS_TEST_DATABASE_URL`, `VITE_API_URL` and `VITE_PUBLIC_ORIGIN` absent. No release phase or seed command is needed. Keep build dependencies available to the [classic Node.js buildpack](https://devcenter.heroku.com/articles/nodejs-classic-buildpack-builds). It uses the [root package manager declaration and lockfile](https://devcenter.heroku.com/articles/nodejs-support) and runs the root build script. The service starts with Node alone.

### 4. Release and scale

Confirm the initial dyno plan and billing authorization before pushing. The first deploy can start a web dyno automatically. Add the dedicated remote only if the name is unused. Verify that it points to `https://git.heroku.com/model-atlas.git` before pushing. Stop on an unexpected remote or rejected push. Never force a push.

```sh
heroku git:remote -a "$APP" -r heroku
git remote get-url heroku
git push heroku main
heroku ps:scale web=1:basic -a "$APP"
heroku ps -a "$APP"
heroku releases -a "$APP"
```

The [scaling command](https://devcenter.heroku.com/articles/scaling) selects one Basic dyno. Do not run it if choosing Eco. Record the release number. No GitHub push, repository visibility change or automatic deploy connection is part of this procedure.

### 5. Verify the public service

```sh
curl -fsS "$ORIGIN/trpc/health"
curl -fsSI "$ORIGIN/"
curl -fsSI "$ORIGIN/atlas-social.png"
curl -fsSI "$ORIGIN/THIRD-PARTY.md"
curl -fsS "$ORIGIN/" | grep -F "$ORIGIN/atlas-social.png"
curl -sSI "http://${ORIGIN#https://}/?memory=20"
```

Expect a successful health response with `ok` true, HTTP 200 on the HTTPS resources, two absolute preview references and a 308 redirect preserving the query. Verify at least 50 sourced models, an empty provider table, the synthetic walkthrough, a shared detail URL after reload and mobile layout. Review memory, startup, error rates and billing. Keep logs private. The router can record URL paths and queries, so never place sensitive values in shared URLs. Recheck external links and the actual social preview before announcing the site.

### 6. Stop or roll back if necessary

For a first-release failure, stop web traffic with `heroku ps:scale web=0 -a "$APP"`. Confirm the formation and check billing separately. Scaling to zero does not cancel account subscriptions or add-ons. For a later regression, inspect `heroku releases -a "$APP"`, choose a known-good release and run `heroku releases:rollback vNN -a "$APP"` with the real version substituted. Verify the restored config, health and site. No database changes are involved.
