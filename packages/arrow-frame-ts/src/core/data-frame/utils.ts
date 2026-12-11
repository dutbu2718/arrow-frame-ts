import { debug, type AccessorKind, type AccessorNames } from "./debug";
import type { Accessor } from "./types";

export function lazy<T, K extends AccessorKind>(
  fn: () => T,
  kind: K,
  name: AccessorNames[K],
): Accessor<T> {
  let done = false;
  let value: T;

  const accessor = (): T => {
    const hook = debug.hook;

    if (done) {
      hook?.hit(accessor);
      return value;
    }

    hook?.start(accessor);

    try {
      value = fn();
    } catch (error) {
      hook?.fail(accessor, error);
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`${kind} "${name}" failed: ${message}`, { cause: error });
    }

    done = true;
    hook?.end(accessor, value);

    return value;
  };

  debug.hook?.accessor(accessor, kind, name);

  return accessor;
}

export function identity(rowCount: number): Uint32Array {
  return Uint32Array.from({ length: rowCount }, (_, i) => i);
}
