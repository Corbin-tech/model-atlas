import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import process from "node:process";
import console from "node:console";
import { URL } from "node:url";

const root = process.argv[2] ?? "apps/web/dist-static";
const prefix = "/model-atlas";
const port = Number(process.env["PORT"] ?? "4173");
const types = new Map([
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".png", "image/png"],
  [".ico", "image/x-icon"],
  [".md", "text/plain; charset=utf-8"],
  [".woff", "font/woff"],
  [".woff2", "font/woff2"],
  [".json", "application/json"],
]);

function send(response, status, file, type) {
  response.writeHead(status, { "content-type": type });
  createReadStream(file).pipe(response);
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://127.0.0.1");
  console.log(`${request.method ?? "GET"} ${url.pathname}${url.search}`);
  if (url.pathname === prefix) {
    response.writeHead(302, { location: `${prefix}/${url.search}` });
    response.end();
    return;
  }
  if (!url.pathname.startsWith(`${prefix}/`)) {
    response.writeHead(404).end();
    return;
  }
  const relative = decodeURIComponent(
    url.pathname.slice(prefix.length),
  ).replace(/^\//, "");
  const safe = normalize(relative).replace(/^(\.\.(\/|\\|$))+/, "");
  const candidate = join(
    root,
    safe === "" || safe === "." ? "index.html" : safe,
  );
  if (existsSync(candidate) && statSync(candidate).isFile()) {
    send(
      response,
      200,
      candidate,
      types.get(extname(candidate)) ?? "application/octet-stream",
    );
    return;
  }
  send(response, 404, join(root, "404.html"), "text/html; charset=utf-8");
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Serving ${root} at http://127.0.0.1:${port}${prefix}/`);
});
