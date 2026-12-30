import { runConnector } from "../connectors/connectorRunner";
import { connectorJobSchema, type ConnectorJob } from "../connectors/types";
import type { Database } from "../db/client";

export function createConnectorIngestionHandler(
  db: Database,
): (job: ConnectorJob) => Promise<void> {
  return async (job) => {
    await runConnector(db, connectorJobSchema.parse(job).connectorKey);
  };
}
