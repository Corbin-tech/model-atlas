import { describe, expect, it } from "vitest";
import {
  planObservations,
  type StoredObservation,
} from "../src/connectors/observationPlan";
import type { ObservationCandidate } from "../src/connectors/types";

const candidate: ObservationCandidate = {
  subjectType: "model",
  subjectKey: "synthetic/model",
  metric: "license",
  value: "mit",
  confidence: 0.6,
};
const stored: StoredObservation = {
  id: "stored",
  subjectType: "model",
  subjectKey: "synthetic/model",
  metric: "license",
  value: "mit",
  confidence: 0.6,
  parserVersion: "v1",
  withdrawnAt: null,
};

describe("observation plan", () => {
  it("confirms an unchanged claim instead of adding a row", () => {
    const plan = planObservations([stored], [candidate], "v1");
    expect(plan.confirmedIds).toEqual(["stored"]);
    expect(plan.inserts).toEqual([]);
  });

  it("publishes a source change but not a parser change", () => {
    const changed = { ...candidate, value: "other" };
    expect(planObservations([stored], [changed], "v1").changes).toEqual([
      { candidate: changed, previousValue: "mit" },
    ]);
    const reparsed = planObservations([stored], [changed], "v2");
    expect(reparsed.inserts).toEqual([changed]);
    expect(reparsed.changes).toEqual([]);
    expect(reparsed.stats.observationsReparsed).toBe(1);
  });

  it("withdraws a claim only if the source still lists the subject", () => {
    const other = { ...candidate, metric: "identity", value: {} };
    expect(planObservations([stored], [other], "v1").withdrawnIds).toEqual([
      "stored",
    ]);
    const elsewhere = { ...other, subjectKey: "synthetic/other" };
    expect(planObservations([stored], [elsewhere], "v1").withdrawnIds).toEqual(
      [],
    );
  });

  it("adds a new row when a withdrawn claim returns", () => {
    const withdrawn = { ...stored, withdrawnAt: new Date() };
    const plan = planObservations([withdrawn], [candidate], "v1");
    expect(plan.inserts).toEqual([candidate]);
    expect(plan.stats.observationsAdded).toBe(1);
  });

  it("rejects a payload that states one claim twice", () => {
    expect(() =>
      planObservations([], [candidate, { ...candidate, value: "x" }], "v1"),
    ).toThrow("more than once");
  });
});
