import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, join } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);
const libassDirectory = join(dirname(require.resolve("@jellyfin/libass-wasm/package.json")), "dist", "js");
const libassAssets = ["subtitles-octopus-worker.js", "subtitles-octopus-worker-legacy.js",
  "subtitles-octopus-worker.wasm", "default.woff2", "COPYRIGHT"];
const cjkDirectory = dirname(require.resolve("@docx-editor.dev/fonts-cjk/package.json"));
const thaiDirectory = dirname(require.resolve("@fontsource-variable/noto-sans-thai/package.json"));
const fontAssets = new Map([
  ["NotoSansCJKjp-Regular.otf", join(cjkDirectory, "assets", "NotoSansCJKjp-Regular.otf")],
  ["NotoSansCJK-OFL.txt", join(cjkDirectory, "licenses", "NotoSansCJK-OFL.txt")],
  ["NotoSansThai-Regular.woff2", join(thaiDirectory, "files", "noto-sans-thai-thai-wght-normal.woff2")],
  ["NotoSansThai-OFL.txt", join(thaiDirectory, "LICENSE")],
]);

function serveLibass(): Plugin {
  const readAsset = (filename: string) => readFileSync(join(libassDirectory, filename));
  return {
    name: "serve-libass",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = new URL(request.url || "/", "http://localhost").pathname;
        const filename = basename(decodeURIComponent(path));
        const font = fontAssets.get(filename);
        if (path.startsWith("/fonts/") && font) {
          response.setHeader("Content-Type", filename.endsWith(".otf") ? "font/otf"
            : filename.endsWith(".woff2") ? "font/woff2" : "text/plain");
          response.end(readFileSync(font));
          return;
        }
        if (!path.startsWith("/libass/") || !libassAssets.includes(filename)) {
          next();
          return;
        }
        response.setHeader("Content-Type", filename.endsWith(".wasm") ? "application/wasm"
          : filename.endsWith(".woff2") ? "font/woff2"
          : filename.endsWith(".js") ? "text/javascript" : "text/plain");
        response.end(readAsset(filename));
      });
    },
    generateBundle() {
      for (const filename of libassAssets) {
        this.emitFile({ type: "asset", fileName: `libass/${filename}`, source: readAsset(filename) });
      }
      for (const [filename, path] of fontAssets) {
        this.emitFile({ type: "asset", fileName: `fonts/${filename}`, source: readFileSync(path) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), serveLibass()],
  server: {
    proxy: {
      "/api": "http://localhost:8080",
      "/media": "http://localhost:8080",
    },
  },
});
