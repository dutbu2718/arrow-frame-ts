import { computed, ref, shallowRef } from "vue";
import { getRecorder } from "arrow-frame-ts/devtools";
import type { Frame, Playground, Source } from "./playground";

const MAIN = "main";
const CURRENT_KEY = "arrow-frame-ts.workspace.v1";

function savedWorkspace(): string {
  try {
    return localStorage.getItem(CURRENT_KEY) ?? MAIN;
  } catch {
    return MAIN;
  }
}

export const status = ref("Loading the editor and types…");
export const sources = shallowRef<Source[]>([]);
export const playground = shallowRef<Playground>();

/** Workspaces: each has its own main.ts, result, graph and data. */
export const workspaces = ref<string[]>([MAIN]);
export const currentWorkspace = ref(savedWorkspace());

// shallowRef: keep the raw frames; a Vue proxy would break the recorder's identity lookups.
const results = shallowRef<Record<string, Frame | undefined>>({});
const errors = ref<Record<string, string>>({});

/** The current workspace's exported frame and error: what Results, Graph, Data and the editor show. */
export const result = computed(() => results.value[currentWorkspace.value]);
/** The exported frame and the frames that built it, first step first. */
export const resultChain = computed(() => {
  const chain: Frame[] = [];
  for (let f = result.value; f; f = f.step.parent) chain.unshift(f);
  return chain;
});
export const error = computed(() => errors.value[currentWorkspace.value] ?? "");
/** True until the current workspace's first run reports: panels show loading states meanwhile. */
export const loading = computed(() => !(currentWorkspace.value in results.value));

/** Bumped at most once per animation frame when the recorder sees frames or computes. */
export const recorderTick = ref(0);

let tickQueued = false;
getRecorder().subscribe(() => {
  if (tickQueued) return;
  tickQueued = true;
  requestAnimationFrame(() => {
    tickQueued = false;
    recorderTick.value++;
  });
});

let starting: Promise<Playground> | undefined;

/** Loads Monaco and the playground once; every panel waits on the same instance. */
export function usePlayground(): Promise<Playground> {
  starting ??= import("./playground").then(async (module) => {
    sources.value = module.listSources();

    const created = await module.createPlayground({
      onStatus: (text) => (status.value = text),
      onError: (text, file) => (errors.value = { ...errors.value, [file]: text }),
      onResult: (frame, file) => (results.value = { ...results.value, [file]: frame }),
      onFiles: (files) => {
        workspaces.value = files;
        if (!files.includes(currentWorkspace.value)) currentWorkspace.value = MAIN;
      },
    });

    playground.value = created;
    // Not awaited: the editor shows while TypeScript compiles the first run.
    void created.run(currentWorkspace.value);
    return created;
  });

  return starting;
}

/** Switches every panel to another workspace, running it first if it has no result yet. */
export function selectWorkspace(name: string) {
  currentWorkspace.value = name;
  try {
    localStorage.setItem(CURRENT_KEY, name);
  } catch {
    // Not remembered across reloads; switching still works.
  }
  if (!(name in results.value)) void playground.value?.run(name);
}

export function newWorkspace() {
  const name = playground.value?.createFile();
  if (name) selectWorkspace(name);
}

/** Deletes a workspace's code for good ("main" can't be deleted); false when it was kept. */
export function deleteWorkspace(name: string): boolean {
  if (name === MAIN || !confirm(`Delete workspace "${name}" and its main.ts?`)) return false;
  if (currentWorkspace.value === name) selectWorkspace(MAIN);
  playground.value?.deleteFile(name);
  const { [name]: _result, ...restResults } = results.value;
  const { [name]: _error, ...restErrors } = errors.value;
  results.value = restResults;
  errors.value = restErrors;
  return true;
}

export const runWorkspace = () => playground.value?.run(currentWorkspace.value);
export const resetWorkspace = () => playground.value?.reset(currentWorkspace.value);

/** Mounts a playground view into `el` once it is ready; returns the cleanup for onBeforeUnmount. */
export function attachView(
  el: () => HTMLElement | undefined,
  mount: (playground: Playground, el: HTMLElement) => () => void,
): () => void {
  let dispose: (() => void) | undefined;
  let gone = false;

  void usePlayground().then((ready) => {
    const target = el();
    if (!gone && target) dispose = mount(ready, target);
  });

  return () => {
    gone = true;
    dispose?.();
  };
}

/** Adds CSV/Excel files as tables importable from "playground"; reports in the status line. */
export async function importFiles(files: Iterable<File>): Promise<void> {
  const [module, { importFile }] = await Promise.all([
    import("./playground"),
    import("./importer"),
  ]);
  await usePlayground();

  const added: string[] = [];
  for (const file of files) {
    status.value = `Importing ${file.name}…`;
    try {
      for (const { name, table, about } of await importFile(file)) {
        sources.value = module.addSource(name, table, about);
        added.push(`${name} (${table.numRows.toLocaleString()} rows)`);
      }
    } catch (e) {
      errors.value = {
        ...errors.value,
        [currentWorkspace.value]: `Could not import ${file.name}: ${e instanceof Error ? e.message : String(e)}`,
      };
    }
  }
  if (added.length)
    status.value = `Imported ${added.join(", ")}. Use: import { ${added.map((a) => a.split(" ")[0]).join(", ")} } from "playground"`;
}
