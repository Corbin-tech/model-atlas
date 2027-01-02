import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, describe, it } from "node:test";
import process from "node:process";
import { fileURLToPath } from "node:url";
import {
  cssFiles,
  drainFailures,
  requireFiles,
  runRules,
  sourceFiles,
  toPosixPath,
  walkFiles,
} from "./check-rules.mjs";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const checker = join(repoRoot, "tools/check-rules.mjs");
const temps = [];

function tempDir() {
  const directory = mkdtempSync(join(tmpdir(), "atlas-rules-"));
  temps.push(directory);
  return directory;
}

function writeTree(root, files) {
  for (const [relative, contents] of Object.entries(files)) {
    const path = join(root, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  }
}

function runChecker(cwd) {
  return spawnSync(process.execPath, [checker], {
    cwd,
    encoding: "utf8",
  });
}

after(() => {
  for (const directory of temps) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("path normalization", () => {
  it("rewrites Windows separators to POSIX", () => {
    assert.equal(
      toPosixPath("apps\\web\\src\\styles\\tokens.css"),
      "apps/web/src/styles/tokens.css",
    );
  });
});

describe("walker", () => {
  it("finds the expected TypeScript, Vue, and CSS files", () => {
    const sources = sourceFiles();
    const styles = cssFiles();
    assert.ok(sources.includes("apps/api/src/index.ts"));
    assert.ok(sources.includes("apps/web/src/App.vue"));
    assert.ok(sources.includes("packages/shared/src/index.ts"));
    assert.ok(styles.includes("apps/web/src/styles/tokens.css"));
    assert.ok(styles.includes("apps/web/src/styles/base.css"));
    assert.ok(styles.includes("apps/web/src/styles/affiliates.css"));
    assert.equal(
      sources.every((path) => path.endsWith(".ts") || path.endsWith(".vue")),
      true,
    );
    assert.equal(
      styles.every((path) => path.endsWith(".css")),
      true,
    );
    assert.equal(
      sources.some((path) => path.includes("\\") || path.includes("/dist/")),
      false,
    );
    assert.equal(
      styles.some((path) => path.includes("\\")),
      false,
    );
    assert.ok(sources.length > 0);
    assert.ok(styles.length > 0);
  });

  it("skips node_modules, dist, dist-static, coverage, and .git", () => {
    const root = tempDir();
    writeTree(root, {
      "src/keep.ts": "export const keep = 1;\n",
      "src/keep.vue": "<template></template>\n",
      "src/keep.css": "body { color: var(--ink); }\n",
      "node_modules/pkg/skip.ts": "export const skip = 1;\n",
      "dist/skip.ts": "export const skip = 1;\n",
      "dist-static/skip.ts": "export const skip = 1;\n",
      "coverage/skip.ts": "export const skip = 1;\n",
      ".git/skip.ts": "export const skip = 1;\n",
      "src/readme.md": "ignore\n",
    });
    const found = walkFiles(
      [root],
      (name) =>
        name.endsWith(".ts") || name.endsWith(".vue") || name.endsWith(".css"),
    ).map((path) => path.slice(toPosixPath(root).length + 1));
    assert.deepEqual(found, ["src/keep.css", "src/keep.ts", "src/keep.vue"]);
  });

  it("returns no matches for an empty source or CSS tree", () => {
    const root = tempDir();
    mkdirSync(join(root, "apps"));
    mkdirSync(join(root, "packages"));
    mkdirSync(join(root, "styles"));
    assert.deepEqual(
      sourceFiles([join(root, "apps"), join(root, "packages")]),
      [],
    );
    assert.deepEqual(cssFiles([join(root, "styles")]), []);
  });

  it("fails loudly when a walk root is missing", () => {
    assert.throws(
      () => walkFiles([join(tempDir(), "missing")], () => true),
      /ENOENT/,
    );
  });

  it("fails loudly when a walk root is not a directory", () => {
    const root = tempDir();
    const file = join(root, "not-a-dir");
    writeFileSync(file, "nope\n");
    assert.throws(() => walkFiles([file], () => true), /ENOTDIR/);
  });

  it("fails loudly when a directory cannot be read", () => {
    const root = tempDir();
    writeTree(root, {
      "src/keep.ts": "export const keep = 1;\n",
      "locked/hidden.ts": "export const hidden = 1;\n",
    });
    const fs = {
      readdirSync(directory, options) {
        if (basename(directory) === "locked") {
          const error = new Error(
            `EACCES: permission denied, scandir '${directory}'`,
          );
          error.code = "EACCES";
          throw error;
        }
        return readdirSync(directory, options);
      },
    };
    assert.throws(() => walkFiles([root], () => true, fs), /EACCES/);
  });
});

describe("empty file lists", () => {
  it("fails each rule when its walk matched no files", () => {
    drainFailures();
    assert.deepEqual(requireFiles([], "source"), []);
    assert.deepEqual(requireFiles([], "CSS"), []);
    assert.deepEqual(drainFailures(), [
      "source:1: [files] expected source files but the walk matched none",
      "CSS:1: [files] expected CSS files but the walk matched none",
    ]);
  });
});

describe("rule checker", () => {
  it("passes on the current repository", () => {
    const failures = runRules();
    assert.deepEqual(failures, []);
    const result = runChecker(repoRoot);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /rules: ok/);
  });

  it("fails loudly when the source walk cannot start", () => {
    const root = tempDir();
    writeTree(root, {
      "docs/ARCHITECTURE.md": "architecture\n",
      "docs/DESIGN_SYSTEM.md": "design\n",
      "docs/RESEARCH.md": "research\n",
    });
    const result = runChecker(root);
    assert.notEqual(result.status, 0);
    assert.match(`${result.stdout}\n${result.stderr}`, /walk failed|ENOENT/);
  });

  it("fails when the CSS directory exists but contains no CSS files", () => {
    const root = tempDir();
    writeTree(root, {
      "apps/api/src/index.ts": "export const ok = 1;\n",
      "apps/api/src/trpc/router.ts":
        "import { z } from 'zod';\nexport const input = z.object({});\nconst procedure = { input() {} };\nprocedure.input();\n",
      "packages/shared/src/index.ts": "export const shared = 1;\n",
      "apps/web/src/styles/.keep": "",
      "docs/ARCHITECTURE.md": "architecture\n",
      "docs/DESIGN_SYSTEM.md": "design\n",
      "docs/RESEARCH.md": "research\n",
    });
    const result = runChecker(root);
    assert.notEqual(result.status, 0);
    assert.match(
      `${result.stdout}\n${result.stderr}`,
      /expected CSS files but the walk matched none/,
    );
  });

  it("fails when source directories exist but contain no TypeScript or Vue files", () => {
    const root = tempDir();
    writeTree(root, {
      "apps/.keep": "",
      "packages/.keep": "",
      "apps/web/src/styles/tokens.css": ":root { --ink: canvastext; }\n",
      "docs/ARCHITECTURE.md": "architecture\n",
      "docs/DESIGN_SYSTEM.md": "design\n",
      "docs/RESEARCH.md": "research\n",
    });
    const result = runChecker(root);
    assert.notEqual(result.status, 0);
    assert.match(
      `${result.stdout}\n${result.stderr}`,
      /expected source files but the walk matched none/,
    );
  });

  it("catches a seeded source violation", () => {
    const seeded = join(repoRoot, "apps/web/src/ui/seeded-rules-violation.ts");
    writeFileSync(
      seeded,
      'export const view = `<div style="color: red"></div>`;\n',
    );
    try {
      const result = runChecker(repoRoot);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /inline styles are forbidden/);
      assert.match(result.stderr, /seeded-rules-violation\.ts/);
    } finally {
      unlinkSync(seeded);
    }
  });

  it("catches a seeded CSS violation", () => {
    const seeded = join(repoRoot, "apps/web/src/styles/seeded-rules.css");
    writeFileSync(seeded, ".card { border-radius: 16px; }\n");
    try {
      const result = runChecker(repoRoot);
      assert.notEqual(result.status, 0);
      assert.match(result.stderr, /border-radius above 8px/);
    } finally {
      unlinkSync(seeded);
    }
  });
});
