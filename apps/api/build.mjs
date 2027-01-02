import {
  cpSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import process from "node:process";
import { join, resolve } from "node:path";
import { build } from "esbuild";

// Both entry points run from dist alone. Keep ESM for migration paths and
// provide require for CommonJS dependencies that load Node built-ins.
process.chdir(import.meta.dirname);
rmSync("dist", { recursive: true, force: true });
// Call the JS API so Windows does not need to resolve the esbuild.cmd shim.
const bundled = await build({
  entryPoints: ["src/index.ts", "src/db/migrate.ts"],
  outdir: "dist/src",
  format: "esm",
  platform: "node",
  bundle: true,
  target: "node24",
  outExtension: { ".js": ".mjs" },
  metafile: true,
  banner: {
    js: "import {createRequire as atlasRequire} from 'node:module';const require=atlasRequire(import.meta.url);process.env.NODE_ENV='production';",
  },
});
writeFileSync("dist/inputs.json", JSON.stringify(bundled.metafile));
cpSync("drizzle", "dist/drizzle", {
  recursive: true,
  filter: (path) =>
    ["drizzle", "drizzle/meta", "drizzle/meta/_journal.json"].includes(path) ||
    /^drizzle\/\d+_[\w-]+\.sql$/.test(path),
});

const read = (path) => readFileSync(path, "utf8");
const inputs = JSON.parse(read("dist/inputs.json")).inputs;
const roots = new Set();
for (const file of Object.keys(inputs)) {
  const match = file.match(/^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//);
  if (match) roots.add(resolve(match[1]));
}
const notices = [];
for (const root of roots) {
  const pkg = JSON.parse(read(join(root, "package.json")));
  const files = readdirSync(root).filter((name) =>
    /^(licen[sc]e|copying|notice)([.-]|$)/i.test(name),
  );
  let text = files.map((name) => read(join(root, name))).join("\n");
  if (!text && ["pg-types", "pgpass"].includes(pkg.name)) {
    const doc = read(join(root, "README.md"));
    text = doc.slice(doc.search(/The MIT License|## License/i));
    if (!text.includes("Permission is hereby granted"))
      throw new Error(pkg.name);
  }
  // These packages declare an SPDX identifier without shipping a license file.
  if (!text && pkg.name === "drizzle-orm" && pkg.license === "Apache-2.0")
    text = read("node_modules/typescript/LICENSE.txt");
  if (!text && pkg.name === "abstract-logging" && pkg.license === "MIT") {
    const mit = read("node_modules/fastify/LICENSE");
    const start = mit.indexOf("Permission is hereby granted");
    if (start < 0) throw new Error("Missing MIT terms");
    text =
      "MIT License\nAuthor: " +
      pkg.author.split(" <")[0] +
      "\n" +
      mit.slice(start);
  }
  if (!text.trim()) throw new Error("Missing notice for " + pkg.name);
  notices.push(
    pkg.name + " " + pkg.version + " (" + pkg.license + ")\n" + text,
  );
}
if (!notices.length) throw new Error("No dependency notices found");
writeFileSync("dist/THIRD-PARTY.txt", notices.sort().join("\n\n"));
rmSync("dist/inputs.json");
