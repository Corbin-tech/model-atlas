import { citationUrlSchema } from "@model-atlas/shared";
import { huggingFaceModelsManifest } from "../connectors/huggingFace";
import { openRouterModelsManifest } from "../connectors/openRouter";
import { openModelObservations } from "./openCatalogEvidence";

const catalogCitations = new Set(
  openModelObservations.flatMap((row) =>
    row.sourceUrl ? [row.sourceUrl] : [],
  ),
);

// Publication requires an exact operator-approved citation. The benchmark
// fetch host allowlist alone grants no permission to expose a path.
export function publicCitation(raw: string | null | undefined): string | null {
  if (!raw || !citationUrlSchema.safeParse(raw).success) return null;
  const allowed = (process.env["PUBLIC_EVIDENCE_URLS"] ?? "")
    .split(",")
    .map((s) => s.trim());
  return allowed.includes(raw) || catalogCitations.has(raw) ? raw : null;
}

export function connectorCitation(key: string, url: string) {
  const known = [huggingFaceModelsManifest, openRouterModelsManifest].find(
    (s) => s.key === key,
  );
  return known?.url === url ? url : publicCitation(url);
}
