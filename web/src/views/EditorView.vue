<script setup lang="ts">
import { LayoutGrid, Play, Plus, RotateCcw } from "@lucide/vue";
import { DockviewVue, themeLight, type DockviewApi, type DockviewReadyEvent } from "dockview-vue";
import "dockview-vue/dist/styles/dockview.css";
import { computed, ref } from "vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playground, status, usePlayground } from "@/editor/store";
import DataPanel from "./panels/DataPanel.vue";
import EditorPanel from "./panels/EditorPanel.vue";
import GraphPanel from "./panels/GraphPanel.vue";
import ResultsPanel from "./panels/ResultsPanel.vue";

const LAYOUT_KEY = "arrow-frame-ts.layout";

// Rendered through the `panel-<id>` slots below.
const PANELS = {
  editor: { title: "main.ts" },
  results: { title: "Results" },
  graph: { title: "Graph" },
  data: { title: "Data" },
} as const;

type PanelId = keyof typeof PANELS;

let api: DockviewApi | undefined;
const open = ref<string[]>([]);
const closed = computed(() => (Object.keys(PANELS) as PanelId[]).filter((id) => !open.value.includes(id)));

function add(id: PanelId, position?: Parameters<DockviewApi["addPanel"]>[0]["position"]) {
  api?.addPanel({ id, component: id, title: PANELS[id].title, position });
}

/** DuckDB UI-like: data on the left, code on top, results beside the graph below. */
function defaultLayout() {
  if (!api) return;
  api.clear();
  add("editor");
  api.addPanel({
    id: "data",
    component: "data",
    title: PANELS.data.title,
    position: { referencePanel: "editor", direction: "left" },
    initialWidth: 260,
  });
  add("results", { referencePanel: "editor", direction: "below" });
  add("graph", { referencePanel: "results", direction: "right" });
}

function save() {
  try {
    if (api) localStorage.setItem(LAYOUT_KEY, JSON.stringify(api.toJSON()));
  } catch {
    // Layout not remembered; it still works.
  }
}

function onReady(event: DockviewReadyEvent) {
  api = event.api;

  try {
    const saved = localStorage.getItem(LAYOUT_KEY);
    if (saved) api.fromJSON(JSON.parse(saved));
  } catch {
    // Unreadable layout (e.g. from an older version): fall back to the default.
  }
  if (api.panels.length === 0) defaultLayout();

  const sync = () => (open.value = api!.panels.map((p) => p.id));
  sync();
  api.onDidAddPanel(sync);
  api.onDidRemovePanel(sync);
  api.onDidLayoutChange(save);

  void usePlayground();
}

function resetLayout() {
  defaultLayout();
  save();
}

function reopen(id: PanelId) {
  add(id);
}
</script>

<template>
  <div class="flex h-svh flex-col bg-background text-foreground">
    <header class="flex h-12 shrink-0 items-center gap-2 border-b px-4">
      <span class="font-semibold">arrow-frame-ts</span>
      <Badge variant="secondary">playground</Badge>

      <Button v-for="id in closed" :key="id" size="sm" variant="ghost" @click="reopen(id)">
        <Plus />
        {{ PANELS[id].title }}
      </Button>

      <span class="ml-auto truncate text-sm text-muted-foreground" aria-live="polite">{{ status }}</span>
      <Button size="sm" variant="ghost" title="Restore the default panel layout" @click="resetLayout">
        <LayoutGrid />
        Reset layout
      </Button>
      <Button size="sm" variant="ghost" :disabled="!playground" @click="playground?.reset()">
        <RotateCcw />
        Reset code
      </Button>
      <Button size="sm" :disabled="!playground" @click="playground?.run()">
        <Play />
        Run
        <kbd class="ml-1 text-xs opacity-60">Ctrl ⏎</kbd>
      </Button>
    </header>

    <DockviewVue class="min-h-0 flex-1" :theme="themeLight" @ready="onReady">
      <template #panel-editor><EditorPanel /></template>
      <template #panel-results><ResultsPanel /></template>
      <template #panel-graph><GraphPanel /></template>
      <template #panel-data><DataPanel /></template>
    </DockviewVue>
  </div>
</template>
