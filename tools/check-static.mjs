import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import console from "node:console";
import { pathToFileURL } from "node:url";

export const STATIC_BASE = "/model-atlas/";
export const STATIC_OUT = "apps/web/dist-static";
const CATALOG_MARKERS = [
  "qwen-qwen3-06b",
  "Qwen/Qwen3-0.6B",
  "unscored",
  "parameterCountSource",
  "derived-from-weights-metadata",
  "7.615617",
  "derived from weights metadata",
];

export function listFiles(root) {
  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) visit(fullPath);
      else if (entry.isFile()) files.push(fullPath);
    }
  };
  visit(root);
  return files.sort();
}

export function readBuiltText(root) {
  return listFiles(root)
    .filter(
      (path) =>
        /\.(?:html|js|css|md)$/.test(path) || path.endsWith(".nojekyll"),
    )
    .map((path) => readFileSync(path, "utf8"))
    .join("\n");
}

export function assertStaticOutput(root = STATIC_OUT) {
  const index = readFileSync(join(root, "index.html"), "utf8");
  const fallback = readFileSync(join(root, "404.html"), "utf8");
  assert.equal(fallback, index);
  assert.equal(statSync(join(root, ".nojekyll")).isFile(), true);
  assert.match(index, /lang="en"/);
  assert.match(index, /name="description"/);
  assert.ok(
    [...index.matchAll(/(?:src|href)="([^"]+)"/g)].every((match) => {
      const value = match[1] ?? "";
      return (
        value.startsWith(STATIC_BASE) ||
        value.startsWith("https://") ||
        value.startsWith("data:")
      );
    }),
    "static index.html asset URLs must use the /model-atlas/ base path",
  );
  assert.equal(index.includes('"/assets/'), false);
  assert.equal(index.includes('"/favicon'), false);
  assert.equal(index.includes('"/atlas-'), false);
  const bundle = readBuiltText(root);
  for (const marker of CATALOG_MARKERS) {
    assert.ok(
      bundle.includes(marker),
      `static output missing catalog data: ${marker}`,
    );
  }
  assert.equal(
    /["'`]\/trpc\/?/.test(bundle) || bundle.includes("localhost:8787/trpc"),
    false,
    "static bundle must not address the catalog API",
  );
  assert.ok(bundle.includes(STATIC_BASE));
  return { index, bundle };
}

export function staticBuildEnv(env = process.env) {
  const blocked = new Set([
    "DATABASE_URL",
    "ATLAS_TEST_DATABASE_URL",
    "PGHOST",
    "PGUSER",
    "PGPASSWORD",
    "PGDATABASE",
    "PGPORT",
    "VITE_API_URL",
  ]);
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !blocked.has(key)),
  );
}

export function buildStaticSnapshot(cwd = process.cwd()) {
  const result = spawnSync("pnpm", ["run", "build:static"], {
    cwd,
    env: staticBuildEnv(),
    encoding: "utf8",
    stdio: "inherit",
  });
  assert.equal(result.status, 0, "static snapshot build failed");
}

function isDirectRun() {
  if (typeof import.meta.main === "boolean") return import.meta.main;
  const entry = process.argv[1];
  return Boolean(entry) && import.meta.url === pathToFileURL(entry).href;
}

if (isDirectRun()) {
  try {
    if (!process.argv.includes("--skip-build")) buildStaticSnapshot();
    assertStaticOutput();
    console.log(
      "Static snapshot passed build, catalog, base-path and API-isolation checks.",
    );
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
