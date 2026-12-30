import { citationUrlSchema } from "@model-atlas/shared";
import { createHash } from "node:crypto";
import { z } from "zod";
import { config } from "../config";
import { fetchJsonDocument, type FetchLike } from "../connectors/http";
import { insertEvidence, type EvidenceRecord } from "../db/evidence";
import type { Database } from "../db/client";
import type { IngestJob } from "./boss";

const MAX_BENCHMARK_BYTES = 5_000_000;

// No defaults: a guessed subject, sample count or time is not evidence.
const payloadSchema = z
  .object({
    subjectSlug: z.string().min(1),
    sampleCount: z.number().int().positive(),
    measuredAt: z.iso.datetime(),
  })
  .loose();

function allowedHosts(): Set<string> {
  return new Set(
    config.ALLOWED_INGESTION_HOSTS.split(",")
      .map((host) => host.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function assertAllowedIngestionUrl(
  sourceUrl: string,
  hosts: ReadonlySet<string> = allowedHosts(),
): void {
  const url = new URL(sourceUrl);
  if (url.protocol !== "https:")
    throw new Error("ingestion sources must use https");
  // Atlas publishes the source URL as provenance.
  if (url.username || url.password)
    throw new Error("ingestion sources must not contain credentials");
  if (!citationUrlSchema.safeParse(sourceUrl).success)
    throw new Error("invalid benchmark retrieval URL");
  if (!hosts.has(url.hostname.toLowerCase())) {
    throw new Error(`ingestion host is not allowlisted: ${url.hostname}`);
  }
}

export async function fetchBenchmarkEvidence(
  job: IngestJob,
  hosts?: ReadonlySet<string>,
  fetchImpl?: FetchLike,
): Promise<EvidenceRecord> {
  assertAllowedIngestionUrl(job.sourceUrl, hosts);
  const document = await fetchJsonDocument(
    job.sourceUrl,
    fetchImpl,
    MAX_BENCHMARK_BYTES,
  );
  const payload = payloadSchema.parse(document.payload);
  return {
    subjectSlug: payload.subjectSlug,
    benchmarkName: job.benchmarkName,
    benchmarkVersion: job.benchmarkVersion,
    sourceUrl: job.sourceUrl,
    sourceHash: createHash("sha256").update(document.rawText).digest("hex"),
    sampleCount: payload.sampleCount,
    measuredAt: new Date(payload.measuredAt),
    payload,
  };
}

export function createIngestionHandler(
  db: Database,
): (job: IngestJob) => Promise<void> {
  return async (job) => {
    await insertEvidence(db, await fetchBenchmarkEvidence(job));
  };
}
