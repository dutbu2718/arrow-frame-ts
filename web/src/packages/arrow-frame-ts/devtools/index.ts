import { DataFrame } from "../core/data-frame";
import { setDebugHook } from "../core/data-frame/debug";
import { mountPanel } from "./panel";
import { Recorder } from "./recorder";

export { Recorder } from "./recorder";
export type { Panel } from "./panel";
export { formatBytes } from "./panel";

let recorder: Recorder | undefined;

/** The one recorder, started on first use. Frames created before it are not recorded. */
export function getRecorder(): Recorder {
  if (!recorder) {
    recorder = new Recorder();
    recorder.watchOperations(DataFrame);
    setDebugHook(recorder);
  }

  return recorder;
}

/**
 * @description
 * Floating DataFrames panel for the whole app. Load it only in development,
 * e.g. behind `import.meta.env.DEV` with a dynamic import, so production
 * bundles never include it.
 */
export function mountDataFrameDevtools(): () => void {
  const panel = mountPanel(getRecorder());
  return () => panel.unmount();
}
