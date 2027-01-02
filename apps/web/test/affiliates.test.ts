import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createSSRApp, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import {
  estimateHardwareRequirements,
  modelSummarySchema,
  type ModelSummary,
} from "@model-atlas/shared";
import { affiliateReferralIds } from "../src/affiliateConfig";
import {
  AFFILIATE_LINK_LABEL,
  AFFILIATE_REL,
  PLAIN_REL,
  hasAffiliateLinks,
  isConfiguredReferralId,
  whereToRunLinks,
} from "../src/affiliateLinks";
import { orderedModels, parseOrder } from "../src/catalogOrder";
import { useCatalogFilters } from "../src/composables/useCatalogFilters";
import AffiliateDisclosure from "../src/components/AffiliateDisclosure.vue";
import ModelTable from "../src/components/ModelTable.vue";
import WhereToRun from "../src/components/WhereToRun.vue";
const snapshot = JSON.parse(
  readFileSync(
    new URL("../../api/src/domain/openModels.json", import.meta.url),
    "utf8",
  ),
) as { models: unknown[] };

const catalog: ModelSummary[] = snapshot.models.map((model) => {
  const parsed = modelSummarySchema.parse(model);
  return {
    ...parsed,
    hardwareRequirements:
      parsed.parameterCountBillion === null
        ? []
        : estimateHardwareRequirements(parsed.parameterCountBillion),
  };
});

const placeholderIds = { ...affiliateReferralIds };
const liveIds = {
  digitalOcean: "testdoref01",
  vastAi: "123456",
  runpod: "testrunpod",
  massedCompute: "testmassed",
};
const mixedIds = {
  ...placeholderIds,
  vastAi: "654321",
};

function catalogView(
  models: ModelSummary[],
  query: string,
  memory: string,
  sort: string,
) {
  const filters = useCatalogFilters(ref(models));
  filters.query.value = query;
  filters.memory.value = memory;
  filters.precision.value = "int4";
  const filtered = filters.models.value.map((model) => model.slug);
  const ordered = orderedModels(
    filters.models.value,
    parseOrder(sort),
    "int4",
  ).map((model) => model.slug);
  return { filtered, ordered };
}

describe("affiliate configuration", () => {
  it("ships only obvious placeholder referral IDs", () => {
    expect(affiliateReferralIds).toEqual({
      digitalOcean: "REPLACE_WITH_DIGITALOCEAN_REFERRAL_ID",
      vastAi: "REPLACE_WITH_VASTAI_REFERRAL_ID",
      runpod: "REPLACE_WITH_RUNPOD_REFERRAL_ID",
      massedCompute: "REPLACE_WITH_MASSED_COMPUTE_REFERRAL_ID",
    });
    for (const value of Object.values(affiliateReferralIds)) {
      expect(isConfiguredReferralId(value)).toBe(false);
    }
  });

  it("falls back to plain provider pages while IDs are placeholders", () => {
    const links = whereToRunLinks(placeholderIds);
    expect(hasAffiliateLinks(placeholderIds)).toBe(false);
    expect(links.map((link) => link.name)).toEqual([
      "DigitalOcean",
      "Lambda",
      "Massed Compute",
      "Paperspace",
      "RunPod",
      "Vast.ai",
    ]);
    for (const link of links) {
      expect(link.affiliate).toBe(false);
      expect(link.rel).toBe(PLAIN_REL);
      expect(link.href).not.toMatch(/REPLACE_WITH_|PLACEHOLDER|ref_id=|ref=/);
    }
    expect(links.find((link) => link.id === "digitalocean")?.href).toBe(
      "https://www.digitalocean.com/products/gpu-droplets",
    );
    expect(links.find((link) => link.id === "vast-ai")?.href).toBe(
      "https://cloud.vast.ai/",
    );
  });

  it("builds labeled referral URLs only for configured IDs", () => {
    const links = whereToRunLinks(liveIds);
    expect(hasAffiliateLinks(liveIds)).toBe(true);
    const byId = Object.fromEntries(links.map((link) => [link.id, link]));
    expect(byId["digitalocean"]).toMatchObject({
      href: "https://m.do.co/c/testdoref01",
      affiliate: true,
      rel: AFFILIATE_REL,
    });
    expect(byId["vast-ai"]?.href).toBe("https://cloud.vast.ai/?ref_id=123456");
    expect(byId["runpod"]?.href).toBe("https://www.runpod.io/?ref=testrunpod");
    expect(byId["massed-compute"]?.href).toBe(
      "https://vm.massedcompute.com/signup?referral=testmassed",
    );
    expect(byId["lambda"]).toMatchObject({
      href: "https://lambda.com/",
      affiliate: false,
      rel: PLAIN_REL,
    });
    expect(byId["paperspace"]?.affiliate).toBe(false);
  });

  it("rejects unsafe referral IDs and keeps provider order fixed", () => {
    expect(isConfiguredReferralId("")).toBe(false);
    expect(isConfiguredReferralId("bad id")).toBe(false);
    expect(isConfiguredReferralId("https://evil.example")).toBe(false);
    const mixed = whereToRunLinks(mixedIds);
    expect(mixed.map((link) => link.name)).toEqual(
      whereToRunLinks(liveIds).map((link) => link.name),
    );
    expect(mixed.find((link) => link.id === "vast-ai")?.affiliate).toBe(true);
    expect(mixed.find((link) => link.id === "runpod")?.affiliate).toBe(false);
  });
});

describe("catalog independence from affiliate config", () => {
  it("keeps the 68-model order and filter results identical when affiliate config is off, on, or changed", () => {
    expect(catalog.length).toBeGreaterThanOrEqual(50);
    const baseline = catalogView(catalog, "", "any", "name");
    const filtered = catalogView(catalog, "qwen", "20", "-memory");
    for (const ids of [placeholderIds, liveIds, mixedIds]) {
      void whereToRunLinks(ids);
      expect(catalogView(catalog, "", "any", "name")).toEqual(baseline);
      expect(catalogView(catalog, "qwen", "20", "-memory")).toEqual(filtered);
    }
    expect(baseline.ordered).toEqual(
      [...catalog]
        .sort((a, b) => a.name.localeCompare(b.name, "en"))
        .map((model) => model.slug),
    );
    expect(filtered.filtered.length).toBeGreaterThan(0);
    expect(filtered.filtered.length).toBeLessThan(catalog.length);
  });

  it("does not let catalog ranking or table rendering import affiliate config", async () => {
    for (const path of [
      "../src/catalogOrder.ts",
      "../src/composables/useCatalogFilters.ts",
      "../src/components/ModelTable.vue",
    ]) {
      const source = readFileSync(new URL(path, import.meta.url), "utf8");
      expect(source).not.toMatch(/affiliate/i);
    }
    const table = await renderToString(
      createSSRApp(ModelTable, {
        order: parseOrder("name"),
        models: catalog.slice(0, 3),
        loading: false,
        precision: "any",
      }),
    );
    expect(table).not.toContain("Affiliate link");
    expect(table).not.toContain("Where to run");
  });
});

describe("affiliate disclosure UI", () => {
  it("labels configured links and keeps placeholder links unlabeled", async () => {
    const plain = await renderToString(createSSRApp(WhereToRun));
    expect(plain).toContain("Where to run");
    expect(plain).toContain("Referral tracking stays off");
    expect(plain).not.toContain(AFFILIATE_LINK_LABEL);
    expect(plain).toContain('rel="noopener noreferrer"');
    expect(plain).not.toContain("REPLACE_WITH_");

    const tracked = await renderToString(
      createSSRApp(WhereToRun, { referralIds: liveIds }),
    );
    expect(tracked).toContain(AFFILIATE_LINK_LABEL);
    expect(tracked).toContain('rel="sponsored noopener"');
    expect(tracked).toContain("https://m.do.co/c/testdoref01");
    expect(tracked).toContain("may earn a commission");
    expect(tracked).toContain("Affiliate disclosure");
  });

  it("publishes the full disclosure with tracking state", async () => {
    const off = await renderToString(createSSRApp(AffiliateDisclosure));
    expect(off).toContain("Affiliate disclosure");
    expect(off).toContain("Tracking off");
    expect(off).toContain("never change catalog");
    const on = await renderToString(
      createSSRApp(AffiliateDisclosure, { referralIds: liveIds }),
    );
    expect(on).toContain("Tracking on");
    expect(on).toContain("sponsored noopener");
  });
});
