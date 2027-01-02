import { expect, it } from "vitest";
import { publicAsset } from "../src/publicAsset";

it("prefixes public files with the Vite base path", () => {
  expect(publicAsset("atlas-mark-dark.png")).toBe(
    `${import.meta.env.BASE_URL}atlas-mark-dark.png`,
  );
  expect(publicAsset("/atlas-mark-light.png")).toBe(
    `${import.meta.env.BASE_URL}atlas-mark-light.png`,
  );
});
