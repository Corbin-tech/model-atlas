import { readFileSync, readdirSync } from "node:fs";
import type { FastifyInstance } from "fastify";
import type { parseConfig } from "./config";

// The Procfile deliberately cannot start the database-backed service.
export function herokuOrigin(
  config: ReturnType<typeof parseConfig>,
  env: NodeJS.ProcessEnv,
) {
  if (config.ATLAS_MODE !== "portfolio" || config.NODE_ENV !== "production")
    throw new Error("Heroku requires production portfolio mode");
  if (!env["PORT"] || config.PORT > 65535 || !env["HOST"])
    throw new Error("Use Heroku's assigned PORT and set HOST");
  if (!/^https:\/\/[a-z0-9.-]+$/.test(config.WEB_ORIGIN))
    throw new Error("Set WEB_ORIGIN to one HTTPS hostname");
  if (
    env["VITE_API_URL"] !== undefined ||
    env["VITE_PUBLIC_ORIGIN"] !== undefined
  )
    throw new Error(
      "Leave VITE_API_URL and VITE_PUBLIC_ORIGIN unset on Heroku",
    );
  return config.WEB_ORIGIN;
}

const types = new Map([
  ["png", "image/png"],
  ["ico", "image/x-icon"],
  ["js", "text/javascript"],
  ["css", "text/css"],
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["md", "text/plain; charset=utf-8"],
]);

export function servePortfolio(
  app: FastifyInstance,
  root: URL,
  origin: string,
) {
  // Register known build artifacts at startup. No request selects a disk path.
  const files = new Map<string, { body: Buffer; type: string }>();
  for (const prefix of ["", "assets/"]) {
    for (const entry of readdirSync(new URL(prefix, root), {
      withFileTypes: true,
    })) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      const allowed = prefix
        ? /^[a-zA-Z0-9_.-]+\.(?:css|js|woff2?)$/.test(name)
        : /^(?:(?:atlas-|favicon)[a-z0-9-]*\.(?:png|ico)|THIRD-PARTY\.md)$/.test(
            name,
          );
      const type = types.get(name.split(".").pop() ?? "");
      if (!allowed || !type) continue;
      files.set("/" + prefix + name, {
        body: readFileSync(new URL(prefix + name, root)),
        type,
      });
    }
  }
  const source = readFileSync(new URL("index.html", root), "utf8");
  const refs = Array.from(
    source.matchAll(/(?:src|href)="(\/[^"]+)"/g),
    (m) => m[1],
  );
  if (
    !refs.some((path) => path?.endsWith(".js")) ||
    !refs.some((path) => path?.endsWith(".css")) ||
    [...refs, "/atlas-social.png", "/THIRD-PARTY.md"].some(
      (path) => !path || !files.has(path),
    )
  )
    throw new Error("Incomplete web build");
  const image = 'content="/atlas-social.png"';
  if (source.split(image).length !== 3)
    throw new Error("Expected local social image paths");
  const html = source
    .replaceAll(image, `content="${origin}/atlas-social.png"`)
    .replace(
      "</head>",
      `<meta property="og:url" content="${origin}/" /></head>`,
    );

  app.addHook("onRequest", async (request, reply) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("Referrer-Policy", "strict-origin-when-cross-origin");
    reply.header("X-Frame-Options", "DENY");
    // Only the configured origin can be a redirect target. Forwarded
    // headers are never an authorization signal.
    if (request.headers["x-forwarded-proto"] === "http") {
      if (
        !request.url.startsWith("/") ||
        !["GET", "HEAD"].includes(request.method)
      )
        return reply.code(400).send();
      return reply.redirect(origin + request.url, 308);
    }
    if (request.headers["x-forwarded-proto"] !== "https")
      return reply.code(400).send();
    reply.header("Strict-Transport-Security", "max-age=86400");
    reply.header("Cache-Control", "no-store");
  });
  for (const path of ["/", "/index.html"]) {
    app.get(path, (_request, reply) =>
      reply.type("text/html; charset=utf-8").send(html),
    );
  }
  for (const [path, { type, body }] of files) {
    app.get(path, (_request, reply) =>
      reply
        .header(
          "Cache-Control",
          path.startsWith("/assets/")
            ? "public, max-age=31536000, immutable"
            : "public, max-age=3600",
        )
        .type(type)
        .send(body),
    );
  }
}
