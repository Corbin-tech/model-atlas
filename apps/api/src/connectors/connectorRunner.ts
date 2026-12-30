import { ZodError } from "zod";
import type { Database } from "../db/client";
import { errorText } from "../db/errors";
import {
  ensureSource,
  recordIngestionJob,
  recordSnapshot,
} from "./evidenceStore";
import { DomainRateLimiter, fetchJsonDocument, type FetchLike } from "./http";
import {
  huggingFaceModelsManifest,
  normalizeHuggingFaceModels,
} from "./huggingFace";
import {
  closedListingIds,
  normalizeOpenRouterModels,
  openRouterModelsManifest,
} from "./openRouter";
import type { ConnectorKey, ConnectorRunStats } from "./types";

// Each limiter lives as long as the process, so it also spaces separate runs.
const connectors = {
  "huggingface-models": {
    manifest: huggingFaceModelsManifest,
    normalize: normalizeHuggingFaceModels,
    limiter: new DomainRateLimiter(huggingFaceModelsManifest.minIntervalMs),
  },
  "openrouter-models": {
    manifest: openRouterModelsManifest,
    normalize: normalizeOpenRouterModels,
    limiter: new DomainRateLimiter(openRouterModelsManifest.minIntervalMs),
  },
} satisfies Record<ConnectorKey, unknown>;

export async function runConnector(
  db: Database,
  connectorKey: ConnectorKey,
  fetchImpl?: FetchLike,
): Promise<ConnectorRunStats> {
  const { manifest, normalize, limiter } = connectors[connectorKey];
  const startedAt = new Date();
  try {
    // Register the source first, so that a failed first run is visible.
    await limiter.throttle(manifest.url);
    const source = await ensureSource(db, manifest);
    const fetchedAt = source.updatedAt;
    const fetched = await fetchJsonDocument(manifest.url, fetchImpl);
    const candidates = normalize(fetched.payload);
    // An empty listing is an upstream fault, not proof that data is fresh.
    const closed =
      connectorKey === "openrouter-models"
        ? closedListingIds(fetched.payload)
        : [];
    if (candidates.length === 0 && closed.length === 0)
      throw new Error("source returned no usable records");
    return await db.transaction(async (tx) => {
      const stats = await recordSnapshot(
        tx,
        source,
        fetched,
        candidates,
        fetchedAt,
        closed,
      );
      await recordIngestionJob(tx, {
        connectorKey,
        status: "succeeded",
        startedAt,
        stats,
      });
      return stats;
    });
  } catch (error) {
    await recordIngestionJob(db, {
      connectorKey,
      status: error instanceof ZodError ? "quarantined" : "failed",
      startedAt,
      error: errorText(error),
    }).catch(() => undefined);
    throw error;
  }
}
