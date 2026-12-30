import type { ConnectorRunStats, ObservationCandidate } from "./types";

export interface StoredObservation {
  id: string;
  subjectType: ObservationCandidate["subjectType"];
  subjectKey: string;
  metric: string;
  value: unknown;
  confidence: number;
  parserVersion: string;
  withdrawnAt: Date | null;
}

export interface ObservationPlan {
  inserts: ObservationCandidate[];
  changes: { candidate: ObservationCandidate; previousValue: unknown }[];
  confirmedIds: string[];
  withdrawnIds: string[];
  stats: Omit<ConnectorRunStats, "documentsReused" | "entitiesSeen">;
}

export function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`);
    return `{${entries.join(",")}}`;
  }
  if (value === undefined) return "null";
  return JSON.stringify(value);
}

function subject(row: Pick<StoredObservation, "subjectType" | "subjectKey">) {
  return JSON.stringify([row.subjectType, row.subjectKey]);
}

function claim(
  row: Pick<StoredObservation, "subjectType" | "subjectKey" | "metric">,
) {
  return JSON.stringify([row.subjectType, row.subjectKey, row.metric]);
}

/** Compares one complete fetch with the latest stored row for each claim. */
export function planObservations(
  latest: StoredObservation[],
  candidates: ObservationCandidate[],
  parserVersion: string,
  closedIds: string[] = [],
): ObservationPlan {
  const stored = new Map(latest.map((row) => [claim(row), row]));
  const seenClaims = new Set<string>();
  const closed = new Set(closedIds);
  const seenSubjects = new Set(
    closedIds.map((subjectKey) =>
      subject({ subjectType: "model", subjectKey }),
    ),
  );
  const plan: ObservationPlan = {
    inserts: [],
    changes: [],
    confirmedIds: [],
    withdrawnIds: [],
    stats: {
      observationsAdded: 0,
      observationsChanged: 0,
      observationsUnchanged: 0,
      observationsReparsed: 0,
      observationsWithdrawn: 0,
    },
  };
  for (const candidate of candidates) {
    if (closed.has(candidate.subjectKey))
      throw new Error("conflicting listing status");
    const key = claim(candidate);
    if (seenClaims.has(key))
      throw new Error(`source states a claim more than once: ${key}`);
    seenClaims.add(key);
    seenSubjects.add(subject(candidate));
    const prior = stored.get(key);
    const sameValue =
      prior !== undefined &&
      stableStringify(prior.value) === stableStringify(candidate.value);
    if (
      prior &&
      sameValue &&
      !prior.withdrawnAt &&
      prior.confidence === candidate.confidence
    ) {
      plan.confirmedIds.push(prior.id);
      plan.stats.observationsUnchanged += 1;
      continue;
    }
    plan.inserts.push(candidate);
    if (!prior || (sameValue && prior.withdrawnAt)) {
      plan.stats.observationsAdded += 1;
    } else if (sameValue || prior.parserVersion !== parserVersion) {
      // Keep parser upgrades out of the public feed of source changes.
      plan.stats.observationsReparsed += 1;
    } else {
      plan.changes.push({ candidate, previousValue: prior.value });
      plan.stats.observationsChanged += 1;
    }
  }
  for (const row of latest) {
    if (
      !row.withdrawnAt &&
      seenSubjects.has(subject(row)) &&
      !seenClaims.has(claim(row))
    ) {
      plan.withdrawnIds.push(row.id);
      plan.stats.observationsWithdrawn += 1;
    }
  }
  return plan;
}
