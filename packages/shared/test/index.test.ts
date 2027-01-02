import { describe, expect, it } from "vitest";
import {
  costPerIntelligencePoint,
  isLowSample,
  minimumHardwareRequirement,
  nicheLeaders,
  paretoFrontier,
  shortlist,
  type ModelSummary,
} from "../src/index";

function model(overrides: Partial<ModelSummary>): ModelSummary {
  return {
    slug: "demo",
    name: "Demo",
    creator: "Demo Lab",
    country: "US",
    modality: "text",
    openWeights: true,
    huggingFaceId: "demo/demo-32b",
    license: "apache-2.0",
    alignment: "aligned",
    parameterCountBillion: 32,
    contextWindowTokens: 32768,
    hardwareRequirements: [
      {
        precision: "int4",
        memoryGb: 22,
        setup: "1 × 24 GB GPU",
        note: "estimated",
      },
      {
        precision: "bf16",
        memoryGb: 76,
        setup: "2 × 48 GB GPUs",
        note: "estimated",
      },
    ],
    nicheFits: [
      { niche: "cyber", score: 70 },
      { niche: "coding", score: 80 },
    ],
    intelligenceIndex: 50,
    codingIndex: 50,
    safetyIndex: 50,
    cyberIndex: 50,
    decisionIndex: 50,
    costPerTaskUsd: 1,
    timePerTaskMinutes: 1,
    outputTokensPerTask: 1000,
    sampleCount: 40,
    measuredAt: "2026-12-01T00:00:00.000Z",
    staleAfter: "2026-12-15T00:00:00.000Z",
    ...overrides,
  };
}

describe("benchmark helpers", () => {
  it("detects low-sample measurements", () => {
    expect(isLowSample(model({ sampleCount: 29 }))).toBe(true);
    expect(isLowSample(model({ sampleCount: 30 }))).toBe(false);
  });

  it("computes cost per intelligence point", () => {
    expect(
      costPerIntelligencePoint(
        model({ costPerTaskUsd: 2, intelligenceIndex: 50 }),
      ),
    ).toBe(0.04);
    expect(
      costPerIntelligencePoint(
        model({ costPerTaskUsd: null, intelligenceIndex: 50 }),
      ),
    ).toBe(Number.POSITIVE_INFINITY);
  });

  it("selects minimum-memory hardware and niche leaders", () => {
    const demo = model({});
    expect(minimumHardwareRequirement(demo)).toMatchObject({
      precision: "int4",
      memoryGb: 22,
    });
    const leaders = nicheLeaders([
      demo,
      model({
        slug: "cyber-leader",
        nicheFits: [{ niche: "cyber", score: 82 }],
      }),
    ]);
    expect(leaders.find((leader) => leader.niche === "cyber")?.model.slug).toBe(
      "cyber-leader",
    );
    expect(
      leaders.find((leader) => leader.niche === "coding")?.model.slug,
    ).toBe("demo");
  });

  it("keeps unknown costs only when no budget is set", () => {
    const unknown = model({ slug: "unknown-cost", costPerTaskUsd: null });
    expect(shortlist([unknown], "any", Infinity, Infinity)).toEqual([unknown]);
    expect(shortlist([unknown], "any", Infinity, 1)).toEqual([]);
  });

  it("omits models without a sourced cost or score from the frontier", () => {
    expect(
      paretoFrontier([
        model({
          slug: "unknown",
          costPerTaskUsd: null,
          intelligenceIndex: null,
        }),
        model({ slug: "scored", costPerTaskUsd: 0.2, intelligenceIndex: 30 }),
      ]).map((item) => item.slug),
    ).toEqual(["scored"]);
  });

  it("keeps only cost-intelligence Pareto leaders", () => {
    const frontier = paretoFrontier([
      model({ slug: "weak-cheap", costPerTaskUsd: 0.2, intelligenceIndex: 30 }),
      model({ slug: "dominated", costPerTaskUsd: 0.5, intelligenceIndex: 25 }),
      model({ slug: "stronger", costPerTaskUsd: 0.8, intelligenceIndex: 60 }),
    ]);
    expect(frontier.map((item) => item.slug)).toEqual([
      "weak-cheap",
      "stronger",
    ]);
  });
});

it("keeps equal leaders regardless of input order and rejects more expensive ties", () => {
  const tied = [model({ slug: "a" }), model({ slug: "b" })];
  const rows = [
    model({ intelligenceIndex: 49 }),
    ...tied,
    model({ costPerTaskUsd: 2 }),
  ];
  expect(paretoFrontier(rows)).toEqual(tied);
  expect(paretoFrontier([...rows].reverse())).toEqual([...tied].reverse());
  expect(paretoFrontier([])).toEqual([]);
});
