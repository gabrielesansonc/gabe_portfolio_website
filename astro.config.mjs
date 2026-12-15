// @ts-check
import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";
import vercel from "@astrojs/vercel";

// https://astro.build/config
export default defineConfig({
  output: "server",
  adapter: vercel({
    webAnalytics: { enabled: true },
  }),
  vite: {
    plugins: [tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          // Keep the renderer cached when the portfolio scene changes.
          manualChunks(id) {
            if (id.endsWith("/three/build/three.core.js")) return "three-core";
            if (id.endsWith("/three/build/three.module.js")) return "three-renderer";
          },
        },
      },
    },
  },
});
