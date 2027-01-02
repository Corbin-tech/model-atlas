import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertStaticOutput, buildStaticSnapshot } from "./check-static.mjs";

describe("static snapshot build", () => {
  it("builds with no database environment and writes the catalog under /model-atlas/", () => {
    buildStaticSnapshot();
    const output = assertStaticOutput();
    assert.ok(output.bundle.includes("qwen-qwen3-06b"));
    assert.ok(output.bundle.includes("parameterCountSource"));
    assert.ok(output.bundle.includes("derived-from-weights-metadata"));
    assert.ok(output.bundle.includes("derived from weights metadata"));
    assert.equal(output.bundle.includes("/trpc"), false);
  });
});
