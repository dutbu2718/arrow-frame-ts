import { defineConfig } from "vite-plus";

// Shared lint/fmt for the whole repo: https://viteplus.dev/guide/monorepo
export default defineConfig({
  defaultPackage: "./playground",
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  run: {
    cache: true,
  },
});
