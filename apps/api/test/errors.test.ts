import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { DrizzleQueryError } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { errorText } from "../src/db/errors";
import { StaticCatalogReader } from "../src/domain/catalog";
import { EmptyEvidenceReader } from "../src/domain/evidence";
import { NullJobQueue } from "../src/queue/boss";
import { appRouter } from "../src/trpc/router";

const queryError = new DrizzleQueryError(
  "select secret_column from models",
  ["synthetic payload"],
  new Error('relation "models" does not exist'),
);

function request(path: string, catalog = new StaticCatalogReader()) {
  return fetchRequestHandler({
    endpoint: "/trpc",
    req: new Request(`http://localhost/trpc/${path}`),
    router: appRouter,
    createContext: () => ({
      catalog,
      evidence: new EmptyEvidenceReader(),
      jobs: new NullJobQueue(),
      ingestionAuthorized: false,
      reviewAuthorized: false,
    }),
  });
}

describe("error reporting", () => {
  it("gives the reason without the SQL or its parameters", () => {
    expect(errorText(queryError)).toBe('relation "models" does not exist');
  });

  it("explains a refused connection that has no message of its own", () => {
    const refused = new AggregateError([
      new Error("connect ECONNREFUSED ::1:5432"),
      new Error("connect ECONNREFUSED 127.0.0.1:5432"),
    ]);
    expect(errorText(refused)).toBe(
      "connect ECONNREFUSED ::1:5432; connect ECONNREFUSED 127.0.0.1:5432",
    );
  });

  it("does not send an unexpected error to the client", async () => {
    const catalog = new StaticCatalogReader();
    catalog.snapshot = () => Promise.reject(queryError);
    const response = await request("snapshot", catalog);
    expect(response.status).toBe(500);
    const body = await response.text();
    expect(body).toContain("internal server error");
    expect(body).not.toMatch(/secret_column|synthetic payload|relation|stack/);
  });

  it("still explains an error that the client can correct", async () => {
    const input = encodeURIComponent('{"json":{"slug":"unknown"}}');
    const response = await request(`modelEvidence?input=${input}`);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("Unknown model slug: unknown");
  });
});
