const permissiveLicenses = new Set([
  "apache-2.0",
  "mit",
  "bsd-2-clause",
  "bsd-3-clause",
]);

export interface CardFacts {
  license: string | null;
  name: string | null;
  pipelineTag: string | null;
  parameterCountBillion: number | null;
  contextWindowTokens: number | null;
  modality: "text" | "multimodal" | null;
}

function yamlBlock(readme: string): string | null {
  const match = /^\s*---\r?\n([\s\S]*?)\r?\n---/.exec(readme);
  return match?.[1] ?? null;
}

function yamlScalar(yaml: string, key: string): string | null {
  const match = new RegExp(`^${key}:\\s*["']?([^\\s"']+)`, "m").exec(yaml);
  return match?.[1] ?? null;
}

export function isPermissiveLicense(license: string | null): boolean {
  return license !== null && permissiveLicenses.has(license);
}

function uniqueNumber(values: number[]): number | null {
  const unique = [...new Set(values.filter((value) => value > 0))];
  return unique.length === 1 ? (unique[0] ?? null) : null;
}

function labeledParameters(readme: string): number | null {
  const values: number[] = [];
  const patterns = [
    /Number of Parameters:\s*([0-9]+(?:\.[0-9]+)?)\s*B\b/gi,
    /(?:^|\n)[-*]\s*Parameters?:\s*([0-9]+(?:\.[0-9]+)?)\s*B\b/gi,
  ];
  for (const pattern of patterns) {
    for (const match of readme.matchAll(pattern)) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) values.push(value);
    }
  }
  // A family card that lists several sizes is not a single-model count.
  if (/\b[0-9]+M,\s*[0-9]+M, and [0-9.]+B parameters\b/i.test(readme))
    return uniqueNumber(values);
  for (const match of readme.matchAll(
    /\b([0-9]+(?:\.[0-9]+)?)\s*B parameters\b/gi,
  )) {
    const sentence = match[0];
    if (/\b[0-9.]+[MB],/.test(sentence)) continue;
    const value = Number(match[1]);
    if (Number.isFinite(value)) values.push(value);
  }
  return uniqueNumber(values);
}

function labeledContext(readme: string): number | null {
  const values: number[] = [];
  for (const match of readme.matchAll(
    /Context Length:\s*\**([0-9][0-9,]*)/gi,
  )) {
    const value = Number((match[1] ?? "").replaceAll(",", ""));
    if (Number.isInteger(value) && value >= 512) values.push(value);
  }
  return uniqueNumber(values);
}

function headingName(readme: string): string | null {
  const body = readme.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
  const match = /^#\s+(.+)$/m.exec(body);
  const name = match?.[1]?.replace(/[*_`]/g, "").trim();
  return name ?? null;
}

function configContext(config: unknown): number | null {
  if (!config || typeof config !== "object") return null;
  const record = config as Record<string, unknown>;
  for (const key of [
    "max_position_embeddings",
    "max_sequence_length",
    "seq_length",
    "n_positions",
    "model_max_length",
  ]) {
    const value = record[key];
    if (typeof value === "number" && Number.isInteger(value) && value >= 512)
      return value;
  }
  return null;
}

function modalityFromCard(
  pipelineTag: string | null,
  readme: string,
  config: unknown,
): CardFacts["modality"] {
  if (
    pipelineTag === "image-text-to-text" ||
    pipelineTag === "visual-question-answering"
  )
    return "multimodal";
  if (
    pipelineTag === "text-generation" ||
    pipelineTag === "text2text-generation"
  )
    return "text";
  if (/\b(image-text-to-text|vision-language|multimodal)\b/i.test(readme))
    return "multimodal";
  if (
    /\b(causal language models?|text generation|large language models?)\b/i.test(
      readme,
    )
  )
    return "text";
  const architectures =
    config && typeof config === "object"
      ? ((config as { architectures?: unknown }).architectures ?? [])
      : [];
  if (
    Array.isArray(architectures) &&
    architectures.some(
      (item) => typeof item === "string" && item.endsWith("ForCausalLM"),
    )
  )
    return "text";
  if (
    Array.isArray(architectures) &&
    architectures.some(
      (item) =>
        typeof item === "string" &&
        /(Vision|VL|ConditionalGeneration)/.test(item),
    )
  )
    return "multimodal";
  return null;
}

/** Reads only explicit card or config statements. Conflicting figures stay empty. */
export function parseModelCard(
  readme: string,
  config: unknown = null,
): CardFacts {
  const yaml = yamlBlock(readme);
  const license = yaml ? yamlScalar(yaml, "license") : null;
  const pipelineTag = yaml ? yamlScalar(yaml, "pipeline_tag") : null;
  // Prefer the card's stated context length. Config is a fallback only.
  const contextWindowTokens = labeledContext(readme) ?? configContext(config);
  return {
    license,
    name: headingName(readme),
    pipelineTag,
    parameterCountBillion: labeledParameters(readme),
    contextWindowTokens,
    modality: modalityFromCard(pipelineTag, readme, config),
  };
}

export function cardUrl(modelId: string, file: string): string {
  return `https://huggingface.co/${modelId}/raw/main/${file}`;
}
