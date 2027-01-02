import { createHash } from "node:crypto";
import console from "node:console";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import { cardUrl, parseModelCard } from "../apps/api/src/domain/modelCard.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = join(root, "apps/api/src/domain/openModels.json");
const evidencePath = join(root, "apps/api/src/domain/openModelEvidence.json");

const headers = {
  accept: "text/plain, application/json",
  "user-agent":
    "AtlasEvidenceBot/0.1 (+https://github.com/Corbin-tech/model-atlas)",
};

function hash(text) {
  return createHash("sha256").update(text).digest("hex");
}

async function fetchText(url) {
  const response = await globalThis.fetch(url, {
    headers,
    redirect: "follow",
    signal: globalThis.AbortSignal.timeout(20_000),
  });
  if (!response.ok) return null;
  return response.text();
}

function observation(id, value, sourceUrl, contentHash, fetchedAt) {
  return {
    id: hash(`${id}|model-card.parameters|${sourceUrl}|${contentHash}`).slice(
      0,
      32,
    ),
    subjectType: "model",
    subjectKey: id,
    metric: "model-card.parameters",
    value: { totalBillion: value },
    unit: "billion parameters",
    confidence: 0.8,
    status: "machine_extracted",
    observedAt: fetchedAt,
    lastConfirmedAt: fetchedAt,
    withdrawnAt: null,
    isCurrent: true,
    isStale: false,
    reviewState: "unreviewed",
    reviewedAt: null,
    reviewEvidenceUrl: null,
    basis: "model-card",
    sourceKey: "model-card",
    sourceName: "Model repository card",
    sourceUrl,
    sourceLicense: "repository-declared-permissive",
    parserVersion: "model-card-v1",
    contentHash,
    fetchedAt,
  };
}

const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
const fetchedAt = new Date().toISOString();
const swaps = [];

for (const model of catalog.models) {
  if (model.parameterCountSource !== "derived-from-weights-metadata") continue;
  const readmeUrl = cardUrl(model.huggingFaceId, "README.md");
  const readme = await fetchText(readmeUrl);
  await pause(80);
  if (!readme) continue;
  const stated = parseModelCard(
    readme,
    null,
    model.huggingFaceId,
  ).parameterCountBillion;
  if (stated === null) continue;
  swaps.push({
    id: model.huggingFaceId,
    sourced: stated,
    derived: model.parameterCountBillion,
  });
  model.parameterCountBillion = stated;
  model.parameterCountSource = "model-card";
  const already = evidence.observations.some(
    (row) =>
      row.subjectKey === model.huggingFaceId &&
      row.metric === "model-card.parameters",
  );
  if (!already) {
    evidence.observations.push(
      observation(
        model.huggingFaceId,
        stated,
        readmeUrl,
        hash(readme),
        fetchedAt,
      ),
    );
  }
}

writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
writeFileSync(evidencePath, JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify(swaps, null, 2));
console.log(`sourced-over-derived swaps: ${swaps.length}`);
