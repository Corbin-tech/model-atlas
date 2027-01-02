/** Pure parameter-count math used by the derivation script and tests. */

export const DTYPE_BYTES = Object.freeze({
  F64: 8,
  F32: 4,
  F16: 2,
  BF16: 2,
  I64: 8,
  I32: 4,
  I16: 2,
  I8: 1,
  U8: 1,
  BOOL: 1,
  F8_E4M3: 1,
  F8_E5M2: 1,
  F8_E4M3FN: 1,
});

const DTYPE_ALIASES = Object.freeze({
  FLOAT64: "F64",
  FLOAT32: "F32",
  FLOAT: "F32",
  FLOAT16: "F16",
  HALF: "F16",
  BFLOAT16: "BF16",
  INT64: "I64",
  INT32: "I32",
  INT16: "I16",
  INT8: "I8",
  UINT8: "U8",
  FP8: "F8_E4M3",
  FP8_E4M3: "F8_E4M3",
});

export function canonicalDtype(dtype) {
  if (dtype == null) return null;
  const raw = String(dtype).trim().toUpperCase().replaceAll("-", "_");
  return DTYPE_ALIASES[raw] ?? raw;
}

export function bytesPerDtype(dtype) {
  const key = canonicalDtype(dtype);
  if (!key) return null;
  return DTYPE_BYTES[key] ?? null;
}

export function product(shape) {
  if (!Array.isArray(shape)) return null;
  let total = 1;
  for (const dim of shape) {
    if (!Number.isInteger(dim) || dim < 0) return null;
    total *= dim;
  }
  return total;
}

export function parametersFromIndexSize(totalSize, dtype) {
  const bytes = bytesPerDtype(dtype);
  if (
    !Number.isFinite(totalSize) ||
    totalSize <= 0 ||
    !bytes ||
    totalSize % bytes !== 0
  )
    return null;
  return totalSize / bytes;
}

export function isScaleTensor(name) {
  return (
    name.endsWith("weight_scale_inv") ||
    name.endsWith("weight_scale") ||
    name.endsWith("_scales") ||
    name.endsWith(".scales")
  );
}

export function isNonParameterBuffer(name, dtype) {
  if (canonicalDtype(dtype) === "U8" && name.endsWith("attention.bias"))
    return true;
  if (name.endsWith("masked_bias") || name.endsWith("inv_freq")) return true;
  return false;
}

export function isPackedMxfp4Blocks(name, dtype, shape) {
  return (
    canonicalDtype(dtype) === "U8" &&
    name.endsWith("_blocks") &&
    Array.isArray(shape) &&
    shape.length >= 2 &&
    shape[shape.length - 1] === 16
  );
}

/** MXFP4 packs 32 four-bit values in the last dimension of 16 bytes. */
export function mxfp4LogicalParameters(shape) {
  if (!Array.isArray(shape) || shape.length < 2) return null;
  if (shape[shape.length - 1] !== 16) return null;
  const blocks = product(shape.slice(0, -1));
  if (blocks === null) return null;
  return blocks * 32;
}

export function tensorParameterCount(name, meta, options = {}) {
  if (!meta || typeof meta !== "object")
    return { skip: false, ambiguous: true, reason: "missing-tensor-metadata" };
  const dtype = canonicalDtype(meta.dtype);
  const shape = meta.shape;
  if (!dtype || !Array.isArray(shape))
    return { skip: false, ambiguous: true, reason: "missing-dtype-or-shape" };
  if (isScaleTensor(name) || isNonParameterBuffer(name, dtype))
    return { skip: true, count: 0, dtype };
  if (isPackedMxfp4Blocks(name, dtype, shape)) {
    if (options.quantMethod && options.quantMethod !== "mxfp4")
      return {
        skip: false,
        ambiguous: true,
        reason: "packed-blocks-without-mxfp4",
      };
    const count = mxfp4LogicalParameters(shape);
    if (count === null)
      return { skip: false, ambiguous: true, reason: "mxfp4-shape" };
    return { skip: false, count, dtype: "MXFP4", packed: true };
  }
  if (dtype === "U8" || dtype === "I8")
    return {
      skip: false,
      ambiguous: true,
      reason: `unrecognized-packed-or-buffer:${name}:${dtype}`,
    };
  const count = product(shape);
  if (count === null)
    return { skip: false, ambiguous: true, reason: "invalid-shape" };
  return { skip: false, count, dtype };
}

export function sumHeaderParameters(header, options = {}) {
  if (!header || typeof header !== "object")
    return { ok: false, reason: "missing-header" };
  let total = 0;
  const dtypes = new Set();
  let packed = false;
  for (const [name, meta] of Object.entries(header)) {
    if (name === "__metadata__") continue;
    const row = tensorParameterCount(name, meta, options);
    if (row.ambiguous) return { ok: false, reason: row.reason };
    if (row.skip) continue;
    total += row.count;
    dtypes.add(row.dtype);
    if (row.packed) packed = true;
  }
  if (total <= 0) return { ok: false, reason: "no-parameter-tensors" };
  return {
    ok: true,
    totalParameters: total,
    dtypes: [...dtypes].sort(),
    mixed: dtypes.size > 1 || packed,
    packed,
  };
}

export function mergeHeaderSummaries(summaries) {
  let total = 0;
  const dtypes = new Set();
  let packed = false;
  for (const summary of summaries) {
    if (!summary?.ok) return summary ?? { ok: false, reason: "missing-header" };
    total += summary.totalParameters;
    for (const dtype of summary.dtypes) dtypes.add(dtype);
    if (summary.packed) packed = true;
  }
  return {
    ok: true,
    totalParameters: total,
    dtypes: [...dtypes].sort(),
    mixed: dtypes.size > 1 || packed,
    packed,
  };
}

function intField(config, keys) {
  for (const key of keys) {
    const value = config?.[key];
    if (Number.isInteger(value) && value > 0) return value;
  }
  return null;
}

function denseAttention(config, hidden, heads, kvHeads) {
  const headDim =
    intField(config, ["head_dim"]) ??
    (heads && hidden % heads === 0 ? hidden / heads : null);
  if (!headDim) return null;
  const q = hidden * heads * headDim;
  const k = hidden * kvHeads * headDim;
  const v = hidden * kvHeads * headDim;
  const o = heads * headDim * hidden;
  const bias = config.attention_bias === true;
  const biasCount = bias ? heads * headDim + 2 * kvHeads * headDim + hidden : 0;
  return q + k + v + o + biasCount;
}

function swiglu(hidden, intermediate, bias) {
  const weights = 3 * hidden * intermediate;
  return bias ? weights + 2 * intermediate + hidden : weights;
}

/**
 * Config formulas only for architectures whose layout is unambiguous.
 * Returns null when a required field is missing or the architecture is unsupported.
 */
export function parametersFromConfig(config) {
  if (!config || typeof config !== "object") return null;
  const architectures = Array.isArray(config.architectures)
    ? config.architectures
    : [];
  const arch = architectures[0] ?? "";
  const hidden = intField(config, ["hidden_size"]);
  const layers = intField(config, ["num_hidden_layers"]);
  const heads = intField(config, ["num_attention_heads"]);
  const kvHeads = intField(config, ["num_key_value_heads"]) ?? heads;
  const intermediate = intField(config, ["intermediate_size"]);
  const vocab = intField(config, ["vocab_size"]);
  if (!hidden || !layers || !heads || !kvHeads || !intermediate || !vocab)
    return null;

  const tied = config.tie_word_embeddings === true;
  const embed = vocab * hidden;
  const lmHead = tied ? 0 : vocab * hidden;
  const attn = denseAttention(config, hidden, heads, kvHeads);
  if (attn === null) return null;
  const mlpBias = config.mlp_bias === true;
  const normsPerLayer = 2 * hidden;
  const finalNorm = hidden;

  const denseArch = new Set([
    "LlamaForCausalLM",
    "Qwen2ForCausalLM",
    "MistralForCausalLM",
    "Olmo2ForCausalLM",
  ]);
  if (denseArch.has(arch)) {
    const mlp = swiglu(hidden, intermediate, mlpBias);
    const total =
      embed + lmHead + layers * (attn + mlp + normsPerLayer) + finalNorm;
    return {
      architecture: arch,
      totalParameters: total,
      activeParameters: total,
      experts: 1,
      expertsPerToken: 1,
    };
  }

  if (arch === "MixtralForCausalLM") {
    const experts = intField(config, ["num_local_experts", "num_experts"]);
    const topK = intField(config, ["num_experts_per_tok"]) ?? 2;
    if (!experts) return null;
    const router = hidden * experts;
    const expertMlp = swiglu(hidden, intermediate, mlpBias);
    const total =
      embed +
      lmHead +
      layers * (attn + router + experts * expertMlp + normsPerLayer) +
      finalNorm;
    const active =
      embed +
      lmHead +
      layers * (attn + router + topK * expertMlp + normsPerLayer) +
      finalNorm;
    return {
      architecture: arch,
      totalParameters: total,
      activeParameters: active,
      experts,
      expertsPerToken: topK,
    };
  }

  if (arch === "OlmoeForCausalLM") {
    const experts = intField(config, ["num_experts"]);
    const topK = intField(config, ["num_experts_per_tok"]);
    if (!experts || !topK) return null;
    const router = hidden * experts;
    const expertMlp = swiglu(hidden, intermediate, mlpBias);
    const total =
      embed +
      lmHead +
      layers * (attn + router + experts * expertMlp + normsPerLayer) +
      finalNorm;
    const active =
      embed +
      lmHead +
      layers * (attn + router + topK * expertMlp + normsPerLayer) +
      finalNorm;
    return {
      architecture: arch,
      totalParameters: total,
      activeParameters: active,
      experts,
      expertsPerToken: topK,
    };
  }

  return null;
}

export function billionsFromParameters(totalParameters) {
  return Number((totalParameters / 1e9).toFixed(6));
}

export function relativeDelta(left, right) {
  if (!left || !right) return null;
  return Math.abs(left - right) / Math.max(left, right);
}
