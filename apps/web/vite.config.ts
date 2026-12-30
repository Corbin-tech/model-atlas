import vue from "@vitejs/plugin-vue";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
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
  return {
    build: { license: { fileName: "THIRD-PARTY.md" } },
    plugins: [
      vue(),
      {
        name: "atlas-preview-image",
        transformIndexHtml(html: string) {
          return origin
            ? html.replaceAll(
                'content="/atlas-social.png"',
                `content="${origin}/atlas-social.png"`,
              )
            : html;
        },
      },
    ],
    server: { port: 5173 },
  };
});
