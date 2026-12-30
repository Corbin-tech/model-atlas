import { describe, expect, it } from "vitest";
import {
  assertAllowedIngestionUrl,
  fetchBenchmarkEvidence,
} from "../src/queue/ingestWorker";

describe("ingestion source policy", () => {
  it("accepts an allowlisted https host", () => {
    expect(() => {
      assertAllowedIngestionUrl(
        "https://evidence.example.com/feed.json",
        new Set(["evidence.example.com"]),
      );
    }).not.toThrow();
  });

  it("rejects non-https and non-allowlisted hosts", () => {
    const hosts = new Set(["evidence.example.com"]);
    expect(() => {
      assertAllowedIngestionUrl("http://evidence.example.com/feed.json", hosts);
    }).toThrow("https");
    expect(() => {
      assertAllowedIngestionUrl("https://localhost/feed.json", hosts);
    }).toThrow("allowlisted");
  });

  it("rejects a source URL that contains credentials", () => {
    expect(() => {
      assertAllowedIngestionUrl(
        "https://user:example@evidence.example.com/feed.json",
        new Set(["evidence.example.com"]),
      );
    }).toThrow("credentials");
  });

  it("rejects missing evidence facts instead of inventing them", async () => {
    const complete = {
      subjectSlug: "synthetic-model",
      sampleCount: 7,
      measuredAt: "2026-12-01T00:00:00.000Z",
    };
    const ingest = (payload: object) =>
      fetchBenchmarkEvidence(
        {
          sourceUrl: "https://evidence.example.com/feed.json",
          benchmarkName: "synthetic",
          benchmarkVersion: "1",
        },
        new Set(["evidence.example.com"]),
        () => Promise.resolve(Response.json(payload)),
      );
    await expect(ingest(complete)).resolves.toMatchObject({
      subjectSlug: "synthetic-model",
      sampleCount: 7,
      measuredAt: new Date(complete.measuredAt),
    });
    for (const key of Object.keys(complete))
      await expect(ingest({ ...complete, [key]: undefined })).rejects.toThrow(
        key,
      );
  });
});
