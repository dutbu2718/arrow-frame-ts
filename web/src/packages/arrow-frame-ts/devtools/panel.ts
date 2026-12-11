import type { AccessorNode, FrameRecord, Recorder } from "./recorder";

const W = 176;
const H = 62;
const GAP_X = 64;
const GAP_Y = 12;
const PAD = 28;

const CSS = `
:host{all:initial}
*{box-sizing:border-box;min-width:0}
.toggle{position:fixed;right:16px;bottom:16px;z-index:2147483646;font:600 13px/1 system-ui,sans-serif;padding:12px 16px;border-radius:999px;border:1px solid var(--af-border-strong,#3f3f46);background:var(--af-bg,#18181b);color:var(--af-fg,#e4e4e7);cursor:pointer;box-shadow:0 6px 20px rgba(0,0,0,.35)}
.toggle:focus-visible,button:focus-visible,.node:focus-visible,.frame:focus-visible{outline:2px solid var(--af-accent,#42d392);outline-offset:2px}
.panel{position:fixed;left:0;right:0;bottom:0;height:min(55vh,560px);z-index:2147483647;display:flex;flex-direction:column;background:var(--af-bg,#18181b);color:var(--af-fg,#e4e4e7);font:13px/1.45 system-ui,sans-serif;border-top:1px solid var(--af-border-strong,#3f3f46)}
.panel[hidden]{display:none}
.panel.inline{position:static;height:100%;z-index:auto;border:0;overflow:hidden}
.panel{container-type:inline-size}
header{display:flex;align-items:center;gap:16px;padding:8px 12px;border-bottom:1px solid var(--af-border,#27272a)}
header b{font-size:14px}
header .sum{color:var(--af-muted,#a1a1aa);flex:1}
header button{background:none;border:1px solid var(--af-border-strong,#3f3f46);color:var(--af-fg,#e4e4e7);border-radius:6px;padding:6px 12px;cursor:pointer;font:inherit}
.body{flex:1;display:grid;grid-template-columns:minmax(160px,220px) minmax(0,1fr) minmax(200px,280px);overflow:hidden}
.frames,.details{overflow:auto;padding:8px}
.frames{border-right:1px solid var(--af-border,#27272a)}
.details{border-left:1px solid var(--af-border,#27272a)}
.frame{display:block;width:100%;text-align:left;background:none;border:0;color:var(--af-frame-fg,#d4d4d8);padding:6px 8px;border-radius:6px;cursor:pointer;font:inherit}
.frame:hover{background:var(--af-hover,#27272a)}
.frame[aria-current=true]{background:var(--af-accent-bg,#1f3a2e);color:var(--af-selected-fg,#fff)}
.frame small{display:block;color:var(--af-muted,#a1a1aa)}
.graph{overflow:auto;background:var(--af-graph-bg,#111113)}
svg{display:block}
.node rect{fill:var(--af-accent-bg,#1f3a2e);stroke:var(--af-accent,#42d392);stroke-width:1.5}
.node.declared rect{fill:var(--af-bg,#18181b);stroke:var(--af-dim,#71717a);stroke-dasharray:5 4}
.node.failed rect{fill:var(--af-fail-bg,#3b1a1a);stroke:var(--af-fail,#f87171)}
.node.source rect{fill:var(--af-source-bg,#27272a);stroke:var(--af-source,#a1a1aa)}
.node.eager rect{stroke:var(--af-warn,#fbbf24);stroke-width:2.5}
.node.upstream{opacity:.55}
.node.sel rect{stroke-width:3.5}
.node{cursor:pointer}
.node text{fill:var(--af-fg,#e4e4e7);font:12px system-ui,sans-serif}
.node .name{font-weight:600;font-size:13px}
.node .sub{fill:var(--af-muted,#a1a1aa)}
.node.eager .warn{fill:var(--af-warn,#fbbf24)}
.edge{fill:none;stroke:var(--af-edge,#52525b);stroke-width:1.5}
.edge.hot{stroke:var(--af-accent,#42d392)}
.col-label{fill:var(--af-dim,#71717a);font:12px system-ui,sans-serif}
h3{margin:4px 0 8px;font-size:14px}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;margin:0}
dt{color:var(--af-muted,#a1a1aa)}
dd{margin:0;overflow-wrap:anywhere}
.warn-text{color:var(--af-warn,#fbbf24)}
.err{color:var(--af-fail,#f87171)}
.legend{display:flex;flex-wrap:wrap;gap:12px;color:var(--af-muted,#a1a1aa);margin-top:12px;font-size:12px}
.legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-2px;border:1.5px solid}
.empty{color:var(--af-muted,#a1a1aa);padding:16px}
@container (max-width:760px){.body{grid-template-columns:minmax(0,1fr) minmax(170px,38%);grid-template-rows:auto minmax(0,1fr)}.frames{grid-column:1/-1;display:flex;gap:4px;overflow-x:auto;border-right:0;border-bottom:1px solid var(--af-border,#27272a)}.frame{width:auto;flex:none;white-space:nowrap;padding-left:8px!important}.frame small{display:inline;margin-left:6px}}
@container (max-width:420px){.body{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto}.details{max-height:140px;border-left:0;border-top:1px solid var(--af-border,#27272a)}}
`;

const esc = (v: unknown) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function formatBytes(bytes: number | undefined): string {
  if (bytes === undefined) return "size unknown";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

const formatMs = (ms: number) => (ms < 1 ? "<1 ms" : `${ms.toFixed(1)} ms`);

const label = (n: AccessorNode) => (n.kind === "column" || n.kind === "source" ? n.name : n.kind);

export interface PanelOptions {
  /** Render inside this element instead of as a floating panel. */
  container?: HTMLElement;
  /** Show only this frame and its ancestors, selecting it whenever it changes. */
  focus?: () => object | undefined;
}

export interface Panel {
  unmount(): void;
  /** Re-render now, e.g. after `focus` changed. */
  refresh(): void;
}

export function mountPanel(recorder: Recorder, options: PanelOptions = {}): Panel {
  const inline = options.container !== undefined;
  const host = document.createElement("div");
  host.className = "arrow-frame-devtools";
  if (inline) host.style.cssText = "display:block;height:100%";
  const root = host.attachShadow({ mode: "open" });

  root.innerHTML = `<style>${CSS}</style>
    <button class="toggle" type="button" aria-expanded="false"${inline ? " hidden" : ""}>DataFrames</button>
    <section class="panel${inline ? " inline" : ""}"${inline ? "" : " hidden"} aria-label="DataFrame devtools">
      <header><b>DataFrame devtools</b><span class="sum"></span>${inline ? "" : '<button type="button" class="close">Close</button>'}</header>
      <div class="body">
        <nav class="frames" aria-label="Frames"></nav>
        <div class="graph"></div>
        <aside class="details" aria-live="polite"></aside>
      </div>
    </section>`;
  (options.container ?? document.body).append(host);

  const $ = <E extends Element>(sel: string) => root.querySelector(sel) as E;
  const toggle = $<HTMLButtonElement>(".toggle");
  const panel = $<HTMLElement>(".panel");
  const frameList = $<HTMLElement>(".frames");
  const graphBox = $<HTMLElement>(".graph");
  const details = $<HTMLElement>(".details");
  const summary = $<HTMLElement>(".sum");

  let selectedFrame: number | undefined;
  let selectedNode: number | undefined;
  let lastFocus: number | undefined;
  let queued = false;

  const setOpen = (open: boolean) => {
    panel.hidden = !open;
    toggle.hidden = open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) render();
  };

  const schedule = () => {
    if (queued || panel.hidden) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      render();
    });
  };

  function render() {
    let frames = recorder.liveFrames();

    if (options.focus) {
      const target = options.focus();
      const focusId = target ? recorder.idOf(target) : undefined;
      if (focusId !== lastFocus) {
        lastFocus = focusId;
        selectedFrame = focusId;
        selectedNode = undefined;
      }

      const lineage = new Set<number>();
      for (let id = focusId; id !== undefined; id = recorder.frames.get(id)?.parentId) lineage.add(id);
      frames = frames.filter((f) => lineage.has(f.id));
    }

    if (!frames.some((f) => f.id === selectedFrame)) selectedFrame = frames[0]?.id;
    const frame = frames.find((f) => f.id === selectedFrame);

    renderSummary(frames);
    renderFrames(frames);

    if (!frame) {
      graphBox.innerHTML = `<p class="empty">No DataFrames yet. Frames appear here as the app creates them.</p>`;
      details.innerHTML = "";
      return;
    }

    const nodes = recorder.graph(frame);
    if (!nodes.some((n) => n.id === selectedNode)) selectedNode = undefined;
    renderGraph(frame, nodes);
    renderDetails(frame, nodes);
  }

  function renderSummary(frames: FrameRecord[]) {
    let owned = 0;
    let computed = 0;
    for (const n of recorder.nodes.values()) {
      if (n.state !== "computed" || n.kind === "source") continue;
      computed++;
      if (n.value?.deref()) owned += n.bytes ?? 0;
    }
    summary.textContent = `${frames.length} live frames · ${computed} accessors computed · ${formatBytes(owned)} held by caches`;
  }

  function renderFrames(frames: FrameRecord[]) {
    const live = new Set(frames.map((f) => f.id));
    const children = new Map<number | undefined, FrameRecord[]>();
    for (const f of [...frames].reverse()) {
      const parent = f.parentId !== undefined && live.has(f.parentId) ? f.parentId : undefined;
      children.set(parent, [...(children.get(parent) ?? []), f]);
    }

    const item = (f: FrameRecord, depth: number): string => {
      const rows = f.rows === undefined ? undefined : recorder.nodes.get(f.rows);
      const visible = rows?.value?.deref() as Uint32Array | undefined;
      const count = visible
        ? `${visible.length.toLocaleString()} of ${f.rowCount.toLocaleString()} rows`
        : `${f.rowCount.toLocaleString()} rows`;
      return `<button type="button" class="frame" data-frame="${f.id}" aria-current="${f.id === selectedFrame}" style="padding-left:${8 + depth * 14}px">
        ${esc(f.op)} <small>#${f.id} · ${count}</small></button>${(children.get(f.id) ?? []).map((c) => item(c, depth + 1)).join("")}`;
    };

    frameList.innerHTML = (children.get(undefined) ?? []).map((f) => item(f, 0)).join("");
  }

  function renderGraph(frame: FrameRecord, nodes: AccessorNode[]) {
    const own = new Set([...Object.values(frame.cols), frame.keep, frame.indices, frame.rows]);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const layers = new Map<number, number>();
    const isLazy = (n: AccessorNode) => n.state === "declared" && n.kind !== "source";

    const layerOf = (n: AccessorNode): number => {
      const known = layers.get(n.id);
      if (known !== undefined) return known;
      layers.set(n.id, 0); // guards cycles
      const deps = [...n.deps].map((d) => byId.get(d)).filter((d) => d !== undefined);
      const layer = deps.length ? 1 + Math.max(...deps.map(layerOf)) : 0;
      layers.set(n.id, layer);
      return layer;
    };

    const ran = nodes.filter((n) => !isLazy(n));
    const lazyNodes = nodes.filter(isLazy);
    ran.forEach(layerOf);
    const lazyLayer = ran.length ? Math.max(...ran.map(layerOf)) + 1 : 0;
    lazyNodes.forEach((n) => layers.set(n.id, lazyLayer));

    const columns = new Map<number, AccessorNode[]>();
    for (const n of nodes.sort((a, b) => a.id - b.id)) {
      const l = layers.get(n.id)!;
      columns.set(l, [...(columns.get(l) ?? []), n]);
    }

    const pos = new Map<number, { x: number; y: number }>();
    let height = 0;
    for (const [l, col] of columns) {
      col.forEach((n, i) => {
        const p = { x: PAD + l * (W + GAP_X), y: PAD + 16 + i * (H + GAP_Y) };
        pos.set(n.id, p);
        height = Math.max(height, p.y + H + PAD);
      });
    }
    const width = PAD * 2 + (Math.max(...columns.keys()) + 1) * (W + GAP_X) - GAP_X;

    const edges = nodes.flatMap((n) =>
      [...n.deps]
        .filter((d) => pos.has(d))
        .map((d) => {
          const a = pos.get(d)!;
          const b = pos.get(n.id)!;
          const x1 = a.x + W;
          const y1 = a.y + H / 2;
          const x2 = b.x;
          const y2 = b.y + H / 2;
          const mx = (x1 + x2) / 2;
          const hot = selectedNode === n.id || selectedNode === d;
          return `<path class="edge${hot ? " hot" : ""}" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
        }),
    );

    const headers = [...columns.keys()].map((l) => {
      const text =
        lazyNodes.length && l === lazyLayer ? "not computed (lazy)" : l === 0 ? "read first" : "";
      return text
        ? `<text class="col-label" x="${PAD + l * (W + GAP_X)}" y="${PAD}">${text}</text>`
        : "";
    });

    const boxes = nodes.map((n) => {
      const p = pos.get(n.id)!;
      const cls = [
        "node",
        n.kind === "source" ? "source" : n.state,
        n.eager ? "eager" : "",
        own.has(n.id) ? "" : "upstream",
        n.id === selectedNode ? "sel" : "",
      ].join(" ");
      const line2 =
        n.state === "declared"
          ? n.kind === "source"
            ? "not read yet"
            : "declared, never needed"
          : n.state === "failed"
            ? "failed"
            : `${formatMs(n.ms)} · ${formatBytes(n.bytes)}`;
      const line3 = n.eager
        ? `<tspan class="warn">computed during an operation</tspan>`
        : `runs ${n.runs} · hits ${n.hits}`;
      return `<g class="${cls}" data-node="${n.id}" tabindex="0" role="button" aria-label="${esc(label(n))}, ${esc(n.kind)}, ${esc(line2)}">
        <rect x="${p.x}" y="${p.y}" width="${W}" height="${H}" rx="8"/>
        <text x="${p.x + 10}" y="${p.y + 19}"><tspan class="name">${esc(label(n))}</tspan><tspan class="sub" dx="6">${esc(n.kind)}</tspan></text>
        <text class="sub" x="${p.x + 10}" y="${p.y + 37}">${esc(line2)}</text>
        <text class="sub" x="${p.x + 10}" y="${p.y + 53}">${line3}</text>
      </g>`;
    });

    graphBox.innerHTML = `<svg width="${width}" height="${height}" role="img" aria-label="Accessor dependency graph">${headers.join("")}${edges.join("")}${boxes.join("")}</svg>`;
  }

  function renderDetails(frame: FrameRecord, nodes: AccessorNode[]) {
    const node = nodes.find((n) => n.id === selectedNode);
    const name = (id: number | undefined) => {
      if (id === 0 || id === undefined) return "the app";
      const n = recorder.nodes.get(id);
      return n ? label(n) : "freed";
    };

    if (node) {
      const readBy = nodes.filter((n) => n.deps.has(node.id)).map((n) => label(n));
      details.innerHTML = `<h3>${esc(label(node))} <small>${esc(node.kind)}</small></h3><dl>
        <dt>State</dt><dd>${node.kind === "source" ? "borrowed from source" : esc(node.state)}</dd>
        <dt>Runs</dt><dd>${node.runs}${node.runs > 1 ? ' <span class="warn-text">(cache missed)</span>' : ""}</dd>
        <dt>Cache hits</dt><dd>${node.hits}</dd>
        <dt>Time</dt><dd>${node.runs ? formatMs(node.ms) : "–"}</dd>
        <dt>Memory</dt><dd>${node.state === "computed" ? formatBytes(node.bytes) + (node.value && !node.value.deref() ? " (freed)" : "") : "–"}</dd>
        <dt>Pulled by</dt><dd>${node.pulledBy === undefined ? "–" : esc(name(node.pulledBy))}</dd>
        <dt>Reads</dt><dd>${esc([...node.deps].map(name).join(", ") || "–")}</dd>
        <dt>Read by</dt><dd>${esc(readBy.join(", ") || "–")}</dd>
        ${node.eager ? `<dt>Lazy</dt><dd class="warn-text">No: it ran while an operation was still building its frame.</dd>` : ""}
        ${node.error ? `<dt>Error</dt><dd class="err">${esc(node.error)}</dd>` : ""}
      </dl>`;
      return;
    }

    const own = nodes.filter((n) => n.kind !== "source");
    const computed = own.filter((n) => n.state === "computed");
    const never = own.filter((n) => n.state === "declared");
    const owned = computed.reduce((s, n) => s + (n.bytes ?? 0), 0);
    const borrowed = nodes
      .filter((n) => n.kind === "source" && n.state === "computed")
      .reduce((s, n) => s + (n.bytes ?? 0), 0);
    const eager = own.filter((n) => n.eager);
    const chain: string[] = [];
    for (
      let f: FrameRecord | undefined = frame;
      f;
      f = f.parentId === undefined ? undefined : recorder.frames.get(f.parentId)
    )
      chain.unshift(f.op);

    details.innerHTML = `<h3>Frame #${frame.id}</h3><dl>
      <dt>Steps</dt><dd>${esc(chain.join(" → "))}</dd>
      <dt>Rows</dt><dd>${frame.rowCount.toLocaleString()}</dd>
      <dt>Computed</dt><dd>${computed.length} of ${own.length}</dd>
      <dt>Never needed</dt><dd>${esc(never.map(label).join(", ") || "none")}</dd>
      <dt>Owned</dt><dd>${formatBytes(owned)}</dd>
      <dt>Borrowed</dt><dd>${formatBytes(borrowed)} <small>(source data, read so far)</small></dd>
      ${eager.length ? `<dt>Not lazy</dt><dd class="warn-text">${esc(eager.map(label).join(", "))}</dd>` : ""}
    </dl>
    <p style="color:var(--af-muted,#a1a1aa)">Click a box for details. Memory counts bytes this library allocated, not the whole JS heap.</p>
    <div class="legend">
      <span><i style="border-color:var(--af-accent,#42d392);background:var(--af-accent-bg,#1f3a2e)"></i>computed</span>
      <span><i style="border-color:var(--af-dim,#71717a);border-style:dashed"></i>never needed</span>
      <span><i style="border-color:var(--af-source,#a1a1aa);background:var(--af-source-bg,#27272a)"></i>source</span>
      <span><i style="border-color:var(--af-fail,#f87171);background:var(--af-fail-bg,#3b1a1a)"></i>failed</span>
      <span><i style="border-color:var(--af-warn,#fbbf24)"></i>not lazy</span>
    </div>`;
  }

  toggle.addEventListener("click", () => setOpen(true));
  root.querySelector(".close")?.addEventListener("click", () => setOpen(false));

  frameList.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLElement>("[data-frame]");
    if (!button) return;
    selectedFrame = Number(button.dataset.frame);
    selectedNode = undefined;
    render();
  });

  const pickNode = (e: Event) => {
    const g = (e.target as Element).closest<SVGGElement>("[data-node]");
    if (!g) return;
    const id = Number(g.dataset.node);
    selectedNode = selectedNode === id ? undefined : id;
    render();
    root.querySelector<SVGGElement>(`[data-node="${id}"]`)?.focus();
  };
  graphBox.addEventListener("click", pickNode);
  graphBox.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pickNode(e);
    }
  });

  const unsubscribe = recorder.subscribe(schedule);
  if (inline) render();

  return {
    unmount() {
      unsubscribe();
      host.remove();
    },
    refresh: render,
  };
}
