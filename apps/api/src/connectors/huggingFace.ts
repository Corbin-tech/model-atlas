import { z } from "zod";
import {
  hardwareRequirementsSchema,
  type HardwareRequirement,
} from "@model-atlas/shared";
import {
  classifyAlignment,
  classifyOpenness,
  classifyParameterCount,
  isAdapter,
  isWeightFile,
} from "./huggingFaceClassification";
import type { ConnectorManifest, ObservationCandidate } from "./types";

const huggingFaceModelSchema = z
  .object({
    id: z.string().min(1),
    modelId: z.string().min(1).optional(),
    author: z.string().nullable().optional(),
    gated: z.union([z.boolean(), z.string()]).nullable().optional(),
    private: z.boolean().nullable().optional(),
    sha: z.string().nullable().optional(),
    createdAt: z.string().nullable().optional(),
    lastModified: z.string().nullable().optional(),
    tags: z.array(z.string()).nullable().optional(),
    pipeline_tag: z.string().nullable().optional(),
    library_name: z.string().nullable().optional(),
    config: z
      .object({
        architectures: z.array(z.string()).nullable().optional(),
        model_type: z.string().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    siblings: z
      .array(z.object({ rfilename: z.string().min(1) }).loose())
      .nullable()
      .optional(),
  })
  .loose();

export const huggingFaceModelsResponseSchema = z.array(huggingFaceModelSchema);
export type HuggingFaceModel = z.infer<typeof huggingFaceModelSchema>;

export const huggingFaceModelsManifest: ConnectorManifest = {
  key: "huggingface-models",
  name: "Hugging Face Hub Models API",
  sourceType: "api",
  url: "https://huggingface.co/api/models?filter=text-generation&sort=downloads&direction=-1&limit=100&full=true&config=true",
  license: "hub-metadata-redistribution-unreviewed",
  termsUrl: "https://huggingface.co/terms-of-service",
  permissionBasis: "api",
  trustTier: "model-hub-author-declared",
  parserVersion: "huggingface-models-v3",
  minIntervalMs: 1_000,
};

function observation(
  model: HuggingFaceModel,
  metric: string,
  value: unknown,
  confidence: number,
  basis: string,
  unit?: string,
): ObservationCandidate {
  return {
    subjectType: "model",
    subjectKey: model.id,
    metric,
    value,
    unit,
    confidence,
    metadata: {
      sourceModelId: model.modelId ?? model.id,
      author: model.author ?? null,
      basis,
    },
  };
}

function licenseTag(tags: string[] | null | undefined): string | null {
  return (
    tags?.find((tag) => tag.startsWith("license:"))?.slice("license:".length) ??
    null
  );
}

function setupForMemory(memoryGb: number): string {
  if (memoryGb <= 8) return "1 × 8 GB GPU";
  if (memoryGb <= 12) return "1 × 12 GB GPU";
  if (memoryGb <= 16) return "1 × 16 GB GPU";
  if (memoryGb <= 24) return "1 × 24 GB GPU";
  if (memoryGb <= 48) return "1 × 48 GB GPU or 2 × 24 GB GPUs";
  if (memoryGb <= 80) return "1 × 80 GB GPU or 2 × 48 GB GPUs";
  return `${Math.ceil(memoryGb / 48)} × 48 GB GPUs`;
}

function hardwareEstimate(parametersBillion: number): HardwareRequirement[] {
  const rows = (
    [
      ["int4", 0.5],
      ["int8", 1],
      ["bf16", 2],
    ] as const
  ).map(([precision, bytesPerParameter]) => {
    const memoryGb = Math.ceil(
      parametersBillion * bytesPerParameter * 1.15 + 2,
    );
    return {
      precision,
      memoryGb,
      setup: setupForMemory(memoryGb),
      note: "Estimated from the parameter count in the repository name; validate before purchase or deployment.",
    };
  });
  return hardwareRequirementsSchema.parse(rows);
}

function artifactSummary(model: HuggingFaceModel): Record<string, unknown> {
  const files = new Set(
    model.siblings?.map((sibling) => sibling.rfilename) ?? [],
  );
  const weightFiles = [...files].filter(isWeightFile);
  return {
    fileCount: files.size,
    weightFileCount: weightFiles.length,
    isAdapter: isAdapter(model),
    hasConfig: files.has("config.json"),
    hasModelCard: files.has("README.md"),
    hasTokenizer:
      files.has("tokenizer.json") ||
      files.has("tokenizer_config.json") ||
      [...files].some((file) => file.includes("tokenizer")),
  };
}

export function normalizeHuggingFaceModels(
  payload: unknown,
): ObservationCandidate[] {
  const models = huggingFaceModelsResponseSchema.parse(payload);
  const results: ObservationCandidate[] = [];
  for (const model of models) {
    const tags = model.tags ?? [];
    results.push(
      observation(
        model,
        "huggingface.identity",
        {
          author: model.author ?? null,
          createdAt: model.createdAt ?? null,
          lastModified: model.lastModified ?? null,
          gated: model.gated ?? null,
          private: model.private ?? null,
        },
        0.86,
        "hub-metadata",
      ),
    );
    if (model.sha || model.lastModified) {
      results.push(
        observation(
          model,
          "huggingface.revision",
          {
            sha: model.sha ?? null,
            lastModified: model.lastModified ?? null,
          },
          0.9,
          "hub-metadata",
        ),
      );
    }
    const license = licenseTag(tags);
    if (license) {
      results.push(
        observation(
          model,
          "huggingface.license",
          license,
          0.62,
          `author-tag:license:${license}`,
        ),
      );
    }
    const openness = classifyOpenness(model, license);
    if (openness) {
      results.push(
        observation(
          model,
          "huggingface.openness",
          openness,
          0.58,
          "license-tag+gate+weight-files",
        ),
      );
    }
    const alignment = classifyAlignment(model);
    if (alignment) {
      results.push(
        observation(
          model,
          "huggingface.alignment",
          alignment.value,
          0.42,
          alignment.basis,
        ),
      );
    }
    const parameters = classifyParameterCount(model);
    if (parameters) {
      results.push(
        observation(
          model,
          "huggingface.parameters",
          { totalBillion: parameters.value, basis: "repository-name" },
          0.38,
          parameters.basis,
          "billion parameters",
        ),
        observation(
          model,
          "huggingface.hardware",
          hardwareEstimate(parameters.value),
          0.32,
          `estimate-from:${parameters.basis}`,
        ),
      );
    }
    results.push(
      observation(
        model,
        "huggingface.capability",
        {
          pipelineTag: model.pipeline_tag ?? null,
          libraryName: model.library_name ?? null,
          modelType: model.config?.model_type ?? null,
          architectures: model.config?.architectures ?? [],
          endpointsCompatible: tags.includes("endpoints_compatible"),
          inferenceTags: tags.filter(
            (tag) => tag.includes("inference") || tag.startsWith("deploy:"),
          ),
        },
        0.78,
        "hub-metadata",
      ),
    );
    if (model.siblings) {
      results.push(
        observation(
          model,
          "huggingface.artifact",
          artifactSummary(model),
          0.84,
          "hub-file-list",
        ),
      );
    }
  }
  return results;
}
