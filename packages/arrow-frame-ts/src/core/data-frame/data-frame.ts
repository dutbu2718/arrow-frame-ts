import type { Accessor, ColumnData, Columns } from "./types";
import { debug, type FrameStep } from "./debug";
import { identity, lazy } from "./utils";

/**
 * @description
 * Row selection in base row space. `undefined` means "all rows" / "original order".
 * Columns are never materialized: derive always sees every base row.
 */
export interface RowState {
  readonly keep: Accessor<Uint8Array | undefined>;
  readonly indices: Accessor<Uint32Array | undefined>;
}

const ALL_ROWS: RowState = { keep: () => undefined, indices: () => undefined };

/**
 * @description
 * Core only: columns and row state. Operations (derive, select, filter, sort)
 * live in `./ops/*` and register themselves on the prototype.
 */
export class DataFrame<T extends Record<string, ColumnData>> {
  readonly rows: Accessor<Uint32Array>;

  /** @internal Used by ops; build frames with `DataFrame.from`. */
  constructor(
    readonly cols: Columns<T>,
    readonly rowCount: number,
    readonly state: RowState,
    readonly step: FrameStep,
  ) {
    this.rows = lazy(
      () => {
        const keep = state.keep();
        const indices = state.indices() ?? identity(rowCount);

        return keep ? indices.filter((row) => keep[row] === 1) : indices;
      },
      "rows",
      "rows",
    );

    debug.hook?.frame(this, step);
  }

  static from<T extends Record<string, ColumnData>>(data: T): DataFrame<T> {
    const cols = Object.fromEntries(
      Object.entries(data).map(([id, column]) => [id, lazy(() => column, "source", id)]),
    ) as unknown as Columns<T>;

    // shortcut: row count comes from the first column's `data.length`; pass it explicitly if data can lack one.
    const first = Object.values(data)[0]?.data as { length?: unknown } | undefined;
    const rowCount = first === undefined ? 0 : first.length;

    if (typeof rowCount !== "number") {
      throw new Error("Cannot read row count: column data has no numeric `length`");
    }

    return new DataFrame(cols, rowCount, ALL_ROWS, { op: "from" });
  }

  get keep(): Accessor<Uint8Array | undefined> {
    return this.state.keep;
  }

  get indices(): Accessor<Uint32Array | undefined> {
    return this.state.indices;
  }
}
