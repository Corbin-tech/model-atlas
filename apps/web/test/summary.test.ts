import { expect, it } from "vitest";
import { ref } from "vue";
import { sample } from "./sample";
import { knownFigure } from "../src/evidenceFormat";
import { useCatalogSummary } from "../src/composables/useCatalogSummary";
import { orderedModels, parseOrder } from "../src/catalogOrder";

it("formats missing figures as unknown", () => {
  expect(knownFigure(null)).toBe("unknown");
  expect(knownFigure(4)).toBe("4");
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
