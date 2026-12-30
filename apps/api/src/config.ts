import "dotenv/config";
import { z } from "zod";
import { productionDatabaseUrlProblem } from "./databaseUrl";

const LOCAL_WEB_ORIGINS = "http://localhost:5173,http://127.0.0.1:5173";

function isHttpsOrigin(value: string): boolean {
  return (
    URL.canParse(value) &&
    new URL(value).protocol === "https:" &&
    new URL(value).origin === value
  );
}

const configSchema = z
  .object({
    // An unset NODE_ENV must select the strict rules, not the local defaults.
    NODE_ENV: z
      .enum(["production", "development", "test"])
      .default("production"),
    ATLAS_MODE: z.enum(["standard", "portfolio"]).default("standard"),
    PORT: z.coerce.number().int().positive().default(8787),
    HOST: z.string().default("127.0.0.1"),
    DATABASE_URL: z.string().optional(),
    NODE_TLS_REJECT_UNAUTHORIZED: z.string().optional(),
    WEB_ORIGIN: z.string().optional(),
    INGESTION_TOKEN: z.string().min(16).optional(),
    REVIEW_TOKEN: z.string().min(16).optional(),
    ALLOWED_INGESTION_HOSTS: z.string().default(""),
  })
  .superRefine((env, ctx) => {
    // Messages must not contain values: startup errors go to the logs.
    const reject = (key: string, message: string) => {
      ctx.addIssue({ code: "custom", path: [key], message });
    };
    // Automation that imports evidence must not be able to approve it.
    if (env.REVIEW_TOKEN && env.REVIEW_TOKEN === env.INGESTION_TOKEN)
      reject("REVIEW_TOKEN", "must differ from INGESTION_TOKEN");
    if (env.ATLAS_MODE === "portfolio") {
      for (const key of [
        "DATABASE_URL",
        "INGESTION_TOKEN",
        "REVIEW_TOKEN",
      ] as const)
        if (env[key] !== undefined)
          reject(key, "must be unset in read-only portfolio mode");
    }
    if (env.NODE_ENV !== "production") return;
    if (!env.DATABASE_URL) {
      if (env.ATLAS_MODE !== "portfolio")
        reject("DATABASE_URL", "required in standard production mode");
    } else {
      const problem = productionDatabaseUrlProblem(
        env.DATABASE_URL,
        env.NODE_TLS_REJECT_UNAUTHORIZED,
      );
      if (problem) reject("DATABASE_URL", problem);
    }
    const origins = (env.WEB_ORIGIN ?? "").split(",").map((o) => o.trim());
    if (!origins.every(isHttpsOrigin)) {
      reject(
        "WEB_ORIGIN",
        "production needs comma-separated https origins without a path",
      );
    }
    for (const key of ["INGESTION_TOKEN", "REVIEW_TOKEN"] as const) {
      const token = env[key];
      if (token !== undefined && token.length < 32)
        reject(key, "production needs at least 32 characters");
    }
  })
  .transform((env) => ({
    ...env,
    WEB_ORIGIN: env.WEB_ORIGIN ?? LOCAL_WEB_ORIGINS,
  }));

export function parseConfig(env: NodeJS.ProcessEnv) {
  return configSchema.parse(env);
}

export const config = parseConfig(process.env);
