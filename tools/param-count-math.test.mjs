import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  billionsFromParameters,
  bytesPerDtype,
  mergeHeaderSummaries,
  mxfp4LogicalParameters,
  parametersFromConfig,
  parametersFromIndexSize,
  sumHeaderParameters,
} from "./param-count-math.mjs";

describe("dtype byte map", () => {
  it("maps safetensors and torch dtype names to byte widths", () => {
    assert.equal(bytesPerDtype("BF16"), 2);
    assert.equal(bytesPerDtype("bfloat16"), 2);
    assert.equal(bytesPerDtype("F16"), 2);
    assert.equal(bytesPerDtype("float16"), 2);
    assert.equal(bytesPerDtype("F32"), 4);
    assert.equal(bytesPerDtype("float32"), 4);
    assert.equal(bytesPerDtype("F8_E4M3"), 1);
    assert.equal(bytesPerDtype("U8"), 1);
    assert.equal(bytesPerDtype("nope"), null);
  });
});

describe("index division", () => {
  it("divides total_size by the confirmed dtype width", () => {
    assert.equal(parametersFromIndexSize(15231233024, "bfloat16"), 7615616512);
    assert.equal(parametersFromIndexSize(28992094208, "float32"), 7248023552);
    assert.equal(parametersFromIndexSize(101, "BF16"), null);
    assert.equal(parametersFromIndexSize(100, "unknown"), null);
  });
});

describe("header summing", () => {
  it("sums products of tensor shapes and skips scales and masks", () => {
    const summary = sumHeaderParameters({
      __metadata__: { format: "pt" },
      "model.embed_tokens.weight": { dtype: "BF16", shape: [4, 2] },
      "model.layers.0.mlp.down_proj.weight": { dtype: "BF16", shape: [2, 3] },
      "model.layers.0.mlp.down_proj.weight_scale_inv": {
        dtype: "F32",
        shape: [1, 1],
      },
      "gpt_neox.layers.0.attention.bias": {
        dtype: "U8",
        shape: [1, 1, 2, 2],
      },
    });
    assert.equal(summary.ok, true);
    assert.equal(summary.totalParameters, 14);
    assert.deepEqual(summary.dtypes, ["BF16"]);
  });

  it("reconstructs MXFP4 block tensors and ignores scale tensors", () => {
    assert.equal(mxfp4LogicalParameters([32, 2880, 90, 16]), 32 * 2880 * 2880);
    const summary = sumHeaderParameters(
      {
        "model.layers.0.mlp.experts.down_proj_blocks": {
          dtype: "U8",
          shape: [2, 4, 1, 16],
        },
        "model.layers.0.mlp.experts.down_proj_scales": {
          dtype: "U8",
          shape: [2, 4, 1],
        },
        "model.embed_tokens.weight": { dtype: "BF16", shape: [3, 4] },
      },
      { quantMethod: "mxfp4" },
    );
    assert.equal(summary.ok, true);
    assert.equal(summary.totalParameters, 2 * 4 * 32 + 12);
    assert.equal(summary.packed, true);
  });

  it("refuses unrecognized packed integer tensors", () => {
    const summary = sumHeaderParameters({
      mystery: { dtype: "U8", shape: [8, 8] },
    });
    assert.equal(summary.ok, false);
  });

  it("merges shard summaries", () => {
    const merged = mergeHeaderSummaries([
      sumHeaderParameters({ a: { dtype: "F16", shape: [2, 2] } }),
      sumHeaderParameters({ b: { dtype: "F16", shape: [3] } }),
    ]);
    assert.equal(merged.totalParameters, 7);
  });
});

describe("MoE config formula", () => {
  it("counts Mixtral total and active experts separately", () => {
    const mixtral = parametersFromConfig({
      architectures: ["MixtralForCausalLM"],
      hidden_size: 4,
      num_hidden_layers: 1,
      num_attention_heads: 2,
      num_key_value_heads: 2,
      intermediate_size: 8,
      vocab_size: 10,
      num_local_experts: 4,
      num_experts_per_tok: 2,
      tie_word_embeddings: false,
    });
    assert.ok(mixtral);
    const embed = 10 * 4;
    const lmHead = 10 * 4;
    const attn = 4 * 4 + 4 * 4 + 4 * 4 + 4 * 4;
    const router = 4 * 4;
    const expert = 3 * 4 * 8;
    const norms = 2 * 4 + 4;
    assert.equal(
      mixtral.totalParameters,
      embed + lmHead + attn + router + 4 * expert + norms,
    );
    assert.equal(
      mixtral.activeParameters,
      embed + lmHead + attn + router + 2 * expert + norms,
    );
  });

  it("returns null for unsupported or incomplete configs", () => {
    assert.equal(
      parametersFromConfig({ architectures: ["DeepseekV3ForCausalLM"] }),
      null,
    );
    assert.equal(
      parametersFromConfig({
        architectures: ["LlamaForCausalLM"],
        hidden_size: 4,
      }),
      null,
    );
  });
});

it("converts a raw count to billions", () => {
  assert.equal(billionsFromParameters(7615616512), 7.615617);
});
