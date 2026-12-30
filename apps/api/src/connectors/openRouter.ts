import { z } from "zod";
import type { ConnectorManifest, ObservationCandidate } from "./types";

const decimalSchema = z.union([z.string(), z.number()]).nullable().optional();

const openRouterModelSchema = z
  .object({
    id: z.string().min(1),
    canonical_slug: z.string().nullable().optional(),
    hugging_face_id: z.string().nullable().optional(),
    is_open_weight: z.boolean().nullable().optional(),
    name: z.string().min(1),
    created: z.number().int().nonnegative().nullable().optional(),
    description: z.string().nullable().optional(),
    context_length: z.number().int().positive().nullable().optional(),
    architecture: z
      .object({
        modality: z.string().nullable().optional(),
        input_modalities: z.array(z.string()).nullable().optional(),
        output_modalities: z.array(z.string()).nullable().optional(),
        tokenizer: z.string().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    pricing: z
      .object({
        prompt: decimalSchema,
        completion: decimalSchema,
      })
      .loose()
      .nullable()
      .optional(),
    top_provider: z
      .object({
        context_length: z.number().int().positive().nullable().optional(),
        max_completion_tokens: z
          .number()
          .int()
          .positive()
          .nullable()
          .optional(),
        is_moderated: z.boolean().nullable().optional(),
      })
      .loose()
      .nullable()
      .optional(),
    supported_parameters: z.array(z.string()).nullable().optional(),
    expiration_date: z.string().nullable().optional(),
  })
  .loose();

// Only open-weight records are in scope, so a malformed proprietary record must
// not quarantine the whole payload.
const openRouterEnvelopeSchema = z.object({
  data: z.array(
    z.object({ is_open_weight: z.boolean().nullable().optional() }).loose(),
  ),
});
export type OpenRouterModel = z.infer<typeof openRouterModelSchema>;

export const openRouterModelsManifest: ConnectorManifest = {
  key: "openrouter-models",
  name: "OpenRouter Models API",
  sourceType: "api",
  url: "https://openrouter.ai/api/v1/models",
  license: "redistribution-unreviewed",
  termsUrl: "https://openrouter.ai/terms",
  permissionBasis: "api",
  trustTier: "provider-marketplace",
  parserVersion: "openrouter-models-v2",
  minIntervalMs: 1_000,
};

function pricePerMillion(
  value: string | number | null | undefined,
): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  if (parsed === -1) return null;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`invalid OpenRouter token price: ${String(value)}`);
  }
  return parsed * 1_000_000;
}

function observation(
  model: OpenRouterModel,
  metric: string,
  value: unknown,
  unit?: string,
): ObservationCandidate {
  return {
    subjectType: "model",
    subjectKey: model.id,
    metric,
    value,
    unit,
    confidence: 0.72,
    metadata: {
      sourceModelName: model.name,
      canonicalSlug: model.canonical_slug ?? null,
      basis: "marketplace-listing",
    },
  };
}

// Only an explicit negative declaration withdraws a listing. Partial feeds
// and unknown openness do not establish closure.
export function closedListingIds(payload: unknown): string[] {
  return openRouterEnvelopeSchema
    .parse(payload)
    .data.flatMap((row) =>
      row.is_open_weight === false && typeof row["id"] === "string" && row["id"]
        ? [row["id"]]
        : [],
    );
}
export function normalizeOpenRouterModels(
  payload: unknown,
): ObservationCandidate[] {
  const models = z
    .array(openRouterModelSchema)
    .parse(
      openRouterEnvelopeSchema
        .parse(payload)
        .data.filter((model) => model.is_open_weight === true),
    );
  const results: ObservationCandidate[] = [];
  for (const model of models) {
    results.push(
      observation(model, "openrouter.identity", {
        name: model.name,
        canonicalSlug: model.canonical_slug ?? null,
        huggingFaceId: model.hugging_face_id ?? null,
        isOpenWeight: model.is_open_weight ?? null,
        createdAt:
          typeof model.created === "number"
            ? new Date(model.created * 1000).toISOString()
            : null,
        expirationDate: model.expiration_date ?? null,
      }),
    );
    if (model.context_length) {
      results.push(
        observation(
          model,
          "openrouter.context_length",
          model.context_length,
          "tokens",
        ),
      );
    }
    const inputPrice = pricePerMillion(model.pricing?.prompt);
    if (inputPrice !== null) {
      results.push(
        observation(
          model,
          "openrouter.input_price_per_million",
          inputPrice,
          "usd_per_million_input_tokens",
        ),
      );
    }
    const outputPrice = pricePerMillion(model.pricing?.completion);
    if (outputPrice !== null) {
      results.push(
        observation(
          model,
          "openrouter.output_price_per_million",
          outputPrice,
          "usd_per_million_output_tokens",
        ),
      );
    }
    if (model.architecture) {
      results.push(
        observation(model, "openrouter.modalities", {
          modality: model.architecture.modality ?? null,
          input: model.architecture.input_modalities ?? [],
          output: model.architecture.output_modalities ?? [],
          tokenizer: model.architecture.tokenizer ?? null,
        }),
      );
    }
    if (model.top_provider || model.supported_parameters) {
      results.push(
        observation(model, "openrouter.endpoint_capabilities", {
          topProvider: model.top_provider ?? null,
          supportedParameters: model.supported_parameters ?? [],
        }),
      );
    }
  }
  return results;
}
