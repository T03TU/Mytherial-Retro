import { defineConfig } from "vite";

// The game's runtime assets live in ./assets and are served/copied as static files
// (so /art/manifest.json -> assets/art/manifest.json in dev and dist/art/manifest.json in build).
export default defineConfig({
  base: "./",
  publicDir: "assets",
  server: { port: 5173, strictPort: false },
  preview: { port: 4173 },
  build: { target: "es2022", outDir: "dist", sourcemap: false },
});
