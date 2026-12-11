<script setup lang="ts">
import {
  Check,
  Code,
  Copy,
  CornerDownLeft,
  Database,
  FolderCode,
  LayoutGrid,
  Minus,
  Network,
  PanelBottom,
  PanelRight,
  PanelsTopLeft,
  PictureInPicture2,
  Play,
  Plus,
  RotateCcw,
  Rows3,
  Sheet,
  Table2,
  Upload,
  X,
} from "@lucide/vue";
import { DockviewVue, themeLight, type DockviewApi, type DockviewReadyEvent } from "dockview-vue";
import "dockview-vue/dist/styles/dockview.css";
import { useClipboard } from "@vueuse/core";
import { reactive, ref, watch } from "vue";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import {
  currentWorkspace,
  deleteWorkspace,
  newWorkspace,
  playground,
  resetWorkspace,
  runWorkspace,
  selectWorkspace,
  sources,
  status,
  usePlayground,
  workspaces,
} from "@/editor/store";
import DataPanel from "./panels/DataPanel.vue";
import EditorPanel from "./panels/EditorPanel.vue";
import GraphPanel from "./panels/GraphPanel.vue";
import ResultsPanel from "./panels/ResultsPanel.vue";
import ImportButton from "./ImportButton.vue";

// Bump the version when the default layout changes, so saved old layouts give way to it.
const LAYOUT_KEY = "arrow-frame-ts.layout.v7";

// Rendered through the `panel-<id>` slots below.
const PANELS = {
  editor: { title: "main.ts", icon: Code },
  results: { title: "Results", icon: Table2 },
  graph: { title: "Graph", icon: Network },
  data: { title: "Data", icon: Rows3 },
} as const;

type PanelId = keyof typeof PANELS;
type Position = Parameters<DockviewApi["addPanel"]>[0]["position"];

let api: DockviewApi | undefined;
/** Shown means open and not collapsed. */
const shown = reactive<Record<PanelId, boolean>>({
  editor: false,
  results: false,
  graph: false,
  data: false,
});
const active = ref<string>();

// Copy a data source name to paste into the code.
const { copy, copied, text: copiedText } = useClipboard({ legacy: true });

// Where a panel goes when added, next to the panel it sits by.
const HOME: Partial<
  Record<PanelId, { referencePanel?: PanelId; direction: "below" | "within" | "right" }>
> = {
  results: { referencePanel: "editor", direction: "below" },
  // Same pane as results, as a tab: you check one or the other while writing. Float it from its tab bar.
  graph: { referencePanel: "results", direction: "within" },
  data: { direction: "right" },
};

function add(id: PanelId) {
  const home = HOME[id];
  // Fall back to the default spot when the panel it sits next to is closed.
  const position = home?.referencePanel && !api?.getPanel(home.referencePanel) ? undefined : home;
  api?.addPanel({
    id,
    component: id,
    title: PANELS[id].title,
    position: position as Position,
    initialWidth: id === "data" ? 300 : undefined,
  });
}

/** Code on top, results and graph as tabs below it, data structures on the right. */
function defaultLayout() {
  if (!api) return;
  api.clear();
  add("editor");
  add("results");
  add("graph");
  add("data");
  api.getPanel("results")?.api.setActive();
}

/** Panels whose pane is minimized, for the tray under the workspace. */
const minimized = ref<PanelId[]>([]);
/** Bumped on every layout change so the tab-bar buttons re-read float/dock state. */
const layoutTick = ref(0);

function sync() {
  if (!api) return;
  for (const id of Object.keys(PANELS) as PanelId[]) {
    const panel = api.getPanel(id);
    shown[id] = !!panel && panel.group.api.isVisible;
  }
  minimized.value = (Object.keys(PANELS) as PanelId[]).filter(
    (id) => api!.getPanel(id) && !shown[id],
  );
  active.value = api.activePanel?.id;
  layoutTick.value++;
}

// Side a floating pane docks back to, by the panel it holds.
const DOCK_SIDE: Record<PanelId, "left" | "right" | "bottom"> = {
  editor: "left",
  results: "bottom",
  graph: "bottom",
  data: "right",
};

type Group = DockviewReadyEvent["api"]["groups"][number];

function isFloatingGroup(group: Group) {
  void layoutTick.value; // re-evaluate in the template after layout changes
  return group.api.location.type === "floating";
}

/** Tab-bar button: float a docked pane as a card, or dock a floating one back into the layout. */
function floatOrDock(group: Group) {
  if (!api) return;
  if (isFloatingGroup(group)) {
    const first = group.panels[0]?.id as PanelId | undefined;
    group.api.moveTo({ position: DOCK_SIDE[first ?? "graph"] });
  } else {
    api.addFloatingGroup(group, { position: { right: 16, bottom: 16 }, width: 520, height: 380 });
  }
  sync();
  save();
}

/** Tab-bar button: hide the pane (keeping its place and size) until restored from the tray. */
function minimize(group: Group) {
  group.api.setVisible(false);
  sync();
  save();
}

// Each workspace has its own set of panels and arrangement, saved under its own key.
const layoutKey = (workspace: string) => `${LAYOUT_KEY}:${workspace}`;
// The workspace whose panels are on screen; saves go to it, even mid-switch.
let shownWorkspace = currentWorkspace.value;
// True while swapping panels, whose clear/load events must not overwrite a saved arrangement.
let loading = false;

function save() {
  if (loading) return;
  try {
    if (api) localStorage.setItem(layoutKey(shownWorkspace), JSON.stringify(api.toJSON()));
  } catch {
    // Layout not remembered; it still works.
  }
}

/** Puts a workspace's own panels on screen: its saved arrangement, or the default for a new one. */
function loadLayout(workspace: string) {
  if (!api) return;
  loading = true;
  shownWorkspace = workspace;
  api.clear();
  try {
    const saved = localStorage.getItem(layoutKey(workspace));
    if (saved) api.fromJSON(JSON.parse(saved));
  } catch {
    // Unreadable layout (e.g. from an older version): fall back to the default.
  }
  if (api.panels.length === 0) defaultLayout();
  loading = false;
  sync();
  save();
}

watch(currentWorkspace, (next) => {
  // The outgoing workspace's arrangement as it was left, unless it was just deleted.
  if (workspaces.value.includes(shownWorkspace)) save();
  loadLayout(next);
});

function removeWorkspace(name: string) {
  if (!deleteWorkspace(name)) return;
  try {
    localStorage.removeItem(layoutKey(name));
  } catch {
    // Leaves an unused saved layout behind; harmless.
  }
}

function onReady(event: DockviewReadyEvent) {
  api = event.api;
  loadLayout(currentWorkspace.value);

  api.onDidAddPanel(sync);
  api.onDidRemovePanel(sync);
  api.onDidActivePanelChange(sync);
  api.onDidLayoutChange(() => {
    sync();
    save();
  });

  void usePlayground();
}

/** Collapse a side pane in place (keeps its size and spot), or bring it back. */
function toggle(id: PanelId) {
  const panel = api?.getPanel(id);
  if (!panel) return add(id);
  panel.group.api.setVisible(!panel.group.api.isVisible);
  sync();
  save();
}

/** Sidebar: bring a panel into view and focus it. */
function reveal(id: PanelId) {
  const panel = api?.getPanel(id);
  if (!panel) return add(id);
  if (!panel.group.api.isVisible) panel.group.api.setVisible(true);
  panel.api.setActive();
  sync();
  save();
}

function resetLayout() {
  defaultLayout();
  sync();
  save();
}
</script>

<template>
  <SidebarProvider class="h-svh min-h-0">
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" class="pointer-events-none">
              <div
                class="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground"
              >
                <Sheet class="size-4" />
              </div>
              <div class="grid flex-1 text-left text-sm leading-tight">
                <span class="truncate font-semibold">arrow-frame-ts</span>
                <span class="truncate text-xs text-muted-foreground">Playground</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Panels</SidebarGroupLabel>
          <SidebarMenu>
            <SidebarMenuItem v-for="(panel, id) in PANELS" :key="id">
              <SidebarMenuButton
                :tooltip="panel.title"
                :is-active="active === id"
                @click="reveal(id)"
              >
                <component :is="panel.icon" />
                <span>{{ panel.title }}</span>
              </SidebarMenuButton>
              <SidebarMenuBadge v-if="!shown[id]">hidden</SidebarMenuBadge>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Data sources</SidebarGroupLabel>
          <ImportButton>
            <SidebarGroupAction title="Import CSV or Excel (.xlsx)">
              <Upload />
              <span class="sr-only">Import CSV or Excel</span>
            </SidebarGroupAction>
          </ImportButton>
          <SidebarMenu>
            <SidebarMenuItem v-for="source in sources" :key="source.name">
              <SidebarMenuButton
                :tooltip="`${source.name}: ${source.columns.map((c) => c.name).join(', ')}`"
                @click="reveal('data')"
              >
                <Database />
                <span>{{ source.name }}</span>
              </SidebarMenuButton>
              <SidebarMenuBadge
                class="group-focus-within/menu-item:opacity-0 group-hover/menu-item:opacity-0"
              >
                {{ source.rows.toLocaleString() }}
              </SidebarMenuBadge>
              <SidebarMenuAction
                show-on-hover
                :title="`Copy '${source.name}'`"
                :aria-label="`Copy ${source.name}`"
                @click="copy(source.name)"
              >
                <Check v-if="copied && copiedText === source.name" />
                <Copy v-else />
              </SidebarMenuAction>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Reset layout" @click="resetLayout">
              <LayoutGrid />
              <span>Reset layout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              tooltip="Reset this workspace's code"
              :disabled="!playground"
              @click="resetWorkspace()"
            >
              <RotateCcw />
              <span>Reset code</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>

    <SidebarInset class="min-h-0 min-w-0">
      <header class="flex h-12 shrink-0 items-center gap-2 border-b px-3">
        <SidebarTrigger />
        <Separator orientation="vertical" class="mx-1 h-4!" />
        <!-- Workspaces: each has its own main.ts, results, graph and data. -->
        <nav class="flex min-w-0 items-center gap-1 overflow-x-auto" aria-label="Workspaces">
          <div
            v-for="name in workspaces"
            :key="name"
            class="group relative flex shrink-0 items-center"
          >
            <button
              type="button"
              class="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              :class="[
                name === currentWorkspace
                  ? 'bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                name !== 'main' && 'pr-7',
              ]"
              :aria-current="name === currentWorkspace ? 'page' : undefined"
              @click="selectWorkspace(name)"
            >
              <FolderCode class="size-3.5" />
              {{ name }}
            </button>
            <button
              v-if="name !== 'main'"
              type="button"
              class="absolute right-1 flex size-5 items-center justify-center rounded text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-background hover:text-foreground focus-visible:opacity-100"
              :title="`Delete workspace ${name}`"
              :aria-label="`Delete workspace ${name}`"
              @click="removeWorkspace(name)"
            >
              <X class="size-3.5" />
            </button>
          </div>
          <Button
            size="icon"
            variant="ghost"
            class="size-8 shrink-0"
            title="New workspace"
            aria-label="New workspace"
            :disabled="!playground"
            @click="newWorkspace()"
          >
            <Plus />
          </Button>
        </nav>

        <span class="ml-auto truncate text-sm text-muted-foreground" aria-live="polite">{{
          status
        }}</span>

        <Button
          size="icon"
          variant="ghost"
          class="size-8"
          :aria-pressed="shown.graph"
          :title="shown.graph ? 'Close graph card' : 'Open graph card'"
          @click="toggle('graph')"
        >
          <Network :class="{ 'opacity-40': !shown.graph }" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          class="size-8"
          :aria-pressed="shown.results"
          :title="shown.results ? 'Collapse results' : 'Show results'"
          @click="toggle('results')"
        >
          <PanelBottom :class="{ 'opacity-40': !shown.results }" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          class="size-8"
          :aria-pressed="shown.data"
          :title="shown.data ? 'Collapse data' : 'Show data'"
          @click="toggle('data')"
        >
          <PanelRight :class="{ 'opacity-40': !shown.data }" />
        </Button>
        <Separator orientation="vertical" class="mx-1 h-4!" />
        <Button size="sm" :disabled="!playground" @click="runWorkspace()">
          <Play />
          Run
          <kbd class="ml-1 inline-flex items-center gap-0.5 text-xs opacity-60"
            >Ctrl <CornerDownLeft class="size-3" aria-label="Enter"
          /></kbd>
        </Button>
      </header>

      <DockviewVue class="workbench min-h-0 flex-1" :theme="themeLight" @ready="onReady">
        <template #panel-editor><EditorPanel /></template>
        <template #panel-results><ResultsPanel /></template>
        <template #panel-graph><GraphPanel /></template>
        <template #panel-data><DataPanel /></template>

        <template #rightHeaderActions="{ group }">
          <div class="flex h-full items-center gap-0.5 px-1">
            <button
              type="button"
              class="pane-action"
              :title="isFloatingGroup(group) ? 'Dock back' : 'Float as a card'"
              :aria-label="isFloatingGroup(group) ? 'Dock back' : 'Float as a card'"
              @click="floatOrDock(group)"
            >
              <PanelsTopLeft v-if="isFloatingGroup(group)" />
              <PictureInPicture2 v-else />
            </button>
            <button
              type="button"
              class="pane-action"
              title="Minimize"
              aria-label="Minimize"
              @click="minimize(group)"
            >
              <Minus />
            </button>
          </div>
        </template>
      </DockviewVue>

      <footer
        v-if="minimized.length"
        class="flex h-9 shrink-0 items-center gap-1.5 border-t bg-muted px-3 text-xs"
      >
        <span class="mr-1 text-muted-foreground">Minimized</span>
        <Button
          v-for="id in minimized"
          :key="id"
          size="sm"
          variant="outline"
          class="h-6 gap-1.5 px-2 text-xs"
          :title="`Restore ${PANELS[id].title}`"
          @click="reveal(id)"
        >
          <component :is="PANELS[id].icon" class="size-3.5" />
          {{ PANELS[id].title }}
        </Button>
      </footer>
    </SidebarInset>
  </SidebarProvider>
</template>

<style>
/* Dockview in the app's shadcn colours instead of its own light theme. */
.workbench .dockview-theme-light,
.workbench.dockview-theme-light {
  --dv-group-view-background-color: var(--background);
  --dv-tabs-and-actions-container-background-color: var(--muted);
  --dv-tabs-and-actions-container-height: 34px;
  --dv-tabs-and-actions-container-font-size: 12px;
  --dv-activegroup-visiblepanel-tab-background-color: var(--background);
  --dv-activegroup-visiblepanel-tab-color: var(--foreground);
  --dv-activegroup-hiddenpanel-tab-background-color: var(--muted);
  --dv-activegroup-hiddenpanel-tab-color: var(--muted-foreground);
  --dv-inactivegroup-visiblepanel-tab-background-color: var(--background);
  --dv-inactivegroup-visiblepanel-tab-color: var(--muted-foreground);
  --dv-inactivegroup-hiddenpanel-tab-background-color: var(--muted);
  --dv-inactivegroup-hiddenpanel-tab-color: var(--muted-foreground);
  --dv-tab-divider-color: var(--border);
  --dv-separator-border: var(--border);
  --dv-paneview-header-border-color: var(--border);
  --dv-sash-color: transparent;
  --dv-active-sash-color: var(--ring);
  --dv-drag-over-background-color: color-mix(in oklch, var(--primary) 8%, transparent);
  --dv-drag-over-border-color: var(--ring);
  --dv-icon-hover-background-color: var(--accent);
  /* The floating graph card. */
  --dv-floating-box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.25), 0 4px 8px -4px rgb(0 0 0 / 0.1);
  --dv-floating-group-border: 1px solid var(--border);
  --dv-border-radius: var(--radius-lg);
  font-family: inherit;
}

/* Float/dock and minimize buttons in each pane's tab bar. */
.pane-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: calc(var(--radius) * 0.6);
  color: var(--muted-foreground);
}

.pane-action:hover {
  background: var(--accent);
  color: var(--foreground);
}

.pane-action:focus-visible {
  outline: 2px solid var(--ring);
}

.pane-action svg {
  width: 14px;
  height: 14px;
}
</style>
