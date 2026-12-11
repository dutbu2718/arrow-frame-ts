export const DEFAULT_CODE = `import { DataFrame } from "arrow-frame-ts";
import { fromArrow } from "playground/arrow";
import { vectorFromArray } from "apache-arrow";
// ~100k hourly smart-meter readings from 20 office buildings (hover \`readings\` for the columns).
import { readings } from "playground";

// Which buildings use the most energy when nobody is there?
const wasted = DataFrame.from(fromArrow(readings))
  // Energy per m², so a small building can be compared with a big one.
  .derive("wh_per_m2", (c) => {
    const kwh = c.kwh().data.toArray();
    const area = c.area_m2().data.toArray();
    return { data: vectorFromArray(kwh.map((k, i) => (k * 1000) / area[i])) };
  })
  // Left out by select() below, so nothing reads it: it stays "lazy" in the graph.
  .derive("cooling_c", (c) => {
    const outdoor = c.outdoor_c().data.toArray();
    return { data: vectorFromArray(outdoor.map((t) => Math.max(0, t - 24))) };
  })
  // Nights and weekends: the building should be empty.
  .filter((c) => {
    const hour = c.hour().data.toArray();
    const weekday = c.weekday().data.toArray();
    return (row) => hour[row] < 7 || hour[row] >= 19 || weekday[row] >= 5;
  })
  // Mild weather, so heating and cooling should be off too. Chained filters AND together.
  .filter((c) => {
    const outdoor = c.outdoor_c().data.toArray();
    return (row) => outdoor[row] >= 14 && outdoor[row] <= 22;
  })
  // Worst first.
  .sort((c) => {
    const intensity = c.wh_per_m2().data.toArray();
    return (a, b) => intensity[b] - intensity[a];
  })
  .select("site", "day", "hour", "outdoor_c", "kwh", "wh_per_m2");

// Ctrl+Enter (Cmd+Enter on Mac) runs. The exported frame is shown in Results
// (which reads it, like your app would) and in the Graph tab.
export default wasted;
`;

/** Starting code for a new experiment file. */
export const NEW_FILE_CODE = `import { DataFrame } from "arrow-frame-ts";
import { fromArrow } from "playground/arrow";
import { readings, buildings } from "playground";

// An experiment: change anything, Ctrl+Enter runs this file.
const df = DataFrame.from(fromArrow(buildings))
  .sort((c) => {
    const year = c.year_built().data.toArray();
    return (a, b) => year[a] - year[b];
  });

export default df;
`;
