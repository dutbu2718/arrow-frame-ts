import { DataFrame } from "../../data-frame";
import type { ColumnData, Columns, Simplify } from "../../types";
import { lazy } from "../../utils";

declare module "../../data-frame.js" {
  interface DataFrame<T extends Record<string, ColumnData>> {
    /** Adds a column, computed once on first access. It sees every base row. */
    derive<K extends string, R extends ColumnData>(
      id: K extends keyof T ? never : K, // `never` = compile error when the id already exists
      fn: (cols: Columns<T>) => R,
    ): DataFrame<Simplify<T & Record<K, R>>>;
  }
}

DataFrame.prototype.derive = function (id, fn) {
  if (id in this.cols) {
    throw new Error(`Column "${id}" already exists`);
  }

  const cols = { ...this.cols, [id]: lazy(() => fn(this.cols), "column", id) };

  return new DataFrame(cols, this.rowCount, this.state, { op: `derive ${id}`, parent: this });
};
