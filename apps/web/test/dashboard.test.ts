import { describe, expect, it } from "vitest";
import { intelligenceBenchmark } from "@model-atlas/shared";

describe("dashboard contracts", () => {
  it("ships a versioned benchmark contract", () => {
    expect(intelligenceBenchmark.version).toContain("demo");
    expect(intelligenceBenchmark.evaluations.length).toBeGreaterThan(3);
  });
});
