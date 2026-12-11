import { DataFrame } from "../../data-frame";
import type { Columns, RowComparator, Schema } from "../../types";
import { identity, lazy } from "../../utils";

declare module "../../data-frame.js" {
  interface DataFrame<T extends Schema> {
    /**
     * Stable sort over base row indices. The last sort is the primary key;
     * earlier sorts break ties.
     */
    sort(fn: (cols: Columns<T>) => RowComparator): DataFrame<T>;
  }
}

DataFrame.prototype.sort = function (fn) {
  const parent = this.state.indices;

  const indices = lazy(
    () => {
      const previous = parent() ?? identity(this.rowCount);

      return previous.slice().sort(fn(this.cols));
    },
    "indices",
    "sort",
  );

  return new DataFrame(
    this.cols,
    this.rowCount,
    { ...this.state, indices },
    { op: "sort", parent: this },
  );
};
