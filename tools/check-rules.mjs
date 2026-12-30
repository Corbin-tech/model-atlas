import { execFileSync } from "node:child_process";
import console from "node:console";
import { readFileSync } from "node:fs";
import process from "node:process";

const failures = [];
const MAX_SOURCE_LINES = 300;

function fail(path, line, rule, message) {
  failures.push(`${path}:${line}: [${rule}] ${message}`);
}

function listFiles(command, args) {
  try {
    return execFileSync(command, args, { encoding: "utf8" })
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function lines(path) {
  return readFileSync(path, "utf8").split("\n");
}

function sourceFiles() {
  return listFiles("find", [
    "apps",
    "packages",
    "-type",
    "f",
    "(",
    "-name",
    "*.ts",
    "-o",
    "-name",
    "*.vue",
    ")",
    "-not",
    "-path",
    "*/dist/*",
  ]).sort();
}

function isAmbientGradient(fileLines, index) {
  return fileLines
    .slice(index, index + 4)
    .some((line) => line.includes("--ambient-"));
}

function layerOf(path) {
  if (path.startsWith("packages/shared/")) return "shared";
  if (path.startsWith("apps/api/src/db/")) return "api-db";
  if (path.startsWith("apps/api/src/domain/")) return "api-domain";
  if (path.startsWith("apps/api/src/queue/")) return "api-queue";
  if (path.startsWith("apps/api/src/trpc/")) return "api-trpc";
  if (path.startsWith("apps/api/")) return "api-shell";
  if (path.startsWith("apps/web/src/ui/")) return "web-ui";
  if (path.startsWith("apps/web/src/api/")) return "web-api";
  if (path.startsWith("apps/web/src/views/")) return "web-views";
  if (path.startsWith("apps/web/src/components/")) return "web-components";
  if (path.startsWith("apps/web/")) return "web-shell";
  return "unknown";
}

function checkBoundaries(path, text) {
  const layer = layerOf(path);
  const rules = {
    shared: [
      [
        /^import .*from ["'](apps\/|@model-atlas\/(api|web))/,
        "shared must not depend on app layers",
      ],
    ],
    "api-domain": [
      [
        /^import .*from ["'](fastify|drizzle-orm|pg-boss|@fastify)/,
        "domain logic must stay persistence and transport free",
      ],
    ],
    "api-trpc": [
      [
        /^import .*from ["']fastify/,
        "tRPC routers must not import Fastify; composition belongs in index.ts",
      ],
    ],
    "web-ui": [
      [
        /^import .*from ["']@model-atlas\/api/,
        "UI primitives must not import the API",
      ],
    ],
    "web-views": [
      [
        /^import .*from ["']reka-ui/,
        "views must use wrapped UI primitives from src/ui, not Reka directly",
      ],
    ],
    "web-components": [
      [
        /^import .*from ["']reka-ui/,
        "components must use wrapped UI primitives from src/ui, not Reka directly",
      ],
    ],
  };
  for (const [pattern, message] of rules[layer] ?? []) {
    if (pattern.test(text)) fail(path, 1, "layers", message);
  }
  if (
    layer.startsWith("web-") &&
    /["'`]\/trpc\//.test(text) &&
    layer !== "web-api"
  ) {
    fail(
      path,
      1,
      "layers",
      "only src/api/client.ts may know the transport path",
    );
  }
}

function checkDesignDiscipline(path, fileLines) {
  if (!path.startsWith("apps/web/")) return;
  fileLines.forEach((line, index) => {
    if (/style\s*=|:style\s*=/.test(line)) {
      fail(
        path,
        index + 1,
        "tokens",
        "inline styles are forbidden; use semantic .ma-* classes",
      );
    }
    if (
      /linear-gradient|radial-gradient/.test(line) &&
      !isAmbientGradient(fileLines, index)
    ) {
      fail(
        path,
        index + 1,
        "unslop",
        "CSS gradients are forbidden outside the token-driven ambient background",
      );
    }
    if (/rounded-(xl|2xl|3xl|full)/.test(line)) {
      fail(
        path,
        index + 1,
        "unslop",
        "utility radius above the 8px soft maximum is forbidden",
      );
    }
  });
  if (!path.includes("tokens.css") && !path.includes("/test/")) {
    fileLines.forEach((line, index) => {
      if (/#[0-9a-fA-F]{3,8}\b/.test(line)) {
        fail(
          path,
          index + 1,
          "tokens",
          "raw hex color outside tokens.css; use a semantic token",
        );
      }
    });
  }
}

function checkSource(path) {
  const fileLines = lines(path);
  if (fileLines.length > MAX_SOURCE_LINES) {
    fail(
      path,
      MAX_SOURCE_LINES,
      "size",
      `${fileLines.length} lines (max ${MAX_SOURCE_LINES}); split the module`,
    );
  }
  checkBoundaries(path, fileLines.join("\n"));
  checkDesignDiscipline(path, fileLines);
}

function checkCss() {
  for (const path of listFiles("find", [
    "apps/web/src/styles",
    "-type",
    "f",
    "-name",
    "*.css",
  ]).sort()) {
    const fileLines = lines(path);
    fileLines.forEach((line, index) => {
      const radius = line.match(/border-radius:\s*(\d+)px/);
      if (radius && Number(radius[1]) > 8) {
        fail(
          path,
          index + 1,
          "unslop",
          "border-radius above 8px; use token values",
        );
      }
      if (
        /linear-gradient|radial-gradient/.test(line) &&
        !isAmbientGradient(fileLines, index)
      ) {
        fail(
          path,
          index + 1,
          "unslop",
          "CSS gradients are forbidden outside the token-driven ambient background",
        );
      }
    });
    if (!path.endsWith("tokens.css")) {
      fileLines.forEach((line, index) => {
        if (/#[0-9a-fA-F]{3,8}\b/.test(line)) {
          fail(
            path,
            index + 1,
            "tokens",
            "raw hex outside tokens.css; reference var(--*)",
          );
        }
      });
    }
  }
}

function checkRouterValidation() {
  const path = "apps/api/src/trpc/router.ts";
  const text = readFileSync(path, "utf8");
  for (const mutation of text.matchAll(
    /(\w+):\s*publicProcedure\s*\n?\s*\.input/g,
  )) {
    if (!mutation[1]) fail(path, 1, "validation", "mutation missing a name");
  }
  if (!text.includes("z.object") || !text.includes(".input(")) {
    fail(
      path,
      1,
      "validation",
      "tRPC procedures must validate external input with Zod",
    );
  }
}

function checkDocs() {
  for (const path of [
    "docs/ARCHITECTURE.md",
    "docs/DESIGN_SYSTEM.md",
    "docs/RESEARCH.md",
  ]) {
    try {
      readFileSync(path, "utf8");
    } catch {
      fail(
        path,
        1,
        "docs",
        "required architecture or design contract is missing",
      );
    }
  }
}

for (const path of sourceFiles()) checkSource(path);
checkCss();
checkRouterValidation();
checkDocs();

if (failures.length > 0) {
  console.error(failures.join("\n"));
  console.error(`rules: ${failures.length} failed`);
  process.exit(1);
}
console.log("rules: ok");
