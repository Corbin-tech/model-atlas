import type { Alignment } from "@model-atlas/shared";
import type { HuggingFaceModel } from "./huggingFace";

/** A guess and the text that caused it, so that a reviewer can check it. */
export interface Classified<T> {
  value: T;
  basis: string;
}

const permissiveLicenses = new Set([
  "apache-2.0",
  "mit",
  "bsd-2-clause",
  "bsd-3-clause",
  "cc0-1.0",
  "isc",
]);

function repositoryName(model: HuggingFaceModel): string {
  return model.id.slice(model.id.lastIndexOf("/") + 1).toLowerCase();
}

function fileNames(model: HuggingFaceModel): string[] {
  return model.siblings?.map((sibling) => sibling.rfilename) ?? [];
}

export function isWeightFile(file: string): boolean {
  return (
    /\.(safetensors|bin|gguf|pt|pth)$/i.test(file) &&
    !/(^|\/)(training_args|optimizer|scheduler|rng_state)[^/]*$/i.test(file)
  );
}

export function isAdapter(model: HuggingFaceModel): boolean {
  return (
    fileNames(model).some((file) =>
      /(^|\/)adapter_(config|model)\./.test(file),
    ) || (model.tags ?? []).some((tag) => tag === "peft" || tag === "lora")
  );
}

export function classifyOpenness(
  model: HuggingFaceModel,
  license: string | null,
): string | null {
  if (model.private === true) return "private";
  if (!license || license === "unknown") return null;
  // An unknown gate or a repository without weights cannot support a claim.
  if (model.gated === undefined || model.gated === null) return null;
  if (model.siblings && !fileNames(model).some(isWeightFile)) return null;
  if (model.gated !== false) return "gated-open-weight";
  return permissiveLicenses.has(license)
    ? "open-license"
    : "open-weight-custom-license";
}

/**
 * Reads the repository name and exact author tags only. Other tags are not
 * safe to search: "pt" and "it" are language codes, and "base_model:..." names
 * the parent model.
 */
export function classifyAlignment(
  model: HuggingFaceModel,
): Classified<Alignment> | null {
  const name = repositoryName(model);
  const words = name.split(/[^a-z0-9]+/);
  const tags = new Set((model.tags ?? []).map((tag) => tag.toLowerCase()));
  const affirmed = (word: string) =>
    words.some(
      (item, index) =>
        item === word && !["not", "non", "no"].includes(words[index - 1] ?? ""),
    );
  for (const [word, value] of [
    ["abliterated", "abliterated"],
    ["obliterated", "abliterated"],
    ["uncensored", "uncensored"],
  ] as const) {
    if (affirmed(word)) return { value, basis: `repository-name:${word}` };
    if (tags.has(word)) return { value, basis: `author-tag:${word}` };
  }
  // Gemma is the family that uses "-it" and "-pt" for tuned and pretrained.
  const gemma = name.includes("gemma");
  const tuned = words.find(
    (word) =>
      word.startsWith("instruct") ||
      word === "chat" ||
      (gemma && word === "it"),
  );
  // In these families "base" is a size, not a training stage.
  const sizeFamily = /(^|[^a-z])(\w?t5|\w*bert\w*|bart|electra)([^a-z]|$)/.test(
    name,
  );
  const pretrained = words.find(
    (word) => (word === "base" && !sizeFamily) || (gemma && word === "pt"),
  );
  if (tuned && pretrained) return null;
  if (tuned) return { value: "aligned", basis: `repository-name:${tuned}` };
  if (pretrained)
    return { value: "base", basis: `repository-name:${pretrained}` };
  return null;
}

/** Returns a total only if the name states exactly one unambiguous size. */
export function classifyParameterCount(
  model: HuggingFaceModel,
): Classified<number> | null {
  const name = repositoryName(model);
  // "8x7b" and "17b-16e" state expert sizes. An adapter names its parent.
  if (/\d+x\d/.test(name) || /-\d+e(-|$)/.test(name) || isAdapter(model))
    return null;
  const sizes = new Set(
    [...name.matchAll(/(?<![a-z0-9.])(\d+(?:\.\d+)?)b(?![a-z0-9])/g)].map(
      (match) => match[1],
    ),
  );
  const [size] = sizes;
  if (sizes.size !== 1 || !size || Number(size) <= 0) return null;
  return { value: Number(size), basis: `repository-name:${size}b` };
}
