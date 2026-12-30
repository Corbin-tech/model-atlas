import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config";

const production = {
  NODE_ENV: "production",
  DATABASE_URL:
    "postgres://atlas:unit-test-only@db.example.com/atlas?sslmode=verify-full",
  WEB_ORIGIN: "https://atlas.example.com",
};

describe("environment policy", () => {
  it("keeps the local demo usable without other settings", () => {
    const config = parseConfig({ NODE_ENV: "development" });
    expect(config.DATABASE_URL).toBeUndefined();
    expect(config.HOST).toBe("127.0.0.1");
    expect(config.WEB_ORIGIN).toContain("http://localhost:5173");
  });

  it("does not apply the production database rules in development", () => {
    const DATABASE_URL = "postgres://atlas@%2Fvar%2Frun%2Fpostgresql/atlas";
    expect(
      parseConfig({ NODE_ENV: "development", DATABASE_URL }).DATABASE_URL,
    ).toBe(DATABASE_URL);
  });

  it("applies production rules when NODE_ENV is unset", () => {
    expect(() => parseConfig({})).toThrow("DATABASE_URL");
    expect(() => parseConfig({})).toThrow("WEB_ORIGIN");
  });

  it("accepts explicit production settings with ingestion disabled", () => {
    const config = parseConfig(production);
    expect(config.WEB_ORIGIN).toBe(production.WEB_ORIGIN);
    expect(config.INGESTION_TOKEN).toBeUndefined();
  });

  it.each([
    ["NODE_ENV", "staging"],
    ["DATABASE_URL", ""],
    ["DATABASE_URL", "https://db.example.com/atlas?sslmode=verify-full"],
    ["DATABASE_URL", "postgres://atlas:unit-test-only@db.example.com/atlas"],
    ["WEB_ORIGIN", ""],
    ["WEB_ORIGIN", "*"],
    ["WEB_ORIGIN", "http://localhost:5173"],
    ["WEB_ORIGIN", "https://atlas.example.com/"],
    ["WEB_ORIGIN", "https://atlas.example.com,http://localhost:5173"],
    ["INGESTION_TOKEN", "short-example-token"],
    ["REVIEW_TOKEN", "short-example-token"],
  ])("rejects an unsafe production %s: %s", (key, value) => {
    expect(() => parseConfig({ ...production, [key]: value })).toThrow(key);
  });

  it("does not print rejected values", () => {
    const token = "short-example-token";
    let message = "";
    try {
      parseConfig({ ...production, INGESTION_TOKEN: token });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain("INGESTION_TOKEN");
    expect(message).not.toContain(token);
  });

  it("keeps the review token separate from the ingestion token", () => {
    const token = "synthetic-shared-token";
    expect(() =>
      parseConfig({
        NODE_ENV: "development",
        INGESTION_TOKEN: token,
        REVIEW_TOKEN: token,
      }),
    ).toThrow("must differ from INGESTION_TOKEN");
  });
});

describe("portfolio configuration", () => {
  const portfolio = {
    ATLAS_MODE: "portfolio",
    WEB_ORIGIN: production.WEB_ORIGIN,
  };
  it("allows explicit read-only production without a database", () => {
    const cfg = parseConfig(portfolio);
    expect(cfg.NODE_ENV).toBe("production");
    expect(cfg.DATABASE_URL).toBeUndefined();
    expect(cfg.ATLAS_MODE).toBe("portfolio");
  });
  it.each(["DATABASE_URL", "INGESTION_TOKEN", "REVIEW_TOKEN"])(
    "rejects %s in portfolio mode",
    (key) => {
      expect(() =>
        parseConfig({ ...portfolio, [key]: "x".repeat(40) }),
      ).toThrow(key);
    },
  );
  it("keeps origin validation and rejects unknown modes", () => {
    expect(() =>
      parseConfig({ ...portfolio, WEB_ORIGIN: "http://localhost" }),
    ).toThrow("WEB_ORIGIN");
    expect(() => parseConfig({ ...production, ATLAS_MODE: "preview" })).toThrow(
      "ATLAS_MODE",
    );
  });
});
