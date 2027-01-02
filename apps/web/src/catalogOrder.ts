import {
  minimumHardwareRequirement,
  type ModelSummary,
} from "@model-atlas/shared";

export const columns = [
  { key: "name", label: "Model" },
  { key: "alignment", label: "Alignment" },
  { key: "intelligence", label: "Intelligence" },
  { key: "cyber", label: "Cyber" },
  { key: "cost", label: "USD / task" },
  { key: "niche", label: "Best niche" },
  { key: "memory", label: "Est. memory" },
  { key: "coding", label: "Coding" },
  { key: "safety", label: "Safety" },
  { key: "decision", label: "Decision" },
  { key: "time", label: "Min / task" },
  { key: "country", label: "Country" },
  { key: "measured", label: "Measured (UTC)" },
] as const;
export type SortKey = Exclude<(typeof columns)[number]["key"], "niche">;
export interface Order {
  key: SortKey;
  descending: boolean;
}
export const defaultOrder: Order = { key: "name", descending: false };

export function parseOrder(raw: string | null): Order {
  const key = raw?.replace(/^-/, "");
  if (key && key !== "niche" && columns.some((c) => c.key === key))
    return { key: key as SortKey, descending: raw?.startsWith("-") ?? false };
  return defaultOrder;
}

export function orderedModels(
  models: ModelSummary[],
  order: Order,
  precision: string,
) {
  function value(m: ModelSummary) {
    switch (order.key) {
      case "name":
        return m.name;
      case "alignment":
        return m.alignment;
      case "intelligence":
        return m.intelligenceIndex ?? undefined;
      case "cyber":
        return m.cyberIndex ?? undefined;
      case "coding":
        return m.codingIndex ?? undefined;
      case "safety":
        return m.safetyIndex ?? undefined;
      case "decision":
        return m.decisionIndex ?? undefined;
      case "time":
        return m.timePerTaskMinutes ?? undefined;
      case "country":
        return m.country === "unreviewed" ? undefined : m.country;
      case "cost":
        return m.costPerTaskUsd ?? undefined;
      case "memory":
        return minimumHardwareRequirement(m, precision)?.memoryGb;
      case "measured":
        return Date.parse(m.measuredAt);
    }
  }
  const scored = models.some((model) => value(model) !== undefined);
  const fallback =
    !scored &&
    [
      "intelligence",
      "cyber",
      "coding",
      "safety",
      "decision",
      "cost",
      "time",
    ].includes(order.key);
  if (fallback)
    return [...models].sort((a, b) => a.name.localeCompare(b.name, "en"));
  return [...models].sort((a, b) => {
    const x = value(a),
      y = value(b);
    if (x === undefined || y === undefined)
      return Number(x === undefined) - Number(y === undefined);
    const delta =
      typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y), "en");
    return (
      (order.descending ? -delta : delta) || a.slug.localeCompare(b.slug, "en")
    );
  });
}
