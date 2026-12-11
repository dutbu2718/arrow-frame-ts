import { DataFrame } from "../../data-frame";
import type { ColumnData, Columns, Simplify } from "../../types";

declare module "../../data-frame.js" {
  interface DataFrame<T extends Record<string, ColumnData>> {
    /** Keeps only these columns. Unread derived columns are never computed. */
    select<K extends keyof T>(...ids: K[]): DataFrame<Simplify<Pick<T, K>>>;
  }
}

DataFrame.prototype.select = function (...ids) {
  const cols = Object.fromEntries(
    ids.map((id) => {
      if (!(id in this.cols)) {
        throw new Error(`Unknown column "${String(id)}"`);
      }

      return [id, this.cols[id]];
    }),
  ) as Columns<any>; // runtime-built object; the declared signature above carries the real type

  return new DataFrame(cols, this.rowCount, this.state, {
    op: `select ${ids.map(String).join(", ")}`,
    parent: this,
  });
};
