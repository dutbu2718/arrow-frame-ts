import type { Table, TypeMap, Vector } from "apache-arrow";
import type { ColumnData } from "arrow-frame-ts";
import type { ArrowColumns } from "./types";

export function fromArrow<T extends TypeMap>(table: Table<T>): ArrowColumns<T> {
  const columns: Record<string, ColumnData<Vector>> = {};

  for (const field of table.schema.fields) {
    const vector = table.getChild(field.name);

    if (!vector) {
      throw new Error(`Column "${field.name}" not found`);
    }

    columns[field.name] = { data: vector };
  }

  return columns as ArrowColumns<T>;
}
