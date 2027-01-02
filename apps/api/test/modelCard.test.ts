import { describe, expect, it } from "vitest";
import {
  cardUrl,
  isPermissiveLicense,
  parseModelCard,
} from "../src/domain/modelCard";

const qwenCard = `---
license: apache-2.0
pipeline_tag: text-generation
---

# Qwen3-4B-Instruct-2507

## Model Overview

- Number of Parameters: 4.0B
- Number of Paramaters (Non-Embedding): 3.6B
- Context Length: **262,144 natively**.
`;

describe("model card parser", () => {
  it("reads only labeled license, parameter and context statements", () => {
    expect(
      parseModelCard(qwenCard, { max_position_embeddings: 262144 }),
    ).toEqual({
      license: "apache-2.0",
      name: "Qwen3-4B-Instruct-2507",
      pipelineTag: "text-generation",
      parameterCountBillion: 4,
      contextWindowTokens: 262144,
      modality: "text",
    });
  });

  it("prefers the card context length over a different config value", () => {
    expect(
      parseModelCard(qwenCard, { max_position_embeddings: 40960 })
        .contextWindowTokens,
    ).toBe(262144);
  });

  it("leaves two different labeled parameter counts empty", () => {
    expect(
      parseModelCard(`---
license: mit
pipeline_tag: text-generation
---
# Conflict
- Number of Parameters: 7B
- Number of Parameters: 8B
`).parameterCountBillion,
    ).toBeNull();
  });

  it("does not take one size from a family card that lists several", () => {
    expect(
      parseModelCard(`---
license: apache-2.0
pipeline_tag: text-generation
---
# SmolLM2
SmolLM2 models come in three size: 135M, 360M, and 1.7B parameters.
`).parameterCountBillion,
    ).toBeNull();
  });

  it("does not treat a repository size token as a parameter count", () => {
    expect(
      parseModelCard(`---
license: mit
pipeline_tag: text-generation
---
# Example-7B
`).parameterCountBillion,
    ).toBeNull();
  });

  it("reads a card whose YAML block starts after a blank line", () => {
    expect(
      parseModelCard(`
---
license: apache-2.0
pipeline_tag: image-text-to-text
---
# Qwen2.5-VL-7B-Instruct
`).modality,
    ).toBe("multimodal");
  });

  it("falls back to config context and architecture when the card is silent", () => {
    expect(
      parseModelCard(
        `---
license: mit
---
# Silent card
`,
        {
          max_position_embeddings: 8192,
          architectures: ["MistralForCausalLM"],
        },
      ),
    ).toMatchObject({
      contextWindowTokens: 8192,
      modality: "text",
      parameterCountBillion: null,
    });
  });

  it("reads multimodal architecture names and ignores cards without a license block", () => {
    expect(
      parseModelCard("no yaml", {
        architectures: ["Qwen2VLForConditionalGeneration"],
      }).modality,
    ).toBe("multimodal");
    expect(parseModelCard("no yaml").license).toBeNull();
    expect(
      parseModelCard(`---
license: apache-2.0
pipeline_tag: visual-question-answering
---
# Vision
`).modality,
    ).toBe("multimodal");
  });

  it("reads a Parameters label, text2text pipeline and a causal-language phrase", () => {
    expect(
      parseModelCard(`---
license: mit
pipeline_tag: text2text-generation
---
# T5
- Parameters: 3B
`).parameterCountBillion,
    ).toBe(3);
    expect(
      parseModelCard(`---
license: apache-2.0
---
# Talker
This is a causal language model.
`).modality,
    ).toBe("text");
    expect(cardUrl("Qwen/Qwen3-4B", "config.json")).toBe(
      "https://huggingface.co/Qwen/Qwen3-4B/raw/main/config.json",
    );
    expect(
      parseModelCard(`---
license: apache-2.0
---
# VL
A vision-language checkpoint.
`).modality,
    ).toBe("multimodal");
    expect(
      parseModelCard("plain", { architectures: ["OtherModel"] }).modality,
    ).toBeNull();
    expect(parseModelCard("plain", "nope").contextWindowTokens).toBeNull();
  });

  it("accepts only the reviewed permissive license identifiers", () => {
    expect(isPermissiveLicense("apache-2.0")).toBe(true);
    expect(isPermissiveLicense("mit")).toBe(true);
    expect(isPermissiveLicense("llama3")).toBe(false);
    expect(isPermissiveLicense("other")).toBe(false);
  });
});
