import { z } from "zod";

export const connectorKeySchema = z.enum([
  "openrouter-models",
  "huggingface-models",
]);
export type ConnectorKey = z.infer<typeof connectorKeySchema>;

export const connectorJobSchema = z.object({
  connectorKey: connectorKeySchema,
  reason: z.string().trim().max(160).optional(),
});
export type ConnectorJob = z.infer<typeof connectorJobSchema>;

export interface ConnectorManifest {
  key: ConnectorKey;
  name: string;
  sourceType:
    "api" | "open_dataset" | "primary_page" | "manual" | "measurement";
  url: string;
  license: string;
  termsUrl?: string;
  permissionBasis:
    "api" | "open_license" | "public_page" | "manual" | "first_party";
  trustTier: string;
  parserVersion: string;
  minIntervalMs: number;
}

export interface ObservationCandidate {
  subjectType:
    "model" | "provider" | "endpoint" | "benchmark" | "creator" | "release";
  subjectKey: string;
  metric: string;
  value: unknown;
  unit?: string | undefined;
  confidence: number;
  metadata?: unknown;
}

export interface ConnectorRunStats {
  superseded?: boolean;
  documentsReused: number;
  entitiesSeen: number;
  observationsAdded: number;
  observationsChanged: number;
  observationsUnchanged: number;
  /** A new parser read the source differently. The source did not change. */
  observationsReparsed: number;
  /** The source still lists the subject but no longer states the value. */
  observationsWithdrawn: number;
}
