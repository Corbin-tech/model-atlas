import pg from "pg";
import { describe, expect, it } from "vitest";
import { productionDatabaseUrlProblem } from "../src/databaseUrl";

const base = "postgres://atlas:unit-test-only@db.example.com/atlas";
const safe = `${base}?sslmode=verify-full`;
const onHost = (host: string) => safe.replace("db.example.com", host);

describe("production database URL policy", () => {
  it.each([
    safe,
    safe.replace("postgres:", "postgresql:"),
    `${safe}&sslrootcert=/etc/ssl/private-ca.pem`,
    `${safe}&application_name=atlas`,
  ])("accepts verified TLS: %s", (url) => {
    expect(productionDatabaseUrlProblem(url, undefined)).toBeUndefined();
  });

  it.each([
    ["scheme", safe.replace("postgres:", "https:")],
    ["scheme", safe.replace("postgres:", "mysql:")],
    ["scheme", "socket:/var/run/postgresql?db=atlas&sslmode=verify-full"],
    ["valid connection URL", "db.example.com/atlas"],
    ["valid connection URL", `${safe}&application_name=model atlas`],
    ["malformed escapes", `${safe}&application_name=%zz`],
    ["malformed escapes", `${safe}&application_name=x%`],
    ["host name", "postgres:///atlas?sslmode=verify-full"],
    ["plain host name", onHost("%2Fvar%2Frun%2Fpostgresql")],
    ["plain host name", onHost("%2fvar%2frun%2fpostgresql")],
    ["plain host name", onHost("%64b.example.com")],
    ["sslrootcert", `${safe}&sslrootcert=system`],
    ["sslrootcert", `${safe}&sslrootcert=%73ystem`],
    ["sslrootcert", `${safe}&sslrootcert=certs/ca.pem`],
    ["sslrootcert", `${safe}&sslrootcert=`],
    ["sslrootcert", `${safe}&sslrootcert=/etc/ca.pem&sslrootcert=system`],
    ["sslmode", base],
    ["sslmode", `${base}?ssl=true`],
    ["sslmode", `${base}?sslmode=disable`],
    ["sslmode", `${base}?sslmode=prefer`],
    ["sslmode", `${base}?sslmode=require`],
    ["sslmode", `${base}?sslmode=verify-ca`],
    ["sslmode", `${base}?sslmode=no-verify`],
    ["sslmode", `${safe}&sslmode=no-verify`],
    ["query parameters", `${safe}&host=other.example.com`],
    ["query parameters", `${safe}&password=model_atlas`],
    ["development password", safe.replace("unit-test-only", "model_atlas")],
    ["development password", safe.replace("unit-test-only", "model%5Fatlas")],
    ["percent-encoding", safe.replace("unit-test-only", "%FF")],
  ])("rejects a bad %s: %s", (reason, url) => {
    expect(productionDatabaseUrlProblem(url, undefined)).toContain(reason);
  });

  it("rejects a process-wide certificate bypass", () => {
    expect(productionDatabaseUrlProblem(safe, "0")).toContain(
      "NODE_TLS_REJECT_UNAUTHORIZED",
    );
  });

  it.each([
    ["db.example.com", safe],
    ["db.example.com", safe.replace("sslmode", "ssl%6Dode")],
    ["10.0.0.5", onHost("10.0.0.5")],
    ["::1", onHost("[::1]")],
  ])("accepts only what the driver reads as TLS to %s: %s", (host, url) => {
    expect(productionDatabaseUrlProblem(url, undefined)).toBeUndefined();
    const client = new pg.Client({ connectionString: url });
    expect(client.host).toBe(host);
    // An empty object enables TLS and keeps the default certificate checks.
    expect(client.ssl).toEqual({});
  });

  it("rejects URLs that the driver reads in an unsafe way", () => {
    const socket = onHost("%2Fvar%2Frun%2Fpostgresql");
    expect(new pg.Client({ connectionString: socket }).host).toBe(
      "/var/run/postgresql",
    );
    expect(productionDatabaseUrlProblem(socket, undefined)).toBeDefined();

    const plaintext = `${safe.replace("sslmode", "ssl%6Dode")}&application_name=%zz`;
    expect(new pg.Client({ connectionString: plaintext }).ssl).toBe(false);
    expect(productionDatabaseUrlProblem(plaintext, undefined)).toBeDefined();

    const selector = `${safe}&sslrootcert=system`;
    expect(() => new pg.Client({ connectionString: selector })).toThrow(
      "ENOENT",
    );
    expect(productionDatabaseUrlProblem(selector, undefined)).toBeDefined();
  });
});
