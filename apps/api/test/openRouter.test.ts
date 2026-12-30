import { describe, expect, it } from "vitest";
import { stableStringify } from "../src/connectors/observationPlan";
import { normalizeOpenRouterModels } from "../src/connectors/openRouter";

function fixture() {
  return {
    data: [
      {
        id: "openai/example-pro",
        canonical_slug: "openai/example-pro-20261201",
        hugging_face_id: null,
        is_open_weight: true,
        name: "OpenWeight: Example Pro",
        created: 1_796_000_000,
        context_length: 128_000,
        architecture: {
          modality: "text+image->text",
          input_modalities: ["text", "image"],
          output_modalities: ["text"],
          tokenizer: "Example",
        },
        pricing: { prompt: "0.00000125", completion: "0.00001" },
        top_provider: {
          context_length: 128_000,
          max_completion_tokens: 16_000,
          is_moderated: false,
        },
        supported_parameters: ["temperature", "tools"],
      },
    ],
  };
}

describe("OpenRouter normalization", () => {
  it("normalizes identity, context, pricing, modalities, and capabilities", () => {
    const rows = normalizeOpenRouterModels(fixture());
    const metrics = rows.map((row) => row.metric);
    expect(metrics).toEqual([
      "openrouter.identity",
      "openrouter.context_length",
      "openrouter.input_price_per_million",
      "openrouter.output_price_per_million",
      "openrouter.modalities",
      "openrouter.endpoint_capabilities",
    ]);
    expect(rows[2]?.value).toBe(1.25);
    expect(rows[3]?.value).toBe(10);
    expect(rows.every((row) => row.subjectKey === "openai/example-pro")).toBe(
      true,
    );
  });

  it("skips proprietary or unreviewed-openness models", () => {
    const payload = fixture();
    payload.data[0]!.is_open_weight = false;
    expect(normalizeOpenRouterModels(payload)).toEqual([]);
    const unreviewed = fixture();
    (unreviewed.data[0] as { is_open_weight: boolean | null }).is_open_weight =
      null;
    expect(normalizeOpenRouterModels(unreviewed)).toEqual([]);
  });

  it("is not blocked by a malformed record that is out of scope", () => {
    const payload = fixture();
    const proprietary = { id: "", is_open_weight: false, pricing: "broken" };
    const rows = normalizeOpenRouterModels({
      data: [proprietary, ...payload.data],
    });
    expect(rows).toHaveLength(6);
    expect(() =>
      normalizeOpenRouterModels({
        data: [{ ...proprietary, is_open_weight: true }],
      }),
    ).toThrow();
  });

  it("treats the OpenRouter negative-price sentinel as unavailable", () => {
    const payload = fixture();
    payload.data[0]!.pricing.prompt = "-1";
    const rows = normalizeOpenRouterModels(payload);
    expect(
      rows.some((row) => row.metric === "openrouter.input_price_per_million"),
    ).toBe(false);
  });

  it("rejects malformed prices instead of importing bad data", () => {
    const payload = fixture();
    payload.data[0]!.pricing.prompt = "not-a-number";
    expect(() => normalizeOpenRouterModels(payload)).toThrow(
      "invalid OpenRouter token price",
    );
  });
});

describe("stable evidence serialization", () => {
  it("serializes object keys deterministically", () => {
    expect(stableStringify({ b: 2, a: { d: 4, c: 3 } })).toBe(
      stableStringify({ a: { c: 3, d: 4 }, b: 2 }),
    );
  });
});
