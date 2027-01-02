import { expect, it } from "vitest";
import { ref } from "vue";
import { sample } from "./sample";
import { formatParameterCount } from "@model-atlas/shared";
import { knownFigure, parameterCountSourceLabel } from "../src/evidenceFormat";
import { useCatalogSummary } from "../src/composables/useCatalogSummary";
import { orderedModels, parseOrder } from "../src/catalogOrder";

it("formats missing figures as unknown", () => {
  expect(knownFigure(null)).toBe("unknown");
  expect(knownFigure(4)).toBe("4");
});

it("formats catalog parameter counts for display", () => {
  expect(formatParameterCount(684.489846)).toBe("684B");
  expect(formatParameterCount(46.702793)).toBe("46.7B");
  expect(formatParameterCount(7.615617)).toBe("7.62B");
  expect(formatParameterCount(0.134515)).toBe("135M");
});

it("labels derived parameter counts separately from sourced figures", () => {
  expect(parameterCountSourceLabel("model-card")).toBe("sourced");
  expect(parameterCountSourceLabel("derived-from-weights-metadata")).toBe(
    "derived from weights metadata",
  );
  expect(parameterCountSourceLabel(null)).toBe("unknown");
});

it("summarizes a catalog with unknown cyber scores", () => {
  const summary = useCatalogSummary(
    ref([{ ...sample, cyberIndex: null, hardwareRequirements: [] }]),
    ref("any"),
  );
  expect(summary.bestCyber.value).toBeNull();
  expect(summary.minimumMemory.value).toBe(0);
  expect(summary.lowSampleCount.value).toBe(1);
});

it("sorts unknown scores after known scores", () => {
  const unknown = { ...sample, slug: "unknown", intelligenceIndex: null };
  expect(
    orderedModels([unknown, sample], parseOrder("intelligence"), "any")[0],
  ).toBe(sample);
});

it("sorts by name when no intelligence scores exist", () => {
  const later = {
    ...sample,
    slug: "zeta",
    name: "Zeta",
    intelligenceIndex: null,
  };
  const earlier = {
    ...sample,
    slug: "alpha",
    name: "Alpha",
    intelligenceIndex: null,
  };
  expect(
    orderedModels([later, earlier], parseOrder("intelligence"), "any").map(
      (model) => model.name,
    ),
  ).toEqual(["Alpha", "Zeta"]);
});
