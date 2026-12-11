# arrow-frame-ts

A lazy `DataFrame` over columnar data, with no dependencies. Derived columns are only computed when something reads them.

```sh
pnpm add arrow-frame-ts
```

A column is `{ data }`, where `data` is anything columnar: an Apache Arrow `Vector`, a typed array, a plain array.

```ts
import { DataFrame } from "arrow-frame-ts";

const df = DataFrame.from({
  site: { data: ["a", "b", "c"] },
  hour: { data: Uint8Array.from([3, 12, 5]) },
})
  .filter((c) => {
    const hour = c.hour().data;
    return (row) => hour[row]! < 7;
  })
  .select("site", "hour");
```

`arrow-frame-ts/devtools` exports `getRecorder()`, which records every frame and its computation graph.

## Develop

```sh
vp run build   # dist/ via vp pack
vp run dev     # rebuild on change
```
