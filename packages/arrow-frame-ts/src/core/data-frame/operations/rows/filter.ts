import { DataFrame } from "../../data-frame";
import type { ColumnData, Columns } from "../../types";
import { lazy } from "../../utils";

declare module "../../data-frame.js" {
  interface DataFrame<T extends Record<string, ColumnData>> {
    /** Keeps rows where the predicate is true. Chained filters AND together. */
    filter(fn: (cols: Columns<T>) => (row: number) => boolean): DataFrame<T>;
  }
}

DataFrame.prototype.filter = function (fn) {
  const parent = this.state.keep;

  const keep = lazy(
    () => {
      const previous = parent();
      const predicate = fn(this.cols);
      const mask = new Uint8Array(this.rowCount);

      for (let row = 0; row < mask.length; row++) {
        mask[row] = (previous === undefined || previous[row] === 1) && predicate(row) ? 1 : 0;
      }

      return mask;
    },
    "keep",
    "filter",
  );

  return new DataFrame(
    this.cols,
    this.rowCount,
    { ...this.state, keep },
    { op: "filter", parent: this },
  );
};
