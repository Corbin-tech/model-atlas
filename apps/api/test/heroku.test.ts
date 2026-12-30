import { it, expect } from "vitest";
import { parseConfig } from "../src/config";
import { herokuOrigin } from "../src/heroku";

const env = {
  ATLAS_MODE: "portfolio",
  NODE_ENV: "production",
  WEB_ORIGIN: "https://portfolio.example.invalid",
  HOST: "0.0.0.0",
  PORT: "19821",
};

it("uses a single approved origin and the assigned dyno port", () => {
  const config = parseConfig(env);
  expect(herokuOrigin(config, env)).toBe(env.WEB_ORIGIN);
  expect(config.PORT).toBe(19821);
  expect(config.HOST).toBe(env.HOST);
});

it.each([
  { PORT: "" },
  { PORT: "65536" },
  { HOST: "" },
  { WEB_ORIGIN: env.WEB_ORIGIN + ",https://second.example.invalid" },
  { VITE_API_URL: "https://other.example.invalid/trpc" },
  { VITE_PUBLIC_ORIGIN: env.WEB_ORIGIN },
  { NODE_ENV: "development" },
  {
    ATLAS_MODE: "standard",
    DATABASE_URL: "postgresql://db.example.invalid/atlas?sslmode=verify-full",
  },
])("rejects incompatible dyno configuration %#", (overrides) => {
  const vars = { ...env, ...overrides };
  expect(() => herokuOrigin(parseConfig(vars), vars)).toThrow();
});
