import type { AccessorKind } from "../core/data-frame/debug";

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

export interface FrameLike {
  cols: Record<string, Function>;
  rowCount: number;
  rows: Function;
  state: { keep: Function; indices: Function };
}
