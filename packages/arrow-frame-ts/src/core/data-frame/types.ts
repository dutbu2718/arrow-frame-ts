export type Accessor<T> = () => T;

/** Any accessor, whatever it returns: what the dev-tools hook sees. */
export type AnyAccessor = Accessor<unknown>;

export type Columns<T> = {
  readonly [K in keyof T]: Accessor<T[K]>;
};

/** The operations that make a frame. */
export type Operation = "from" | "derive" | "select" | "filter" | "sort";

/** A frame's step label: the operation, plus the column names for derive and select (e.g. `derive kpi`). */
export type StepLabel =
  | Exclude<Operation, "derive" | "select">
  | `${"derive" | "select"} ${string}`;

export interface ColumnData<T = unknown> {
  readonly data: T;
}

/** A frame's columns by name: the type parameter of `DataFrame`. */
export type Schema = Record<string, ColumnData>;

/** Source columns for `DataFrame.from`: their `data.length` gives the row count. */
export type SourceSchema = Record<string, ColumnData<{ readonly length: number }>>;

/** For `filter`: true keeps the row. */
export type RowPredicate = (row: number) => boolean;

/** For `sort`: compares two row numbers, like an `Array.prototype.sort` comparator. */
export type RowComparator = (a: number, b: number) => number;

/**
 * @description
 * Flatten the type output to improve type hints shown in editors.
 *
 * Function like https://github.com/sindresorhus/type-fest/blob/main/source/simplify.d.ts
 */
export type Simplify<T> = {
  [K in keyof T]: T[K];
} & {};
