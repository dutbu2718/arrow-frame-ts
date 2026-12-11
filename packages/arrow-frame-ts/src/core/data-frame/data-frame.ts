import type { Accessor, Columns, Schema, SourceSchema } from "./types";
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
 * Core only: columns and row state. Each operation in `operations/` adds itself to the prototype.
 */
export class DataFrame<T extends Schema> {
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

  static from<T extends SourceSchema>(data: T): DataFrame<T> {
    const cols = Object.fromEntries(
      Object.entries(data).map(([id, column]) => [id, lazy(() => column, "source", id)]),
    ) as unknown as Columns<T>;

    // shortcut: row count comes from the first column's `data.length`; pass it explicitly if data can lack one.
    // Still checked at runtime, for plain JavaScript callers.
    const first = Object.values(data)[0];
    const rowCount: unknown = first === undefined ? 0 : first.data.length;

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
