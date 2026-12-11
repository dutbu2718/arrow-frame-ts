import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";

async function start() {
  // Dev only: the dynamic import keeps the devtools out of production bundles.
  // Mount before the app so the first frames are recorded too.
  if (import.meta.env.DEV) {
    const { mountDataFrameDevtools } = await import("./packages/arrow-frame-ts/devtools");
    mountDataFrameDevtools();
  }

  createApp(App).mount("#app");
}

void start();
