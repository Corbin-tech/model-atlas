import { describe, expect, it } from "vitest";
import {
  cardUrl,
  isPermissiveLicense,
  parseModelCard,
  statedParametersForModel,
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

  it("reads a unique this-model total from a card table or named line", () => {
    expect(
      statedParametersForModel(
        "| **Model** | **#Total Params** | **#Activated Params** |\n| DeepSeek-R1   | 671B | 37B |  128K   |",
        "deepseek-ai/DeepSeek-R1",
      ),
    ).toBe(671);
    expect(
      statedParametersForModel(
        "- `gpt-oss-20b` — local use cases (21B parameters with 3.6B active parameters)\n- `gpt-oss-120b` — (117B parameters with 5.1B active parameters)",
        "openai/gpt-oss-20b",
      ),
    ).toBe(21);
    expect(
      parseModelCard(
        `---
license: mit
pipeline_tag: text-generation
---
# DeepSeek-R1
| **Model** | **#Total Params** | **#Activated Params** |
| DeepSeek-R1   | 671B | 37B |
`,
        null,
        "deepseek-ai/DeepSeek-R1",
      ).parameterCountBillion,
    ).toBe(671);
  });

  it("reads exact, billion-word and total-parameter card statements", () => {
    expect(
      statedParametersForModel(
        "| n<sub>parameters</sub> | 20554567680 |",
        "EleutherAI/gpt-neox-20b",
      ),
    ).toBe(20.55456768);
    expect(
      statedParametersForModel(
        "With 24 billion parameters, this model achieves top-tier capabilities.",
        "mistralai/Mistral-Small-3.1-24B-Instruct-2503",
      ),
    ).toBe(24);
    expect(
      statedParametersForModel(
        "a Mixture-of-Experts LLM with 1B active and 7B total parameters",
        "allenai/OLMoE-1B-7B-0924-Instruct",
      ),
    ).toBe(7);
    expect(
      statedParametersForModel(
        "resulting in 480B total and 17B active parameters",
        "Snowflake/snowflake-arctic-instruct",
      ),
    ).toBe(480);
    expect(
      statedParametersForModel(
        "| current Pythia suffix | old suffix | total params | non-embedding params |\n| 6.9B | 6.7B | 6,857,302,016 | 6,444,163,072 |",
        "EleutherAI/pythia-6.9b",
      ),
    ).toBe(6.857302016);
    expect(
      statedParametersForModel("no totals here", "example/model"),
    ).toBeNull();
  });

  it("does not take a teacher or sibling total from another model row", () => {
    expect(
      statedParametersForModel(
        "| **Model** | **#Total Params** | **#Activated Params** |\n| DeepSeek-R1   | 671B | 37B |",
        "deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B",
      ),
    ).toBeNull();
  });

  it("accepts only the reviewed permissive license identifiers", () => {
    expect(isPermissiveLicense("apache-2.0")).toBe(true);
    expect(isPermissiveLicense("mit")).toBe(true);
    expect(isPermissiveLicense("llama3")).toBe(false);
    expect(isPermissiveLicense("other")).toBe(false);
  });
});
