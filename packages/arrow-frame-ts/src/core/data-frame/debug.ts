/**
 * @description
 * Hook for dev tools. Unset in production, so the core only pays an `undefined` check.
 */
import type { DataFrame } from "./data-frame";
import type { AnyAccessor, Operation, Schema, StepLabel } from "./types";

/** By accessor kind, the name it is recorded under: a column id, or the operation that made it. */
export interface AccessorNames {
  source: string;
  column: string;
  keep: Extract<Operation, "filter">;
  indices: Extract<Operation, "sort">;
  rows: "rows";
}

export type AccessorKind = keyof AccessorNames;

export interface FrameStep {
  /** What made this frame, e.g. `derive kpi`. */
  readonly op: StepLabel;
  readonly parent?: DataFrame<Schema>;
}

export interface DebugHook {
  accessor(accessor: AnyAccessor, kind: AccessorKind, name: string): void;
  frame(frame: DataFrame<Schema>, step: FrameStep): void;
  start(accessor: AnyAccessor): void;
  end(accessor: AnyAccessor, value: unknown): void;
  fail(accessor: AnyAccessor, error: unknown): void;
  /** Cached value returned. */
  hit(accessor: AnyAccessor): void;
}

export const debug: { hook?: DebugHook } = {};

export function setDebugHook(hook: DebugHook | undefined): void {
  debug.hook = hook;
}
