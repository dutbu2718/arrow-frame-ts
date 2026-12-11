import * as arrow from "apache-arrow";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import TsWorker from "monaco-editor/language/typescript/ts.worker.js?worker";
import * as arrowFrame from "arrow-frame-ts";
import * as playgroundArrow from "@/arrow";
import { DEFAULT_CODE, NEW_FILE_CODE } from "./default-code";
import { SAMPLES } from "./sample-data";
import { migrateImports } from "./utils";

// v2: the sample data changed (was `table` with energy/atemp), so old saved code no longer runs.
const STORAGE_KEY = "arrow-frame-ts.editor.code.v2";
// Every workspace's main.ts as [workspace, code] pairs, "main" always among them.
// Replaces STORAGE_KEY, which is read once so code saved before workspaces becomes the "main" workspace.
const FILES_KEY = "arrow-frame-ts.workspaces.v1";

self.MonacoEnvironment = {
  getWorker: (_id, label) =>
    label === "typescript" || label === "javascript" ? new TsWorker() : new EditorWorker(),
};

export interface Source {
  name: string;
  module: "playground";
  about: string;
  rows: number;
  columns: { name: string; type: string }[];
}

// Data tables, importable in the editor as `import { name } from "playground"`. Imports add to it.
// shortcut: imported tables live in memory only, gone on reload; keep them in IndexedDB if that hurts.
const PLAYGROUND = new Map<string, { table: arrow.Table; about: string }>(
  SAMPLES.map((s) => [s.name, { table: s.table, about: s.about }]),
);

/** Data the editor can import, for the sidebar and data panel. */
export function listSources(): Source[] {
  return [...PLAYGROUND].map(([name, { table, about }]) => ({
    name,
    module: "playground",
    about,
    rows: table.numRows,
    columns: table.schema.fields.map((f) => ({ name: f.name, type: f.type.toString() })),
  }));
}

/** Makes `table` importable from "playground" (replacing one of the same name) and type-checked. */
export function addSource(name: string, table: arrow.Table, about: string): Source[] {
  PLAYGROUND.set(name, { table, about });
  if (typesReady) declarePlayground();
  return listSources();
}

// What `require(...)` returns inside the editor's compiled code.
const MODULES: Record<string, () => unknown> = {
  "arrow-frame-ts": () => arrowFrame,
  "playground/arrow": () => playgroundArrow,
  "apache-arrow": () => arrow,
  playground: () => Object.fromEntries([...PLAYGROUND].map(([name, s]) => [name, s.table])),
};

/** Arrow type → its name in apache-arrow's typings, so `fromArrow` infers the right columns. */
function typeName(type: arrow.DataType): string {
  const { DataType } = arrow;
  if (DataType.isDictionary(type))
    return `A.Dictionary<${typeName(type.dictionary)}, ${typeName(type.indices)}>`;
  if (DataType.isInt(type)) return `A.${type.isSigned ? "Int" : "Uint"}${type.bitWidth}`;
  if (DataType.isFloat(type)) return `A.Float${[16, 32, 64][type.precision]}`;
  if (DataType.isUtf8(type)) return "A.Utf8";
  if (DataType.isBool(type)) return "A.Bool";
  if (DataType.isDate(type))
    return type.unit === arrow.DateUnit.DAY ? "A.DateDay" : "A.DateMillisecond";
  return "A.DataType";
}

/** Type declarations for "playground", generated from each table's schema. */
function declarePlayground() {
  const declarations = [...PLAYGROUND].map(([name, { table, about }]) => {
    // JSON.stringify: column names come from files and may hold any character.
    const fields = table.schema.fields.map(
      (f) => `  ${JSON.stringify(f.name)}: ${typeName(f.type)};`,
    );
    const doc = `${about} ${table.numRows.toLocaleString()} rows.`.replaceAll("*/", "* /");
    return `/** ${doc} */\nexport declare const ${name}: A.Table<{\n${fields.join("\n")}\n}>;`;
  });
  monaco.typescript.typescriptDefaults.addExtraLib(
    `import type * as A from "apache-arrow";\n\n${declarations.join("\n\n")}\n`,
    "file:///node_modules/playground/index.d.ts",
  );
}

// Type sources the editor type-checks against, as raw text. Eager: bundled into this chunk, not ~180 requests.
const ARROW_TYPES = import.meta.glob<string>("/node_modules/apache-arrow/**/*.d.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});
const FLATBUFFERS_TYPES = import.meta.glob<string>("/node_modules/flatbuffers/js/*.d.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});
// fromArrow lives in the playground, not the package: user code imports it from "playground/arrow".
const ARROW_ADAPTER_SOURCES = import.meta.glob<string>("../arrow/*.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});
const LIBRARY_SOURCES = import.meta.glob<string>(
  [
    "../../../packages/arrow-frame-ts/src/index.ts",
    "../../../packages/arrow-frame-ts/src/core/data-frame/**/*.ts",
    "!**/*.test.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

let typesReady = false;

function setUpTypeScript(): void {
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

  const add = (path: string, content: string) =>
    ts.typescriptDefaults.addExtraLib(content, `file:///node_modules/${path}`);

  const load = (files: Record<string, string>, toPath: (file: string) => string) => {
    for (const [file, content] of Object.entries(files)) add(toPath(file), content);
  };

  load(ARROW_TYPES, (f) => f.replace("/node_modules/", ""));
  load(FLATBUFFERS_TYPES, (f) => f.replace("/node_modules/", ""));
  load(LIBRARY_SOURCES, (f) =>
    f.replace("../../../packages/arrow-frame-ts/src/", "arrow-frame-ts/"),
  );
  load(ARROW_ADAPTER_SOURCES, (f) => f.replace("../arrow/", "playground/arrow/"));
  add(
    "apache-arrow/package.json",
    JSON.stringify({ name: "apache-arrow", types: "Arrow.dom.d.ts" }),
  );
  add(
    "flatbuffers/package.json",
    JSON.stringify({ name: "flatbuffers", types: "js/flatbuffers.d.ts" }),
  );
  declarePlayground();
}

/** The workspace that always exists. Every workspace has one code file, main.ts. */
export const MAIN_FILE = "main";

/** Any frame user code exports; its column types are only known at run time. */
export type Frame = arrowFrame.DataFrame<arrowFrame.Schema>;

export interface PlaygroundEvents {
  onStatus(text: string): void;
  /** The error of the last run and the file it came from ("" when it ran cleanly). */
  onError(text: string, file: string): void;
  /** The DataFrame a file exported, after each run of it. */
  onResult(frame: Frame | undefined, file: string): void;
  /** The list of files changed (created or deleted). */
  onFiles(files: string[]): void;
}

export interface Playground {
  run(file: string): Promise<void>;
  /** Puts a file back to its starting code: the example for main.ts, the blank template otherwise. */
  reset(file: string): void;
  /** Adds an experiment file (a new workspace) and returns its name. */
  createFile(): string;
  deleteFile(file: string): void;
  /** Shows a code editor for `file` in `el`; `show` switches it to another file. */
  mountEditor(el: HTMLElement, file: string): { show(file: string): void; dispose(): void };
  dispose(): void;
}

/** Loads the saved files, keeping code saved by the single-file version as main.ts. */
function loadFiles(): [string, string][] {
  try {
    const saved = localStorage.getItem(FILES_KEY);
    if (saved) {
      const files = JSON.parse(saved) as [string, string][];
      if (Array.isArray(files) && files.some(([name]) => name === MAIN_FILE))
        return files.map(([name, code]) => [name, migrateImports(code)]);
    }
    return [[MAIN_FILE, migrateImports(localStorage.getItem(STORAGE_KEY) ?? DEFAULT_CODE)]];
  } catch {
    // Storage unavailable or unreadable: start from the default example.
    return [[MAIN_FILE, DEFAULT_CODE]];
  }
}

/** The compiler, code models and runner. Editor views attach to it wherever they are docked. */
export async function createPlayground(events: PlaygroundEvents): Promise<Playground> {
  if (!typesReady) {
    setUpTypeScript();
    typesReady = true;
  }

  const models = new Map<string, monaco.editor.ITextModel>();
  const listeners: monaco.IDisposable[] = [];

  function save() {
    try {
      localStorage.setItem(
        FILES_KEY,
        JSON.stringify([...models].map(([name, m]) => [name, m.getValue()])),
      );
    } catch {
      // Not saved; the code still runs.
    }
  }

  function open(name: string, code: string) {
    // Each workspace's main.ts in its own folder, so they don't clash in the type checker.
    const uri = monaco.Uri.parse(`file:///${name}/main.ts`);
    monaco.editor.getModel(uri)?.dispose();
    const model = monaco.editor.createModel(code, "typescript", uri);
    models.set(name, model);
    listeners.push(model.onDidChangeContent(save));
    return model;
  }

  for (const [name, code] of loadFiles()) open(name, code);

  // A tab restored from a saved layout may name a deleted file: give it a fresh one.
  const modelOf = (file: string) => models.get(file) ?? open(file, NEW_FILE_CODE);

  async function run(file: string) {
    const model = modelOf(file);
    const uri = model.uri;
    events.onError("", file);
    events.onStatus(`Compiling ${file}/main.ts…`);

    const worker = await (await typeScriptWorker())(uri);
    const output = await worker.getEmitOutput(uri.toString());
    const js = output.outputFiles.find((f) => f.name.endsWith(".js"))?.text ?? "";
    const typeErrors = monaco.editor
      .getModelMarkers({ resource: uri })
      .filter((m) => m.severity === monaco.MarkerSeverity.Error).length;

    const exports: { default?: unknown } = {};
    const require = (name: string) => {
      if (!Object.hasOwn(MODULES, name))
        throw new Error(`Unknown module "${name}". Available: ${Object.keys(MODULES).join(", ")}`);
      return MODULES[name]!();
    };

    const t0 = performance.now();
    try {
      // Running the code typed in the editor is the point of the playground.
      // oxlint-disable-next-line no-implied-eval
      new Function("exports", "require", js)(exports, require);
    } catch (error) {
      events.onError(describe(error), file);
    }
    const ms = performance.now() - t0;

    const result = exports.default;
    const frame = result instanceof arrowFrame.DataFrame ? result : undefined;
    events.onResult(frame, file);

    const notes = [`${file}/main.ts ran in ${ms.toFixed(1)} ms`];
    if (!frame) notes.push("export default a DataFrame to see its graph");
    if (typeErrors) notes.push(`${typeErrors} type error${typeErrors > 1 ? "s" : ""}`);
    events.onStatus(notes.join(" · "));
  }

  // Prettier, for Format Document (Shift+Alt+F) and Ctrl+S. Loaded on first use.
  listeners.push(
    monaco.languages.registerDocumentFormattingEditProvider("typescript", {
      async provideDocumentFormattingEdits(model, options) {
        const [prettier, typescript, estree] = await Promise.all([
          import("prettier/standalone"),
          import("prettier/plugins/typescript"),
          import("prettier/plugins/estree"),
        ]);
        try {
          const text = await prettier.format(model.getValue(), {
            parser: "typescript",
            plugins: [typescript, estree],
            printWidth: 100, // same as the repo's `vp fmt`
            tabWidth: options.tabSize,
            useTabs: !options.insertSpaces,
          });
          return [{ range: model.getFullModelRange(), text }];
        } catch (error) {
          // Usually a syntax error: say so instead of failing silently.
          events.onStatus(
            `Can't format: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`,
          );
          return [];
        }
      },
    }),
  );

  events.onFiles([...models.keys()]);

  return {
    run,
    reset(file) {
      modelOf(file).setValue(file === MAIN_FILE ? DEFAULT_CODE : NEW_FILE_CODE);
      void run(file);
    },
    createFile() {
      let n = 1;
      while (models.has(`experiment-${n}`)) n++;
      const name = `experiment-${n}`;
      open(name, NEW_FILE_CODE);
      save();
      events.onFiles([...models.keys()]);
      return name;
    },
    deleteFile(file) {
      if (file === MAIN_FILE) return;
      models.get(file)?.dispose();
      models.delete(file);
      save();
      events.onFiles([...models.keys()]);
    },
    mountEditor(el, file) {
      const editor = monaco.editor.create(el, {
        model: modelOf(file),
        theme: "vs",
        padding: { top: 12 },
        renderLineHighlight: "none",
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        scrollBeyondLastLine: false,
        tabSize: 2,
      });
      // addAction, not addCommand: commands are shared by all editors, so the last one would win.
      const action = editor.addAction({
        id: "arrow-frame-ts.run",
        label: "Run this workspace",
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
        run: () => void run(file),
      });
      // Code saves as you type, so Ctrl+S just reformats (and keeps the browser's save dialog away).
      const format = editor.addAction({
        id: "arrow-frame-ts.save",
        label: "Format with Prettier",
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS],
        run: () => editor.getAction("editor.action.formatDocument")?.run(),
      });
      return {
        show(next) {
          file = next;
          // Keeps each file's undo history and cursor in its own model.
          editor.setModel(modelOf(next));
        },
        dispose() {
          action.dispose();
          format.dispose();
          editor.dispose();
        },
      };
    },
    dispose() {
      for (const listener of listeners) listener.dispose();
      for (const model of models.values()) model.dispose();
    },
  };
}

/**
 * Monaco sets up TypeScript when it first meets a TypeScript model, a moment after the model is made.
 * Asked before that, it rejects with "TypeScript not registered!" instead of waiting, so wait here.
 */
async function typeScriptWorker(): ReturnType<typeof monaco.typescript.getTypeScriptWorker> {
  const deadline = performance.now() + 10_000;
  for (;;) {
    try {
      return await monaco.typescript.getTypeScriptWorker();
    } catch (error) {
      if (performance.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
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
