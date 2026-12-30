import { describe, expect, it } from "vitest";
import { normalizeHuggingFaceModels } from "../src/connectors/huggingFace";

function fixture() {
  return [
    {
      id: "Qwen/Qwen3-0.6B",
      modelId: "Qwen/Qwen3-0.6B",
      author: "Qwen",
      gated: false,
      private: false,
      sha: "abc123",
      createdAt: "2025-04-28T00:00:00.000Z",
      lastModified: "2026-12-01T00:00:00.000Z",
      downloads: 11_967_045,
      likes: 920,
      trendingScore: 12,
      tags: [
        "transformers",
        "safetensors",
        "text-generation",
        "license:apache-2.0",
        "endpoints_compatible",
        "deploy:azure",
      ],
      pipeline_tag: "text-generation",
      library_name: "transformers",
      config: {
        architectures: ["Qwen3ForCausalLM"],
        model_type: "qwen3",
      },
      siblings: [
        { rfilename: "README.md" },
        { rfilename: "config.json" },
        { rfilename: "model.safetensors" },
        { rfilename: "tokenizer.json" },
      ],
    },
  ];
}

describe("Hugging Face normalization", () => {
  it("normalizes provenance, openness, parameter, and hardware evidence", () => {
    const rows = normalizeHuggingFaceModels(fixture());
    expect(rows.map((row) => row.metric)).toEqual([
      "huggingface.identity",
      "huggingface.revision",
      "huggingface.license",
      "huggingface.openness",
      "huggingface.parameters",
      "huggingface.hardware",
      "huggingface.capability",
      "huggingface.artifact",
    ]);
    expect(rows.every((row) => row.subjectKey === "Qwen/Qwen3-0.6B")).toBe(
      true,
    );
    expect(rows[2]?.value).toBe("apache-2.0");
    expect(rows[3]?.value).toBe("open-license");
    expect(rows[4]?.value).toMatchObject({
      totalBillion: 0.6,
      basis: "repository-name",
    });
    expect(rows[5]?.value).toEqual([
      expect.objectContaining({ precision: "int4", memoryGb: 3 }),
      expect.objectContaining({ precision: "int8" }),
      expect.objectContaining({ precision: "bf16" }),
    ]);
    expect(rows[6]?.value).toMatchObject({
      pipelineTag: "text-generation",
      endpointsCompatible: true,
    });
    expect(rows[7]?.value).toMatchObject({
      fileCount: 4,
      weightFileCount: 1,
      hasConfig: true,
      hasTokenizer: true,
    });
  });

  it("omits unavailable license and artifact facts instead of inventing them", () => {
    const payload = fixture();
    payload[0]!.tags = ["transformers", "text-generation"];
    Reflect.deleteProperty(payload[0]!, "siblings");
    const rows = normalizeHuggingFaceModels(payload);
    expect(rows.some((row) => row.metric === "huggingface.license")).toBe(
      false,
    );
    expect(rows.some((row) => row.metric === "huggingface.artifact")).toBe(
      false,
    );
  });

  it("classifies abliterated and uncensored repositories as low-confidence evidence", () => {
    const abliterated = fixture();
    abliterated[0]!.id = "huihui-ai/Qwen2.5-32B-Instruct-abliterated";
    const uncensored = fixture();
    uncensored[0]!.id = "nicoboss/DeepSeek-R1-Distill-Qwen-32B-Uncensored";
    expect(
      normalizeHuggingFaceModels(abliterated).find(
        (row) => row.metric === "huggingface.alignment",
      ),
    ).toMatchObject({ value: "abliterated", confidence: 0.42 });
    expect(
      normalizeHuggingFaceModels(uncensored).find(
        (row) => row.metric === "huggingface.alignment",
      ),
    ).toMatchObject({ value: "uncensored", confidence: 0.42 });
  });

  it("rejects malformed artifact file data", () => {
    const payload = fixture();
    payload[0]!.siblings[0]!.rfilename = "";
    expect(() => normalizeHuggingFaceModels(payload)).toThrow();
  });

  function classify(id: string, tags: string[] = [], files?: string[]) {
    const rows = normalizeHuggingFaceModels([
      {
        id,
        tags,
        gated: false,
        siblings: files?.map((rfilename) => ({ rfilename })),
      },
    ]);
    const find = (metric: string) =>
      rows.find((row) => row.metric === `huggingface.${metric}`);
    return {
      alignment: find("alignment")?.value,
      basis: (find("alignment")?.metadata as { basis?: string } | undefined)
        ?.basis,
      parameters: (
        find("parameters")?.value as { totalBillion: number } | undefined
      )?.totalBillion,
      hardware: find("hardware")?.value,
      openness: find("openness")?.value,
      artifact: find("artifact")?.value,
    };
  }

  it("does not read language codes or parent models as alignment", () => {
    const languages = ["en", "de", "fr", "it", "pt"];
    expect(classify("org/Llama-3.1-8B-Instruct", languages)).toMatchObject({
      alignment: "aligned",
      basis: "repository-name:instruct",
    });
    for (const tags of [
      languages,
      ["base_model:org/Parent-7B-Instruct"],
      ["base_model:finetune:org/Parent-7B-Uncensored"],
      ["not-uncensored"],
    ])
      expect(classify("org/Model-7B", tags).alignment).toBeUndefined();
  });

  it.each([
    ["Qwen/Qwen3-8B-Base", "base"],
    ["google/gemma-3-4b-pt", "base"],
    ["google/gemma-3-4b-it", "aligned"],
    ["org/Model-7B-chat-hf", "aligned"],
    ["org/model-7b-pt", undefined],
    ["google/flan-t5-base", undefined],
    ["org/Model-7B-Base-Instruct", undefined],
    ["org/Model-7B-not-uncensored", undefined],
  ])("classifies the name %s as %s", (id, expected) => {
    expect(classify(id).alignment).toBe(expected);
  });

  it("records an exact author tag as the basis", () => {
    expect(classify("org/Model-7B", ["uncensored"])).toMatchObject({
      alignment: "uncensored",
      basis: "author-tag:uncensored",
    });
  });

  it.each([
    ["Qwen/Qwen3-30B-A3B", 30],
    ["org/bitnet-b1.58-2B-4T", 2],
    ["mistralai/Mixtral-8x7B-v0.1", undefined],
    ["meta-llama/Llama-4-Scout-17B-16E", undefined],
    ["org/Llama-70B-to-8B-distill", undefined],
    ["7b-labs/tiny-chat", undefined],
    ["google/gemma-3n-E4B-it", undefined],
  ])("reads the size of %s as %s", (id, expected) => {
    const result = classify(id);
    expect(result.parameters).toBe(expected);
    expect(result.hardware === undefined).toBe(expected === undefined);
  });

  it("does not size an adapter by the name of its parent", () => {
    const adapter = classify(
      "org/Model-7B-lora",
      [],
      ["adapter_config.json", "adapter_model.safetensors", "training_args.bin"],
    );
    expect(adapter.parameters).toBeUndefined();
    expect(adapter.artifact).toMatchObject({
      isAdapter: true,
      weightFileCount: 1,
    });
  });

  it("claims openness only with a known license, gate and weights", () => {
    const mit = ["license:mit"];
    expect(classify("org/M", mit, ["m.Q4_K_M.gguf"]).openness).toBe(
      "open-license",
    );
    expect(classify("org/M", mit, ["README.md"]).openness).toBeUndefined();
    expect(
      classify("org/M", ["license:unknown"], ["m.gguf"]).openness,
    ).toBeUndefined();
    const unknownGate = normalizeHuggingFaceModels([
      { id: "org/M", tags: mit, siblings: [{ rfilename: "m.gguf" }] },
    ]);
    expect(
      unknownGate.some((row) => row.metric === "huggingface.openness"),
    ).toBe(false);
  });
});
