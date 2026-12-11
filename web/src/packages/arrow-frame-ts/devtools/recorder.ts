import type { AccessorKind, DebugHook, FrameStep } from "../core/data-frame/debug";

export type NodeState = "declared" | "computed" | "failed";

export interface AccessorNode {
  readonly id: number;
  readonly kind: AccessorKind;
  readonly name: string;
  state: NodeState;
  runs: number;
  hits: number;
  ms: number;
  /** Bytes of the computed value; undefined when unknown. */
  bytes?: number;
  error?: string;
  /** Accessor id that triggered the first compute; 0 = the app. */
  pulledBy?: number;
  /** Accessor ids this one read while computing. */
  readonly deps: Set<number>;
  /** Weak, so dev tools never keep column data alive. */
  value?: WeakRef<object>;
  /** Computed while frames were still being chained, i.e. not lazy. */
  eager?: boolean;
}

export interface FrameRecord {
  readonly id: number;
  readonly op: string;
  readonly parentId?: number;
  readonly rowCount: number;
  readonly ref: WeakRef<object>;
  /** Column name -> accessor id. */
  readonly cols: Record<string, number>;
  readonly rows?: number;
  readonly keep?: number;
  readonly indices?: number;
}

interface FrameLike {
  cols: Record<string, Function>;
  rowCount: number;
  rows: Function;
  state: { keep: Function; indices: Function };
}

const WATCHED = Symbol.for("arrow-frame-ts.devtools.watched");
const REBUILD_WINDOW_MS = 5_000;
const REBUILD_LIMIT = 5;

export class Recorder implements DebugHook {
  readonly nodes = new Map<number, AccessorNode>();
  readonly frames = new Map<number, FrameRecord>();

  private readonly ids = new WeakMap<object, number>();
  private readonly stack: { id: number; t0: number }[] = [];
  private readonly listeners = new Set<() => void>();
  private readonly computeTimes = new Map<string, number[]>();
  private readonly warned = new Set<string>();
  private nextId = 1;
  /** > 0 while an operation (derive, filter, ...) is running; computes then are not lazy. */
  private opDepth = 0;

  private readonly gone = new FinalizationRegistry<{ node?: number; frame?: number }>((held) => {
    if (held.node !== undefined) this.nodes.delete(held.node);
    if (held.frame !== undefined) this.frames.delete(held.frame);
    this.emit();
  });

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  accessor(accessor: Function, kind: AccessorKind, name: string): void {
    const id = this.nextId++;
    this.ids.set(accessor, id);
    this.nodes.set(id, {
      id,
      kind,
      name,
      state: "declared",
      runs: 0,
      hits: 0,
      ms: 0,
      deps: new Set(),
    });
    this.gone.register(accessor, { node: id });
  }

  frame(frame: object, step: FrameStep): void {
    const f = frame as unknown as FrameLike;
    const id = this.nextId++;
    const cols: Record<string, number> = {};

    for (const [name, accessor] of Object.entries(f.cols)) {
      const nodeId = this.ids.get(accessor);
      if (nodeId !== undefined) cols[name] = nodeId;
    }

    this.ids.set(frame, id);
    this.frames.set(id, {
      id,
      op: step.op,
      parentId: step.parent ? this.ids.get(step.parent) : undefined,
      rowCount: f.rowCount,
      ref: new WeakRef(frame),
      cols,
      rows: this.ids.get(f.rows),
      keep: this.ids.get(f.state.keep),
      indices: this.ids.get(f.state.indices),
    });
    this.gone.register(frame, { frame: id });

    this.emit();
  }

  start(accessor: Function): void {
    const node = this.node(accessor);
    if (!node) return;

    const reader = this.stack.at(-1);
    if (reader) this.nodes.get(reader.id)?.deps.add(node.id);
    node.pulledBy ??= reader?.id ?? 0;
    if (this.opDepth > 0 && node.kind !== "source") node.eager = true;

    this.stack.push({ id: node.id, t0: performance.now() });
  }

  end(accessor: Function, value: unknown): void {
    const node = this.node(accessor);
    const frame = this.stack.pop();
    if (!node || !frame) return;

    node.state = "computed";
    node.runs++;
    node.ms = performance.now() - frame.t0;
    node.bytes = sizeOf(value);
    node.value = value !== null && typeof value === "object" ? new WeakRef(value) : undefined;

    if (node.kind !== "source") this.checkRebuild(node);
    this.emit();
  }

  fail(accessor: Function, error: unknown): void {
    const node = this.node(accessor);
    const frame = this.stack.pop();
    if (!node || !frame) return;

    node.state = "failed";
    node.runs++;
    node.ms = performance.now() - frame.t0;
    node.error = error instanceof Error ? error.message : String(error);
    this.emit();
  }

  hit(accessor: Function): void {
    const node = this.node(accessor);
    if (!node) return;

    node.hits++;
    const reader = this.stack.at(-1);
    if (reader) this.nodes.get(reader.id)?.deps.add(node.id);
    this.emit();
  }

  /**
   * Wraps every operation on the prototype (and `from`) so a compute that runs
   * while an operation is still building its frame is flagged as eager.
   */
  watchOperations(target: object): void {
    const wrap = (owner: object, name: string) => {
      const original = (owner as Record<string, unknown>)[name];
      if (typeof original !== "function" || name === "constructor") return;
      const depth = (delta: number) => (this.opDepth += delta);
      (owner as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) {
        depth(1);
        try {
          return original.apply(this, args);
        } finally {
          depth(-1);
        }
      };
    };

    const proto = (target as { prototype: Record<symbol, unknown> }).prototype;
    // Mounting twice (e.g. hot reload) must not wrap twice.
    if (proto[WATCHED]) return;
    proto[WATCHED] = true;

    for (const name of Object.getOwnPropertyNames(proto)) {
      if (typeof Object.getOwnPropertyDescriptor(proto, name)?.value === "function")
        wrap(proto, name);
    }
    wrap(target, "from");
  }

  /** Recorder id of a frame or accessor, if it was created while recording. */
  idOf(value: object): number | undefined {
    return this.ids.get(value);
  }

  /** Live frames, newest first. */
  liveFrames(): FrameRecord[] {
    return [...this.frames.values()].filter((f) => f.ref.deref()).reverse();
  }

  /** The frame's own accessors plus everything they read, transitively. */
  graph(frame: FrameRecord): AccessorNode[] {
    const seen = new Set<number>();
    const visit = (id: number | undefined) => {
      if (id === undefined || seen.has(id)) return;
      seen.add(id);
      this.nodes.get(id)?.deps.forEach(visit);
    };

    Object.values(frame.cols).forEach(visit);
    [frame.keep, frame.indices, frame.rows].forEach(visit);

    return [...seen].map((id) => this.nodes.get(id)).filter((n) => n !== undefined);
  }

  private node(accessor: Function): AccessorNode | undefined {
    const id = this.ids.get(accessor);
    return id === undefined ? undefined : this.nodes.get(id);
  }

  private checkRebuild(node: AccessorNode): void {
    const key = `${node.kind}:${node.name}`;
    const now = performance.now();
    const times = (this.computeTimes.get(key) ?? []).filter((t) => now - t < REBUILD_WINDOW_MS);
    times.push(now);
    this.computeTimes.set(key, times);

    if (times.length >= REBUILD_LIMIT && !this.warned.has(key)) {
      this.warned.add(key);
      console.warn(
        `[arrow-frame-ts] ${node.kind} "${node.name}" was computed ${times.length} times in ${REBUILD_WINDOW_MS / 1000}s on new frames. ` +
          "If the frame is rebuilt on every change, its cache is thrown away each time.",
      );
    }
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }
}

/** Bytes held by a computed value, or undefined when it cannot be measured. */
export function sizeOf(value: unknown): number | undefined {
  if (value === undefined || value === null) return 0;
  if (ArrayBuffer.isView(value)) return value.byteLength;
  if (typeof value !== "object") return undefined;
  if ("data" in value) return sizeOf(value.data); // ColumnData
  if ("byteLength" in value && typeof value.byteLength === "number") return value.byteLength; // Arrow Vector
  return undefined;
}
