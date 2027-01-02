import { describe, expect, it } from "vitest";
import { StaticEvidenceReader } from "../src/domain/staticEvidence";
import { openCatalog } from "../src/domain/openCatalog";

describe("static catalog evidence", () => {
  it("returns card observations for one model and filters the register", async () => {
    const reader = new StaticEvidenceReader();
    const model = openCatalog().models[0]!;
    const overview = await reader.overview();
    expect(overview.sources[0]?.key).toBe("model-card");
    expect(overview.observations.length).toBeGreaterThan(0);
    const page = await reader.observations({
      subjectKey: model.huggingFaceId,
      currentOnly: true,
      limit: 25,
      offset: 0,
    });
    expect(page.total).toBeGreaterThan(0);
    expect(
      page.items.every((row) => row.subjectKey === model.huggingFaceId),
    ).toBe(true);
    const detail = await reader.forModel(model);
    expect(detail.observations.length).toBe(page.total);
    expect(detail.benchmarks).toEqual([]);
    expect(await reader.review()).toBeNull();
    const licensed = await reader.observations({
      metric: "model-card.license",
      sourceKey: "model-card",
      reviewState: "unreviewed",
      currentOnly: true,
      limit: 5,
      offset: 0,
    });
    expect(licensed.items).toHaveLength(5);
    expect(
      (
        await reader.observations({
          metric: "missing.metric",
          currentOnly: true,
          limit: 5,
          offset: 0,
        })
      ).total,
    ).toBe(0);
  });
});
