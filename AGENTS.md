# AGENTS.md

Guidance for AI coding agents working in this repo. Humans: see [README.md](README.md).

## Layout

- `packages/arrow-frame-ts`: the npm package. **No runtime dependencies**; keep it that way.
  - `src/core/data-frame`: `DataFrame` and its types. Each operation lives in `operations/{columns,rows}/*.ts`, adds itself to `DataFrame.prototype` and declares its method with `declare module "../../data-frame.js"`. A new operation also needs an import in `src/core/data-frame/index.ts`.
  - `src/devtools`: `getRecorder()`, the frame and computation-graph recorder (`arrow-frame-ts/devtools` entry).
- `playground`: Vue 3 + Vite app (Monaco editor, Dockview panels, Vue Flow graph, shadcn-vue UI in `src/components/ui`). It imports the package's **source** through the `arrow-frame-ts` alias in `playground/vite.config.ts`, so it needs no package build.
  - Apache Arrow code (`fromArrow`) belongs in `playground/src/arrow`, not in the package.

## Commands

Run from the repo root. The toolchain is Vite+ (`vp`); pnpm is the package manager.

```sh
vp install                    # install dependencies
vp run dev                    # playground on http://localhost:5173
vp run arrow-frame-ts#build   # build the package (dist/)
vp test run                   # tests (in playground/)
vp check                      # format, lint and typecheck
vp check --fix                # apply formatting and lint fixes
```

Before finishing a change, run `vp check` and `vp test run`.

## Conventions

- Import from `vite-plus` (e.g. `vite-plus/test`), not `vite` or `vitest`: the lint rule `vite-plus/prefer-vite-plus-imports` enforces it.
- Dependencies are pinned exactly (`save-exact`). Shared versions live in the `catalog:` of `pnpm-workspace.yaml`.
- Formatting and linting are oxc (oxfmt/oxlint), configured once in the root `vite.config.ts`.
- Comments explain _why_, in short plain sentences, as in the existing code.
- Multi-line JSDoc blocks on types and classes start with `@description`; keep these tags.
- Derived columns must stay lazy: an operation must not read a column unless the result needs it.
- Public types are tested in `packages/arrow-frame-ts/src/core/data-frame/types.test.ts` (`expectTypeOf`, `@ts-expect-error`). A public type change needs a test there.
- The playground stores code and layout in `localStorage`. When the default layout changes, bump `LAYOUT_KEY` in `playground/src/views/EditorView.vue`.

## Dev container

`.devcontainer/devcontainer.json` uses a prebuilt Node image. Vite listens on all interfaces (`server.host: true`) and port 5173 is published, so the dev server is reachable from outside the container.
