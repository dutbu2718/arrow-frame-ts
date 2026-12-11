# arrow-frame-ts

![status: experimenting](https://img.shields.io/badge/status-experimenting-orange)
![dependencies: 0](https://img.shields.io/badge/dependencies-0-blue)
![TypeScript](https://img.shields.io/badge/-TypeScript-3178C6?logo=typescript&logoColor=white)
![Apache Arrow](https://img.shields.io/badge/Apache_Arrow-columnar-555)
[![license: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

**Jump to:** [Problem space](#problem-space) · [What's here](#whats-here) · [Operations](#supported-operations) · [Run it](#run-it) · [Dev container setup](#setup-with-the-dev-container) · [Playground](#playground) · [Contributors](#contributors) · [License](#license)

### Problem space

![Description](playground/src/assets/docs/problem-space.svg)

<kbd>
Fetching columnar data from a backend and using it in the browser for data analysis is just the tip of the iceberg (<a href="https://iceberg.apache.org/">pun intended</a>).
</kbd>

<div>&nbsp;</div>

<kbd>
Things get more interesting when the frontend needs to create new columns from existing data, without creating them upfront, and avoiding recalculations when the component states they depend on haven't changed.
</kbd>

### What's here

<kbd>A lazy, dependency-free <code>DataFrame</code> over columnar data, plus a browser playground that feeds it Apache Arrow tables.</kbd>

```ts
// As written in the playground: `fromArrow` turns an Arrow Table into frame columns.
import { DataFrame } from "arrow-frame-ts";
import { fromArrow } from "playground/arrow";
import { vectorFromArray } from "apache-arrow";

const df = DataFrame.from(fromArrow(table))
  .derive("wh_per_m2", (c) => {
    const kwh = c.kwh().data.toArray();
    const area = c.area_m2().data.toArray();
    return { data: vectorFromArray(kwh.map((k, i) => (k * 1000) / area[i])) };
  })
  .filter((c) => {
    const hour = c.hour().data.toArray();
    return (row) => hour[row] < 7;
  })
  .sort((c) => {
    const v = c.wh_per_m2().data.toArray();
    return (a, b) => v[b] - v[a];
  })
  .select("site", "hour", "wh_per_m2");
```

<kbd>Derived columns are only computed when something reads them; a column left out of <code>select()</code> is never computed.</kbd>

| Path                      | What                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/arrow-frame-ts` | The npm package, no dependencies. `arrow-frame-ts`: `DataFrame` (`derive`, `select`, `filter`, `sort`) over any `{ data }` columns. `arrow-frame-ts/devtools`: recorder of frames and their computation graph |
| `playground`              | Vite app to poke at it: Monaco editor, Apache Arrow sample data and `fromArrow`, CSV/Excel import, results table, graph view. Uses the package source directly                                                |

<kbd>A <a href="https://viteplus.dev/guide/monorepo">Vite+ monorepo</a> (pnpm workspaces). Lint and format config is shared in the root <code>vite.config.ts</code>.</kbd>

### Supported operations

If you know JavaScript's array methods, you already know these. Same data, both ways:

```ts
const rows = [
  { site: "Old Mill", kwh: 120, area: 400 },
  { site: "Kingsway Tower", kwh: 300, area: 1500 },
];

const df = DataFrame.from({
  site: { data: ["Old Mill", "Kingsway Tower"] },
  kwh: { data: [120, 300] },
  area: { data: [400, 1500] },
});
```

| What it does    | Array                   | DataFrame                      |
| --------------- | ----------------------- | ------------------------------ |
| Add a column    | `rows.map()`            | `df.derive()`                  |
| Keep rows       | `rows.filter()`         | `df.filter()`                  |
| Order rows      | `rows.toSorted()`       | `df.sort()`                    |
| Keep columns    | `rows.map()`            | `df.select()`                  |
| Read the result | `for (const r of rows)` | `for (const row of df.rows())` |

#### How it differs from arrays

|                 | Array              | DataFrame                                              |
| --------------- | ------------------ | ------------------------------------------------------ |
| Storage         | One object per row | One array per column                                   |
| Work runs       | Immediately        | When the result is read; unread columns never run      |
| Callbacks       | Get a row          | Get the columns once, return a function of row numbers |
| Several filters | –                  | A row must pass all of them                            |
| Several sorts   | –                  | The last decides; earlier ones break ties              |
| Types           | –                  | Column names are checked and autocompleted             |

### Run it

```sh
vp install
vp run dev                        # playground
vp run arrow-frame-ts#build       # build the package (dist/)
vp check                          # format, lint, typecheck
```

<kbd>Or use the dev container (below): no Node or pnpm to install on your machine.</kbd>

### Setup with the dev container

VS Code runs the project inside a Docker container that already has Node and pnpm.

#### 1. Install once

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (on Windows, keep the default WSL 2 backend), and start it.
- [VS Code](https://code.visualstudio.com/).
- The VS Code extension [Dev Containers](https://marketplace.visualstudio.com/items?itemName=ms-vscode-remote.remote-containers).

#### 2. Open the repo in the container

1. Open the repo folder in VS Code.
2. Press <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> (<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> on Mac) and run **Dev Containers: Rebuild and Reopen in Container**.
3. Open a terminal (<kbd>Ctrl</kbd>+<kbd>`</kbd>). The first build takes a few minutes.

#### 3. Start the playground

```sh
vp run dev
```

Open http://localhost:5173 in your browser.

### Playground

<kbd>Edit the code in the playground, Ctrl+Enter (Cmd+Enter on Mac) runs it. The exported frame shows up in Results and Graph.</kbd>

![Playground: add a column to select(), run, and see it computed in the Graph](playground/src/assets/docs/playground.gif)

### Contributors

- Dutsadi Bunliang
- [Claude](https://claude.com/claude-code) (Anthropic), AI pair programmer

### License

[MIT](LICENSE)
