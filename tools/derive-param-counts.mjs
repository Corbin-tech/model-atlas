import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import console from "node:console";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import {
  billionsFromParameters,
  bytesPerDtype,
  canonicalDtype,
  mergeHeaderSummaries,
  parametersFromConfig,
  parametersFromIndexSize,
  relativeDelta,
  sumHeaderParameters,
} from "./param-count-math.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const catalogPath = join(root, "apps/api/src/domain/openModels.json");
const evidencePath = join(root, "apps/api/src/domain/openModelEvidence.json");
const reportPath = join(root, "tools/derived-param-counts.json");

const headers = {
  accept: "application/json, application/octet-stream",
  "user-agent":
    "AtlasEvidenceBot/0.1 (+https://github.com/Corbin-tech/model-atlas)",
};

const PERMISSIVE = new Set([
  "apache-2.0",
  "mit",
  "bsd-2-clause",
  "bsd-3-clause",
]);

function hash(text) {
  return createHash("sha256").update(text).digest("hex");
}

function fileUrl(modelId, file) {
  return `https://huggingface.co/${modelId}/resolve/main/${file}`;
}

function rawUrl(modelId, file) {
  return `https://huggingface.co/${modelId}/raw/main/${file}`;
}

async function fetchResponse(url, extra = {}) {
  const response = await globalThis.fetch(url, {
    headers: { ...headers, ...extra },
    redirect: "follow",
    signal: globalThis.AbortSignal.timeout(30_000),
  });
  return response;
}

async function fetchJson(url) {
  const response = await fetchResponse(url);
  if (!response.ok) return { ok: false, status: response.status, url };
  const text = await response.text();
  try {
    return {
      ok: true,
      status: response.status,
      url,
      text,
      json: JSON.parse(text),
    };
  } catch {
    return { ok: false, status: response.status, url, reason: "invalid-json" };
  }
}

async function fetchRange(url, start, end) {
  const response = await fetchResponse(url, {
    Range: `bytes=${start}-${end}`,
  });
  if (!(response.status === 206 || response.status === 200))
    return { ok: false, status: response.status };
  const buffer = Buffer.from(await response.arrayBuffer());
  return { ok: true, status: response.status, buffer };
}

async function readSafetensorsHeader(url) {
  const prefix = await fetchRange(url, 0, 7);
  if (!prefix.ok || prefix.buffer.length < 8)
    return { ok: false, reason: "header-prefix-unavailable", url };
  const headerLength = Number(prefix.buffer.readBigUInt64LE(0));
  if (
    !Number.isInteger(headerLength) ||
    headerLength <= 0 ||
    headerLength > 100_000_000
  )
    return { ok: false, reason: "invalid-header-length", url };
  const headerBytes = await fetchRange(url, 8, 8 + headerLength - 1);
  if (!headerBytes.ok || headerBytes.buffer.length < headerLength)
    return { ok: false, reason: "header-bytes-unavailable", url };
  try {
    const text = headerBytes.buffer.subarray(0, headerLength).toString("utf8");
    return { ok: true, url, text, header: JSON.parse(text) };
  } catch {
    return { ok: false, reason: "invalid-header-json", url };
  }
}

function uniqueShardFiles(index) {
  const map = index?.weight_map;
  if (!map || typeof map !== "object") return [];
  return [
    ...new Set(Object.values(map).filter((name) => typeof name === "string")),
  ].sort();
}

function licenseOf(model, api) {
  const card = api?.cardData?.license ?? api?.license ?? model.license;
  return typeof card === "string" ? card.toLowerCase() : model.license;
}

function gatedOf(api) {
  return (
    api?.gated === true || api?.gated === "auto" || api?.gated === "manual"
  );
}

async function deriveOne(model) {
  const id = model.huggingFaceId;
  const api = await fetchJson(`https://huggingface.co/api/models/${id}`);
  await pause(80);
  if (!api.ok)
    return { id, status: "unknown", reason: `api-unavailable:${api.status}` };
  if (gatedOf(api.json) || api.json.private === true)
    return { id, status: "unknown", reason: "gated-or-private" };
  const license = licenseOf(model, api.json);
  if (!PERMISSIVE.has(license))
    return { id, status: "unknown", reason: `license:${license}` };

  const configFetch = await fetchJson(rawUrl(id, "config.json"));
  await pause(80);
  const config = configFetch.ok ? configFetch.json : null;
  const quantMethod = config?.quantization_config?.quant_method ?? null;

  const indexFetch = await fetchJson(
    rawUrl(id, "model.safetensors.index.json"),
  );
  await pause(80);
  const index = indexFetch.ok ? indexFetch.json : null;
  const shards = index ? uniqueShardFiles(index) : ["model.safetensors"];

  const headerSummaries = [];
  const headerHashes = [];
  for (const shard of shards) {
    const header = await readSafetensorsHeader(fileUrl(id, shard));
    await pause(40);
    if (!header.ok) {
      if (!index && shard === "model.safetensors")
        return {
          id,
          status: "unknown",
          reason: header.reason ?? "safetensors-unavailable",
        };
      return {
        id,
        status: "unknown",
        reason: `${header.reason}:${shard}`,
      };
    }
    const summary = sumHeaderParameters(header.header, { quantMethod });
    if (!summary.ok)
      return { id, status: "unknown", reason: `${summary.reason}:${shard}` };
    headerSummaries.push(summary);
    headerHashes.push(hash(header.text));
  }

  const headersMerged = mergeHeaderSummaries(headerSummaries);
  if (!headersMerged.ok)
    return { id, status: "unknown", reason: headersMerged.reason };

  const configEstimate = parametersFromConfig(config);
  const torchDtype = canonicalDtype(config?.torch_dtype ?? config?.dtype);
  const headerDtype =
    headersMerged.dtypes.length === 1 ? headersMerged.dtypes[0] : null;
  const confirmedDtype = headerDtype ?? torchDtype;
  const indexSize = index?.metadata?.total_size;
  const indexCount =
    !headersMerged.mixed && confirmedDtype
      ? parametersFromIndexSize(indexSize, confirmedDtype)
      : null;

  let method = "safetensors-header";
  let sourceUrl = fileUrl(id, shards[0]);
  let totalParameters = headersMerged.totalParameters;
  let contentHash = hash(headerHashes.join("|"));

  if (
    indexCount !== null &&
    indexCount === headersMerged.totalParameters &&
    bytesPerDtype(confirmedDtype)
  ) {
    method = "index-total-size";
    sourceUrl = rawUrl(id, "model.safetensors.index.json");
    totalParameters = indexCount;
    contentHash = hash(indexFetch.text);
  }

  const crossCheck = {
    headerParameters: headersMerged.totalParameters,
    indexParameters: indexCount,
    configParameters: configEstimate?.totalParameters ?? null,
    headerMatchesIndex:
      indexCount === null ? null : indexCount === headersMerged.totalParameters,
    configRelativeDelta: configEstimate
      ? relativeDelta(totalParameters, configEstimate.totalParameters)
      : null,
  };

  return {
    id,
    status: "derived",
    license,
    method,
    sourceUrl,
    dtype: confirmedDtype,
    dtypes: headersMerged.dtypes,
    mixed: headersMerged.mixed,
    packed: headersMerged.packed,
    totalParameters,
    totalBillion: billionsFromParameters(totalParameters),
    activeParameters: configEstimate?.activeParameters ?? null,
    contentHash,
    configUrl: configFetch.ok ? rawUrl(id, "config.json") : null,
    crossCheck,
  };
}

function observation(row, fetchedAt) {
  return {
    id: hash(
      `${row.id}|weights-metadata.parameters|${row.sourceUrl}|${row.contentHash}`,
    ).slice(0, 32),
    subjectType: "model",
    subjectKey: row.id,
    metric: "weights-metadata.parameters",
    value: {
      totalBillion: row.totalBillion,
      totalParameters: row.totalParameters,
      method: row.method,
      activeParameters: row.activeParameters,
    },
    unit: "billion parameters",
    confidence: 0.9,
    status: "machine_extracted",
    observedAt: fetchedAt,
    lastConfirmedAt: fetchedAt,
    withdrawnAt: null,
    isCurrent: true,
    isStale: false,
    reviewState: "unreviewed",
    reviewedAt: null,
    reviewEvidenceUrl: null,
    basis: row.method,
    sourceKey: "weights-metadata",
    sourceName: "Weights metadata",
    sourceUrl: row.sourceUrl,
    sourceLicense: "repository-declared-permissive",
    parserVersion: "weights-metadata-v1",
    contentHash: row.contentHash,
    fetchedAt,
  };
}

function applyResults(catalog, evidence, results, fetchedAt) {
  const byId = new Map(results.map((row) => [row.id, row]));
  const models = catalog.models.map((model) => {
    if (model.parameterCountBillion !== null) {
      return {
        ...model,
        parameterCountSource: model.parameterCountSource ?? "model-card",
      };
    }
    const derived = byId.get(model.huggingFaceId);
    if (!derived || derived.status !== "derived") {
      return { ...model, parameterCountSource: null };
    }
    return {
      ...model,
      parameterCountBillion: derived.totalBillion,
      parameterCountSource: "derived-from-weights-metadata",
    };
  });
  const kept = evidence.observations.filter(
    (row) => row.metric !== "weights-metadata.parameters",
  );
  const added = results
    .filter((row) => row.status === "derived")
    .map((row) => observation(row, fetchedAt));
  return {
    catalog: { ...catalog, models },
    evidence: {
      ...evidence,
      observations: [...kept, ...added],
    },
  };
}

const apply = process.argv.includes("--apply");
const catalog = JSON.parse(readFileSync(catalogPath, "utf8"));
const evidence = JSON.parse(readFileSync(evidencePath, "utf8"));
const missing = catalog.models.filter(
  (model) => model.parameterCountBillion === null,
);
const fetchedAt = new Date().toISOString();
const results = [];

for (const model of missing) {
  process.stderr.write(`derive ${model.huggingFaceId}\n`);
  try {
    results.push(await deriveOne(model));
  } catch (error) {
    results.push({
      id: model.huggingFaceId,
      status: "unknown",
      reason: error instanceof Error ? error.message : "fetch-failed",
    });
  }
}

const report = {
  generatedAt: fetchedAt,
  filled: results.filter((row) => row.status === "derived"),
  unknown: results.filter((row) => row.status !== "derived"),
};
writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
console.log(
  `derived ${report.filled.length}; unknown ${report.unknown.length}; wrote ${reportPath}`,
);

if (apply) {
  const next = applyResults(catalog, evidence, results, fetchedAt);
  writeFileSync(catalogPath, JSON.stringify(next.catalog, null, 2) + "\n");
  writeFileSync(evidencePath, JSON.stringify(next.evidence, null, 2) + "\n");
  console.log("applied derived counts to the catalog snapshot");
}
