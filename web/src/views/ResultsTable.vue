<script setup lang="ts">
import { useVirtualizer } from "@tanstack/vue-virtual";
import { computed, ref } from "vue";
import type { ColumnData, DataFrame } from "../packages/arrow-frame-ts/core/data-frame";

const props = defineProps<{ frame: DataFrame<Record<string, ColumnData>> | undefined }>();

const ROW_HEIGHT = 28;

interface Column {
  name: string;
  type: string;
  numeric: boolean;
  get(row: number): unknown;
}

// Reads the frame like any app would: rows() plus each column. Cells are read only when visible.
const view = computed(() => {
  const frame = props.frame;
  if (!frame) return { rows: new Uint32Array(0), columns: [] as Column[], total: 0, error: "" };

  try {
    const rows = frame.rows();
    const columns = Object.entries(frame.cols).map(([name, accessor]) => toColumn(name, accessor().data));
    return { rows, columns, total: frame.rowCount, error: "" };
  } catch (error) {
    return { rows: new Uint32Array(0), columns: [] as Column[], total: 0, error: error instanceof Error ? error.message : String(error) };
  }
});

function toColumn(name: string, data: unknown): Column {
  const vector = data as { get?: (i: number) => unknown; type?: { toString(): string } } | undefined;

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

const scrollEl = ref<HTMLElement | null>(null);

const virtualizer = useVirtualizer(
  computed(() => ({
    count: view.value.rows.length,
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

function format(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number") {
    return Number.isInteger(value) ? value.toLocaleString() : value.toLocaleString(undefined, { maximumFractionDigits: 4 });
  }
  if (typeof value === "bigint") return value.toLocaleString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return String(value as string | boolean);
}
</script>

<template>
  <section class="results" aria-label="Results">
    <p v-if="!frame" class="empty">Export a DataFrame to see its rows here.</p>
    <p v-else-if="view.error" class="empty err">{{ view.error }}</p>

    <template v-else>
      <header>
        <span class="title">Results</span>
        <span>
          {{ view.rows.length.toLocaleString() }} rows
          <template v-if="view.rows.length !== view.total">of {{ view.total.toLocaleString() }}</template>
          · {{ view.columns.length }} columns
        </span>
      </header>
      <div ref="scrollEl" class="scroll">
        <table>
          <thead>
            <tr>
              <th class="idx" scope="col">#</th>
              <th v-for="col in view.columns" :key="col.name" scope="col" :class="{ num: col.numeric }">
                <span class="name">{{ col.name }}</span>
                <span class="type">{{ col.type }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="padTop > 0" aria-hidden="true">
              <td :colspan="view.columns.length + 1" :style="{ height: `${padTop}px`, padding: 0, border: 0 }"></td>
            </tr>
            <tr v-for="item in items" :key="item.index">
              <td class="idx">{{ (item.index + 1).toLocaleString() }}</td>
              <td
                v-for="col in view.columns"
                :key="col.name"
                :class="{ num: col.numeric, null: col.get(view.rows[item.index]!) == null }"
              >
                {{ format(col.get(view.rows[item.index]!)) }}
              </td>
            </tr>
            <tr v-if="padBottom > 0" aria-hidden="true">
              <td :colspan="view.columns.length + 1" :style="{ height: `${padBottom}px`, padding: 0, border: 0 }"></td>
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

.scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

table {
  border-collapse: separate;
  border-spacing: 0;
  font-variant-numeric: tabular-nums;
  min-width: 100%;
}

th,
td {
  height: 28px;
  padding: 0 12px;
  border-bottom: 1px solid var(--border);
  border-right: 1px solid var(--border);
  white-space: nowrap;
  max-width: 280px;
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

th .name {
  display: block;
}

th .type {
  display: block;
  color: var(--muted-foreground);
  font: 11px ui-monospace, Consolas, monospace;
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
