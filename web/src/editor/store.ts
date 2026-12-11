import { ref, shallowRef } from "vue";
import type { Playground, PlaygroundEvents, SOURCES } from "./playground";

type Frame = Parameters<PlaygroundEvents["onResult"]>[0];

export const status = ref("Loading the editor and types…");
export const error = ref("");
export const sources = shallowRef<typeof SOURCES>([]);
// shallowRef: keep the raw frame; a Vue proxy would break the recorder's identity lookups.
export const result = shallowRef<Frame>();
export const playground = shallowRef<Playground>();

let starting: Promise<Playground> | undefined;

/** Loads Monaco and the playground once; every panel waits on the same instance. */
export function usePlayground(): Promise<Playground> {
  starting ??= import("./playground").then(async (module) => {
    sources.value = module.SOURCES;

    const created = await module.createPlayground({
      onStatus: (text) => (status.value = text),
      onError: (text) => (error.value = text),
      onResult: (frame) => (result.value = frame),
    });

    playground.value = created;
    return created;
  });

  return starting;
}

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
