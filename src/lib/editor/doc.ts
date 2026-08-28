import type { Doc, Layer, TextData } from "./types";

let counter = 0;
export function uid(prefix = "id"): string {
  counter += 1;
  return `${prefix}-${counter}-${Math.random().toString(36).slice(2, 8)}`;
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

export function createLayer(
  w: number,
  h: number,
  name: string,
  fill?: string | null,
): Layer {
  const canvas = makeCanvas(w, h);
  if (fill) {
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = fill;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  }
  return {
    id: uid("layer"),
    name,
    kind: "raster",
    visible: true,
    opacity: 1,
    x: 0,
    y: 0,
    canvas,
    text: null,
    blendMode: "normal",
    mask: null,
    maskEnabled: true,
  };
}

export function createTextLayer(
  x: number,
  y: number,
  data: TextData,
  name?: string,
): Layer {
  return {
    id: uid("layer"),
    name: name ?? (data.text.split("\n")[0].slice(0, 24) || "Text"),
    kind: "text",
    visible: true,
    opacity: 1,
    x,
    y,
    canvas: null,
    text: data,
    blendMode: "normal",
    mask: null,
    maskEnabled: true,
  };
}

export function createDoc(
  w: number,
  h: number,
  bg: "white" | "transparent",
  name = "Untitled",
): Doc {
  const layers: Layer[] = [
    createLayer(w, h, "Background", bg === "white" ? "#ffffff" : null),
  ];
  const doc: Doc = {
    id: uid("doc"),
    name,
    w,
    h,
    layers,
    activeLayerId: null,
    selection: null,
  };
  if (layers[0]) doc.activeLayerId = layers[0].id;
  return doc;
}

export function cloneCanvas(src: HTMLCanvasElement | null): HTMLCanvasElement | null {
  if (!src) return null;
  const c = makeCanvas(src.width, src.height);
  const ctx = c.getContext("2d");
  ctx?.drawImage(src, 0, 0);
  return c;
}

export function cloneLayer(l: Layer): Layer {
  return {
    ...l,
    canvas: cloneCanvas(l.canvas),
    text: l.text ? { ...l.text } : null,
    mask: cloneCanvas(l.mask),
  };
}

export function cloneDoc(d: Doc): Doc {
  return { ...d, layers: d.layers.map(cloneLayer) };
}

export function activeLayer(d: Doc): Layer | null {
  return d.layers.find((l) => l.id === d.activeLayerId) ?? null;
}

export function withLayers(
  d: Doc,
  layers: Layer[],
  activeLayerId?: string | null,
): Doc {
  return {
    ...d,
    layers,
    activeLayerId: activeLayerId === undefined ? d.activeLayerId : activeLayerId,
  };
}

export function addLayer(d: Doc, name?: string): { doc: Doc; layer: Layer } {
  const layer = createLayer(d.w, d.h, name ?? `Layer ${d.layers.length + 1}`);
  const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
  const layers = [...d.layers];
  layers.splice(idx + 1, 0, layer);
  return { doc: withLayers(d, layers, layer.id), layer };
}

export function duplicateLayer(d: Doc): Doc {
  const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
  if (idx < 0) return d;
  const src = d.layers[idx];
  const copy = cloneLayer(src);
  copy.id = uid("layer");
  copy.name = `${src.name} copy`;
  const layers = [...d.layers];
  layers.splice(idx + 1, 0, copy);
  return withLayers(d, layers, copy.id);
}

export function deleteLayer(d: Doc): Doc {
  if (d.layers.length === 0) return d;
  const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
  if (idx < 0) return d;
  const layers = d.layers.filter((_, i) => i !== idx);
  const next = layers[Math.min(idx, layers.length - 1)] ?? null;
  return withLayers(d, layers, next ? next.id : null);
}

export function reorderLayer(d: Doc, dir: -1 | 1): Doc {
  const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
  const to = idx + dir;
  if (idx < 0 || to < 0 || to >= d.layers.length) return d;
  const layers = [...d.layers];
  const [item] = layers.splice(idx, 1);
  layers.splice(to, 0, item);
  return withLayers(d, layers);
}

export function moveLayerTo(d: Doc, from: number, to: number): Doc {
  if (from === to || from < 0 || from >= d.layers.length) return d;
  const clamped = Math.max(0, Math.min(d.layers.length - 1, to));
  const layers = [...d.layers];
  const [item] = layers.splice(from, 1);
  layers.splice(clamped, 0, item);
  return withLayers(d, layers);
}

export function updateLayer(d: Doc, id: string, patch: Partial<Layer>): Doc {
  return withLayers(
    d,
    d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
  );
}
