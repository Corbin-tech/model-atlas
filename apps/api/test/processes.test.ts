import { spawn } from "node:child_process";
import { createServer, type AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const cwd = fileURLToPath(new URL("..", import.meta.url));
const windows = process.platform === "win32";

function run(file: string, env: Record<string, string>) {
  const child = spawn(process.execPath, ["--import", "tsx", file], {
    cwd,
    env: { ...process.env, ...env },
    ...(windows ? { stdio: ["pipe", "pipe", "pipe", "ipc"] } : {}),
  });
  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  child.stderr?.on("data", (chunk: Buffer) => (output += chunk.toString()));
  const exit = new Promise<{ code: number | null; output: string }>((resolve) =>
    child.on("close", (code) => {
      resolve({ code, output });
    }),
  );
  return { child, exit };
}

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

describe("processes", { timeout: 20_000 }, () => {
  it("runs the shutdown steps on SIGTERM", async () => {
    const { child, exit } = run("src/index.ts", {
      NODE_ENV: "development",
      DATABASE_URL: "",
      PORT: String(await freePort()),
    });
    child.stdout?.on("data", (chunk: Buffer) => {
      if (!chunk.includes("Server listening")) return;
      // Windows force-kills on SIGTERM, so ask for the same shutdown over IPC.
      if (windows) child.send("shutdown");
      else child.kill("SIGTERM");
    });
    const { code, output } = await exit;
    expect(output).toContain(
      windows ? "shutdown received, stopping" : "SIGTERM received, stopping",
    );
    // A process that a signal killed has no exit code.
    expect(code).toBe(0);
  });

  it("says why a migration failed", async () => {
    const { code, output } = await run("src/db/migrate.ts", {
      NODE_ENV: "development",
      DATABASE_URL: "postgres://atlas@127.0.0.1:1/atlas",
    }).exit;
    expect(code).toBe(1);
    expect(output).toContain("no migration was applied");
    expect(output).toContain("ECONNREFUSED");
  });

  it("refuses to migrate through an unsafe URL and does not print it", async () => {
    const { code, output } = await run("src/db/migrate.ts", {
      NODE_ENV: "production",
      DATABASE_URL: "postgres://atlas:synthetic-secret@db.example/atlas",
    }).exit;
    expect(code).toBe(1);
    expect(output).toContain("sslmode");
    expect(output).not.toContain("synthetic-secret");
  });
});
