import { describe, expect, it } from "vitest";
import {
  marketplaceListings,
  withReviewedEvidence,
  type GateObservation,
} from "../src/domain/catalogEvidence";
import { openCatalog } from "../src/domain/openCatalog";
import { observationFixture } from "./fixtures";

const model = openCatalog().models[0]!;
const now = new Date("2026-12-20T00:00:00.000Z");

function reading(changes: Partial<GateObservation> = {}): GateObservation {
  return {
    id: "reading",
    sourceKey: "huggingface-models",
    subjectKey: model.huggingFaceId,
    metric: "huggingface.license",
    value: "synthetic-license",
    confidence: 0.62,
    reviewState: "unreviewed",
    lastConfirmedAt: "2026-12-19T00:00:00.000Z",
    withdrawnAt: null,
    ...changes,
  };
}

function license(...newestFirst: GateObservation[]) {
  const result = withReviewedEvidence(model, newestFirst, now);
  return { served: result.model.license, ...result.evidence.fields[0]! };
}

describe("catalog evidence gate", () => {
  it("keeps snapshot figures pending review until a reviewer approves them", () => {
    for (const row of openCatalog().evidence) {
      expect(row.fields.find((field) => field.field === "license")?.state).toBe(
        "pending_review",
      );
    }
  });

  it("never applies an unreviewed reading", () => {
    expect(license(reading({ confidence: 1 }))).toMatchObject({
      served: model.license,
      state: "pending_review",
      applied: false,
      observedValue: "synthetic-license",
    });
  });

  it("applies an approved reading of the same repository", () => {
    expect(license(reading({ reviewState: "approved" }))).toMatchObject({
      served: "synthetic-license",
      state: "approved",
      applied: true,
      observationId: "reading",
      isStale: false,
    });
    expect(
      license(reading({ reviewState: "approved", subjectKey: "other/repo" })),
    ).toMatchObject({ served: model.license, state: "no_evidence" });
  });

  it("applies approved alignment and parameter readings", () => {
    const { model: served } = withReviewedEvidence(
      model,
      [
        reading({
          metric: "huggingface.alignment",
          value: "aligned",
          confidence: 0.8,
          reviewState: "approved",
        }),
        reading({
          metric: "huggingface.parameters",
          value: { totalBillion: 7 },
          confidence: 0.8,
          reviewState: "approved",
        }),
      ],
      now,
    );
    expect(served.alignment).toBe("aligned");
    expect(served.parameterCountBillion).toBe(7);
  });

  it("does not let an approval promote a guess from the name", () => {
    const { model: served, evidence } = withReviewedEvidence(
      model,
      [
        reading({
          metric: "huggingface.alignment",
          value: "uncensored",
          confidence: 0.42,
          reviewState: "approved",
        }),
      ],
      now,
    );
    expect(served.alignment).toBe(model.alignment);
    expect(evidence.fields[1]).toMatchObject({
      state: "low_confidence",
      applied: false,
    });
  });

  it("keeps the approved value but flags a newer or withdrawn reading", () => {
    const approved = reading({ id: "old", reviewState: "approved" });
    const newer = reading({ id: "new", value: "changed" });
    expect(license(newer, approved)).toMatchObject({
      served: "synthetic-license",
      state: "changed_since_review",
      observationId: "old",
    });
    expect(
      license({ ...approved, withdrawnAt: "2026-12-19T00:00:00.000Z" }),
    ).toMatchObject({ state: "changed_since_review", applied: true });
    expect(
      license({ ...newer, reviewState: "rejected" }, approved),
    ).toMatchObject({ state: "changed_since_review", observationId: "old" });
  });

  it("ignores rejected readings and values of the wrong shape", () => {
    expect(license(reading({ reviewState: "rejected" }))).toMatchObject({
      served: model.license,
      state: "no_evidence",
    });
    expect(
      license(reading({ reviewState: "approved", value: { wrong: true } })),
    ).toMatchObject({ served: model.license, applied: false });
  });

  it("marks approved evidence as stale when the source is not rechecked", () => {
    expect(
      license(
        reading({
          reviewState: "approved",
          lastConfirmedAt: "2026-12-01T00:00:00.000Z",
        }),
      ),
    ).toMatchObject({ state: "approved", isStale: true });
  });
});

describe("marketplace listings", () => {
  it("keeps review state and names the data that the source lacks", () => {
    const price = observationFixture({
      sourceKey: "openrouter-models",
      subjectKey: "org/model",
      metric: "openrouter.input_price_per_million",
      value: 1.25,
    });
    expect(marketplaceListings([price])).toEqual([
      expect.objectContaining({
        listingId: "org/model",
        scope: "marketplace_listing",
        inputPricePerMillionUsd: expect.objectContaining({
          value: 1.25,
          reviewState: "unreviewed",
        }) as unknown,
        outputPricePerMillionUsd: null,
        unavailable: ["provider", "latency", "throughput", "regions"],
      }),
    ]);
    expect(
      marketplaceListings([{ ...price, reviewState: "rejected" }]),
    ).toEqual([]);
  });
});
