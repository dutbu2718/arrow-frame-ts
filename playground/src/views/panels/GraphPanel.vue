<script setup lang="ts">
import { Graph, layout } from "@dagrejs/dagre";
import { Background } from "@vue-flow/background";
import { Controls } from "@vue-flow/controls";
import { Handle, Panel, Position, VueFlow, useVueFlow, type Edge, type Node } from "@vue-flow/core";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import "@vue-flow/controls/dist/style.css";
import { ArrowUpDown, Columns3, Database, Filter, Rows3, type LucideIcon } from "@lucide/vue";
import { computed, ref, watch } from "vue";
import { Spinner } from "@/components/ui/spinner";
import { loading, recorderTick, result } from "@/editor/store";
import { formatBytes, getRecorder } from "arrow-frame-ts/devtools";
import type { AccessorNode } from "arrow-frame-ts/devtools";

defineProps<{ params?: unknown }>();

const W = 190;
const H = 66;

type Frame = NonNullable<typeof result.value>;

/** Plain display data: Vue Flow makes node data reactive, which recorder objects (WeakRef, Set) must not be. */
interface NodeData {
  label: string;
  kind: string;
  line2: string;
  line3: string;
  state: "computed" | "lazy" | "source" | "failed";
  eager: boolean;
  own: boolean;
}

const recorder = getRecorder();
const { fitView } = useVueFlow("dependency-graph");
const selected = ref<number>();
const stepIndex = ref<number>();

// The exported frame and the steps that built it, first step first.
const chain = computed(() => {
  const list: Frame[] = [];
  for (let f: Frame | undefined = result.value; f; f = f.step.parent as Frame | undefined)
    list.unshift(f);
  return list;
});
const frame = computed(() => chain.value[stepIndex.value ?? chain.value.length - 1]);

watch(result, () => {
  stepIndex.value = undefined;
  selected.value = undefined;
});

/** One icon per accessor kind, shared by nodes and the details card. */
const KIND_ICON: Record<string, LucideIcon> = {
  source: Database,
  column: Columns3,
  keep: Filter,
  indices: ArrowUpDown,
  rows: Rows3,
};

const label = (n: AccessorNode) => (n.kind === "column" || n.kind === "source" ? n.name : n.kind);
const ms = (v: number) => (v < 1 ? "<1 ms" : `${v.toFixed(1)} ms`);

function toData(n: AccessorNode, own: boolean): NodeData {
  const lazy = n.state === "declared";
  return {
    label: label(n),
    kind: n.kind,
    state:
      n.state === "failed" ? "failed" : n.kind === "source" ? "source" : lazy ? "lazy" : "computed",
    line2: lazy
      ? n.kind === "source"
        ? "not read yet"
        : "never needed"
      : n.state === "failed"
        ? "failed"
        : `${ms(n.ms)} · ${formatBytes(n.bytes)}`,
    line3: n.eager ? "computed during an operation" : `runs ${n.runs} · hits ${n.hits}`,
    eager: Boolean(n.eager),
    own,
  };
}

const view = computed(() => {
  void recorderTick.value; // refresh as accessors compute

  const id = frame.value ? recorder.idOf(frame.value) : undefined;
  const record = id === undefined ? undefined : recorder.frames.get(id);
  if (!record)
    return { nodes: [] as Node<NodeData>[], edges: [] as Edge[], accessors: [] as AccessorNode[] };

  const own = new Set([...Object.values(record.cols), record.keep, record.indices, record.rows]);
  const accessors = recorder.graph(record);

  const g = new Graph();
  g.setGraph({ rankdir: "LR", nodesep: 14, ranksep: 56 });
  g.setDefaultEdgeLabel(() => ({}));
  accessors.forEach((n) => g.setNode(String(n.id), { width: W, height: H }));

  const edges: Edge[] = [];
  for (const n of accessors) {
    for (const dep of n.deps) {
      if (!g.hasNode(String(dep))) continue;
      g.setEdge(String(dep), String(n.id));
      edges.push({ id: `${dep}-${n.id}`, source: String(dep), target: String(n.id) });
    }
  }

  layout(g);

  const nodes = accessors.map((n): Node<NodeData> => {
    const p = g.node(String(n.id));
    return {
      id: String(n.id),
      type: "accessor",
      position: { x: p.x - W / 2, y: p.y - H / 2 },
      data: toData(n, own.has(n.id)),
    };
  });

  return { nodes, edges, accessors };
});

const summary = computed(() => {
  const own = view.value.accessors.filter((n) => n.kind !== "source");
  const computed = own.filter((n) => n.state === "computed");
  const bytes = computed.reduce((s, n) => s + (n.bytes ?? 0), 0);
  return `${computed.length} of ${own.length} computed · ${formatBytes(bytes)} owned`;
});

const details = computed(() => {
  void recorderTick.value;
  const node = selected.value === undefined ? undefined : recorder.nodes.get(selected.value);
  if (!node) return undefined;

  const name = (id: number | undefined) => {
    if (id === undefined || id === 0) return "the app";
    const n = recorder.nodes.get(id);
    return n ? label(n) : "freed";
  };

  return {
    title: label(node),
    kind: node.kind,
    rows: [
      ["State", node.kind === "source" ? "borrowed from source" : node.state],
      ["Runs", node.runs > 1 ? `${node.runs} (cache missed)` : String(node.runs)],
      ["Cache hits", String(node.hits)],
      ["Time", node.runs ? ms(node.ms) : "–"],
      ["Memory", node.state === "computed" ? formatBytes(node.bytes) : "–"],
      ["Pulled by", node.pulledBy === undefined ? "–" : name(node.pulledBy)],
      ["Reads", [...node.deps].map(name).join(", ") || "–"],
      [
        "Read by",
        view.value.accessors
          .filter((n) => n.deps.has(node.id))
          .map(label)
          .join(", ") || "–",
      ],
      ...(node.eager ? [["Lazy", "No: it ran while an operation was building its frame"]] : []),
      ...(node.error ? [["Error", node.error]] : []),
    ] as [string, string][],
  };
});

const STATE_CLASS: Record<NodeData["state"], string> = {
  computed: "border-yellow-600 bg-yellow-50",
  lazy: "border-dashed border-neutral-400 bg-white text-neutral-500",
  source: "border-neutral-300 bg-neutral-100",
  failed: "border-red-500 bg-red-50",
};
</script>

<template>
  <div class="h-full bg-neutral-50">
    <p v-if="loading" class="flex items-center gap-2 p-4 text-sm text-muted-foreground">
      <Spinner /> Building the graph…
    </p>
    <p v-else-if="!frame" class="p-4 text-sm text-muted-foreground">
      Export a DataFrame to see its dependency graph.
    </p>

    <VueFlow
      v-else
      id="dependency-graph"
      :nodes="view.nodes"
      :edges="view.edges"
      :nodes-draggable="false"
      :nodes-connectable="false"
      :min-zoom="0.2"
      fit-view-on-init
      @node-click="({ node }) => (selected = Number(node.id))"
      @pane-click="selected = undefined"
      @nodes-initialized="fitView({ padding: 0.15 })"
    >
      <template #node-accessor="{ data, selected: isSelected }">
        <div
          class="rounded-md border px-2.5 py-1.5 text-xs leading-snug shadow-sm"
          :class="[
            STATE_CLASS[(data as NodeData).state],
            (data as NodeData).eager && 'ring-2 ring-orange-500',
            !(data as NodeData).own && 'opacity-60',
            isSelected && 'ring-2 ring-neutral-900',
          ]"
          :style="{ width: `${W}px`, height: `${H}px` }"
        >
          <Handle type="target" :position="Position.Left" class="!border-0 !bg-neutral-400" />
          <div class="flex items-center gap-1.5">
            <component
              :is="KIND_ICON[(data as NodeData).kind]"
              class="size-3.5 shrink-0 text-neutral-500"
              aria-hidden="true"
            />
            <span class="truncate text-[13px] font-semibold text-neutral-900">{{
              (data as NodeData).label
            }}</span>
            <span class="text-neutral-500">{{ (data as NodeData).kind }}</span>
          </div>
          <div class="truncate text-neutral-600">{{ (data as NodeData).line2 }}</div>
          <div
            class="truncate"
            :class="(data as NodeData).eager ? 'text-orange-600' : 'text-neutral-500'"
          >
            {{ (data as NodeData).line3 }}
          </div>
          <Handle type="source" :position="Position.Right" class="!border-0 !bg-neutral-400" />
        </div>
      </template>

      <Panel
        position="top-left"
        class="flex items-center gap-2 rounded-md border bg-white px-2 py-1 text-xs shadow-sm"
      >
        <label class="sr-only" for="graph-step">Frame</label>
        <select
          id="graph-step"
          v-model.number="stepIndex"
          class="max-w-48 truncate bg-transparent font-mono"
        >
          <option :value="undefined">{{ chain.at(-1)?.step.op }} (export)</option>
          <option v-for="(f, i) in chain.slice(0, -1)" :key="i" :value="i">{{ f.step.op }}</option>
        </select>
        <span class="text-muted-foreground">{{ summary }}</span>
      </Panel>

      <Panel
        v-if="details"
        position="top-right"
        class="w-64 rounded-md border bg-white p-3 text-xs shadow-sm"
        aria-live="polite"
      >
        <h3 class="mb-2 flex items-center gap-1.5 text-sm font-semibold">
          <component
            :is="KIND_ICON[details.kind]"
            class="size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          {{ details.title }}
          <span class="font-normal text-muted-foreground">{{ details.kind }}</span>
        </h3>
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
          <template v-for="[term, value] in details.rows" :key="term">
            <dt class="text-muted-foreground">{{ term }}</dt>
            <dd class="break-words" :class="term === 'Error' && 'text-red-600'">{{ value }}</dd>
          </template>
        </dl>
      </Panel>

      <Panel position="bottom-left" class="flex gap-3 text-[11px] text-muted-foreground">
        <span
          ><i
            class="mr-1 inline-block size-2.5 rounded-sm border border-yellow-600 bg-yellow-50"
          ></i
          >computed</span
        >
        <span
          ><i
            class="mr-1 inline-block size-2.5 rounded-sm border border-dashed border-neutral-400"
          ></i
          >never needed</span
        >
        <span
          ><i
            class="mr-1 inline-block size-2.5 rounded-sm border border-neutral-300 bg-neutral-100"
          ></i
          >source</span
        >
        <span
          ><i class="mr-1 inline-block size-2.5 rounded-sm border border-red-500 bg-red-50"></i
          >failed</span
        >
        <span
          ><i class="mr-1 inline-block size-2.5 rounded-sm ring-2 ring-orange-500"></i>not
          lazy</span
        >
      </Panel>

      <Background />
      <Controls position="bottom-right" :show-interactive="false" />
    </VueFlow>
  </div>
</template>
