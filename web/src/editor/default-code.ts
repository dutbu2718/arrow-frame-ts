export const DEFAULT_CODE = `import { DataFrame, fromArrow } from "arrow-frame-ts";
import { vectorFromArray } from "apache-arrow";
import { table } from "playground"; // 100,000 rows: energy, atemp

const df = DataFrame.from(fromArrow(table))
  .derive("kpi", (c) => {
    const energy = c.energy().data.toArray();
    const atemp = c.atemp().data.toArray();
    return { data: vectorFromArray(energy.map((e, i) => e / atemp[i])) };
  })
  // Left out by select() below, so nothing reads it: it stays "not computed (lazy)".
  // Click the "derive unused" step in the graph's frame list to see it.
  .derive("unused", (c) => ({ data: c.energy().data }))
  .filter((c) => {
    const kpi = c.kpi().data.toArray();
    return (row) => kpi[row] > 20;
  })
  .sort((c) => {
    const kpi = c.kpi().data.toArray();
    return (a, b) => kpi[b] - kpi[a];
  })
  .select("energy", "atemp", "kpi");

// Ctrl+Enter (Cmd+Enter on Mac) runs. The exported frame is shown in the
// table below (which reads it, like your app would) and graphed on the right.
export default df;
`;
