"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BrushSettings, Doc, Layer, Rect, Selection, ToolId } from "@/lib/editor/types";
import {
  applySelectionClip,
  compositeDoc,
  drawCheckerboard,
  drawMarchingAnts,
  hitTest,
  layerBounds,
} from "@/lib/editor/render";
import { makeCanvas } from "@/lib/editor/doc";

export interface StageApi {
  ensureRasterActive: () => Layer | null;
  commitHistory: (label: string) => void;
  moveActiveLayerBy: (dx: number, dy: number) => void;
  endMoveHistory: () => void;
  openTextDialog: (x: number, y: number) => void;
  editTextLayer: (layerId: string) => void;
  applyCrop: (r: Rect) => void;
  onOpenFile: (file: File) => void;
  selectLayer: (id: string) => void;
  setSelection: (s: Selection | null) => void;
  bucketFill: (x: number, y: number) => void;
  commitShape: (r: Rect) => void;
  commitGradient: (from: { x: number; y: number }, to: { x: number; y: number }) => void;
  transformStart: () => void;
  transformUpdate: (dx: number, dy: number, scaleHandle: number | null, rotation: number) => void;
  transformApply: () => void;
  transformCancel: () => void;
}

function luminance(hex: string): number {
  const m = hex.replace("#", "");
  if (m.length >= 6) {
    const r = parseInt(m.slice(0, 2), 16) / 255;
    const g = parseInt(m.slice(2, 4), 16) / 255;
    const b = parseInt(m.slice(4, 6), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return 1;
}

interface StageProps {
  docRef: React.RefObject<Doc | null>;
  version: number;
  bumpVersion: () => void;
  zoom: number;
  pan: { x: number; y: number };
  setZoomPan: (zoom: number, pan: { x: number; y: number }) => void;
  zoomRef: React.RefObject<number>;
  panRef: React.RefObject<{ x: number; y: number }>;
  tool: ToolId;
  brush: BrushSettings;
  color: string;
  secondaryColor: string;
  setColor: (c: string) => void;
  marqueeKind: "rect" | "ellipse";
  spaceDown: boolean;
  cropRect: Rect | null;
  setCropRect: (r: Rect | null) => void;
  cropRectRef: React.RefObject<Rect | null>;
  preview: { layerId: string; css: string } | null;
  api: StageApi;
  doc: Doc | null;
  selection: Selection | null;
  setSelection: (s: Selection | null) => void;
  shapePreview: Rect | null;
  setShapePreview: (r: Rect | null) => void;
  shapePreviewRef: React.RefObject<Rect | null>;
  gradientPreview: { from: { x: number; y: number }; to: { x: number; y: number } } | null;
  setGradientPreview: (g: { from: { x: number; y: number }; to: { x: number; y: number } } | null) => void;
  gradientPreviewRef: React.RefObject<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>;
  transformBox: Rect | null;
  transformRotation: number;
  editingMask: boolean;
}

interface DragState {
  mode: "paint" | "move" | "pan" | "crop" | "marquee" | "shape" | "gradient" | "transformMove" | "transformScale";
  lastDoc: { x: number; y: number };
  lastScreen: { x: number; y: number };
  layerStart: { x: number; y: number };
  panStart: { x: number; y: number };
  erase: boolean;
  handle: number | null;
  center: { x: number; y: number };
}

function cursorFor(tool: ToolId, space: boolean): string {
  if (space) return "grabbing";
  switch (tool) {
    case "brush":
    case "eraser":
    case "crop":
    case "eyedropper":
    case "text":
    case "marquee":
    case "shape":
    case "gradient":
      return "crosshair";
    case "move":
    case "transform":
      return "move";
    case "hand":
      return "grab";
    case "zoom":
      return "zoom-in";
    case "bucket":
      return "cell";
  }
}

function drawShapePreview(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const aw = Math.abs(w);
  const ah = Math.abs(h);
  const st = stateRef0(ctx);
  void st;
  ctx.strokeRect(x0, y0, aw, ah);
}

function stateRef0(ctx: CanvasRenderingContext2D): number {
  return ctx.lineWidth;
}

export function Stage(props: StageProps) {
  const {
    docRef, version, zoom, pan, tool, spaceDown, preview, selection,
    shapePreview, gradientPreview,
    transformBox, transformRotation,
  } = props;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [dragOver, setDragOver] = useState(false);
  const stateRef = useRef(props);
  const drag = useRef<DragState | null>(null);
  const scratchRef = useRef<HTMLCanvasElement | null>(null);
  const antsRef = useRef(0);

  useEffect(() => {
    stateRef.current = props;
  });

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const docOrigin = useCallback(
    (w: number, h: number, d: Doc): { x: number; y: number } => ({
      x: (w - d.w * zoom) / 2 + pan.x,
      y: (h - d.h * zoom) / 2 + pan.y,
    }),
    [zoom, pan],
  );

  // marching ants animation
  useEffect(() => {
    const d = docRef.current;
    if (!selection || !d) return;
    let raf = 0;
    const tick = () => {
      antsRef.current = (antsRef.current + 0.5) % 8;
      const cv = canvasRef.current;
      if (cv) {
        const ctx = cv.getContext("2d");
        const rect = cv.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        if (ctx) {
          // light redraw of ants only: full redraw is cheap enough at this scale
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          const { x: dx, y: dy } = docOrigin(rect.width, rect.height, d);
          drawMarchingAnts(ctx, { ...selection, x: selection.x * zoom + dx, y: selection.y * zoom + dy, w: selection.w * zoom, h: selection.h * zoom }, antsRef.current);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selection, zoom, pan, docOrigin, docRef]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || size.w === 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const needW = Math.round(size.w * dpr);
    const needH = Math.round(size.h * dpr);
    if (cv.width !== needW || cv.height !== needH) {
      cv.width = needW;
      cv.height = needH;
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    const d = docRef.current;
    if (!d) return;
    const { x: dx, y: dy } = docOrigin(size.w, size.h, d);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = 14;
    drawCheckerboard(ctx, dx, dy, d.w * zoom, d.h * zoom, 8);
    ctx.restore();

    ctx.save();
    ctx.translate(dx, dy);
    ctx.scale(zoom, zoom);
    compositeDoc(ctx, d, {
      previewLayerId: preview?.layerId,
      previewFilter: preview?.css,
    });
    ctx.restore();

    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(dx - 0.5, dy - 0.5, d.w * zoom + 1, d.h * zoom + 1);

    const st = stateRef.current;
    const active = d.layers.find((l) => l.id === d.activeLayerId);
    if (active && (st.tool === "move" || st.tool === "transform") && !transformBox) {
      const b = layerBounds(active);
      ctx.strokeStyle = "rgba(58,160,255,0.9)";
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(dx + b.x * zoom, dy + b.y * zoom, b.w * zoom, b.h * zoom);
      ctx.setLineDash([]);
    }

    // selection ants
    if (st.selection) {
      drawMarchingAnts(ctx, {
        ...st.selection,
        x: dx + st.selection.x * zoom,
        y: dy + st.selection.y * zoom,
        w: st.selection.w * zoom,
        h: st.selection.h * zoom,
      }, antsRef.current);
    }

    // shape live preview
    if (st.shapePreview) {
      const r = st.shapePreview;
      ctx.save();
      ctx.strokeStyle = st.color;
      ctx.fillStyle = st.color;
      ctx.lineWidth = Math.max(2, 2 * zoom);
      drawShapePreview(ctx, dx + r.x * zoom, dy + r.y * zoom, r.w * zoom, r.h * zoom);
      ctx.restore();
    }

    // gradient live preview
    if (st.gradientPreview) {
      const g = st.gradientPreview;
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(dx + g.from.x * zoom, dy + g.from.y * zoom);
      ctx.lineTo(dx + g.to.x * zoom, dy + g.to.y * zoom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // crop overlay
    if (st.cropRect) {
      const r = st.cropRect;
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.beginPath();
      ctx.rect(dx, dy, d.w * zoom, d.h * zoom);
      ctx.rect(dx + r.x * zoom, dy + r.y * zoom, r.w * zoom, r.h * zoom);
      ctx.fill("evenodd");
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(dx + r.x * zoom, dy + r.y * zoom, r.w * zoom, r.h * zoom);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      for (let i = 1; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(dx + (r.x + (r.w * i) / 3) * zoom, dy + r.y * zoom);
        ctx.lineTo(dx + (r.x + (r.w * i) / 3) * zoom, dy + (r.y + r.h) * zoom);
        ctx.moveTo(dx + r.x * zoom, dy + (r.y + (r.h * i) / 3) * zoom);
        ctx.lineTo(dx + (r.x + r.w) * zoom, dy + (r.y + (r.h * i) / 3) * zoom);
        ctx.stroke();
      }
    }

    // transform box
    if (transformBox) {
      const b = transformBox;
      ctx.save();
      ctx.translate(dx + (b.x + b.w / 2) * zoom, dy + (b.y + b.h / 2) * zoom);
      ctx.rotate((transformRotation * Math.PI) / 180);
      ctx.strokeStyle = "#3482f6";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-b.w * zoom / 2, -b.h * zoom / 2, b.w * zoom, b.h * zoom);
      ctx.fillStyle = "#ffffff";
      for (const [hx, hy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        ctx.fillRect(hx * b.w * zoom / 2 - 4, hy * b.h * zoom / 2 - 4, 8, 8);
        ctx.strokeRect(hx * b.w * zoom / 2 - 4, hy * b.h * zoom / 2 - 4, 8, 8);
      }
      ctx.restore();
    }
  }, [docRef, docOrigin, size, zoom, pan, version, props.doc, preview?.layerId, preview?.css, selection, shapePreview, gradientPreview, transformBox, transformRotation]);

  const toDoc = useCallback(
    (e: { clientX: number; clientY: number }): { x: number; y: number } | null => {
      const cv = canvasRef.current;
      const d = docRef.current;
      if (!cv || !d) return null;
      const rect = cv.getBoundingClientRect();
      const { x: dx, y: dy } = docOrigin(rect.width, rect.height, d);
      return { x: (e.clientX - rect.left - dx) / zoom, y: (e.clientY - rect.top - dy) / zoom };
    },
    [docOrigin, docRef, zoom],
  );

  const paintSegment = useCallback(
    (from: { x: number; y: number }, to: { x: number; y: number }, erase: boolean) => {
      const st = stateRef.current;
      const d = st.docRef.current;
      const layer = d?.layers.find((l) => l.id === d.activeLayerId);
      if (!d || !layer) return;
      const target = st.editingMask ? layer.mask : layer.canvas;
      if (!target) return;
      const lctx = target.getContext("2d");
      if (!lctx) return;
      const sizePx = st.brush.size;
      const hard = st.brush.hardness;
      // Mask painting: dark colors HIDE (erase mask alpha), light colors REVEAL.
      const maskHide = st.editingMask && luminance(st.color) < 0.5;
      const paintColor = st.editingMask ? "#ffffff" : st.color;
      const drawSeg = (ctx: CanvasRenderingContext2D) => {
        ctx.save();
        // constrain to selection (in layer-local space)
        if (st.selection && !st.editingMask) {
          ctx.translate(-layer.x, -layer.y);
          applySelectionClip(ctx, st.selection);
          ctx.translate(layer.x, layer.y);
        }
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = sizePx;
        ctx.strokeStyle = paintColor;
        ctx.beginPath();
        ctx.moveTo(from.x - layer.x, from.y - layer.y);
        ctx.lineTo(to.x - layer.x, to.y - layer.y);
        ctx.stroke();
        ctx.restore();
      };
      if (hard >= 0.99) {
        lctx.save();
        if ((erase && !st.editingMask) || maskHide) lctx.globalCompositeOperation = "destination-out";
        if (st.editingMask && erase) lctx.globalCompositeOperation = "source-over";
        drawSeg(lctx);
        lctx.restore();
      } else {
        if (!scratchRef.current || scratchRef.current.width !== target.width || scratchRef.current.height !== target.height) {
          scratchRef.current = makeCanvas(target.width, target.height);
        }
        const sc = scratchRef.current;
        const sctx = sc.getContext("2d");
        if (!sctx) return;
        drawSeg(sctx);
        lctx.save();
        if ((erase && !st.editingMask) || maskHide) lctx.globalCompositeOperation = "destination-out";
        lctx.filter = `blur(${(((1 - hard) * sizePx) / 4).toFixed(2)}px)`;
        lctx.drawImage(sc, 0, 0);
        lctx.restore();
        sctx.clearRect(0, 0, sc.width, sc.height);
      }
    },
    [],
  );

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      const st = stateRef.current;
      const d = st.docRef.current;
      const p = toDoc(e);
      if (!d || !p) return;
      const cv = canvasRef.current;
      if (!cv) return;
      cv.setPointerCapture(e.pointerId);
      const effTool: ToolId = st.spaceDown ? "hand" : st.tool;
      const base: DragState = {
        mode: "paint",
        lastDoc: p,
        lastScreen: { x: e.clientX, y: e.clientY },
        layerStart: { x: 0, y: 0 },
        panStart: { ...st.panRef.current },
        erase: false,
        handle: null,
        center: { x: 0, y: 0 },
      };

      if (effTool === "hand") {
        drag.current = { ...base, mode: "pan" };
        return;
      }
      if (effTool === "zoom") {
        const factor = e.altKey ? 1 / 1.5 : 1.5;
        const nz = Math.max(0.05, Math.min(32, st.zoomRef.current * factor));
        const rect = cv.getBoundingClientRect();
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        const old = st.zoomRef.current;
        st.setZoomPan(nz, {
          x: st.panRef.current.x - cx * (nz / old - 1),
          y: st.panRef.current.y - cy * (nz / old - 1),
        });
        return;
      }
      if (effTool === "eyedropper") {
        const rect = cv.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const ctx = cv.getContext("2d");
        const px = ctx?.getImageData(
          Math.round((e.clientX - rect.left) * dpr),
          Math.round((e.clientY - rect.top) * dpr),
          1,
          1,
        ).data;
        if (px) st.setColor(`rgb(${px[0]}, ${px[1]}, ${px[2]})`);
        return;
      }
      if (effTool === "text") {
        const hit = hitTest(d, p.x, p.y);
        if (hit && hit.kind === "text") st.api.editTextLayer(hit.id);
        else st.api.openTextDialog(Math.round(p.x), Math.round(p.y));
        return;
      }
      if (effTool === "crop") {
        drag.current = { ...base, mode: "crop" };
        st.setCropRect({ x: p.x, y: p.y, w: 0, h: 0 });
        return;
      }
      if (effTool === "marquee") {
        drag.current = { ...base, mode: "marquee" };
        st.setSelection({ kind: st.marqueeKind, x: p.x, y: p.y, w: 0, h: 0 } as Selection);
        return;
      }
      if (effTool === "bucket") {
        st.api.bucketFill(p.x, p.y);
        return;
      }
      if (effTool === "shape") {
        drag.current = { ...base, mode: "shape" };
        st.setShapePreview({ x: p.x, y: p.y, w: 0, h: 0 });
        return;
      }
      if (effTool === "gradient") {
        drag.current = { ...base, mode: "gradient" };
        st.setGradientPreview({ from: p, to: p });
        return;
      }
      if (effTool === "transform") {
        if (!st.transformBox) {
          st.api.transformStart();
          return;
        }
        // hit-test handles in doc space
        const b = st.transformBox;
        const handles: [number, number][] = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]];
        const tol = 10 / st.zoomRef.current;
        let handle: number | null = null;
        handles.forEach(([hx, hy], i) => {
          if (Math.abs(p.x - hx) < tol && Math.abs(p.y - hy) < tol) handle = i;
        });
        if (handle !== null) {
          drag.current = { ...base, mode: "transformScale", handle, center: { x: b.x + b.w / 2, y: b.y + b.h / 2 } };
        } else if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
          drag.current = { ...base, mode: "transformMove" };
        } else {
          st.api.transformCancel();
        }
        return;
      }
      if (effTool === "move") {
        const hit = hitTest(d, p.x, p.y);
        if (hit && hit.id !== d.activeLayerId) st.api.selectLayer(hit.id);
        const layer = st.docRef.current?.layers.find((l) => l.id === st.docRef.current?.activeLayerId);
        if (!layer) return;
        drag.current = { ...base, mode: "move", layerStart: { x: layer.x, y: layer.y } };
        return;
      }
      if (effTool === "brush" || effTool === "eraser") {
        const layer = st.api.ensureRasterActive();
        if (!layer) return;
        if (st.editingMask && !layer.mask) return;
        const erase = effTool === "eraser";
        drag.current = { ...base, mode: "paint", erase };
        paintSegment(p, p, erase);
        st.bumpVersion();
      }
    },
    [paintSegment, toDoc],
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const st = stateRef.current;
      const dg = drag.current;
      if (!dg) return;
      const p = toDoc(e);
      if (!p) return;
      if (dg.mode === "pan") {
        const dx = e.clientX - dg.lastScreen.x;
        const dy = e.clientY - dg.lastScreen.y;
        st.setZoomPan(st.zoomRef.current, { x: dg.panStart.x + dx, y: dg.panStart.y + dy });
        return;
      }
      if (dg.mode === "paint") {
        paintSegment(dg.lastDoc, p, dg.erase);
        dg.lastDoc = p;
        st.bumpVersion();
        return;
      }
      if (dg.mode === "move") {
        st.api.moveActiveLayerBy(p.x - dg.lastDoc.x, p.y - dg.lastDoc.y);
        return;
      }
      if (dg.mode === "crop") {
        const d = st.docRef.current!;
        const x0 = Math.max(0, Math.min(d.w, Math.min(dg.lastDoc.x, p.x)));
        const y0 = Math.max(0, Math.min(d.h, Math.min(dg.lastDoc.y, p.y)));
        const x1 = Math.max(0, Math.min(d.w, Math.max(dg.lastDoc.x, p.x)));
        const y1 = Math.max(0, Math.min(d.h, Math.max(dg.lastDoc.y, p.y)));
        st.setCropRect({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
        return;
      }
      if (dg.mode === "marquee") {
        const d = st.docRef.current!;
        const x = Math.max(0, Math.min(d.w, dg.lastDoc.x));
        const y = Math.max(0, Math.min(d.h, dg.lastDoc.y));
        const x2 = Math.max(0, Math.min(d.w, p.x));
        const y2 = Math.max(0, Math.min(d.h, p.y));
        st.setSelection({ kind: st.marqueeKind as "rect" | "ellipse", x, y, w: x2 - x, h: y2 - y });
        return;
      }
      if (dg.mode === "shape") {
        st.setShapePreview({ x: dg.lastDoc.x, y: dg.lastDoc.y, w: p.x - dg.lastDoc.x, h: p.y - dg.lastDoc.y });
        return;
      }
      if (dg.mode === "gradient") {
        st.setGradientPreview({ from: dg.lastDoc, to: p });
        return;
      }
      if (dg.mode === "transformMove") {
        st.api.transformUpdate(p.x - dg.lastDoc.x, p.y - dg.lastDoc.y, null, 0);
        dg.lastDoc = p;
        return;
      }
      if (dg.mode === "transformScale" && st.transformBox) {
        const b = st.transformBox;
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        const sx = Math.max(0.02, (p.x - cx) / (b.w / 2));
        const sy = Math.max(0.02, (p.y - cy) / (b.h / 2));
        const uniform = e.shiftKey;
        const s = uniform ? Math.max(sx, sy) : null;
        st.api.transformUpdate(0, 0, s ?? Math.min(sx, sy), 0);
        return;
      }
    },
    [paintSegment, toDoc],
  );

  const onPointerUp = useCallback(() => {
    const st = stateRef.current;
    const dg = drag.current;
    drag.current = null;
    if (!dg) return;
    if (dg.mode === "paint") {
      st.bumpVersion();
      st.api.commitHistory(dg.erase ? "Eraser" : st.editingMask ? "Paint Mask" : "Brush");
    } else if (dg.mode === "move") {
      st.api.endMoveHistory();
    } else if (dg.mode === "crop") {
      const r = st.cropRectRef.current;
      if (!r || r.w <= 4 || r.h <= 4) st.setCropRect(null);
    } else if (dg.mode === "shape") {
      const r = st.shapePreviewRef?.current;
      st.setShapePreview(null);
      if (r && Math.abs(r.w) > 2 && Math.abs(r.h) > 2) st.api.commitShape(r);
    } else if (dg.mode === "gradient") {
      const g = st.gradientPreviewRef?.current;
      st.setGradientPreview(null);
      if (g) st.api.commitGradient(g.from, g.to);
    }
  }, []);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = stateRef.current;
      const d = st.docRef.current;
      if (!d) return;
      const rect = cv.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const factor = Math.exp(-e.deltaY * 0.0025);
        const nz = Math.max(0.05, Math.min(32, st.zoomRef.current * factor));
        const cx = e.clientX - rect.left - rect.width / 2;
        const cy = e.clientY - rect.top - rect.height / 2;
        const old = st.zoomRef.current;
        st.setZoomPan(nz, {
          x: st.panRef.current.x - cx * (nz / old - 1),
          y: st.panRef.current.y - cy * (nz / old - 1),
        });
      } else {
        st.setZoomPan(st.zoomRef.current, {
          x: st.panRef.current.x - (e.shiftKey ? e.deltaY : e.deltaX),
          y: st.panRef.current.y - (e.shiftKey ? 0 : e.deltaY),
        });
      }
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  }, []);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) stateRef.current.api.onOpenFile(file);
  }, []);

  const effCursor = cursorFor(tool, spaceDown);

  return (
    <div
      ref={wrapRef}
      className="ed-stage"
      style={{ cursor: effCursor }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <canvas
        ref={canvasRef}
        className="ed-stage-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          const st = stateRef.current;
          const doc = st.docRef.current;
          if (!doc) return;
          const p = toDoc(e);
          if (!p) return;
          const hit = hitTest(doc, p.x, p.y);
          if (hit && hit.kind === "text") st.api.editTextLayer(hit.id);
        }}
      />
      {dragOver && <div className="ed-drop-hint">Drop image to import as a layer</div>}
    </div>
  );
}
