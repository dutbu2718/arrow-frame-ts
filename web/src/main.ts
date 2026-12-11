import { createApp } from "vue";
import "./style.css";
import App from "./App.vue";

// The playground shows frames in its own Graph and Data panels, so the floating devtools
// panel (`mountDataFrameDevtools`, for apps using the library) is not mounted here.
createApp(App).mount("#app");
