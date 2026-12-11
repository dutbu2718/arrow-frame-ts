import { expect, expectTypeOf, test } from "vite-plus/test";
import { DataFrame } from ".";
import type { ColumnData, RowComparator, RowPredicate } from ".";

const df = DataFrame.from({
  site: { data: ["a", "b", "c"] },
  kwh: { data: Uint32Array.from([120, 300, 80]) },
});

test("from infers each column's data type", () => {
  expectTypeOf(df.cols.site).returns.toEqualTypeOf<{ data: string[] }>();
  expectTypeOf(df.cols.kwh).returns.toEqualTypeOf<{ data: Uint32Array<ArrayBuffer> }>();
});

test("from needs data with a length, for the row count", () => {
  // @ts-expect-error a number has no length
  expect(() => DataFrame.from({ n: { data: 1 } })).toThrow("row count");
});

test("derive adds the column and refuses an existing name", () => {
  const out = df.derive("double", (c) => ({ data: Array.from(c.kwh().data, (k) => k * 2) }));
  expectTypeOf(out.cols.double).returns.toEqualTypeOf<{ data: number[] }>();

  // @ts-expect-error kwh already exists
  expect(() => df.derive("kwh", () => ({ data: [] }))).toThrow("already exists");
});

test("select keeps only the named columns and refuses unknown ones", () => {
  expectTypeOf(df.select("site").cols).toEqualTypeOf<{ readonly site: () => { data: string[] } }>();

  // @ts-expect-error no such column
  expect(() => df.select("nope")).toThrow("Unknown column");
});

test("filter and sort take named row callbacks", () => {
  expectTypeOf<ReturnType<Parameters<typeof df.filter>[0]>>().toEqualTypeOf<RowPredicate>();
  expectTypeOf<ReturnType<Parameters<typeof df.sort>[0]>>().toEqualTypeOf<RowComparator>();
  expectTypeOf<ColumnData<string[]>>().toMatchTypeOf<{ readonly data: string[] }>();
});
