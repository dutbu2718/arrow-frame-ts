# arrow-frame-ts

### Status

<kbd>Experimenting.</kbd>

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

| Path | What |
| --- | --- |
| `packages/arrow-frame-ts` | The npm package, no dependencies. `arrow-frame-ts`: `DataFrame` (`derive`, `select`, `filter`, `sort`) over any `{ data }` columns. `arrow-frame-ts/devtools`: recorder of frames and their computation graph |
| `playground` | Vite app to poke at it: Monaco editor, Apache Arrow sample data and `fromArrow`, CSV/Excel import, results table, graph view. Uses the package source directly |

<kbd>A <a href="https://viteplus.dev/guide/monorepo">Vite+ monorepo</a> (pnpm workspaces). Lint and format config is shared in the root <code>vite.config.ts</code>.</kbd>

### Run it

```sh
vp install
vp run dev                        # playground
vp run arrow-frame-ts#build       # build the package (dist/)
vp check                          # format, lint, typecheck
```

<kbd>Or open the repo in the dev container (VS Code: "Dev Containers: Reopen in Container"). It pulls a prebuilt Node 26 image and installs pnpm and the dependencies; then run <code>vp run dev</code>.</kbd>

<kbd>Edit the code in the playground, Ctrl+Enter (Cmd+Enter on Mac) runs it. The exported frame shows up in Results and Graph.</kbd>
