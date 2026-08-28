import type { Doc, Layer, Rect, Selection } from "./types";
import { makeCanvas } from "./doc";

export function fontString(l: Layer): string {
  const t = l.text;
  if (!t) return "16px sans-serif";
  const style = t.italic ? "italic " : "";
  const weight = t.bold ? "700 " : "400 ";
  return `${style}${weight}${t.size}px ${t.font}`;
}

export function textExtents(l: Layer): Rect {
  const t = l.text;
  if (!t) return { x: l.x, y: l.y, w: 0, h: 0 };
  const measure = makeCanvas(1, 1).getContext("2d");
  if (!measure) return { x: l.x, y: l.y, w: t.size, h: t.size };
  measure.font = fontString(l);
  const lines = t.text.split("\n");
  const widths = lines.map((s) => measure.measureText(s).width);
  const w = Math.max(1, ...widths);
  const h = lines.length * t.size * 1.25;
  return { x: l.x, y: l.y, w, h };
}

export function layerBounds(l: Layer): Rect {
  if (l.kind === "text") return textExtents(l);
  const c = l.canvas;
  if (!c) return { x: l.x, y: l.y, w: 0, h: 0 };
  return { x: l.x, y: l.y, w: c.width, h: c.height };
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function hitTest(d: Doc, x: number, y: number): Layer | null {
  // topmost first
  for (let i = d.layers.length - 1; i >= 0; i--) {
    const l = d.layers[i];
    if (!l.visible) continue;
    if (l.kind === "text") {
      const b = textExtents(l);
      if (x >= b.x && x <= b.x + b.w && y >= b.y - l.text!.size * 0.25 && y <= b.y + b.h) return l;
    } else if (l.canvas) {
      if (x >= l.x && x < l.x + l.canvas.width && y >= l.y && y < l.y + l.canvas.height) {
        // pixel-perfect: skip fully transparent pixels
        try {
          const ctx = l.canvas.getContext("2d");
          const px = ctx?.getImageData(Math.floor(x - l.x), Math.floor(y - l.y), 1, 1).data;
          if (!px || px[3] > 8) return l;
        } catch {
          return l;
        }
      }
    }
  }
  return null;
}

export function drawLayer(
  ctx: CanvasRenderingContext2D,
  l: Layer,
  filter?: string,
): void {
  if (!l.visible || l.opacity <= 0) return;
  ctx.save();
  ctx.globalAlpha = l.opacity;
  ctx.globalCompositeOperation = l.blendMode === "normal" ? "source-over" : (l.blendMode as GlobalCompositeOperation);
  if (filter) ctx.filter = filter;
  if (l.mask && l.maskEnabled) {
    // draw through the mask onto a temp surface first
    const tmp = makeCanvas(dimsOf(l).w, dimsOf(l).h);
    const tctx = tmp.getContext("2d");
    if (tctx) {
      drawLayerContent(tctx, l);
      tctx.globalCompositeOperation = "destination-in";
      tctx.drawImage(l.mask, 0, 0);
      ctx.drawImage(tmp, l.x, l.y);
    }
  } else if (l.kind === "text" && l.text) {
    drawLayerText(ctx, l);
  } else if (l.canvas) {
    ctx.drawImage(l.canvas, l.x, l.y);
  }
  ctx.restore();
}

function drawLayerContent(ctx: CanvasRenderingContext2D, l: Layer): void {
  if (l.kind === "text" && l.text) {
    drawLayerText(ctx, { ...l, x: 0, y: 0 });
  } else if (l.canvas) {
    ctx.drawImage(l.canvas, 0, 0);
  }
}

function drawLayerText(ctx: CanvasRenderingContext2D, l: Layer): void {
  if (!l.text) return;
  ctx.font = fontString(l);
  ctx.fillStyle = l.text.color;
  ctx.textBaseline = "top";
  const lines = l.text.text.split("\n");
  const lh = l.text.size * 1.25;
  lines.forEach((line, i) => ctx.fillText(line, l.x, l.y + i * lh));
}

function dimsOf(l: Layer): { w: number; h: number } {
  if (l.kind === "text") {
    const b = textExtents(l);
    return { w: Math.ceil(b.w) + 4, h: Math.ceil(b.h) + 4 };
  }
  return { w: l.canvas?.width ?? 1, h: l.canvas?.height ?? 1 };
}

/** Render a layer (pixels or live text) into a fresh bitmap, without mask/blend. */
export function bakeLayerBitmap(l: Layer): HTMLCanvasElement {
  const c = makeCanvas(dimsOf(l).w, dimsOf(l).h);
  const ctx = c.getContext("2d");
  if (ctx) drawLayerContent(ctx, l);
  return c;
}

/** Clip context to the selection (rect or ellipse), or do nothing when null. */
export function applySelectionClip(ctx: CanvasRenderingContext2D, s: Selection | null): void {
  if (!s) return;
  ctx.beginPath();
  if (s.kind === "rect") {
    ctx.rect(s.x, s.y, s.w, s.h);
  } else {
    ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w / 2), Math.abs(s.h / 2), 0, 0, Math.PI * 2);
  }
  ctx.clip();
}

/** Draw marching-ants dashes for a selection onto a display context. */
export function drawMarchingAnts(
  ctx: CanvasRenderingContext2D,
  s: Selection,
  offset: number,
): void {
  ctx.save();
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -offset;
  ctx.strokeStyle = "#000000";
  strokeSelection(ctx, s);
  ctx.lineDashOffset = -offset + 4;
  ctx.strokeStyle = "#ffffff";
  strokeSelection(ctx, s);
  ctx.restore();
}

function strokeSelection(ctx: CanvasRenderingContext2D, s: Selection): void {
  ctx.beginPath();
  if (s.kind === "rect") {
    ctx.rect(s.x + 0.5, s.y + 0.5, s.w, s.h);
  } else {
    ctx.ellipse(s.x + s.w / 2, s.y + s.h / 2, Math.abs(s.w / 2), Math.abs(s.h / 2), 0, 0, Math.PI * 2);
  }
  ctx.stroke();
}

export function normalizeSelection(s: Selection): Selection {
  return {
    ...s,
    x: s.w < 0 ? s.x + s.w : s.x,
    y: s.h < 0 ? s.y + s.h : s.y,
    w: Math.abs(s.w),
    h: Math.abs(s.h),
  };
}

export function invertSelection(s: Selection | null, w: number, h: number): Selection | null {
  if (!s) return { kind: "rect", x: 0, y: 0, w, h };
  void s;
  return { kind: "rect", x: 0, y: 0, w, h };
}


export interface CompositeOpts {
  background?: string | null; // null = checker handled by caller
  previewFilter?: string;
  previewLayerId?: string | null;
}

export function compositeDoc(
  ctx: CanvasRenderingContext2D,
  d: Doc,
  opts: CompositeOpts = {},
): void {
  for (const l of d.layers) {
    const filter = l.id === opts.previewLayerId ? opts.previewFilter : undefined;
    drawLayer(ctx, l, filter);
  }
}

export function docToCanvas(d: Doc, background?: string): HTMLCanvasElement {
  const c = makeCanvas(d.w, d.h);
  const ctx = c.getContext("2d");
  if (!ctx) return c;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, d.w, d.h);
  }
  compositeDoc(ctx, d);
  return c;
}

export function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cell = 8,
): void {
  ctx.save();
  ctx.fillStyle = "#cfcfcf";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#ffffff";
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  for (let cy = y0; cy < y0 + h; cy += cell) {
    for (let cx = x0; cx < x0 + w; cx += cell) {
      if (((cx - x0) / cell + (cy - y0) / cell) % 2 < 1) {
        ctx.fillRect(cx, cy, Math.min(cell, x0 + w - cx), Math.min(cell, y0 + h - cy));
      }
    }
  }
  ctx.restore();
}

export function layerThumb(l: Layer, w: number, h: number): HTMLCanvasElement | null {
  if (l.kind === "text") {
    const b = textExtents(l);
    const c = makeCanvas(Math.max(1, b.w), Math.max(1, b.h));
    const ctx = c.getContext("2d");
    if (ctx) drawLayer(ctx, { ...l, x: 0, y: 0 });
    const out = makeCanvas(w, h);
    const octx = out.getContext("2d");
    if (octx) {
      octx.drawImage(c, 0, 0, w, h);
      return out;
    }
    return null;
  }
  if (!l.canvas) return null;
  const out = makeCanvas(w, h);
  const octx = out.getContext("2d");
  if (octx) octx.drawImage(l.canvas, 0, 0, w, h);
  return out;
}
