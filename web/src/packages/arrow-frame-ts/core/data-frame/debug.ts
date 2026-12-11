/**
 * @description
 * Hook for dev tools. Unset in production, so the core only pays an `undefined` check.
 */
export type AccessorKind = "source" | "column" | "keep" | "indices" | "rows";

export interface FrameStep {
  /** What made this frame, e.g. `derive kpi`. */
  readonly op: string;
  readonly parent?: object;
}

export interface DebugHook {
  accessor(accessor: Function, kind: AccessorKind, name: string): void;
  frame(frame: object, step: FrameStep): void;
  /** Accessor starts computing. */
  start(accessor: Function): void;
  end(accessor: Function, value: unknown): void;
  fail(accessor: Function, error: unknown): void;
  /** Cached value returned. */
  hit(accessor: Function): void;
}

export const debug: { hook?: DebugHook } = {};

export function setDebugHook(hook: DebugHook | undefined): void {
  debug.hook = hook;
}
