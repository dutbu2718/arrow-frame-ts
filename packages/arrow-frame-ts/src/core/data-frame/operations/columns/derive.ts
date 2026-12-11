import { DataFrame } from "../../data-frame";
import type { ColumnData, Columns, Schema, Simplify } from "../../types";
import { lazy } from "../../utils";

declare module "../../data-frame.js" {
  interface DataFrame<T extends Schema> {
    /**
     * Adds a column, computed once on first access. It sees every base row.
     *
     * @example
     * ```ts
     * // Array: rows.map((r) => ({ ...r, kwh_per_m2: r.kwh / r.area }))
     * df.derive("kwh_per_m2", (c) => ({ data: c.kwh().data.map((k, i) => k / c.area().data[i]) }));
     * ```
     */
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
