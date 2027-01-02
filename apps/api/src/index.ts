import cors from "@fastify/cors";
import {
  fastifyTRPCPlugin,
  type FastifyTRPCPluginOptions,
} from "@trpc/server/adapters/fastify";
import Fastify from "fastify";
import { herokuOrigin, servePortfolio } from "./heroku";
import { config } from "./config";
import { createDatabase } from "./db/client";
import { PostgresCatalogReader } from "./db/catalog";
import { rootError } from "./db/errors";
import { PostgresEvidenceReader } from "./db/evidenceReader";
import { StaticCatalogReader, type CatalogReader } from "./domain/catalog";
import { type EvidenceReader } from "./domain/evidence";
import { StaticEvidenceReader } from "./domain/staticEvidence";
import { NullJobQueue, PgBossQueue, type JobQueue } from "./queue/boss";
import { createConnectorIngestionHandler } from "./queue/connectorWorker";
import { createIngestionHandler } from "./queue/ingestWorker";
import { appRouter, type AppRouter, type TrpcContext } from "./trpc/router";

async function compose(): Promise<{
  catalog: CatalogReader;
  evidence: EvidenceReader;
  jobs: JobQueue;
  ready: () => Promise<void>;
  closeDatabase: () => Promise<void>;
}> {
  if (!config.DATABASE_URL) {
    const catalog = new StaticCatalogReader();
    return {
      catalog,
      evidence: new StaticEvidenceReader(),
      jobs: new NullJobQueue(),
      ready: async () => {
        const snapshot = await catalog.snapshot();
        if (!snapshot.models.length) throw new Error("Missing catalog");
      },
      closeDatabase: () => Promise.resolve(),
    };
  }
  const { db, pool } = createDatabase(config.DATABASE_URL);
  const jobs = await PgBossQueue.start(
    config.DATABASE_URL,
    createIngestionHandler(db),
    createConnectorIngestionHandler(db),
  );
  return {
    catalog: new PostgresCatalogReader(db),
    evidence: new PostgresEvidenceReader(db),
    jobs,
    ready: async () => {
      await pool.query(
        "select s.issued_run,s.applied_run,o.last_confirmed_at,r.decision,f.fetched_at,m.slug from evidence_sources s, observations o, evidence_reviews r, source_fetches f, models m limit 0",
      );
      const result = await pool.query(
        "select 1 from models where open_weights limit 1",
      );
      if (!result.rowCount) throw new Error("Catalog empty");
    },
    closeDatabase: async () => pool.end(),
  };
}

async function main(): Promise<void> {
  const hosted = process.argv.includes("--heroku");
  const app = Fastify({
    logger: true,
    logController: new Fastify.LogController({ disableRequestLogging: hosted }),
  });
  if (hosted) {
    const origin = herokuOrigin(config, process.env);
    servePortfolio(app, new URL("../../../web/dist/", import.meta.url), origin);
  }
  const { catalog, evidence, jobs, ready, closeDatabase } = await compose();
  await app.register(cors, {
    origin: config.WEB_ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  });
  await app.register(fastifyTRPCPlugin, {
    prefix: "/trpc",
    trpcOptions: {
      router: appRouter,
      createContext: ({ req }): TrpcContext => ({
        catalog,
        readOnly: config.ATLAS_MODE === "portfolio",
        ready,
        evidence,
        jobs,
        ingestionAuthorized:
          config.INGESTION_TOKEN !== undefined &&
          req.headers.authorization === `Bearer ${config.INGESTION_TOKEN}`,
        reviewAuthorized:
          config.REVIEW_TOKEN !== undefined &&
          req.headers.authorization === `Bearer ${config.REVIEW_TOKEN}`,
      }),
      onError: ({ error, path, req }) => {
        if (error.code === "INTERNAL_SERVER_ERROR")
          req.log.error(
            { err: rootError(error.cause ?? error), path },
            "request failed",
          );
      },
    } satisfies FastifyTRPCPluginOptions<AppRouter>["trpcOptions"],
  });
  app.addHook("onClose", async () => {
    await jobs.stop();
    await closeDatabase();
  });
  let stopping = false;
  const stop = (reason: string) => {
    // A terminal and a parent process can both ask for the same stop.
    if (stopping) return;
    stopping = true;
    app.log.info(`${reason} received, stopping`);
    // Exit in any case before a platform with a 10-second limit kills us.
    setTimeout(() => process.exit(1), 9_000).unref();
    app.close().then(
      () => process.exit(0),
      (error: unknown) => {
        app.log.error({ err: rootError(error) }, "shutdown failed");
        process.exit(1);
      },
    );
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  // Windows delivers Ctrl+Break as SIGBREAK. SIGTERM cannot be caught there.
  if (process.platform === "win32") process.on("SIGBREAK", stop);
  // Parent processes on Windows cannot send a catchable SIGTERM, so an IPC
  // channel can request the same shutdown steps.
  if (typeof process.send === "function") {
    process.on("message", (message: unknown) => {
      if (message === "shutdown") stop("shutdown");
    });
  }
  await app.listen({ port: config.PORT, host: config.HOST });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
