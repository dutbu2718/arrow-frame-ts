import {
  Bool,
  DateMillisecond,
  Float64,
  Table,
  Utf8,
  vectorFromArray,
  type Vector,
} from "apache-arrow";

export interface ImportedTable {
  name: string;
  table: Table;
  about: string;
}

export const ACCEPT = ".csv,.tsv,.txt,.xlsx";

/**
 * Reads a CSV/TSV or Excel (.xlsx) file into Arrow tables: one per sheet, first row as headers.
 * shortcut: parses on the main thread, so very large files freeze the page while loading; move to a worker when that bites.
 */
export async function importFile(file: File): Promise<ImportedTable[]> {
  const base = file.name.replace(/\.[^.]+$/, "");

  if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = (await readXlsxFile(file)).filter((s) => s.data.length > 0);
    return sheets.map((s) => ({
      name: identifier(sheets.length > 1 ? `${base}_${s.sheet}` : base),
      table: toTable(s.data),
      about: `Imported from ${file.name}${sheets.length > 1 ? `, sheet "${s.sheet}"` : ""}.`,
    }));
  }

  if (/\.xls$/i.test(file.name))
    throw new Error("Old .xls files are not supported: save it as .xlsx or CSV.");

  const { default: Papa } = await import("papaparse");
  const parsed = Papa.parse<unknown[]>(await file.text(), {
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  if (parsed.data.length === 0) throw new Error(`${file.name} is empty.`);
  return [
    { name: identifier(base), table: toTable(parsed.data), about: `Imported from ${file.name}.` },
  ];
}

/** Header row plus data rows → a table with one typed column per header. */
function toTable(rows: unknown[][]): Table {
  const [header = [], ...body] = rows;
  const width = Math.max(header.length, ...body.map((r) => r.length));
  const names = uniqueNames(Array.from({ length: width }, (_, i) => header[i]));

  const columns: Record<string, Vector> = {};
  names.forEach((name, i) => {
    columns[name] = toVector(
      body.map((row) => (row[i] === "" || row[i] === undefined ? null : row[i])),
    );
  });
  return new Table(columns);
}

/** Picks the narrowest type every non-empty cell fits: number, boolean, date, else text. */
function toVector(values: unknown[]): Vector {
  const present = values.filter((v) => v !== null);
  if (present.length > 0 && present.every((v) => typeof v === "number"))
    return vectorFromArray(values, new Float64());
  if (present.length > 0 && present.every((v) => typeof v === "boolean"))
    return vectorFromArray(values, new Bool());
  if (present.length > 0 && present.every((v) => v instanceof Date))
    return vectorFromArray(values, new DateMillisecond());
  const text = values.map((v) =>
    v === null ? null : v instanceof Date ? v.toISOString() : String(v as string),
  );
  return vectorFromArray(text, new Utf8());
}

/** Header cells as column names: blanks get `column_N`, repeats get `_2`, `_3`. */
function uniqueNames(cells: unknown[]): string[] {
  const seen = new Map<string, number>();
  return cells.map((cell, i) => {
    const name =
      cell === null || cell === undefined || String(cell as string).trim() === ""
        ? `column_${i + 1}`
        : String(cell as string).trim();
    const count = (seen.get(name) ?? 0) + 1;
    seen.set(name, count);
    return count > 1 ? `${name}_${count}` : name;
  });
}

const RESERVED = new Set(
  "break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof new null return super switch this throw true try typeof var void while with yield let static implements interface package private protected public await".split(
    " ",
  ),
);

/** File name → a name usable in `import { name } from "playground"`. */
export function identifier(text: string): string {
  let name = text.replace(/[^A-Za-z0-9_$]+/g, "_").replace(/^_+|_+$/g, "") || "data";
  if (/^[0-9]/.test(name)) name = `_${name}`;
  return RESERVED.has(name) ? `${name}_data` : name;
}
