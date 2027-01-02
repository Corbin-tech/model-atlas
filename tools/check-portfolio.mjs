import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";
import console from "node:console";
import { setTimeout as pause } from "node:timers/promises";

// Only built files and a fresh environment. No workspace loaders or .env.
const dir = mkdtempSync(join(tmpdir(), "atlas-smoke-"));
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise((resolve) => probe.close(resolve));
const origin = "https://portfolio.example.invalid";
const base = "http://127.0.0.1:" + port + "/trpc/";
const hosted = process.argv.includes("--heroku");
const headers = hosted ? { origin, "x-forwarded-proto": "https" } : { origin };
let child, exit;
try {
  let args = ["src/index.mjs"];
  if (hosted) {
    const procfile = readFileSync("Procfile", "utf8").trim();
    assert.equal(procfile, "web: node apps/api/dist/src/index.mjs --heroku");
    args = procfile.split(" ").slice(2);
    cpSync("apps/web/dist", join(dir, "apps/web/dist"), { recursive: true });
  }
  cpSync("apps/api/dist", hosted ? join(dir, "apps/api/dist") : dir, {
    recursive: true,
  });
  const windows = process.platform === "win32";
  child = spawn(process.execPath, args, {
    cwd: dir,
    env: {
      HOST: "127.0.0.1",
      ATLAS_MODE: "portfolio",
      WEB_ORIGIN: origin,
      PORT: String(port),
    },
    stdio: windows
      ? ["ignore", "ignore", "inherit", "ipc"]
      : ["ignore", "ignore", "inherit"],
  });
  exit = once(child, "exit");
  const get = async (name) => {
    const response = await globalThis.fetch(base + name, {
      headers,
      signal: globalThis.AbortSignal.timeout(3000),
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
    return (await response.json()).result.data.json;
  };
  for (let i = 0; i < 100; i++) {
    try {
      assert.equal((await get("health")).ok, true);
      break;
    } catch (error) {
      if (
        child.exitCode !== null ||
        i === 99 ||
        error.cause?.code !== "ECONNREFUSED"
      )
        throw error;
      await pause(100);
    }
  }
  if (hosted) {
    const root = new globalThis.URL("/", base).href;
    const request = (path, extra = {}) =>
      globalThis.fetch(root + path, {
        headers,
        redirect: "manual",
        signal: globalThis.AbortSignal.timeout(3000),
        ...extra,
      });
    const response = await request("?memory=20");
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.equal(html.split(origin + "/atlas-social.png").length, 3);
    assert.ok(html.includes('property="og:url" content="' + origin + '/"'));
    const redirect = await request("?memory=20", {
      headers: {
        "x-forwarded-proto": "http",
        "x-forwarded-host": "untrusted.invalid",
      },
    });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), origin + "/?memory=20");
    assert.equal((await request("", { headers: {} })).status, 400);
    for (const [path, mime] of [
      ["atlas-social.png", "image/png"],
      ["THIRD-PARTY.md", "text/plain"],
      ["favicon.ico", "image/x-icon"],
    ]) {
      const asset = await request(path, { method: "HEAD" });
      assert.equal(asset.status, 200);
      assert.ok(asset.headers.get("content-type").startsWith(mime));
    }
    const assets = [...html.matchAll(/(?:href|src)="\/(assets\/[^"]+)"/g)];
    assert.ok(assets.length >= 2);
    for (const [, path] of assets) {
      const asset = await request(path);
      assert.equal(asset.status, 200);
      assert.match(asset.headers.get("cache-control"), /immutable/);
    }
    for (const path of [
      "package.json",
      "src/index.mjs",
      "drizzle/meta/_journal.json",
      ".env",
      "assets/missing.js",
    ])
      assert.equal((await request(path)).status, 404);
  }
  const snapshot = await get("snapshot");
  assert.equal(snapshot.isDemo, true);
  assert.ok(snapshot.models.length >= 50);
  assert.equal(snapshot.providers.length, 0);
  assert.ok((await get("evidence")).observations.length > 0);
  for (const method of [
    "enqueueIngestion",
    "enqueueConnectorRun",
    "reviewEvidence",
  ]) {
    const r = await globalThis.fetch(base + method, {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      body: JSON.stringify({ json: {} }),
      signal: globalThis.AbortSignal.timeout(3000),
    });
    assert.equal(r.status, 403);
    assert.match(await r.text(), /Portfolio mode is read-only/);
  }
} finally {
  if (child && child.exitCode === null) {
    // Windows force-kills on SIGTERM, so request the API shutdown path instead.
    if (process.platform === "win32") child.send("shutdown");
    else child.kill("SIGTERM");
  }
  const result = await exit;
  rmSync(dir, { recursive: true, force: true });
  assert.equal(result?.[0], 0);
}
console.log(
  "Portfolio artifact passed startup, catalog, CORS, write denial and shutdown checks.",
);
