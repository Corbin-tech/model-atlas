import { describe, expect, it } from "vitest";
import { shortlist } from "@model-atlas/shared";
import { openCatalog } from "../src/domain/openCatalog";

describe("catalog filters with missing data", () => {
  it("does not empty the 68-model catalog just because cost is unknown", () => {
    const models = openCatalog().models;
    expect(models.length).toBeGreaterThanOrEqual(50);
    const filtered = shortlist(models, "any", 20, 1);
    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.length).toBeLessThanOrEqual(models.length);
    expect(
      models
        .filter((model) => model.parameterCountBillion === null)
        .every(
          (model) =>
            model.parameterCountSource === null &&
            model.hardwareRequirements.length === 0,
        ),
    ).toBe(true);
  });

  it("hides unknown memory only when that toggle is on", () => {
    const models = openCatalog().models;
    const unknown = {
      ...models[0]!,
      slug: "unknown-memory",
      parameterCountBillion: null,
      parameterCountSource: null,
      hardwareRequirements: [],
    };
    const rows = [...models, unknown];
    const kept = shortlist(rows, "any", 20, Infinity);
    const hidden = shortlist(rows, "any", 20, Infinity, {
      hideUnknownMemory: true,
    });
    expect(kept.some((model) => model.hardwareRequirements.length === 0)).toBe(
      true,
    );
    expect(hidden.every((model) => model.hardwareRequirements.length > 0)).toBe(
      true,
    );
    expect(hidden.length).toBeGreaterThan(0);
    expect(kept.some((model) => model.slug === "unknown-memory")).toBe(true);
    expect(hidden.some((model) => model.slug === "unknown-memory")).toBe(false);
  });
});
