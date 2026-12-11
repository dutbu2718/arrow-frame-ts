<script setup lang="ts">
import { Check, Columns3, Copy, Plus, Table2, Upload } from "@lucide/vue";
import { useClipboard } from "@vueuse/core";
import { computed, ref } from "vue";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { importFiles, loading, recorderTick, result, sources } from "@/editor/store";
import ImportButton from "../ImportButton.vue";
import { formatBytes, getRecorder } from "arrow-frame-ts/devtools";

defineProps<{ params?: unknown }>();

type Frame = NonNullable<typeof result.value>;

interface ColumnInfo {
  name: string;
  /** Arrow type once computed; never computed here, so the panel cannot break laziness. */
  type?: string;
  state: "lazy" | "computed" | "failed" | "source";
  bytes?: number;
  added: boolean;
}

const recorder = getRecorder();

const { copy, copied, text: copiedText } = useClipboard({ legacy: true });
const importLine = (s: { name: string; module: string }) =>
  `import { ${s.name} } from "${s.module}";`;

const dragging = ref(false);

function onDrop(event: DragEvent) {
  dragging.value = false;
  const files = event.dataTransfer?.files;
  if (files?.length) void importFiles([...files]);
}

function describe(accessor: object): Omit<ColumnInfo, "name" | "added"> {
  const id = recorder.idOf(accessor);
  const node = id === undefined ? undefined : recorder.nodes.get(id);
  if (!node || node.state === "declared")
    return { state: node?.kind === "source" ? "source" : "lazy" };
  if (node.state === "failed") return { state: "failed" };

  const data = (node.value?.deref() as { data?: unknown } | undefined)?.data as
    | { type?: { toString(): string }; constructor?: { name: string } }
    | undefined;
  const type = data?.type?.toString() ?? data?.constructor?.name;
  return { state: node.kind === "source" ? "source" : "computed", type, bytes: node.bytes };
}

function visibleRows(frame: Frame): number | undefined {
  const id = recorder.idOf(frame.rows);
  const rows = id === undefined ? undefined : recorder.nodes.get(id)?.value?.deref();
  return rows instanceof Uint32Array ? rows.length : undefined;
}

// The exported frame and every step that built it, first step first.
const steps = computed(() => {
  void recorderTick.value; // re-read state as columns compute

  const chain: Frame[] = [];
  for (let f: Frame | undefined = result.value; f; f = f.step.parent as Frame | undefined)
    chain.unshift(f);

  return chain.map((frame, i) => {
    const previous = chain[i - 1];
    return {
      op: frame.step.op,
      rowCount: frame.rowCount,
      visible: visibleRows(frame),
      exported: i === chain.length - 1,
      columns: Object.entries(frame.cols).map(([name, accessor]): ColumnInfo => ({
        name,
        added: previous !== undefined && !(name in previous.cols),
        ...describe(accessor),
      })),
    };
  });
});

const STATE_LABEL = { lazy: "lazy", failed: "failed", computed: "", source: "" } as const;
</script>

<template>
  <aside
    class="h-full overflow-auto bg-neutral-50 p-3 text-sm"
    :class="{ 'outline-2 -outline-offset-4 outline-dashed outline-ring': dragging }"
    aria-label="Data structures"
    @dragover.prevent="dragging = true"
    @dragleave.self="dragging = false"
    @drop.prevent="onDrop"
  >
    <h2 class="mb-1 px-2 text-xs font-medium text-muted-foreground">Frames in main.ts</h2>
    <div v-if="loading" class="flex flex-col gap-1.5 px-2 py-1" aria-busy="true">
      <Skeleton v-for="i in 4" :key="i" class="h-7 w-full" />
    </div>
    <p v-else-if="steps.length === 0" class="px-2 py-1 text-xs text-muted-foreground">
      Export a DataFrame to see its structure.
    </p>

    <details v-for="(step, i) in steps" :key="i" class="mb-1 rounded-md" :open="step.exported">
      <summary
        class="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-neutral-100"
      >
        <Table2 class="size-4 shrink-0 text-muted-foreground" />
        <span class="truncate font-mono text-xs">{{ step.op }}</span>
        <span v-if="step.exported" class="rounded bg-yellow-100 px-1.5 text-[11px] text-yellow-900"
          >export</span
        >
        <span class="ml-auto shrink-0 text-xs text-muted-foreground">
          <template v-if="step.visible !== undefined && step.visible !== step.rowCount">
            {{ step.visible.toLocaleString() }} of
          </template>
          {{ step.rowCount.toLocaleString() }} rows
        </span>
      </summary>

      <ul class="mt-1 mb-2 ml-4 border-l pl-2">
        <li v-for="col in step.columns" :key="col.name" class="flex items-center gap-2 px-1 py-1">
          <Columns3 class="size-3.5 shrink-0 text-muted-foreground" />
          <span class="truncate" :class="{ 'font-medium': col.added }">{{ col.name }}</span>
          <Plus
            v-if="col.added"
            class="size-3 shrink-0 text-yellow-600"
            aria-label="Added in this step"
          />
          <span
            class="ml-auto shrink-0 font-mono text-xs"
            :class="col.state === 'failed' ? 'text-red-600' : 'text-muted-foreground'"
            :title="col.bytes !== undefined ? formatBytes(col.bytes) : undefined"
          >
            {{ col.type ?? STATE_LABEL[col.state] }}
          </span>
        </li>
      </ul>
    </details>

    <div class="mt-4 mb-1 flex items-center px-2">
      <h2 class="text-xs font-medium text-muted-foreground">Data sources</h2>
      <ImportButton>
        <Button
          size="sm"
          variant="ghost"
          class="ml-auto h-7 text-xs"
          title="Import CSV or Excel (.xlsx), or drop files here"
        >
          <Upload />
          Import
        </Button>
      </ImportButton>
    </div>
    <div v-for="source in sources" :key="source.name" class="mb-2">
      <div class="flex items-center gap-2 px-2 py-1.5">
        <Table2 class="size-4 text-muted-foreground" />
        <span class="font-mono text-xs">{{ source.name }}</span>
        <button
          type="button"
          class="copy"
          :title="`Copy '${source.name}'`"
          :aria-label="`Copy ${source.name}`"
          @click="copy(source.name)"
        >
          <Check v-if="copied && copiedText === source.name" />
          <Copy v-else />
        </button>
        <span class="ml-auto text-xs text-muted-foreground"
          >{{ source.rows.toLocaleString() }} rows</span
        >
      </div>
      <ul class="ml-4 border-l pl-2">
        <li v-for="col in source.columns" :key="col.name" class="flex items-center gap-2 px-1 py-1">
          <Columns3 class="size-3.5 text-muted-foreground" />
          {{ col.name }}
          <span class="ml-auto font-mono text-xs text-muted-foreground">{{ col.type }}</span>
        </li>
      </ul>
      <p v-if="source.about" class="px-2 text-xs text-muted-foreground">{{ source.about }}</p>
      <div class="mt-1 flex items-center gap-1 px-2">
        <code class="truncate text-xs text-muted-foreground">{{ importLine(source) }}</code>
        <button
          type="button"
          class="copy"
          title="Copy import line"
          aria-label="Copy import line"
          @click="copy(importLine(source))"
        >
          <Check v-if="copied && copiedText === importLine(source)" />
          <Copy v-else />
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.copy {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  border-radius: calc(var(--radius) * 0.6);
  color: var(--muted-foreground);
}

.copy:hover {
  background: var(--accent);
  color: var(--foreground);
}

.copy:focus-visible {
  outline: 2px solid var(--ring);
}

.copy svg {
  width: 13px;
  height: 13px;
}
</style>
