import { it, expect } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  intelligenceBenchmark,
  type EvidenceOverview,
} from "@model-atlas/shared";
import { sample } from "./sample";
import { parseOrder, orderedModels } from "../src/catalogOrder";
import { subjectLink, publicSource } from "../src/evidenceLinks";
import MethodologyPanel from "../src/components/MethodologyPanel.vue";
import EvidencePanel from "../src/components/EvidencePanel.vue";
import SiteFooter from "../src/components/SiteFooter.vue";

it("orders extra measures numerically, leaving unknown countries last", () => {
  const other = {
    ...sample,
    slug: "second",
    codingIndex: 9,
    safetyIndex: 8,
    decisionIndex: 7,
    timePerTaskMinutes: 11,
    country: "unreviewed",
  };
  for (const key of ["coding", "safety", "decision", "-time"]) {
    expect(orderedModels([sample, other], parseOrder(key), "any")[0]).toBe(
      other,
    );
  }
  for (const key of ["country", "-country"]) {
    expect(orderedModels([other, sample], parseOrder(key), "any")[0]).toBe(
      sample,
    );
  }
});
it("selects latest even when it scored lower", async () => {
  const release = {
    creator: "Sample",
    releaseSlug: "recent-release",
    releasedAt: "2026-01-02",
    intelligenceIndex: 40,
    costPerTaskUsd: 1,
  };
  const html = await renderToString(
    createSSRApp(MethodologyPanel, {
      benchmark: intelligenceBenchmark,
      releases: [
        release,
        {
          ...release,
          releaseSlug: "older-release",
          releasedAt: "2026-01-01",
          intelligenceIndex: 90,
        },
      ],
      models: [sample],
      failed: false,
      isDemo: false,
      evidence: null,
    }),
  );
  expect(html).toContain("recent-release");
  expect(html).not.toContain("older-release");
});
it("limits subject navigation to an unambiguous, exact open repository match", () => {
  const link = (models: (typeof sample)[], metric = "huggingface.license") =>
    subjectLink(models, "model", sample.huggingFaceId, metric);
  expect(link([sample])).toBe("?model=example");
  expect(link([sample, sample])).toBeUndefined();
  expect(link([{ ...sample, openWeights: false }])).toBeUndefined();
  expect(link([sample], "openrouter.identity")).toBeUndefined();
  expect(link([{ ...sample, huggingFaceId: "other/model" }])).toBeUndefined();
});
it("only links known endpoints and shows recent observations against registry totals", async () => {
  const source = {
    key: "openrouter-models",
    name: "Marketplace",
    url: "https://openrouter.ai/api/v1/models",
    permissionBasis: "api",
    sourceType: "api",
    trustTier: "source",
    license: "unreviewed",
    parserVersion: "test",
    documentCount: 2,
    observationCount: 41,
    lastFetchedAt: null,
    lastAttemptAt: null,
    lastObservationChangeAt: null,
    isStale: true,
    latestContentHash: null,
    lastJobStatus: null,
  };
  expect(publicSource(source)).toBe(source.url);
  expect(
    publicSource({ ...source, url: source.url + "?extra=1" }),
  ).toBeUndefined();
  const overview: EvidenceOverview = {
    sources: [source],
    changes: [],
    generatedAt: sample.measuredAt,
    observations: Array.from({ length: 12 }, (_, i) => ({
      id: String(i),
      subjectKey: "example",
      sourceKey: source.key,
      sourceUrl: source.url,
      lastConfirmedAt: sample.measuredAt,
      withdrawnAt: null,
      isCurrent: true,
      isStale: true,
      reviewState: "unreviewed" as const,
      reviewedAt: null,
      reviewEvidenceUrl: null,
      basis: null,
      subjectType: "model",
      metric: "openrouter.identity",
      value: "sample",
      unit: null,
      confidence: 0.7,
      status: "machine_extracted",
      observedAt: sample.measuredAt,
      sourceName: source.name,
      sourceLicense: source.license,
      parserVersion: "test",
      contentHash: "example",
      fetchedAt: sample.measuredAt,
    })),
  };
  const html = await renderToString(
    createSSRApp(EvidencePanel, { models: [], evidence: overview }),
  );
  expect(html.replace(/<!--.*?-->/g, "").replace(/\s+/g, " ")).toContain(
    "Latest 12 of 41 observations",
  );
  expect(html).toContain("Last successful fetch");
  expect(html).toContain('href="' + source.url + '"');
});
it("keeps private project links out of the footer", async () => {
  const html = await renderToString(createSSRApp(SiteFooter));
  expect(html).not.toContain("Corbin-tech/model-atlas");
  expect(html).toContain('href="https://github.com/Corbin-tech"');
  expect(html).toContain("Contact on LinkedIn");
});

it("keeps the synthetic license walkthrough separate from connector records", async () => {
  const render = (isDemo: boolean) =>
    renderToString(
      createSSRApp(MethodologyPanel, {
        isDemo,
        benchmark: intelligenceBenchmark,
        releases: [],
        models: [],
        failed: false,
        evidence: {
          sources: [],
          changes: [],
          observations: [],
          generatedAt: sample.measuredAt,
        },
      }),
    );
  const demo = await render(true);
  expect(demo).toContain("Synthetic example");
  expect(demo).toContain("Pending review");
  expect(demo).toContain("No connector records returned");
  expect(demo).not.toContain("License B");
  expect(await render(false)).not.toContain("walk-title");
});
