import { copyFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { defineConfig, loadEnv, type Plugin } from "vite";

const webRoot = dirname(fileURLToPath(import.meta.url));

const STATIC_BASE = "/model-atlas/";

function atlasStaticPages(outDir: string): Plugin {
  return {
    name: "atlas-static-pages",
    closeBundle() {
      const index = resolve(outDir, "index.html");
      copyFileSync(index, resolve(outDir, "404.html"));
      writeFileSync(resolve(outDir, ".nojekyll"), "");
    },
  };
}

function socialImagePaths(base: string): string[] {
  const rooted = `${base}atlas-social.png`.replaceAll("//", "/");
  return ['content="/atlas-social.png"', `content="${rooted}"`];
}

export default defineConfig(({ mode }) => {
  const staticMode = mode === "static";
  const base = staticMode ? STATIC_BASE : "/";
  const origin = loadEnv(mode, ".", "VITE_PUBLIC_ORIGIN")["VITE_PUBLIC_ORIGIN"];
  if (
    origin &&
    (!URL.canParse(origin) ||
      new URL(origin).protocol !== "https:" ||
      new URL(origin).origin !== origin)
  ) {
    throw new Error(
      "VITE_PUBLIC_ORIGIN must be an HTTPS origin without a path or trailing slash",
    );
  }
  const imagePath = `${base}atlas-social.png`.replaceAll("//", "/");
  const publicImage = origin ? `${origin}${imagePath}` : imagePath;
  return {
    base,
    resolve: {
      alias: {
        "@atlas/active-client": resolve(
          webRoot,
          staticMode ? "src/api/staticCatalog.ts" : "src/api/liveClient.ts",
        ),
      },
    },
    define: {
      "import.meta.env.VITE_ATLAS_STATIC": JSON.stringify(
        staticMode ? "1" : "",
      ),
    },
    build: {
      license: { fileName: "THIRD-PARTY.md" },
      outDir: staticMode ? "dist-static" : "dist",
      rollupOptions: staticMode
        ? {
            output: {
              manualChunks(id: string) {
                if (id.includes("openModelEvidence.json"))
                  return "evidence-data";
                if (id.includes("openModels.json")) return "catalog-data";
              },
            },
          }
        : {},
    },
    plugins: [
      vue(),
      {
        name: "atlas-preview-image",
        transformIndexHtml(html: string) {
          let next = html;
          if (origin) {
            for (const local of socialImagePaths(base)) {
              next = next.replaceAll(local, `content="${publicImage}"`);
            }
            if (!next.includes('property="og:url"')) {
              next = next.replace(
                "</head>",
                `<meta property="og:url" content="${origin}${base}" /></head>`,
              );
            }
          } else if (staticMode) {
            next = next.replaceAll(
              'content="/atlas-social.png"',
              `content="${imagePath}"`,
            );
          }
          return next;
        },
      },
      ...(staticMode ? [atlasStaticPages(resolve("dist-static"))] : []),
    ],
    server: { port: 5173 },
  };
});
