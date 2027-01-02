import { describe, expect, it } from "vitest";
import { openCatalog } from "../src/domain/openCatalog";
import { openModelObservations } from "../src/domain/openCatalogEvidence";

describe("sourced open-model catalog", () => {
  it("ships at least 50 real open-weight models", () => {
    const catalog = openCatalog();
    expect(catalog.models.length).toBeGreaterThanOrEqual(50);
    expect(catalog.models.every((model) => model.openWeights)).toBe(true);
    expect(new Set(catalog.models.map((model) => model.slug)).size).toBe(
      catalog.models.length,
    );
  });

  it("leaves unsourced scores empty and cites every stated figure", () => {
    const catalog = openCatalog();
    for (const model of catalog.models) {
      expect(model.intelligenceIndex).toBeNull();
      expect(model.costPerTaskUsd).toBeNull();
      if (model.parameterCountBillion === null) {
        expect(model.hardwareRequirements).toEqual([]);
        expect(model.parameterCountSource).toBeNull();
      } else {
        expect(model.parameterCountSource).not.toBeNull();
        expect(model.hardwareRequirements).toHaveLength(3);
        expect(
          model.hardwareRequirements.every((row) =>
            row.note.includes("Estimate"),
          ),
        ).toBe(true);
      }
      const rows = openModelObservations.filter(
        (row) => row.subjectKey === model.huggingFaceId,
      );
      expect(rows.some((row) => row.metric === "model-card.license")).toBe(
        true,
      );
      if (model.parameterCountSource === "model-card") {
        expect(rows.some((row) => row.metric === "model-card.parameters")).toBe(
          true,
        );
      }
      if (model.parameterCountSource === "derived-from-weights-metadata") {
        const derived = rows.find(
          (row) => row.metric === "weights-metadata.parameters",
        );
        expect(derived?.sourceUrl).toBeTruthy();
        expect(derived?.basis).toBeTruthy();
        expect(derived?.value).toMatchObject({
          method: derived?.basis,
        });
      }
      if (model.contextWindowTokens !== null) {
        expect(
          rows.some((row) => row.metric === "model-card.context_window"),
        ).toBe(true);
      }
      expect(rows.every((row) => row.sourceUrl && row.contentHash)).toBe(true);
    }
  });
});
