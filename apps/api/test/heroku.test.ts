import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import Fastify from "fastify";
import { it, expect } from "vitest";
import { parseConfig } from "../src/config";
import { herokuOrigin, servePortfolio } from "../src/heroku";

const env = {
  ATLAS_MODE: "portfolio",
  NODE_ENV: "production",
  WEB_ORIGIN: "https://portfolio.example.invalid",
  HOST: "0.0.0.0",
  PORT: "19821",
};

it("uses a single approved origin and the assigned dyno port", () => {
  const config = parseConfig(env);
  expect(herokuOrigin(config, env)).toBe(env.WEB_ORIGIN);
  expect(config.PORT).toBe(19821);
  expect(config.HOST).toBe(env.HOST);
});

it.each([
  { PORT: "" },
  { PORT: "65536" },
  { HOST: "" },
  { WEB_ORIGIN: env.WEB_ORIGIN + ",https://second.example.invalid" },
  { VITE_API_URL: "https://other.example.invalid/trpc" },
  { VITE_PUBLIC_ORIGIN: env.WEB_ORIGIN },
  { NODE_ENV: "development" },
  {
    ATLAS_MODE: "standard",
    DATABASE_URL: "postgresql://db.example.invalid/atlas?sslmode=verify-full",
  },
])("rejects incompatible dyno configuration %#", (overrides) => {
  const vars = { ...env, ...overrides };
  expect(() => herokuOrigin(parseConfig(vars), vars)).toThrow();
});

it("serves the built portfolio files and rejects plain HTTP", async () => {
  const dir = mkdtempSync(join(tmpdir(), "atlas-heroku-"));
  mkdirSync(join(dir, "assets"));
  writeFileSync(
    join(dir, "index.html"),
    '<html><head><meta content="/atlas-social.png"><meta content="/atlas-social.png"><link href="/assets/app.css"><script src="/assets/app.js"></script></head></html>',
  );
  writeFileSync(join(dir, "atlas-social.png"), "png");
  writeFileSync(join(dir, "THIRD-PARTY.md"), "notices");
  writeFileSync(join(dir, "assets/app.css"), "body{}");
  writeFileSync(join(dir, "assets/app.js"), "console.log(1)");
  const app = Fastify();
  servePortfolio(app, pathToFileURL(dir + "/"), env.WEB_ORIGIN);
  const denied = await app.inject({ method: "GET", url: "/" });
  expect(denied.statusCode).toBe(400);
  const page = await app.inject({
    method: "GET",
    url: "/",
    headers: { "x-forwarded-proto": "https" },
  });
  expect(page.statusCode).toBe(200);
  expect(page.body).toContain(env.WEB_ORIGIN + "/atlas-social.png");
  const asset = await app.inject({
    method: "GET",
    url: "/assets/app.js",
    headers: { "x-forwarded-proto": "https" },
  });
  expect(asset.statusCode).toBe(200);
  await app.close();
});
