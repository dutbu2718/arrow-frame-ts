import { fileURLToPath, URL } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import vue from "@vitejs/plugin-vue";
import { defineConfig, lazyPlugins } from "vite-plus";

// lint and fmt live in the root vite.config.ts.
export default defineConfig({
  // Listen on all interfaces so the port can be reached from outside the dev container.
  server: { host: true, port: 5173, strictPort: true },
  plugins: lazyPlugins(() => [vue(), tailwindcss()]),
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Use the library's source, so edits show up without building it.
      "arrow-frame-ts": fileURLToPath(new URL("../packages/arrow-frame-ts/src", import.meta.url)),
    },
  },
});
