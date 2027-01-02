import {
  bestProviderOffers,
  creatorProgress,
} from "@model-atlas/api/catalog-helpers";
import { openCatalog } from "@model-atlas/api/open-catalog";

const catalog = openCatalog();

async function evidenceReader() {
  const { StaticEvidenceReader } =
    await import("@model-atlas/api/static-evidence");
  return new StaticEvidenceReader();
}

class CatalogQueryError extends Error {
  readonly data = { code: "NOT_FOUND" as const };

  constructor(slug: string) {
    super(`Unknown model slug: ${slug}`);
    this.name = "CatalogQueryError";
  }
}

function modelBySlug(slug: string) {
  const model = catalog.models.find((item) => item.slug === slug);
  if (!model) throw new CatalogQueryError(slug);
  return model;
}

export const api = {
  snapshot: {
    query: () =>
      Promise.resolve({
        ...catalog,
        isDemo: true as const,
        bestOffers: bestProviderOffers(catalog.providers),
        creatorProgress: creatorProgress(catalog.releases),
      }),
  },
  evidence: {
    query: async () => (await evidenceReader()).overview(),
  },
  modelDetail: {
    query: ({ slug }: { slug: string }) => {
      try {
        const model = modelBySlug(slug);
        return Promise.resolve({
          model,
          benchmark: catalog.benchmark,
          offers: catalog.providers.filter(
            (offer) => offer.modelSlug === model.slug,
          ),
        });
      } catch (error) {
        return Promise.reject(
          error instanceof Error ? error : new Error("Model details failed"),
        );
      }
    },
  },
  modelEvidence: {
    query: async ({ slug }: { slug: string }) => {
      const model = modelBySlug(slug);
      const fields =
        catalog.evidence.find((item) => item.modelSlug === model.slug)
          ?.fields ?? [];
      const rows = await (await evidenceReader()).forModel(model);
      const { marketplaceListings } =
        await import("@model-atlas/api/catalog-evidence");
      return {
        modelSlug: model.slug,
        huggingFaceId: model.huggingFaceId,
        fields,
        observations: rows.observations,
        marketplaceListings: marketplaceListings(rows.observations),
        benchmarks: rows.benchmarks,
      };
    },
  },
};
