export type Accessor<T> = () => T;

export type Columns<T> = {
  readonly [K in keyof T]: Accessor<T[K]>;
};

export interface ColumnData<T = unknown> {
  readonly data: T;
}

/**
 * @description
 * Flatten the type output to improve type hints shown in editors.
 *
 * Function like https://github.com/sindresorhus/type-fest/blob/main/source/simplify.d.ts
 */
export type Simplify<T> = {
  [K in keyof T]: T[K];
} & {};
