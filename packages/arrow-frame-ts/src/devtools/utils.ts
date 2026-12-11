/** Bytes held by a computed value, or undefined when it cannot be measured. */
export function sizeOf(value: unknown): number | undefined {
  if (value === undefined || value === null) return 0;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (typeof value !== "object") return undefined;
  if ("data" in value) return sizeOf(value.data); // ColumnData
  if ("byteLength" in value && typeof value.byteLength === "number") return value.byteLength; // Arrow Vector
  return undefined;
}

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return "size unknown";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}
