<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown } from "@lucide/vue";
import {
  columnResizingFeature,
  columnSizingFeature,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  tableFeatures,
  useTable,
  type ColumnDef,
} from "@tanstack/vue-table";
import { useVirtualizer } from "@tanstack/vue-virtual";
import { computed, ref } from "vue";
import type { ColumnData, DataFrame } from "arrow-frame-ts";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

const props = defineProps<{
  frame: DataFrame<Record<string, ColumnData>> | undefined;
  loading?: boolean;
}>();

const ROW_HEIGHT = 28;

/** One grid row: the frame row it shows. Cells read straight from the column vectors. */
interface GridRow {
  i: number;
}

interface Column {
  name: string;
  type: string;
  numeric: boolean;
  get(row: number): unknown;
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric },
  columnSizingFeature,
  columnResizingFeature,
});

// Reads the frame like any app would: rows() plus each column.
const view = computed(() => {
  const frame = props.frame;
  if (!frame) return { rows: [] as GridRow[], columns: [] as Column[], total: 0, error: "" };

  try {
    const rows = Array.from(frame.rows(), (i) => ({ i }));
    const columns = Object.entries(frame.cols).map(([name, accessor]) =>
      toColumn(name, accessor().data),
    );
    return { rows, columns, total: frame.rowCount, error: "" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { rows: [] as GridRow[], columns: [] as Column[], total: 0, error: message };
  }
});

function toColumn(name: string, data: unknown): Column {
  const vector = data as
    | { get?: (i: number) => unknown; type?: { toString(): string } }
    | undefined;

  if (typeof vector?.get === "function") {
    const type = vector.type?.toString() ?? "vector";
    return { name, type, numeric: /int|float|decimal/i.test(type), get: (row) => vector.get!(row) };
  }

  if (ArrayBuffer.isView(data) || Array.isArray(data)) {
    const items = data as unknown as ArrayLike<unknown>;
    const type = data.constructor.name;
    return { name, type, numeric: type !== "Array", get: (row) => items[row] };
  }

  return { name, type: typeof data, numeric: false, get: () => data };
}

const columnInfo = computed(() => new Map(view.value.columns.map((c) => [c.name, c])));

const columns = computed(() =>
  view.value.columns.map((col): ColumnDef<typeof features, GridRow, unknown> => ({
    id: col.name,
    header: col.name,
    accessorFn: (row) => col.get(row.i),
    size: 150,
    minSize: 60,
    sortUndefined: "last",
  })),
);

const table = useTable<typeof features, GridRow>({
  features,
  columns,
  data: computed(() => view.value.rows),
  columnResizeMode: "onChange",
});

const rows = computed(() => table.getRowModel().rows);
const scrollEl = ref<HTMLElement | null>(null);

const virtualizer = useVirtualizer(
  computed(() => ({
    count: rows.value.length,
    getScrollElement: () => scrollEl.value,
    estimateSize: () => ROW_HEIGHT,
    overscan: 12,
  })),
);

const items = computed(() => virtualizer.value.getVirtualItems());
const padTop = computed(() => items.value[0]?.start ?? 0);
const padBottom = computed(() => {
  const last = items.value.at(-1);
  return last ? virtualizer.value.getTotalSize() - last.end : 0;
});

const ROW_NUMBER_WIDTH = 64;
const tableWidth = computed(() => table.getTotalSize() + ROW_NUMBER_WIDTH);

function format(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? value.toLocaleString()
      : value.toLocaleString(undefined, { maximumFractionDigits: 4 });
  }
  if (typeof value === "bigint") return value.toLocaleString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value as string | boolean);
}

function bindResize(el: unknown, handler: (event: unknown) => void) {
  if (!(el instanceof HTMLElement) || el.dataset.bound) return;
  el.dataset.bound = "1";
  // The shipped handler tells touch from mouse, so wire both.
  el.addEventListener("mousedown", handler);
  el.addEventListener("touchstart", handler, { passive: true });
}
</script>

<template>
  <section class="results" aria-label="Results">
    <div v-if="loading" class="flex flex-col gap-2 p-4" aria-busy="true">
      <p class="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Running main.ts…
      </p>
      <Skeleton class="h-6 w-full" />
      <Skeleton v-for="i in 8" :key="i" class="h-4 w-full" />
    </div>
    <p v-else-if="!frame" class="empty">Export a DataFrame to see its rows here.</p>
    <p v-else-if="view.error" class="empty err">{{ view.error }}</p>

    <template v-else>
      <header>
        <span class="title">Results</span>
        <span>
          {{ view.rows.length.toLocaleString() }} rows
          <template v-if="view.rows.length !== view.total"
            >of {{ view.total.toLocaleString() }}</template
          >
          · {{ view.columns.length }} columns
        </span>
        <span class="hint"
          >Click a header to sort, Shift+click to add a sort, drag its edge to resize</span
        >
      </header>

      <div ref="scrollEl" class="scroll">
        <table :style="{ width: `${tableWidth}px` }">
          <colgroup>
            <col :style="{ width: `${ROW_NUMBER_WIDTH}px` }" />
            <col
              v-for="header in table.getFlatHeaders()"
              :key="header.id"
              :style="{ width: `${header.getSize()}px` }"
            />
          </colgroup>
          <thead>
            <tr v-for="group in table.getHeaderGroups()" :key="group.id">
              <th class="idx" scope="col">#</th>
              <th
                v-for="header in group.headers"
                :key="header.id"
                scope="col"
                :class="{ num: columnInfo.get(header.id)?.numeric }"
                :aria-sort="
                  header.column.getIsSorted() === 'asc'
                    ? 'ascending'
                    : header.column.getIsSorted() === 'desc'
                      ? 'descending'
                      : 'none'
                "
              >
                <button
                  type="button"
                  class="sort"
                  @click="header.column.getToggleSortingHandler()?.($event)"
                >
                  <span class="name">{{ header.id }}</span>
                  <ArrowUp v-if="header.column.getIsSorted() === 'asc'" class="icon on" />
                  <ArrowDown v-else-if="header.column.getIsSorted() === 'desc'" class="icon on" />
                  <ArrowUpDown v-else class="icon" />
                </button>
                <span class="type">{{ columnInfo.get(header.id)?.type }}</span>
                <span
                  :ref="(el) => bindResize(el, header.getResizeHandler())"
                  class="resizer"
                  :class="{ active: header.column.getIsResizing() }"
                  role="separator"
                  :aria-label="`Resize ${header.id}`"
                ></span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="padTop > 0" aria-hidden="true">
              <td
                :colspan="view.columns.length + 1"
                :style="{ height: `${padTop}px`, padding: 0, border: 0 }"
              ></td>
            </tr>
            <tr v-for="item in items" :key="item.index">
              <td class="idx">{{ (item.index + 1).toLocaleString() }}</td>
              <td
                v-for="cell in rows[item.index]!.getAllCells()"
                :key="cell.id"
                :class="{
                  num: columnInfo.get(cell.column.id)?.numeric,
                  null: cell.getValue() == null,
                }"
              >
                {{ format(cell.getValue()) }}
              </td>
            </tr>
            <tr v-if="padBottom > 0" aria-hidden="true">
              <td
                :colspan="view.columns.length + 1"
                :style="{ height: `${padBottom}px`, padding: 0, border: 0 }"
              ></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>

<style scoped>
.results {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--background);
  color: var(--foreground);
  font-size: 13px;
  line-height: 1.4;
}

header {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  flex-shrink: 0;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  color: var(--muted-foreground);
  font-size: 12px;
}

header .title {
  color: var(--foreground);
  font-weight: 500;
}

header .hint {
  margin-left: auto;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

table {
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0;
  font-variant-numeric: tabular-nums;
}

th,
td {
  height: 28px;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  border-right: 1px solid var(--border);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: left;
}

th {
  position: sticky;
  top: 0;
  z-index: 1;
  height: auto;
  padding: 6px 12px;
  background: var(--muted);
  font-weight: 500;
}

.sort {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.num .sort {
  justify-content: flex-end;
}

.sort:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

.sort .name {
  overflow: hidden;
  text-overflow: ellipsis;
}

.icon {
  width: 12px;
  height: 12px;
  flex-shrink: 0;
  opacity: 0.35;
}

.icon.on {
  opacity: 1;
}

th .type {
  display: block;
  color: var(--muted-foreground);
  font:
    11px ui-monospace,
    Consolas,
    monospace;
}

.resizer {
  position: absolute;
  top: 0;
  right: 0;
  width: 6px;
  height: 100%;
  cursor: col-resize;
  touch-action: none;
  user-select: none;
}

.resizer:hover,
.resizer.active {
  background: #ca8a04;
}

.num {
  text-align: right;
  font-family: ui-monospace, Consolas, monospace;
}

th.num {
  font-family: inherit;
}

.idx {
  position: sticky;
  left: 0;
  background: var(--muted);
  color: var(--muted-foreground);
  text-align: right;
  font-family: ui-monospace, Consolas, monospace;
}

th.idx {
  z-index: 2;
}

.null {
  color: var(--muted-foreground);
  font-style: italic;
}

tbody tr:hover td:not(.idx) {
  background: #fefce8;
}

.empty {
  margin: 0;
  padding: 16px;
  color: var(--muted-foreground);
}

.err {
  color: #b91c1c;
  white-space: pre-wrap;
}
</style>
