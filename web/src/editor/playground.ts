import * as arrow from "apache-arrow";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import * as arrowFrame from "../packages/arrow-frame-ts/core/data-frame";
import { fromArrow } from "../packages/arrow-frame-ts/arrow";
import { mountDataFrameGraph, type Panel } from "../packages/arrow-frame-ts/devtools";
import { DEFAULT_CODE } from "./default-code";

const STORAGE_KEY = "arrow-frame-ts.editor.code";
const ROWS = 100_000;

self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === "typescript" || label === "javascript" ? new TsWorker() : new EditorWorker(),
};

// Sample data, importable in the editor as `import { table } from "playground"`.
const table = arrow.tableFromArrays({
  energy: Float64Array.from({ length: ROWS }, () => Math.round(100 + Math.random() * 400)),
  atemp: Float64Array.from({ length: ROWS }, () => Math.round(5 + Math.random() * 30)),
});

/** Data the editor can import, for the sidebar. */
export const SOURCES = [
  {
    name: "table",
    module: "playground",
    rows: table.numRows,
    columns: table.schema.fields.map((f) => ({ name: f.name, type: f.type.toString() })),
  },
];

// What `require(...)` returns inside the editor's compiled code.
const MODULES: Record<string, unknown> = {
  "arrow-frame-ts": { ...arrowFrame, fromArrow },
  "apache-arrow": arrow,
  playground: { table },
};

// Type sources the editor type-checks against, as raw text.
const ARROW_TYPES = import.meta.glob<string>("/node_modules/apache-arrow/**/*.d.ts", { query: "?raw", import: "default" });
const FLATBUFFERS_TYPES = import.meta.glob<string>("/node_modules/flatbuffers/js/*.d.ts", { query: "?raw", import: "default" });
const LIBRARY_SOURCES = import.meta.glob<string>(
  ["/src/packages/arrow-frame-ts/core/data-frame/**/*.ts", "/src/packages/arrow-frame-ts/arrow/**/*.ts"],
  { query: "?raw", import: "default" },
);

let typesReady: Promise<void> | undefined;

function setUpTypeScript(): Promise<void> {
  const ts = monaco.typescript;

  ts.typescriptDefaults.setCompilerOptions({
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    allowNonTsExtensions: true,
  });

  const add = (path: string, content: string) => ts.typescriptDefaults.addExtraLib(content, `file:///node_modules/${path}`);

  const load = (files: Record<string, () => Promise<string>>, toPath: (file: string) => string) =>
    Promise.all(Object.entries(files).map(async ([file, read]) => add(toPath(file), await read())));

  return Promise.all([
    load(ARROW_TYPES, (f) => f.replace("/node_modules/", "")),
    load(FLATBUFFERS_TYPES, (f) => f.replace("/node_modules/", "")),
    load(LIBRARY_SOURCES, (f) => f.replace("/src/packages/arrow-frame-ts/", "arrow-frame-ts/")),
  ]).then(() => {
    add("apache-arrow/package.json", JSON.stringify({ name: "apache-arrow", types: "Arrow.dom.d.ts" }));
    add("flatbuffers/package.json", JSON.stringify({ name: "flatbuffers", types: "js/flatbuffers.d.ts" }));
    add("arrow-frame-ts/index.ts", 'export * from "./core/data-frame";\nexport * from "./arrow";\n');
    add(
      "playground/index.d.ts",
      `import type { Float64, Table } from "apache-arrow";\n/** ${ROWS.toLocaleString()} rows of sample data. */\nexport declare const table: Table<{ energy: Float64; atemp: Float64 }>;\n`,
    );
  });
}

export interface PlaygroundEvents {
  onStatus(text: string): void;
  onError(text: string): void;
  /** The DataFrame the code exported, after each run. */
  onResult(frame: arrowFrame.DataFrame<Record<string, arrowFrame.ColumnData>> | undefined): void;
}

export interface Playground {
  run(): Promise<void>;
  reset(): void;
  /** Shows a code editor for the shared model in `el`; returns a function that removes it. */
  mountEditor(el: HTMLElement): () => void;
  /** Shows the dependency graph of the last exported frame in `el`; returns a function that removes it. */
  mountGraph(el: HTMLElement): () => void;
  dispose(): void;
}

/** The compiler, code model and last result. Views (editor, graph) attach to it wherever they are docked. */
export async function createPlayground(events: PlaygroundEvents): Promise<Playground> {
  typesReady ??= setUpTypeScript();
  await typesReady;

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage unavailable: start from the default example.
  }

  const uri = monaco.Uri.parse("file:///main.ts");
  monaco.editor.getModel(uri)?.dispose();
  const model = monaco.editor.createModel(saved ?? DEFAULT_CODE, "typescript", uri);

  let current: object | undefined;
  const graphs = new Set<Panel>();

  const saveListener = model.onDidChangeContent(() => {
    try {
      localStorage.setItem(STORAGE_KEY, model.getValue());
    } catch {
      // Not saved; the code still runs.
    }
  });

  async function run() {
    events.onError("");
    events.onStatus("Compiling…");

    const worker = await (await monaco.typescript.getTypeScriptWorker())(uri);
    const output = await worker.getEmitOutput(uri.toString());
    const js = output.outputFiles.find((f) => f.name.endsWith(".js"))?.text ?? "";
    const typeErrors = monaco.editor
      .getModelMarkers({ resource: uri })
      .filter((m) => m.severity === monaco.MarkerSeverity.Error).length;

    const exports: { default?: unknown } = {};
    const require = (name: string) => {
      if (!(name in MODULES)) throw new Error(`Unknown module "${name}". Available: ${Object.keys(MODULES).join(", ")}`);
      return MODULES[name];
    };

    const t0 = performance.now();
    try {
      // Running the code typed in the editor is the point of the playground.
      // oxlint-disable-next-line no-implied-eval
      new Function("exports", "require", js)(exports, require);
    } catch (error) {
      events.onError(describe(error));
    }
    const ms = performance.now() - t0;

    const result = exports.default;
    const frame = result instanceof arrowFrame.DataFrame ? result : undefined;
    current = frame;
    graphs.forEach((graph) => graph.refresh());
    events.onResult(frame);

    const notes = [`Ran in ${ms.toFixed(1)} ms`];
    if (!current) notes.push("export default a DataFrame to see its graph");
    if (typeErrors) notes.push(`${typeErrors} type error${typeErrors > 1 ? "s" : ""}`);
    events.onStatus(notes.join(" · "));
  }

  await run();

  return {
    run,
    reset() {
      model.setValue(DEFAULT_CODE);
      void run();
    },
    mountEditor(el) {
      const editor = monaco.editor.create(el, {
        model,
        theme: "vs",
        padding: { top: 12 },
        renderLineHighlight: "none",
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        scrollBeyondLastLine: false,
        tabSize: 2,
      });
      editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => void run());
      return () => editor.dispose();
    },
    mountGraph(el) {
      const graph = mountDataFrameGraph(el, () => current);
      graphs.add(graph);
      return () => {
        graphs.delete(graph);
        graph.unmount();
      };
    },
    dispose() {
      saveListener.dispose();
      graphs.forEach((graph) => graph.unmount());
      graphs.clear();
      model.dispose();
    },
  };
}

/** Error message plus its causes, e.g. `column "kpi" failed: boom`. */
function describe(error: unknown): string {
  const parts: string[] = [];
  for (let e: unknown = error; e; e = e instanceof Error ? e.cause : undefined) {
    const message = e instanceof Error ? e.message : typeof e === "string" ? e : JSON.stringify(e);
    if (!parts.some((p) => p.includes(message))) parts.push(message);
  }
  return parts.join("\ncaused by: ");
}
