import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    entry: { index: "src/index.ts", devtools: "src/devtools/index.ts" },
    platform: "neutral",
    dts: true,
    // Keep src/ file layout: the operations augment "../../data-frame" by relative path.
    unbundle: true,
    // Writes "exports" into package.json from the entries above.
    exports: true,
  },
});
