import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  hardwareForParameterCount,
  openCatalog,
} from "../src/domain/openCatalog";
import { openModelObservations } from "../src/domain/openCatalogEvidence";

const report = JSON.parse(
  readFileSync(
    new URL("../../../tools/derived-param-counts.json", import.meta.url),
    "utf8",
  ),
) as {
  filled: {
    id: string;
    method: string;
    sourceUrl: string;
    totalBillion: number;
  }[];
  unknown: { id: string; reason: string }[];
};

describe("derived parameter counts", () => {
  it("never empties the catalog", () => {
    expect(openCatalog().models.length).toBe(68);
  });

  it("records every derived count with a method and source URL", () => {
    const catalog = openCatalog();
    const derived = catalog.models.filter(
      (model) => model.parameterCountSource === "derived-from-weights-metadata",
    );
    expect(derived.length).toBeGreaterThan(0);
    for (const model of derived) {
      expect(model.parameterCountBillion).toBeGreaterThan(0);
      expect(model.hardwareRequirements.length).toBe(3);
      const observation = openModelObservations.find(
        (row) =>
          row.subjectKey === model.huggingFaceId &&
          row.metric === "weights-metadata.parameters",
      );
      expect(observation?.sourceUrl).toMatch(/^https:\/\/huggingface\.co\//);
      expect(observation?.sourceKey).toBe("weights-metadata");
      expect(observation?.basis).toMatch(
        /^(index-total-size|safetensors-header|config-architecture)$/,
      );
      const value = observation?.value as {
        method?: string;
        totalBillion?: number;
      };
      expect(value.method).toBe(observation?.basis);
      expect(value.totalBillion).toBe(model.parameterCountBillion);
    }
  });

  it("requires a source URL on every derived report row", () => {
    expect(report.filled.length).toBeGreaterThan(0);
    for (const row of report.filled) {
      expect(row.sourceUrl).toMatch(/^https:\/\//);
      expect(row.method).toBeTruthy();
      expect(row.totalBillion).toBeGreaterThan(0);
    }
  });

  it("does not estimate memory without a parameter count", () => {
    expect(hardwareForParameterCount(null)).toEqual([]);
    expect(hardwareForParameterCount(4)).toHaveLength(3);
  });

  it("leaves unknown counts unknown", () => {
    const catalog = openCatalog();
    for (const row of report.unknown) {
      const model = catalog.models.find(
        (item) => item.huggingFaceId === row.id,
      );
      expect(model?.parameterCountBillion).toBeNull();
      expect(model?.parameterCountSource).toBeNull();
      expect(model?.hardwareRequirements).toEqual([]);
      expect(row.reason).toBeTruthy();
    }
    for (const model of catalog.models) {
      if (model.parameterCountBillion === null) {
        expect(model.parameterCountSource).toBeNull();
        expect(model.hardwareRequirements).toEqual([]);
      }
    }
  });
});
