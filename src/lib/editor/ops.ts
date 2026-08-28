import type { Doc, Layer, Rect, Selection } from "./types";
import {
  cloneCanvas,
  cloneLayer,
  makeCanvas,
  uid,
  withLayers,
} from "./doc";
import { bakeLayerBitmap, compositeDoc, fontString, textExtents } from "./render";

/** Rasterize a text layer into a pixel canvas. */
export function rasterizeLayer(d: Doc, id: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== id || l.kind !== "text" || !l.text) return l;
      const b = textExtents(l);
      const c = makeCanvas(Math.ceil(b.w) + 4, Math.ceil(b.h) + 4);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.font = fontString(l);
        ctx.fillStyle = l.text.color;
        ctx.textBaseline = "top";
        const lh = l.text.size * 1.25;
        l.text.text.split("\n").forEach((line, i) => ctx.fillText(line, 2, 2 + i * lh));
      }
      return { ...l, kind: "raster" as const, canvas: c, text: null };
    }),
  );
}

export function clearLayerPixels(d: Doc, id: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== id || !l.canvas) return l;
      const c = cloneCanvas(l.canvas);
      c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      return { ...l, canvas: c };
    }),
  );
}

export function flipDoc(d: Doc, axis: "h" | "v"): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.kind === "text") return l;
      if (!l.canvas) return l;
      const c = makeCanvas(l.canvas.width, l.canvas.height);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.translate(axis === "h" ? c.width : 0, axis === "v" ? c.height : 0);
        ctx.scale(axis === "h" ? -1 : 1, axis === "v" ? -1 : 1);
        ctx.drawImage(l.canvas, 0, 0);
      }
      return { ...l, canvas: c };
    }),
  );
}

export function imageSizeDoc(d: Doc, w: number, h: number): Doc {
  const sx = w / d.w;
  const sy = h / d.h;
  const layers = d.layers.map((l) => {
    const nl = cloneLayer(l);
    nl.x = Math.round(l.x * sx);
    nl.y = Math.round(l.y * sy);
      if (nl.canvas && l.canvas) {
        const src = l.canvas;
        const c = makeCanvas(Math.max(1, src.width * sx), Math.max(1, src.height * sy));
        const ctx = c.getContext("2d");
        ctx?.drawImage(src, 0, 0, c.width, c.height);
      nl.canvas = c;
    }
    if (nl.text) nl.text = { ...nl.text, size: Math.max(1, Math.round(nl.text.size * ((sx + sy) / 2))) };
    return nl;
  });
  return { ...d, w: Math.round(w), h: Math.round(h), layers };
}

export function canvasSizeDoc(d: Doc, w: number, h: number): Doc {
  const dx = Math.round((w - d.w) / 2);
  const dy = Math.round((h - d.h) / 2);
  const layers = d.layers.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy }));
  return { ...d, w: Math.round(w), h: Math.round(h), layers };
}

export function cropDoc(d: Doc, r: Rect): Doc {
  const x = Math.max(0, Math.round(r.x));
  const y = Math.max(0, Math.round(r.y));
  const w = Math.max(1, Math.min(Math.round(r.w), d.w - x));
  const h = Math.max(1, Math.min(Math.round(r.h), d.h - y));
  const layers = d.layers.map((l) => ({ ...l, x: l.x - x, y: l.y - y }));
  return { ...d, w, h, layers };
}

export function mergeDown(d: Doc): Doc {
  const idx = d.layers.findIndex((l) => l.id === d.activeLayerId);
  if (idx <= 0) return d;
  const top = d.layers[idx];
  const bottom = d.layers[idx - 1];
  if (bottom.kind === "text") return d; // caller should rasterize first
  const c = makeCanvas(d.w, d.h);
  const ctx = c.getContext("2d");
  if (!ctx) return d;
  const tmp: Doc = { ...d, layers: [bottom, top] };
  compositeDoc(ctx, tmp);
  const merged: Layer = {
    ...bottom,
    kind: "raster",
    canvas: c,
    text: null,
    name: bottom.name,
  };
  const layers = [...d.layers];
  layers.splice(idx - 1, 2, merged);
  return withLayers(d, layers, merged.id);
}

export function bakeFilter(d: Doc, id: string, cssFilter: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== id || !l.canvas) return l;
      const c = makeCanvas(l.canvas.width, l.canvas.height);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.filter = cssFilter;
        ctx.drawImage(l.canvas, 0, 0);
      }
      return { ...l, canvas: c };
    }),
  );
}

export function layerFromImage(img: HTMLImageElement, name: string): Layer {
  const c = makeCanvas(img.naturalWidth, img.naturalHeight);
  c.getContext("2d")?.drawImage(img, 0, 0);
  return {
    id: uid("layer"),
    name,
    kind: "raster",
    visible: true,
    opacity: 1,
    x: 0,
    y: 0,
    canvas: c,
    text: null,
    blendMode: "normal",
    mask: null,
    maskEnabled: true,
  };
}

export function docFromImage(img: HTMLImageElement, name: string): Doc {
  const layer = layerFromImage(img, name);
  return {
    id: uid("doc"),
    name,
    w: layer.canvas!.width,
    h: layer.canvas!.height,
    layers: [layer],
    activeLayerId: layer.id,
    selection: null,
  };
}

export function centerLayerInDoc(d: Doc, l: Layer): Layer {
  const w = l.canvas?.width ?? 0;
  const h = l.canvas?.height ?? 0;
  return { ...l, x: Math.round((d.w - w) / 2), y: Math.round((d.h - h) / 2) };
}

/** Flood-fill the active layer starting at doc-space (x, y). Mutates layer pixels. */
export function floodFill(
  d: Doc,
  layerId: string,
  startX: number,
  startY: number,
  color: string,
  tolerance: number,
  selection: Selection | null,
): void {
  const layer = d.layers.find((l) => l.id === layerId);
  if (!layer || !layer.canvas) return;
  const lx = Math.floor(startX - layer.x);
  const ly = Math.floor(startY - layer.y);
  if (lx < 0 || ly < 0 || lx >= layer.canvas.width || ly >= layer.canvas.height) return;
  const ctx = layer.canvas.getContext("2d");
  if (!ctx) return;
  const w = layer.canvas.width;
  const h = layer.canvas.height;
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const px = (x: number, y: number) => (y * w + x) * 4;
  const seed = px(lx, ly);
  const sr = data[seed];
  const sg = data[seed + 1];
  const sb = data[seed + 2];
  const sa = data[seed + 3];
  const probe = makeCanvas(1, 1).getContext("2d");
  if (!probe) return;
  probe.fillStyle = color;
  probe.fillRect(0, 0, 1, 1);
  const fill = probe.getImageData(0, 0, 1, 1).data;
  const tol = tolerance * 2.55;
  const inSelection = (x: number, y: number): boolean => {
    if (!selection) return true;
    const dx = x + layer.x;
    const dy = y + layer.y;
    if (selection.kind === "rect") {
      return dx >= selection.x && dx < selection.x + selection.w && dy >= selection.y && dy < selection.y + selection.h;
    }
    const cx = selection.x + selection.w / 2;
    const cy = selection.y + selection.h / 2;
    return ((dx - cx) / (selection.w / 2)) ** 2 + ((dy - cy) / (selection.h / 2)) ** 2 <= 1;
  };
  const match = (x: number, y: number): boolean => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    if (!inSelection(x, y)) return false;
    const i = px(x, y);
    return (
      Math.abs(data[i] - sr) <= tol &&
      Math.abs(data[i + 1] - sg) <= tol &&
      Math.abs(data[i + 2] - sb) <= tol &&
      Math.abs(data[i + 3] - sa) <= tol
    );
  };
  const visited = new Uint8Array(w * h);
  const stack: number[] = [lx, ly];
  while (stack.length) {
    const y = stack.pop() as number;
    let x = stack.pop() as number;
    while (x >= 0 && match(x, y)) x--;
    x++;
    let up = false;
    let down = false;
    while (x < w && match(x, y)) {
      visited[y * w + x] = 1;
      const i = px(x, y);
      data[i] = fill[0];
      data[i + 1] = fill[1];
      data[i + 2] = fill[2];
      data[i + 3] = fill[3];
      if (y > 0 && !visited[(y - 1) * w + x] && match(x, y - 1)) {
        if (!up) {
          stack.push(x, y - 1);
          up = true;
        }
      } else {
        up = false;
      }
      if (y < h - 1 && !visited[(y + 1) * w + x] && match(x, y + 1)) {
        if (!down) {
          stack.push(x, y + 1);
          down = true;
        }
      } else {
        down = false;
      }
      x++;
    }
  }
  ctx.putImageData(img, 0, 0);
}

/** Add a reveal-all (white) mask to a layer. */
export function addMask(d: Doc, layerId: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== layerId || l.mask) return l;
      const mask = makeCanvas(l.canvas?.width ?? d.w, l.canvas?.height ?? d.h);
      const mctx = mask.getContext("2d");
      if (mctx) {
        mctx.fillStyle = "#ffffff";
        mctx.fillRect(0, 0, mask.width, mask.height);
      }
      return { ...l, mask, maskEnabled: true };
    }),
  );
}

/** Delete a layer's mask. */
export function deleteMask(d: Doc, layerId: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => (l.id === layerId ? { ...l, mask: null, maskEnabled: true } : l)),
  );
}

/** Bake the mask into layer pixels. */
export function applyMask(d: Doc, layerId: string): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== layerId || !l.canvas || !l.mask || !l.maskEnabled) return l;
      const ctx = l.canvas.getContext("2d");
      const mctx = l.mask.getContext("2d");
      if (!ctx || !mctx) return l;
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(l.mask, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      return { ...l, mask: null };
    }),
  );
}

/** Flatten everything into a single Background layer. */
export function flattenImage(d: Doc): Doc {
  const c = makeCanvas(d.w, d.h);
  const ctx = c.getContext("2d");
  if (!ctx) return d;
  compositeDoc(ctx, d);
  const layer: Layer = {
    id: uid("layer"),
    name: "Background",
    kind: "raster",
    visible: true,
    opacity: 1,
    x: 0,
    y: 0,
    canvas: c,
    text: null,
    blendMode: "normal",
    mask: null,
    maskEnabled: true,
  };
  return { ...d, layers: [layer], activeLayerId: layer.id };
}

/** Rasterize a text layer into pixels, preserving any blend mode/mask. */
export function rasterizeForTransform(d: Doc, layerId: string): Doc {
  const idx = d.layers.findIndex((l) => l.id === layerId);
  if (idx < 0) return d;
  const l = d.layers[idx];
  if (l.kind !== "text" || !l.text) return d;
  const rasterized = rasterizeLayer(d, layerId);
  return rasterized;
}

/** Apply a scale/rotate/translate transform to a layer. */
export function transformLayer(
  d: Doc,
  layerId: string,
  t: { scaleX: number; scaleY: number; rotation: number; dx: number; dy: number },
): Doc {
  return withLayers(
    d,
    d.layers.map((l) => {
      if (l.id !== layerId || l.kind === "text") return l;
      if (!l.canvas) return l;
      const src = bakeLayerBitmap(l);
      const rot = (t.rotation * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rot));
      const sin = Math.abs(Math.sin(rot));
      const w = Math.max(1, Math.round(src.width * t.scaleX));
      const h = Math.max(1, Math.round(src.height * t.scaleY));
      const bw = Math.ceil(w * cos + h * sin);
      const bh = Math.ceil(w * sin + h * cos);
      const c = makeCanvas(bw, bh);
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.translate(bw / 2, bh / 2);
        ctx.rotate(rot);
        ctx.scale(t.scaleX, t.scaleY);
        ctx.drawImage(src, -src.width / 2, -src.height / 2);
      }
      const cx = l.x + l.canvas.width / 2 + t.dx;
      const cy = l.y + l.canvas.height / 2 + t.dy;
      return { ...l, canvas: c, x: Math.round(cx - bw / 2), y: Math.round(cy - bh / 2) };
    }),
  );
}
