export function knownFigure(value: number | null | undefined): string {
  return typeof value === "number" ? String(value) : "unknown";
}

export function scoreLabel(value: number | null | undefined): string {
  return typeof value === "number" ? String(value) : "no score yet";
}

export function shortValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") {
    return String(value);
  }
  if (typeof value === "string")
    return value.length > 48 ? `${value.slice(0, 45)}…` : value;
  const serialized = JSON.stringify(value);
  return serialized.length > 48 ? `${serialized.slice(0, 45)}…` : serialized;
}

export function shortTime(value: string | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en", {
    year: "numeric",
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function fieldName(field: string): string {
  return field.replace(/^(openrouter|huggingface)\./, "").replaceAll("_", " ");
}

export function shortHash(value: string | null): string {
  return value ? `${value.slice(0, 10)}…` : "hash unavailable";
}

export function confidenceLabel(value: number): string {
  return `${Math.round(value * 100)}%`;
}

export function utcMinute(iso: string) {
  return new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

export function parameterCountSourceLabel(
  source: "model-card" | "derived-from-weights-metadata" | null,
): string {
  if (source === "derived-from-weights-metadata")
    return "derived from weights metadata";
  if (source === "model-card") return "sourced";
  return "unknown";
}
