import { isAbsolute } from "node:path";

// This password is public: docker-compose.yml and .env.example contain it.
const LOCAL_DATABASE_PASSWORD = "model_atlas";
// The pg driver lets these query parameters replace the values in the URL.
const OVERRIDE_PARAMETERS = ["host", "port", "user", "password"];

function decodedPassword(url: URL): string | undefined {
  try {
    return decodeURIComponent(url.password);
  } catch {
    return undefined;
  }
}

/**
 * Returns why a database URL is unsafe for production, or undefined if it is
 * safe. The result never contains the URL, because callers log it.
 */
export function productionDatabaseUrlProblem(
  databaseUrl: string,
  tlsRejectUnauthorized: string | undefined,
): string | undefined {
  // pg re-encodes a URL that contains a space or a malformed escape. It can
  // then miss an encoded sslmode key and connect without TLS.
  if (/ |%(?![0-9a-f]{2})/i.test(databaseUrl) || !URL.canParse(databaseUrl))
    return "must be a valid connection URL without spaces or malformed escapes";
  const url = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    return "must use the postgres:// or postgresql:// scheme";
  if (!url.hostname) return "must include a host name";
  // pg decodes the host, so %2Fvar%2Frun is a Unix socket path to the driver.
  if (url.hostname.includes("%"))
    return "must use a plain host name without percent-encoding";
  if (OVERRIDE_PARAMETERS.some((name) => url.searchParams.has(name)))
    return "must not set host, port, user or password as query parameters";
  const password = decodedPassword(url);
  if (password === undefined)
    return "must use valid percent-encoding in the password";
  if (password === LOCAL_DATABASE_PASSWORD)
    return "must not use the local development password";
  // pg uses the last duplicate. Weaker modes skip checks now or in pg 9.
  const sslModes = url.searchParams.getAll("sslmode");
  if (sslModes.length !== 1 || sslModes[0] !== "verify-full")
    return "must set sslmode=verify-full exactly once";
  // pg reads sslrootcert as a file, also for libpq selectors such as "system".
  const rootCertificates = url.searchParams.getAll("sslrootcert");
  if (rootCertificates.length > 1 || !rootCertificates.every(isAbsolute))
    return "must set sslrootcert at most once, as an absolute file path";
  if (tlsRejectUnauthorized === "0")
    return "needs certificate checks; unset NODE_TLS_REJECT_UNAUTHORIZED";
  return undefined;
}

/**
 * For commands that do not load src/config.ts. Returns undefined without a URL,
 * because generating a migration does not need a database.
 */
export function checkedDatabaseUrl(env: NodeJS.ProcessEnv): string | undefined {
  if (env["ATLAS_MODE"] === "portfolio")
    throw new Error("Database commands are disabled in portfolio mode");
  const databaseUrl = env["DATABASE_URL"];
  if (databaseUrl && env["NODE_ENV"] !== "development") {
    const problem = productionDatabaseUrlProblem(
      databaseUrl,
      env["NODE_TLS_REJECT_UNAUTHORIZED"],
    );
    if (problem) throw new Error(`DATABASE_URL ${problem}`);
  }
  return databaseUrl;
}
