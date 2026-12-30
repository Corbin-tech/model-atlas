import { citationUrlSchema } from "@model-atlas/shared";
import { PgBoss, type Job } from "pg-boss";
import { z } from "zod";
import type { ConnectorJob } from "../connectors/types";
import { errorText, rootError } from "../db/errors";

// A platform often kills a process 10 seconds after SIGTERM. Jobs that are
// still busy after this time return to the queue.
const STOP_TIMEOUT_MS = 5_000;
// Returns a job to the queue if its process died without a shutdown.
const HEARTBEAT_SECONDS = 60;

export const ingestJobSchema = z.object({
  sourceUrl: citationUrlSchema,
  benchmarkName: z.string().min(1),
  benchmarkVersion: z.string().min(1),
});
export type IngestJob = z.infer<typeof ingestJobSchema>;

export interface JobQueue {
  enqueueIngest(job: IngestJob): Promise<string>;
  enqueueConnectorRun(job: ConnectorJob): Promise<string>;
  stop(): Promise<void>;
}

export class NullJobQueue implements JobQueue {
  enqueueIngest(): Promise<string> {
    return Promise.resolve("demo-disabled");
  }

  enqueueConnectorRun(): Promise<string> {
    return Promise.resolve("demo-disabled");
  }

  stop(): Promise<void> {
    return Promise.resolve();
  }
}

function runEach<T>(
  queue: string,
  handle: (data: T) => Promise<void>,
): (jobs: Job<T>[]) => Promise<void> {
  return async (jobs) => {
    for (const job of jobs) {
      try {
        await handle(job.data);
      } catch (error) {
        console.error(`job ${job.id} in ${queue} failed: ${errorText(error)}`);
        // pg-boss stores this error, so it must not contain a source payload.
        throw rootError(error);
      }
    }
  };
}

export class PgBossQueue implements JobQueue {
  private constructor(private readonly boss: PgBoss) {}

  static async start(
    databaseUrl: string,
    handleIngestion: (job: IngestJob) => Promise<void>,
    handleConnectorRun: (job: ConnectorJob) => Promise<void>,
  ): Promise<PgBossQueue> {
    const boss = new PgBoss({ connectionString: databaseUrl });
    // Without a listener, a lost connection stops the process.
    boss.on("error", (error) => {
      console.error(`job queue error: ${errorText(error)}`);
    });
    await boss.start();
    await boss.createQueue("ingest-benchmark");
    await boss.createQueue("ingest-connector");
    await boss.work<IngestJob>(
      "ingest-benchmark",
      runEach("ingest-benchmark", handleIngestion),
    );
    await boss.work<ConnectorJob>(
      "ingest-connector",
      runEach("ingest-connector", handleConnectorRun),
    );
    return new PgBossQueue(boss);
  }

  async enqueueIngest(job: IngestJob): Promise<string> {
    const id = await this.boss.send("ingest-benchmark", job, {
      retryLimit: 3,
      expireInSeconds: 900,
      heartbeatSeconds: HEARTBEAT_SECONDS,
    });
    if (!id) throw new Error("pg-boss did not return a job id");
    return id;
  }

  async enqueueConnectorRun(job: ConnectorJob): Promise<string> {
    const id = await this.boss.send("ingest-connector", job, {
      retryLimit: 2,
      expireInSeconds: 1_200,
      heartbeatSeconds: HEARTBEAT_SECONDS,
    });
    if (!id) throw new Error("pg-boss did not return a connector job id");
    return id;
  }

  async stop(): Promise<void> {
    await this.boss.stop({ timeout: STOP_TIMEOUT_MS });
  }
}
