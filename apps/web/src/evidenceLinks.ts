import type { EvidenceSourceStatus, ModelSummary } from "@model-atlas/shared";

// Only link exact, known public connector endpoints. Never render an arbitrary stored URL.
const sources = new Map([
  [
    "huggingface-models",
    "https://huggingface.co/api/models?filter=text-generation&sort=downloads&direction=-1&limit=100&full=true&config=true",
  ],
  ["openrouter-models", "https://openrouter.ai/api/v1/models"],
]);
export function publicSource(source: EvidenceSourceStatus) {
  const url = sources.get(source.key);
  return url === source.url ? url : undefined;
}

export function subjectLink(
  models: ModelSummary[],
  type: string,
  key: string,
  metric: string,
) {
  if (
    type !== "model" ||
    !metric.startsWith("huggingface.") ||
    key.startsWith("unreviewed/")
  )
    return;
  const matches = models.filter(
    (m) => m.openWeights && m.huggingFaceId === key,
  );
  const first = matches[0];
  if (matches.length !== 1 || !first) return;
  return "?model=" + encodeURIComponent(first.slug);
}
