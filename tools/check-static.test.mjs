import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import {
  STATIC_BASE,
  assertStaticOutput,
  staticBuildEnv,
} from "./check-static.mjs";

const temps = [];

function tempDir() {
  const directory = mkdtempSync(join(tmpdir(), "atlas-static-"));
  temps.push(directory);
  return directory;
}

after(() => {
  for (const directory of temps)
    rmSync(directory, { recursive: true, force: true });
});

function writeOutput(root, html, script) {
  mkdirSync(join(root, "assets"));
  writeFileSync(join(root, "index.html"), html);
  writeFileSync(join(root, "404.html"), html);
  writeFileSync(join(root, ".nojekyll"), "");
  writeFileSync(join(root, "assets/app.js"), script);
}

const validHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta name="description" content="Compare open-weight models." />
    <link rel="icon" href="${STATIC_BASE}favicon-light-32.png" />
    <script type="module" src="${STATIC_BASE}assets/app.js"></script>
    <link rel="stylesheet" href="${STATIC_BASE}assets/app.css" />
  </head>
</html>
`;

const validScript = `const base = "${STATIC_BASE}";
const models = [{ slug: "qwen-qwen3-06b", huggingFaceId: "Qwen/Qwen3-0.6B", parameterCountSource: "derived-from-weights-metadata", parameterCountBillion: 7.615617 }];
const benchmark = "unscored";
const sourceLabel = "derived from weights metadata";
`;

describe("static snapshot output", () => {
  it("accepts a catalog bundle served under /model-atlas/", () => {
    const root = tempDir();
    writeOutput(root, validHtml, validScript);
    assert.equal(assertStaticOutput(root).index.includes(STATIC_BASE), true);
  });

  it("rejects root-hosted asset URLs", () => {
    const root = tempDir();
    writeOutput(root, validHtml.replaceAll(STATIC_BASE, "/"), validScript);
    assert.throws(() => assertStaticOutput(root), /base path/);
  });

  it("rejects a bundle that still talks to the catalog API", () => {
    const root = tempDir();
    writeOutput(root, validHtml, `${validScript}\nfetch("/trpc/snapshot");\n`);
    assert.throws(() => assertStaticOutput(root), /catalog API/);
  });

  it("rejects output that omitted the catalog data", () => {
    const root = tempDir();
    writeOutput(root, validHtml, `const base = "${STATIC_BASE}";`);
    assert.throws(() => assertStaticOutput(root), /catalog data/);
  });
});

describe("static build environment", () => {
  it("drops database and API variables before the snapshot build", () => {
    const env = staticBuildEnv({
      DATABASE_URL: "postgresql://example.invalid/atlas",
      ATLAS_TEST_DATABASE_URL: "postgresql://example.invalid/atlas_test",
      VITE_API_URL: "https://api.example.invalid/trpc",
      PATH: "/usr/bin",
    });
    assert.equal(env.DATABASE_URL, undefined);
    assert.equal(env.ATLAS_TEST_DATABASE_URL, undefined);
    assert.equal(env.VITE_API_URL, undefined);
    assert.equal(env.PATH, "/usr/bin");
  });
});
