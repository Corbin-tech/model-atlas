import { DrizzleQueryError } from "drizzle-orm";

/**
 * Drizzle puts the SQL and every parameter in its message, and the reason in
 * `cause`. A parameter can be a complete source payload, so report the reason.
 */
export function rootError(error: unknown): unknown {
  return error instanceof DrizzleQueryError && error.cause
    ? error.cause
    : error;
}

export function errorText(error: unknown): string {
  const root = rootError(error);
  // A refused connection to a host with two addresses has an empty message.
  if (root instanceof AggregateError && !root.message)
    return root.errors.map(errorText).join("; ");
  return root instanceof Error ? root.message : String(root);
}
