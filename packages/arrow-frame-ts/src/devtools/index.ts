import { DataFrame } from "../core/data-frame";
import { setDebugHook } from "../core/data-frame/debug";
import { Recorder } from "./recorder";

export { Recorder } from "./recorder";
export * from "./types";
export * from "./utils";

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
