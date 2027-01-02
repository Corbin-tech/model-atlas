import { describe, expect, it } from "vitest";
import {
  costPerIntelligencePoint,
  isLowSample,
  minimumHardwareRequirement,
  nicheLeaders,
  paretoFrontier,
  shortlist,
  estimateHardwareRequirements,
  exactParameterCountLabel,
  formatParameterCount,
  parameterCountSourceLabels,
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
    parameterCountSource: "model-card",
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

  it("keeps unknown costs and memory unless hide-unknown is on", () => {
    const unknown = model({
      slug: "unknown-cost",
      costPerTaskUsd: null,
      hardwareRequirements: [],
    });
    expect(shortlist([unknown], "any", Infinity, Infinity)).toEqual([unknown]);
    expect(shortlist([unknown], "any", 20, 1)).toEqual([unknown]);
    expect(
      shortlist([unknown], "any", 20, 1, { hideUnknownCost: true }),
    ).toEqual([]);
    expect(
      shortlist([unknown], "any", 20, Infinity, { hideUnknownMemory: true }),
    ).toEqual([]);
  });

  it("formats parameter counts for display without changing stored precision", () => {
    expect(formatParameterCount(684.489846)).toBe("684B");
    expect(formatParameterCount(46.702793)).toBe("46.7B");
    expect(formatParameterCount(7.615617)).toBe("7.62B");
    expect(formatParameterCount(0.134515)).toBe("135M");
    expect(formatParameterCount(4)).toBe("4.00B");
    expect(formatParameterCount(0.6)).toBe("600M");
    expect(formatParameterCount(8)).toBe("8.00B");
    expect(formatParameterCount(32.763876)).toBe("32.8B");
    expect(formatParameterCount(0)).toBe("unknown");
    expect(formatParameterCount(Number.NaN)).toBe("unknown");
    expect(formatParameterCount(1e21)).toMatch(/B$/);
    expect(exactParameterCountLabel(684.489846)).toBe("684.489846B exact");
  });

  it("labels derived parameter counts separately from sourced figures", () => {
    expect(parameterCountSourceLabels["model-card"]).toBe("sourced");
    expect(parameterCountSourceLabels["derived-from-weights-metadata"]).toBe(
      "derived from weights metadata",
    );
  });

  it("estimates memory only from a parameter count", () => {
    const rows = estimateHardwareRequirements(4);
    expect(rows.map((row) => [row.precision, row.memoryGb])).toEqual([
      ["int4", 5],
      ["int8", 7],
      ["bf16", 12],
    ]);
    expect(rows.every((row) => row.note.includes("1.15"))).toBe(true);
    expect(estimateHardwareRequirements(32)[2]?.setup).toContain("80 GB");
    expect(estimateHardwareRequirements(200)[2]?.setup).toContain("48 GB");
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
