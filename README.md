# arrow-frame-ts

### Status

<kbd>Experimenting.</kbd>

### Problem space

![Description](web/src/assets/docs/problem-space.svg)

<kbd>
Fetching columnar data from a backend and using it in the browser for data analysis is just the tip of the iceberg (<a href="https://iceberg.apache.org/">pun intended</a>).
</kbd>

<div>&nbsp;</div>

<kbd>
Things get more interesting when the frontend needs to create new columns from existing data, without creating them upfront, and avoiding recalculations when the component states they depend on haven't changed.
</kbd>

### What's here

<kbd>A lazy <code>DataFrame</code> over Apache Arrow columns, plus a browser playground to poke at it.</kbd>

```ts
import { DataFrame, fromArrow } from "arrow-frame-ts";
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
| `web/src/packages/arrow-frame-ts/core` | `DataFrame` (`derive`, `select`, `filter`, `sort`) and the reactivity bits (`createMemo`, reactive promise) |
| `web/src/packages/arrow-frame-ts/arrow` | `fromArrow`: Arrow `Table` → frame columns |
| `web/src/packages/arrow-frame-ts/devtools` | Recorder that tracks frames and their computation graph (feeds the Graph and Data panels) |
| `web/src/editor`, `web/src/views` | The playground: Monaco editor, sample data, CSV/Excel import, results table, graph view |

### Run it

```sh
cd web
npm install
npm run dev
```

<kbd>Edit the code in the playground, Ctrl+Enter (Cmd+Enter on Mac) runs it. The exported frame shows up in Results and Graph.</kbd>
