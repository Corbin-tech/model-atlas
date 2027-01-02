import { describe, it, expect, vi } from "vitest";
import { publicCitation } from "../src/domain/citations";
import { ingestJobSchema } from "../src/queue/boss";
import { evidenceReviewInputSchema } from "@model-atlas/shared";
describe("citation privacy", () => {
  it.each([
    "https://user@example.invalid/record",
    "https://example.invalid/record?q=test",
    "https://example.invalid/record#fragment",
    "https://example.invalid/record%3Ftest",
    "http://example.invalid/record",
  ])("rejects unsafe URLs on new writes", (url) => {
    expect(
      ingestJobSchema.safeParse({
        sourceUrl: url,
        benchmarkName: "sample",
        benchmarkVersion: "1",
      }).success,
    ).toBe(false);
    expect(
      evidenceReviewInputSchema.safeParse({
        targetType: "observation",
        targetId: "00000000-0000-4000-8000-000000000001",
        reviewer: "fixture",
        decision: "approved",
        evidenceUrl: url,
      }).success,
    ).toBe(false);
    expect(publicCitation(url)).toBeNull();
  });
  it("requires the exact citation and does not grant access to sibling paths", () => {
    const url = "https://example.invalid/public";
    vi.stubEnv("PUBLIC_EVIDENCE_URLS", url);
    try {
      expect(publicCitation(url)).toBe(url);
      expect(publicCitation(url + "/internal")).toBeNull();
      expect(
        publicCitation(
          "https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/raw/main/README.md",
        ),
      ).toBe(
        "https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/raw/main/README.md",
      );
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
