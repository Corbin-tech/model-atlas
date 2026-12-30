import type {
  CatalogSnapshot,
  ProviderOffer,
  ReleasePoint,
} from "@model-atlas/shared";
import { demoCatalog } from "./demoCatalog";

export interface CatalogReader {
  readonly isDemo?: boolean;
  snapshot(): Promise<CatalogSnapshot>;
}

export function bestProviderOffers(offers: ProviderOffer[]): ProviderOffer[] {
  const bestByModel = new Map<string, ProviderOffer>();
  for (const offer of offers) {
    const existing = bestByModel.get(offer.modelSlug);
    if (
      !existing ||
      offer.outputPricePerMillionUsd < existing.outputPricePerMillionUsd
    ) {
      bestByModel.set(offer.modelSlug, offer);
    }
  }
  return [...bestByModel.values()].sort((left, right) =>
    left.modelSlug.localeCompare(right.modelSlug),
  );
}

export function creatorProgress(releases: ReleasePoint[]): ReleasePoint[] {
  const bestByCreator = new Map<string, ReleasePoint>();
  for (const release of [...releases].sort((left, right) =>
    left.releasedAt.localeCompare(right.releasedAt),
  )) {
    const existing = bestByCreator.get(release.creator);
    if (!existing || release.intelligenceIndex >= existing.intelligenceIndex) {
      bestByCreator.set(release.creator, release);
    }
  }
  return [...bestByCreator.values()];
}

export class StaticCatalogReader implements CatalogReader {
  readonly isDemo = true;
  snapshot(): Promise<CatalogSnapshot> {
    return Promise.resolve(demoCatalog());
  }
}
