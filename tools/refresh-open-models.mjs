import { createHash } from "node:crypto";
import console from "node:console";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { setTimeout as pause } from "node:timers/promises";
import {
  parseModelCard,
  isPermissiveLicense,
  cardUrl,
} from "../apps/api/src/domain/modelCard.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const candidates = [
  "Qwen/Qwen3-0.6B",
  "Qwen/Qwen3-1.7B",
  "Qwen/Qwen3-4B",
  "Qwen/Qwen3-8B",
  "Qwen/Qwen3-14B",
  "Qwen/Qwen3-32B",
  "Qwen/Qwen3-30B-A3B",
  "Qwen/Qwen3-4B-Instruct-2507",
  "Qwen/Qwen3-30B-A3B-Instruct-2507",
  "Qwen/Qwen3-235B-A22B-Instruct-2507",
  "Qwen/Qwen2.5-0.5B-Instruct",
  "Qwen/Qwen2.5-1.5B-Instruct",
  "Qwen/Qwen2.5-7B-Instruct",
  "Qwen/Qwen2.5-14B-Instruct",
  "Qwen/Qwen2.5-32B-Instruct",
  "Qwen/Qwen2.5-Coder-1.5B-Instruct",
  "Qwen/Qwen2.5-Coder-7B-Instruct",
  "Qwen/Qwen2.5-Coder-14B-Instruct",
  "Qwen/Qwen2.5-Coder-32B-Instruct",
  "Qwen/Qwen2.5-Math-7B-Instruct",
  "Qwen/QwQ-32B",
  "Qwen/Qwen2.5-VL-7B-Instruct",
  "deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B",
  "deepseek-ai/DeepSeek-R1-Distill-Qwen-7B",
  "deepseek-ai/DeepSeek-R1-Distill-Qwen-14B",
  "deepseek-ai/DeepSeek-R1-Distill-Qwen-32B",
  "deepseek-ai/DeepSeek-R1-Distill-Llama-8B",
  "deepseek-ai/DeepSeek-R1",
  "mistralai/Mistral-7B-Instruct-v0.3",
  "mistralai/Mixtral-8x7B-Instruct-v0.1",
  "mistralai/Mistral-Nemo-Instruct-2407",
  "mistralai/Mistral-Small-3.1-24B-Instruct-2503",
  "mistralai/Mistral-Small-24B-Instruct-2501",
  "mistralai/Mathstral-7B-v0.1",
  "mistralai/Mistral-Small-3.2-24B-Instruct-2506",
  "microsoft/Phi-3-mini-4k-instruct",
  "microsoft/Phi-3-mini-128k-instruct",
  "microsoft/Phi-3.5-mini-instruct",
  "microsoft/phi-4",
  "microsoft/Phi-4-mini-instruct",
  "microsoft/Phi-4-mini-reasoning",
  "microsoft/Phi-3.5-vision-instruct",
  "allenai/OLMo-2-1124-7B-Instruct",
  "allenai/OLMo-2-1124-13B-Instruct",
  "allenai/OLMo-2-0325-32B-Instruct",
  "allenai/OLMoE-1B-7B-0924-Instruct",
  "HuggingFaceTB/SmolLM2-135M-Instruct",
  "HuggingFaceTB/SmolLM2-360M-Instruct",
  "HuggingFaceTB/SmolLM2-1.7B-Instruct",
  "HuggingFaceTB/SmolLM3-3B",
  "HuggingFaceH4/zephyr-7b-beta",
  "HuggingFaceTB/SmolVLM-Instruct",
  "ibm-granite/granite-3.1-8b-instruct",
  "ibm-granite/granite-3.1-2b-instruct",
  "ibm-granite/granite-3.3-8b-instruct",
  "ibm-granite/granite-3.0-8b-instruct",
  "ibm-granite/granite-4.0-micro",
  "TinyLlama/TinyLlama-1.1B-Chat-v1.0",
  "tiiuae/falcon-7b-instruct",
  "tiiuae/falcon-40b-instruct",
  "EleutherAI/pythia-6.9b",
  "EleutherAI/gpt-neox-20b",
  "Snowflake/snowflake-arctic-instruct",
  "01-ai/Yi-1.5-9B-Chat",
  "openchat/openchat-3.5-0106",
  "teknium/OpenHermes-2.5-Mistral-7B",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
];

const headers = {
  accept: "text/plain, application/json",
  "user-agent":
    "AtlasEvidenceBot/0.1 (+https://github.com/Corbin-tech/model-atlas)",
};

async function fetchText(url) {
  const response = await globalThis.fetch(url, {
    headers,
    redirect: "follow",
    signal: globalThis.AbortSignal.timeout(20_000),
  });
  if (!response.ok) return null;
  return response.text();
}

function hash(text) {
  return createHash("sha256").update(text).digest("hex");
}

function slugFor(id) {
  return id.toLowerCase().replaceAll("/", "-").replaceAll(".", "");
}

function observation(
  id,
  metric,
  value,
  sourceUrl,
  contentHash,
  fetchedAt,
  unit,
) {
  return {
    id: hash(`${id}|${metric}|${sourceUrl}|${contentHash}`).slice(0, 32),
    subjectType: "model",
    subjectKey: id,
    metric,
    value,
    unit: unit ?? null,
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

const fetchedAt = new Date().toISOString();
const staleAfter = new Date(
  Date.parse(fetchedAt) + 14 * 86_400_000,
).toISOString();
const models = [];
const observations = [];
const skipped = [];

for (const id of candidates) {
  const readmeUrl = cardUrl(id, "README.md");
  const configUrl = cardUrl(id, "config.json");
  const readme = await fetchText(readmeUrl);
  await pause(120);
  if (!readme) {
    skipped.push({ id, reason: "readme-unavailable" });
    continue;
  }
  const configText = await fetchText(configUrl);
  await pause(120);
  let config = null;
  if (configText) {
    try {
      config = JSON.parse(configText);
    } catch {
      config = null;
    }
  }
  const facts = parseModelCard(readme, config, id);
  if (!isPermissiveLicense(facts.license) || !facts.modality) {
    skipped.push({
      id,
      reason: !isPermissiveLicense(facts.license)
        ? `license:${facts.license}`
        : "modality-unspecified",
    });
    continue;
  }
  const readmeHash = hash(readme);
  const configHash = configText ? hash(configText) : null;
  const creator = id.slice(0, id.indexOf("/"));
  models.push({
    slug: slugFor(id),
    name: id.slice(id.indexOf("/") + 1),
    creator,
    country: "unknown",
    modality: facts.modality,
    openWeights: true,
    huggingFaceId: id,
    license: facts.license,
    alignment: "unknown",
    parameterCountBillion: facts.parameterCountBillion,
    parameterCountSource:
      facts.parameterCountBillion === null ? null : "model-card",
    contextWindowTokens: facts.contextWindowTokens,
    hardwareRequirements: [],
    nicheFits: [],
    intelligenceIndex: null,
    codingIndex: null,
    safetyIndex: null,
    cyberIndex: null,
    decisionIndex: null,
    costPerTaskUsd: null,
    timePerTaskMinutes: null,
    outputTokensPerTask: null,
    sampleCount: null,
    measuredAt: fetchedAt,
    staleAfter,
  });
  observations.push(
    observation(
      id,
      "model-card.license",
      facts.license,
      readmeUrl,
      readmeHash,
      fetchedAt,
    ),
  );
  if (facts.parameterCountBillion !== null) {
    observations.push(
      observation(
        id,
        "model-card.parameters",
        { totalBillion: facts.parameterCountBillion },
        readmeUrl,
        readmeHash,
        fetchedAt,
        "billion parameters",
      ),
    );
  }
  if (facts.contextWindowTokens !== null) {
    const fromCard = parseModelCard(readme, null).contextWindowTokens;
    const sourceUrl = fromCard !== null ? readmeUrl : configUrl;
    const contentHash = fromCard !== null ? readmeHash : configHash;
    if (contentHash) {
      observations.push(
        observation(
          id,
          "model-card.context_window",
          facts.contextWindowTokens,
          sourceUrl,
          contentHash,
          fetchedAt,
          "tokens",
        ),
      );
    }
  }
}

if (models.length < 50) {
  console.error(`only ${models.length} models; skipped`, skipped);
  process.exit(1);
}

writeFileSync(
  join(root, "apps/api/src/domain/openModels.json"),
  JSON.stringify({ generatedAt: fetchedAt, models, skipped }, null, 2) + "\n",
);
writeFileSync(
  join(root, "apps/api/src/domain/openModelEvidence.json"),
  JSON.stringify({ generatedAt: fetchedAt, observations }, null, 2) + "\n",
);
console.log(
  `wrote ${models.length} models and ${observations.length} observations; skipped ${skipped.length}`,
);
if (skipped.length) console.log(skipped);
