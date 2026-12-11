import type { TypeMap, Vector } from "apache-arrow";
import type { ColumnData } from "arrow-frame-ts";

export type ArrowColumns<T extends TypeMap> = {
  [K in keyof T & string]: ColumnData<Vector<T[K]>>;
};
