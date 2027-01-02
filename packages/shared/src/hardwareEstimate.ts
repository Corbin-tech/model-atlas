import type { HardwareRequirement } from "./index";

/** Planning formula used for estimated local memory. */
export const hardwareEstimateFormula = {
  bytesPerParameter: { int4: 0.5, int8: 1, bf16: 2 },
  overheadFactor: 1.15,
  runtimeOverheadGb: 2,
} as const;

export const hardwareEstimateSummary =
  "Estimate = ceil(parameters × bytes/param × 1.15 + 2 GB). INT4 uses 0.5 bytes/param, INT8 uses 1, BF16 uses 2. The 1.15 factor and 2 GB cover runtime overhead. This is not a measured requirement.";

function setupForMemory(memoryGb: number): string {
  if (memoryGb <= 8) return "1 × 8 GB GPU";
  if (memoryGb <= 12) return "1 × 12 GB GPU";
  if (memoryGb <= 16) return "1 × 16 GB GPU";
  if (memoryGb <= 24) return "1 × 24 GB GPU";
  if (memoryGb <= 48) return "1 × 48 GB GPU or 2 × 24 GB GPUs";
  if (memoryGb <= 80) return "1 × 80 GB GPU or 2 × 48 GB GPUs";
  return `${Math.ceil(memoryGb / 48)} × 48 GB GPUs`;
}

/** Returns estimates only from a sourced parameter count. */
export function estimateHardwareRequirements(
  parametersBillion: number,
): HardwareRequirement[] {
  const rows = (
    Object.entries(hardwareEstimateFormula.bytesPerParameter) as [
      HardwareRequirement["precision"],
      number,
    ][]
  ).map(([precision, bytesPerParameter]) => {
    const memoryGb = Math.ceil(
      parametersBillion *
        bytesPerParameter *
        hardwareEstimateFormula.overheadFactor +
        hardwareEstimateFormula.runtimeOverheadGb,
    );
    return {
      precision,
      memoryGb,
      setup: setupForMemory(memoryGb),
      note: hardwareEstimateSummary,
    };
  });
  return rows;
}
