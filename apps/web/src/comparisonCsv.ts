import {
  isLowSample,
  paretoFrontier,
  minimumHardwareRequirement,
  type ModelSummary,
} from "@model-atlas/shared";

function cell(value: string | number | undefined): string {
  if (typeof value === "number") return String(value);
  const text = value ?? "";
  // Keep external names and license strings from becoming spreadsheet formulas.
  const prefix = /^[\s\p{Cf}]*[=+@\-＝＋＠－]/u.test(text) ? "'" : "";
  return '"' + prefix + text.replaceAll('"', '""') + '"';
}

export function comparisonCsv(
  models: ModelSummary[],
  version: string,
  precision: string,
  now = Date.now(),
): string {
  const efficient = new Set(paretoFrontier(models));
  const rows = models.map((model) => {
    const hardware = minimumHardwareRequirement(model, precision);
    return [
      "Sourced catalog",
      version,
      model.name,
      model.huggingFaceId,
      model.license,
      model.intelligenceIndex ?? "",
      model.costPerTaskUsd ?? "",
      efficient.has(model) ? "yes" : "no",
      hardware?.precision,
      hardware?.memoryGb,
      hardware?.setup,
      model.sampleCount ?? "",
      isLowSample(model) ? "yes" : "no",
      model.measuredAt,
      Date.parse(model.staleAfter) < now ? "yes" : "no",
    ]
      .map(cell)
      .join(",");
  });
  return (
    "\uFEFFData status,Benchmark version,Model,Repository,License,Intelligence,USD per task,Efficient,Precision,Estimated memory GB,Example setup,Samples,Low sample,Measured UTC,Stale at export\r\n" +
    rows.join("\r\n") +
    "\r\n"
  );
}

export function downloadComparison(
  models: ModelSummary[],
  version: string,
  precision: string,
): void {
  const url = URL.createObjectURL(
    new Blob([comparisonCsv(models, version, precision)], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "atlas-catalog-comparison.csv";
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
