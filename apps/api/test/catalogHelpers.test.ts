import { describe, expect, it } from "vitest";
import {
  bestProviderOffers,
  creatorProgress,
  StaticCatalogReader,
} from "../src/domain/catalog";
import { EmptyEvidenceReader } from "../src/domain/evidence";
import { connectorCitation } from "../src/domain/citations";

describe("catalog helpers", () => {
  it("keeps the cheapest offer and the latest creator peak", () => {
    expect(
      bestProviderOffers([
        {
          provider: "A",
          modelSlug: "m",
          inputPricePerMillionUsd: 1,
          outputPricePerMillionUsd: 3,
          contextWindowTokens: 8,
          throughputTokensPerSecond: 1,
          latencyMilliseconds: 1,
          regionCount: 1,
          measuredAt: "2026-12-01T00:00:00.000Z",
        },
        {
          provider: "B",
          modelSlug: "m",
          inputPricePerMillionUsd: 1,
          outputPricePerMillionUsd: 2,
          contextWindowTokens: 8,
          throughputTokensPerSecond: 1,
          latencyMilliseconds: 1,
          regionCount: 1,
          measuredAt: "2026-12-01T00:00:00.000Z",
        },
      ]).map((offer) => offer.provider),
    ).toEqual(["B"]);
    expect(
      creatorProgress([
        {
          releaseSlug: "old",
          creator: "Lab",
          releasedAt: "2026-01-01",
          intelligenceIndex: 10,
          costPerTaskUsd: 1,
        },
        {
          releaseSlug: "new",
          creator: "Lab",
          releasedAt: "2026-02-01",
          intelligenceIndex: 20,
          costPerTaskUsd: 1,
        },
      ])[0]?.releaseSlug,
    ).toBe("new");
  });

  it("serves the sourced snapshot from the static reader", async () => {
    const snapshot = await new StaticCatalogReader().snapshot();
    expect(snapshot.models.length).toBeGreaterThanOrEqual(50);
  });

  it("keeps empty evidence empty and connector citations exact", async () => {
    const empty = new EmptyEvidenceReader();
    expect((await empty.overview()).sources).toEqual([]);
    expect((await empty.observations()).total).toBe(0);
    expect((await empty.forModel()).observations).toEqual([]);
    expect(await empty.review()).toBeNull();
    expect(
      connectorCitation(
        "huggingface-models",
        "https://huggingface.co/api/models?filter=text-generation&sort=downloads&direction=-1&limit=100&full=true&config=true",
      ),
    ).toContain("huggingface.co/api/models");
  });
});
