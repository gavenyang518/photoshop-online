"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  BrushSettings,
  Doc,
  HistoryEntry,
  Rect,
  Selection,
  TextData,
  ToolId,
} from "@/lib/editor/types";
import { FILTERS } from "@/lib/editor/types";
import {
  activeLayer,
  addLayer,
  cloneDoc,
  createDoc,
  createTextLayer,
  deleteLayer,
  duplicateLayer,
} from "@/lib/editor/doc";
import {
  addMask,
  applyMask,
  bakeFilter,
  canvasSizeDoc,
  clearLayerPixels,
  cropDoc,
  deleteMask,
  docFromImage,
  flattenImage,
  flipDoc,
  floodFill,
  imageSizeDoc,
  layerFromImage,
  mergeDown,
  rasterizeLayer,
  transformLayer,
} from "@/lib/editor/ops";
import { applySelectionClip, normalizeSelection, layerBounds } from "@/lib/editor/render";
import { centerLayerInDoc as centerLayer } from "@/lib/editor/ops";
import { downloadBlob, exportDocBlob, loadImageFile } from "@/lib/editor/imageio";
import { MenuBar } from "./MenuBar";
import type { MenuDef } from "./MenuBar";
import { Toolbox } from "./Toolbox";
import { OptionsBar } from "./OptionsBar";
import { Stage } from "./Stage";
import type { StageApi } from "./Stage";
import { ColorPanel, HistoryPanel, LayersPanel } from "./Panels";
import {
  AboutDialog,
  ExportJpgDialog,
  FilterDialog,
  HOME_TEMPLATES,
  NewDocDialog,
  ShortcutsDialog,
  SizeDialog,
  TemplateDialog,
  TextDialog,
} from "./Dialogs";
import type { DialogState } from "./Dialogs";
import { HomeScreen } from "./HomeScreen";

const HISTORY_LIMIT = 30;

export function EditorApp() {
  const [doc, setDoc] = useState<Doc | null>(null);
  const docRef = useRef<Doc | null>(null);
  const [version, setVersion] = useState(0);
  const bumpVersion = useCallback(() => setVersion((v) => v + 1), []);

  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const historyRef = useRef<HistoryEntry[]>([]);
  const [redoStack, setRedoStack] = useState<HistoryEntry[]>([]);
  const redoRef = useRef<HistoryEntry[]>([]);

  const [tool, setTool] = useState<ToolId>("move");
  const [color, setColor] = useState("#3482f6");
  const [secondaryColor, setSecondaryColor] = useState("#ffffff");
  const [brush, setBrush] = useState<BrushSettings>({ size: 24, hardness: 0.9 });
  const [zoom, setZoomState] = useState(1);
  const zoomRef = useRef(1);
  const [pan, setPanState] = useState({ x: 0, y: 0 });
  const panRef = useRef({ x: 0, y: 0 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [cropRect, setCropRect] = useState<Rect | null>(null);
  const cropRectRef = useRef<Rect | null>(null);
  const [preview, setPreview] = useState<{ layerId: string; css: string } | null>(null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [homeError, setHomeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // new feature state
  const [marqueeKind, setMarqueeKind] = useState<"rect" | "ellipse">("rect");
  const [shapeKind, setShapeKind] = useState<"rect" | "ellipse" | "line">("rect");
  const [shapeFill, setShapeFill] = useState(false);
  const [gradientKind, setGradientKind] = useState<"fg-transparent" | "fg-bg">("fg-transparent");
  const [bucketTolerance, setBucketTolerance] = useState(20);
  const [editingMask, setEditingMask] = useState(false);
  const [shapePreview, setShapePreview] = useState<Rect | null>(null);
  const shapePreviewRef = useRef<Rect | null>(null);
  const [gradientPreview, setGradientPreview] = useState<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>(null);
  const gradientPreviewRef = useRef<{ from: { x: number; y: number }; to: { x: number; y: number } } | null>(null);
  const [transformBox, setTransformBox] = useState<Rect | null>(null);
  const [transformRotation, setTransformRotation] = useState(0);
  const transformRef = useRef<{ base: Rect; layerId: string } | null>(null);

  const setDocSync = useCallback((d: Doc | null) => {
    docRef.current = d;
    setDoc(d);
  }, []);

  const pushHistory = useCallback((label: string, d: Doc) => {
    const entry: HistoryEntry = { label, doc: cloneDoc(d) };
    const next = [...historyRef.current, entry].slice(-HISTORY_LIMIT);
    historyRef.current = next;
    setHistory(next);
    redoRef.current = [];
    setRedoStack([]);
  }, []);

  const commit = useCallback(
    (label: string, next: Doc) => {
      setDocSync(next);
      bumpVersion();
      pushHistory(label, next);
    },
    [setDocSync, pushHistory, bumpVersion],
  );

  const setZoomPan = useCallback((z: number, p: { x: number; y: number }) => {
    zoomRef.current = z;
    panRef.current = p;
    setZoomState(z);
    setPanState(p);
  }, []);

  const fitToScreen = useCallback(() => {
    const d = docRef.current;
    if (!d) return;
    const el = document.querySelector(".ed-stage");
    if (!el) return;
    const pad = 48;
    const z = Math.min((el.clientWidth - pad) / d.w, (el.clientHeight - pad) / d.h, 8);
    setZoomPan(Math.max(0.05, z), { x: 0, y: 0 });
  }, [setZoomPan]);

  const undo = useCallback(() => {
    const h = historyRef.current;
    if (h.length <= 1) return;
    const popped = h.pop()!;
    redoRef.current = [...redoRef.current, popped].slice(-HISTORY_LIMIT);
    setRedoStack(redoRef.current);
    historyRef.current = [...h];
    setHistory(historyRef.current);
    setDocSync(historyRef.current[historyRef.current.length - 1].doc);
    bumpVersion();
  }, [setDocSync, bumpVersion]);

  const redo = useCallback(() => {
    const r = redoRef.current;
    if (r.length === 0) return;
    const entry = r.pop()!;
    redoRef.current = [...r];
    setRedoStack(redoRef.current);
    historyRef.current = [...historyRef.current, entry].slice(-HISTORY_LIMIT);
    setHistory(historyRef.current);
    setDocSync(entry.doc);
    bumpVersion();
  }, [setDocSync, bumpVersion]);

  const jumpHistory = useCallback(
    (index: number) => {
      const h = historyRef.current;
      if (index < 0 || index >= h.length) return;
      const forward = h.slice(index + 1);
      historyRef.current = h.slice(0, index + 1);
      setHistory(historyRef.current);
      redoRef.current = [...forward.reverse(), ...redoRef.current].slice(-HISTORY_LIMIT);
      setRedoStack(redoRef.current);
      setDocSync(h[index].doc);
      bumpVersion();
    },
    [setDocSync, bumpVersion],
  );

  const newDoc = useCallback(
    (w: number, h: number, bg: "white" | "transparent") => {
      const d = createDoc(w, h, bg);
      historyRef.current = [];
      redoRef.current = [];
      setRedoStack([]);
      setDialog(null);
      setCropRect(null);
      cropRectRef.current = null;
      setDocSync(d);
      pushHistory("New Canvas", d);
      requestAnimationFrame(() => setTimeout(fitToScreen, 50));
    },
    [setDocSync, pushHistory, fitToScreen],
  );

  const openFile = useCallback(
    async (file: File) => {
      if (file.type && !file.type.startsWith("image/")) {
        setHomeError("That file is not an image.");
        return false;
      }
      setHomeError(null);
      try {
        const img = await loadImageFile(file);
        const name = file.name.replace(/\.[^.]+$/, "");
        const d = docFromImage(img, name);
        historyRef.current = [];
        redoRef.current = [];
        setRedoStack([]);
        setCropRect(null);
        cropRectRef.current = null;
        setDocSync(d);
        pushHistory("Open Image", d);
        requestAnimationFrame(() => setTimeout(fitToScreen, 50));
        return true;
      } catch {
        if (docRef.current) alert("Could not open that image file.");
        else setHomeError("PixelForge could not decode that image.");
        return false;
      }
    },
    [setDocSync, pushHistory, fitToScreen],
  );

  const openTemplate = useCallback(
    async (src: string, name: string) => {
      setHomeError(null);
      try {
        const response = await fetch(src);
        if (!response.ok) throw new Error("Template request failed");
        const blob = await response.blob();
        const file = new File([blob], `${name}.png`, { type: blob.type || "image/png" });
        const opened = await openFile(file);
        if (opened) setDialog(null);
      } catch {
        setHomeError("That template is unavailable. Please try another one.");
        setDialog(null);
      }
    },
    [openFile],
  );

  const importAsLayer = useCallback(
    async (file: File) => {
      const d = docRef.current;
      if (!d) return;
      try {
        const img = await loadImageFile(file);
        const name = file.name.replace(/\.[^.]+$/, "");
        const layer = centerLayer(d, layerFromImage(img, name));
        commit("Import Layer", { ...d, layers: [...d.layers, layer], activeLayerId: layer.id });
      } catch {
        alert("Could not import that image file.");
      }
    },
    [commit],
  );

  const exportImage = useCallback(
    async (format: "png" | "jpeg" | "webp", quality = 0.92) => {
      const d = docRef.current;
      if (!d) return;
      const blob = await exportDocBlob(d, format, quality);
      const ext = format === "png" ? "png" : format === "jpeg" ? "jpg" : "webp";
      downloadBlob(blob, `${d.name}.${ext}`);
    },
    [],
  );

  const defaultText = useCallback(
    (documentHeight: number): TextData => ({ text: "Your text", font: "Arial, Helvetica, sans-serif", size: Math.max(16, Math.round(documentHeight / 12)), color, bold: false, italic: false }),
    [color],
  );

  const applyText = useCallback(
    (data: TextData, x: number, y: number, layerId?: string) => {
      const d = docRef.current;
      if (!d) return;
      if (layerId) {
        commit("Edit Text", {
          ...d,
          layers: d.layers.map((l) => (l.id === layerId ? { ...l, text: data, name: data.text.split("\n")[0].slice(0, 24) || l.name } : l)),
        });
      } else {
        const layer = createTextLayer(x, y, data);
        commit("Add Text", { ...d, layers: [...d.layers, layer], activeLayerId: layer.id });
      }
      setDialog(null);
    },
    [commit],
  );

  const ensureRasterActive = useCallback((): import("@/lib/editor/types").Layer | null => {
    const d = docRef.current;
    if (!d) return null;
    const l = activeLayer(d);
    if (!l) return null;
    if (l.kind === "text") {
      const nd = rasterizeLayer(d, l.id);
      commit("Rasterize Text", nd);
      return activeLayer(nd);
    }
    return l;
  }, [commit]);

  // ---- new feature actions ----
  const setSelection = useCallback(
    (s: Selection | null) => {
      const d = docRef.current;
      if (!d) return;
      const norm = s ? normalizeSelection(s) : null;
      if (norm && (norm.w < 2 || norm.h < 2)) {
        setDocSync({ ...d, selection: null });
        return;
      }
      setDocSync({ ...d, selection: norm });
    },
    [setDocSync],
  );

  const bucketFill = useCallback(
    (x: number, y: number) => {
      const d = docRef.current;
      const l = d && activeLayer(d);
      if (!d || !l) return;
      const target = editingMask && l.mask ? l.mask : l.canvas;
      if (!target) return;
      let fill = color;
      if (editingMask) {
        const lum = parseInt(color.replace("#", "").slice(0, 2), 16) / 255;
        fill = lum < 0.5 ? "rgba(0,0,0,0)" : "#ffffff";
      }
      floodFill(d, l.id, x, y, fill, bucketTolerance, editingMask ? null : d.selection);
      bumpVersion();
      pushHistory("Paint Bucket", d);
    },
    [color, bucketTolerance, editingMask, bumpVersion, pushHistory],
  );

  const commitShape = useCallback(
    (r: Rect) => {
      const d = docRef.current;
      const l = d && activeLayer(d);
      if (!d || !l || !l.canvas) return;
      const ctx = l.canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.translate(-l.x, -l.y);
      if (d.selection) applySelectionClip(ctx, d.selection);
      const x = Math.min(r.x, r.x + r.w);
      const y = Math.min(r.y, r.y + r.h);
      const w = Math.abs(r.w);
      const h = Math.abs(r.h);
      ctx.fillStyle = color;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, brush.size / 4);
      if (shapeKind === "rect") {
        if (shapeFill) ctx.fillRect(x, y, w, h);
        else ctx.strokeRect(x, y, w, h);
      } else if (shapeKind === "ellipse") {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        if (shapeFill) ctx.fill();
        else ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + r.w, r.y + r.h);
        ctx.stroke();
      }
      ctx.restore();
      bumpVersion();
      pushHistory("Shape", d);
    },
    [color, shapeKind, shapeFill, brush.size, bumpVersion, pushHistory],
  );

  const commitGradient = useCallback(
    (from: { x: number; y: number }, to: { x: number; y: number }) => {
      const d = docRef.current;
      const l = d && activeLayer(d);
      if (!d || !l || !l.canvas) return;
      const ctx = l.canvas.getContext("2d");
      if (!ctx) return;
      ctx.save();
      ctx.translate(-l.x, -l.y);
      if (d.selection) applySelectionClip(ctx, d.selection);
      const grad = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
      if (gradientKind === "fg-transparent") {
        grad.addColorStop(0, color);
        grad.addColorStop(1, color + "00");
      } else {
        grad.addColorStop(0, color);
        grad.addColorStop(1, secondaryColor);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(d.selection ? d.selection.x : 0, d.selection ? d.selection.y : 0, d.selection ? d.selection.w : d.w, d.selection ? d.selection.h : d.h);
      ctx.restore();
      bumpVersion();
      pushHistory("Gradient", d);
    },
    [color, secondaryColor, gradientKind, bumpVersion, pushHistory],
  );

  const transformStart = useCallback(() => {
    const d = docRef.current;
    const l = d && activeLayer(d);
    if (!d || !l) return;
    const b = layerBounds(l);
    transformRef.current = { base: b, layerId: l.id };
    setTransformBox(b);
    setTransformRotation(0);
  }, []);

  const transformUpdate = useCallback((dx: number, dy: number, scale: number | null, rotation: number) => {
    const t = transformRef.current;
    if (!t) return;
    setTransformBox((b) => {
      if (!b) return b;
      let nb: Rect = b;
      if (dx || dy) nb = { ...nb, x: nb.x + dx, y: nb.y + dy };
      if (scale !== null) nb = { ...nb, w: Math.max(4, t.base.w * scale), h: Math.max(4, t.base.h * scale), x: t.base.x + (t.base.w - t.base.w * scale) / 2 + (nb.x - b.x), y: t.base.y + (t.base.h - t.base.h * scale) / 2 + (nb.y - b.y) };
      if (rotation) setTransformRotation((r) => r + rotation);
      return nb;
    });
  }, []);

  const transformApply = useCallback(() => {
    const d = docRef.current;
    const t = transformRef.current;
    if (!d || !t || !transformBox) return;
    const scaleX = transformBox.w / t.base.w;
    const scaleY = transformBox.h / t.base.h;
    const dx = transformBox.x + transformBox.w / 2 - (t.base.x + t.base.w / 2);
    const dy = transformBox.y + transformBox.h / 2 - (t.base.y + t.base.h / 2);
    const nd = transformLayer(d, t.layerId, { scaleX, scaleY, rotation: transformRotation, dx, dy });
    commit("Free Transform", nd);
    transformRef.current = null;
    setTransformBox(null);
    setTransformRotation(0);
  }, [transformBox, transformRotation, commit]);

  const transformCancel = useCallback(() => {
    transformRef.current = null;
    setTransformBox(null);
    setTransformRotation(0);
  }, []);

  const stageApi: StageApi = {
    ensureRasterActive,
    commitHistory: (label) => {
      const d = docRef.current;
      if (d) pushHistory(label, d);
    },
    moveActiveLayerBy: (dx, dy) => {
      const d = docRef.current;
      if (!d) return;
      setDocSync({ ...d, layers: d.layers.map((l) => (l.id === d.activeLayerId ? { ...l, x: l.x + dx, y: l.y + dy } : l)) });
      bumpVersion();
    },
    endMoveHistory: () => {
      const d = docRef.current;
      if (d) pushHistory("Move Layer", d);
    },
    openTextDialog: (x, y) => setDialog({ type: "text", x, y }),
    editTextLayer: (layerId) => {
      const d = docRef.current;
      const l = d?.layers.find((x) => x.id === layerId);
      if (l?.text) setDialog({ type: "text", x: l.x, y: l.y, layerId });
    },
    applyCrop: (r) => {
      const d = docRef.current;
      if (!d) return;
      commit("Crop", cropDoc(d, r));
      setCropRect(null);
      cropRectRef.current = null;
    },
    onOpenFile: (f) => {
      if (docRef.current) importAsLayer(f);
      else void openFile(f);
    },
    selectLayer: (id) => {
      const d = docRef.current;
      if (!d) return;
      setDocSync({ ...d, activeLayerId: id });
    },
    setSelection,
    bucketFill,
    commitShape,
    commitGradient,
    transformStart,
    transformUpdate,
    transformApply,
    transformCancel,
  };

  // keep preview refs in sync
  useEffect(() => { shapePreviewRef.current = shapePreview; }, [shapePreview]);
  useEffect(() => { gradientPreviewRef.current = gradientPreview; }, [gradientPreview]);
  useEffect(() => { cropRectRef.current = cropRect; }, [cropRect]);

  useEffect(() => {
    const isTyping = (t: EventTarget | null) => {
      const el = t as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      if (dialog) return;
      const mod = e.metaKey || e.ctrlKey;
      if (e.code === "Space") {
        e.preventDefault();
        setSpaceDown(true);
        return;
      }
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "n") { e.preventDefault(); setDialog({ type: "new" }); return; }
      if (mod && e.key.toLowerCase() === "o") { e.preventDefault(); fileInputRef.current?.click(); return; }
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (e.shiftKey) setDialog({ type: "exportJpg" });
        else void exportImage("png");
        return;
      }
      if (mod && e.key.toLowerCase() === "d") { e.preventDefault(); setSelection(null); return; }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        const d = docRef.current;
        if (d) setSelection({ kind: "rect", x: 0, y: 0, w: d.w, h: d.h });
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === "i") {
        e.preventDefault();
        const d = docRef.current;
        if (d) setSelection({ kind: "rect", x: 0, y: 0, w: d.w, h: d.h });
        return;
      }
      if (mod && e.key.toLowerCase() === "t") {
        e.preventDefault();
        if (transformBox) transformApply();
        else { setTool("transform"); transformStart(); }
        return;
      }
      if (mod && e.key.toLowerCase() === "backspace") {
        e.preventDefault();
        const d = docRef.current;
        const l = d && activeLayer(d);
        if (d && l) commit("Clear Layer", clearLayerPixels(d, l.id));
        return;
      }
      switch (e.key) {
        case "v": case "V": setTool("move"); break;
        case "b": case "B": setTool("brush"); break;
        case "e": case "E": setTool("eraser"); break;
        case "t": case "T": setTool("text"); break;
        case "c": case "C": setTool("crop"); break;
        case "i": case "I": setTool("eyedropper"); break;
        case "h": case "H": setTool("hand"); break;
        case "z": case "Z": setTool("zoom"); break;
        case "m": case "M": setTool("marquee"); break;
        case "g": case "G": setTool(e.shiftKey ? "gradient" : "bucket"); break;
        case "u": case "U": setTool("shape"); break;
        case "[": setBrush((b) => ({ ...b, size: Math.max(1, b.size - 4) })); break;
        case "]": setBrush((b) => ({ ...b, size: Math.min(300, b.size + 4) })); break;
        case "0": fitToScreen(); break;
        case "1": setZoomPan(1, panRef.current); break;
        case "=": case "+": setZoomPan(Math.min(32, zoomRef.current * 1.25), panRef.current); break;
        case "-": setZoomPan(Math.max(0.05, zoomRef.current / 1.25), panRef.current); break;
        case "Enter": {
          if (transformBox) { transformApply(); break; }
          const r = cropRectRef.current;
          if (r && r.w > 4 && r.h > 4) stageApi.applyCrop(r);
          break;
        }
        case "Escape":
          if (transformBox) transformCancel();
          setCropRect(null);
          cropRectRef.current = null;
          break;
        case "Delete": case "Backspace": {
          const d = docRef.current;
          if (d && d.activeLayerId) commit("Delete Layer", deleteLayer(d));
          break;
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpaceDown(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog, undo, redo, fitToScreen, setZoomPan, commit, exportImage, transformBox, transformApply, transformStart, setSelection]);

  const d0 = doc;
  const hasDoc = !!d0;
  const d0Active = d0 ? activeLayer(d0) : null;

  const menus: MenuDef[] = [
    {
      label: "File",
      items: [
        { label: "New Canvas…", shortcut: "⌘N", action: () => setDialog({ type: "new" }) },
        { label: "Open Image…", shortcut: "⌘O", action: () => fileInputRef.current?.click() },
        { label: "Import as Layer…", action: () => importInputRef.current?.click(), disabled: !hasDoc },
        { sep: true },
        { label: "Export PNG", shortcut: "⌘S", action: () => void exportImage("png"), disabled: !hasDoc },
        { label: "Export JPG…", shortcut: "⇧⌘S", action: () => setDialog({ type: "exportJpg" }), disabled: !hasDoc },
        { label: "Export WebP", action: () => void exportImage("webp"), disabled: !hasDoc },
      ],
    },
    {
      label: "Edit",
      items: [
        { label: "Undo", shortcut: "⌘Z", action: undo, disabled: history.length <= 1 },
        { label: "Redo", shortcut: "⇧⌘Z", action: redo, disabled: redoStack.length === 0 },
        { sep: true },
        {
          label: "Clear Layer",
          disabled: !d0Active,
          action: () => {
            const d = docRef.current;
            const l = d && activeLayer(d);
            if (d && l) commit("Clear Layer", clearLayerPixels(d, l.id));
          },
        },
      ],
    },
    {
      label: "Image",
      items: [
        { label: "Image Size…", action: () => setDialog({ type: "imageSize" }), disabled: !hasDoc },
        { label: "Canvas Size…", action: () => setDialog({ type: "canvasSize" }), disabled: !hasDoc },
        { sep: true },
        { label: "Flip Horizontal", disabled: !hasDoc, action: () => docRef.current && commit("Flip Horizontal", flipDoc(docRef.current, "h")) },
        { label: "Flip Vertical", disabled: !hasDoc, action: () => docRef.current && commit("Flip Vertical", flipDoc(docRef.current, "v")) },
        { sep: true },
        { label: "Flatten Image", disabled: !hasDoc, action: () => docRef.current && commit("Flatten Image", flattenImage(docRef.current)) },
      ],
    },
    {
      label: "Layer",
      items: [
        { label: "New Layer", disabled: !hasDoc, action: () => docRef.current && commit("New Layer", addLayer(docRef.current).doc) },
        { label: "Duplicate Layer", disabled: !hasDoc, action: () => docRef.current && commit("Duplicate Layer", duplicateLayer(docRef.current)) },
        { label: "Delete Layer", disabled: !d0Active, action: () => docRef.current && commit("Delete Layer", deleteLayer(docRef.current)) },
        { sep: true },
        { label: "Rasterize Text", disabled: !d0Active || d0Active.kind !== "text", action: () => { const d = docRef.current; const l = d && activeLayer(d); if (d && l) commit("Rasterize Text", rasterizeLayer(d, l.id)); } },
        { label: "Merge Down", disabled: !hasDoc, action: () => { const d = docRef.current; if (!d) return; let d2 = d; const l = activeLayer(d); if (l && l.kind === "text") d2 = rasterizeLayer(d, l.id); commit("Merge Down", mergeDown(d2)); } },
        { sep: true },
        { label: "Add Layer Mask", disabled: !d0Active || (!!d0Active && !!d0Active.mask), action: () => { const d = docRef.current; const l = d && activeLayer(d); if (d && l) commit("Add Mask", addMask(d, l.id)); } },
        { label: "Apply Layer Mask", disabled: !d0Active || !d0Active?.mask, action: () => { const d = docRef.current; const l = d && activeLayer(d); if (d && l) commit("Apply Mask", applyMask(d, l.id)); } },
        { label: "Delete Layer Mask", disabled: !d0Active || !d0Active?.mask, action: () => { const d = docRef.current; const l = d && activeLayer(d); if (d && l) commit("Delete Mask", deleteMask(d, l.id)); } },
      ],
    },
    {
      label: "Select",
      items: [
        { label: "Select All", shortcut: "⌘A", disabled: !hasDoc, action: () => { const d = docRef.current; if (d) setSelection({ kind: "rect", x: 0, y: 0, w: d.w, h: d.h }); } },
        { label: "Deselect", shortcut: "⌘D", disabled: !d0?.selection, action: () => setSelection(null) },
        { label: "Inverse", shortcut: "⇧⌘I", disabled: !hasDoc, action: () => { const d = docRef.current; if (d) setSelection({ kind: "rect", x: 0, y: 0, w: d.w, h: d.h }); } },
      ],
    },
    {
      label: "Filter",
      items: FILTERS.map((f) => ({
        label: `${f.label}…`,
        disabled: !d0Active,
        action: () => setDialog({ type: "filter", filter: f }),
      })),
    },
    {
      label: "View",
      items: [
        { label: "Zoom In", action: () => setZoomPan(Math.min(32, zoomRef.current * 1.25), panRef.current), disabled: !hasDoc },
        { label: "Zoom Out", action: () => setZoomPan(Math.max(0.05, zoomRef.current / 1.25), panRef.current), disabled: !hasDoc },
        { label: "Fit on Screen", shortcut: "0", action: fitToScreen, disabled: !hasDoc },
        { label: "Actual Pixels (100%)", shortcut: "1", action: () => setZoomPan(1, panRef.current), disabled: !hasDoc },
      ],
    },
    {
      label: "Help",
      items: [
        { label: "About PixelForge", action: () => setDialog({ type: "about" }) },
        { label: "Keyboard Shortcuts", action: () => setDialog({ type: "shortcuts" }) },
      ],
    },
  ];

  if (!d0) {
    return (
      <div className="ed-home-root">
        <HomeScreen
          error={homeError}
          onNewProject={() => setDialog({ type: "new" })}
          onOpenComputer={() => fileInputRef.current?.click()}
          onOpenTemplates={() => setDialog({ type: "templates" })}
          onSquareCanvas={() => newDoc(1080, 1080, "transparent")}
          onOpenSample={() => {
            const sample = HOME_TEMPLATES[0];
            void openTemplate(sample.src, sample.name);
          }}
          onKeyboardGuide={() => setDialog({ type: "shortcuts" })}
          onDropFile={(file) => void openFile(file)}
        />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void openFile(file);
            event.target.value = "";
          }}
        />
        {dialog?.type === "new" && <NewDocDialog onClose={() => setDialog(null)} onCreate={newDoc} />}
        {dialog?.type === "templates" && (
          <TemplateDialog
            onClose={() => setDialog(null)}
            onSelect={(src, name) => void openTemplate(src, name)}
          />
        )}
        {dialog?.type === "shortcuts" && <ShortcutsDialog onClose={() => setDialog(null)} />}
      </div>
    );
  }

  return (
    <div className="ed-root">
      <MenuBar menus={menus} />
      <OptionsBar
        tool={tool}
        brush={brush}
        setBrush={setBrush}
        color={color}
        setColor={setColor}
        cropRect={cropRect}
        applyCrop={() => { const r = cropRectRef.current; if (r) stageApi.applyCrop(r); }}
        cancelCrop={() => { setCropRect(null); cropRectRef.current = null; }}
        zoom={zoom}
        setZoom={(z) => setZoomPan(Math.max(0.05, Math.min(32, z)), panRef.current)}
        fit={fitToScreen}
        hasDoc={hasDoc}
        marqueeKind={marqueeKind}
        setMarqueeKind={setMarqueeKind}
        bucketTolerance={bucketTolerance}
        setBucketTolerance={setBucketTolerance}
        shapeKind={shapeKind}
        setShapeKind={setShapeKind}
        shapeFill={shapeFill}
        setShapeFill={setShapeFill}
        gradientKind={gradientKind}
        setGradientKind={setGradientKind}
        transformActive={!!transformBox}
        transformApply={transformApply}
        transformCancel={transformCancel}
        selection={d0?.selection ?? null}
        deselect={() => setSelection(null)}
      />
      <div className="ed-main">
        <Toolbox tool={tool} setTool={setTool} />
        <Stage
          docRef={docRef}
          doc={doc}
          version={version}
          bumpVersion={bumpVersion}
          zoom={zoom}
          pan={pan}
          setZoomPan={setZoomPan}
          zoomRef={zoomRef}
          panRef={panRef}
          tool={tool}
          brush={brush}
          color={color}
          secondaryColor={secondaryColor}
          setColor={setColor}
          marqueeKind={marqueeKind}
          spaceDown={spaceDown}
          cropRect={cropRect}
          setCropRect={setCropRect}
          cropRectRef={cropRectRef}
          preview={preview}
          api={stageApi}
          selection={d0?.selection ?? null}
          setSelection={setSelection}
          shapePreview={shapePreview}
          setShapePreview={setShapePreview}
          shapePreviewRef={shapePreviewRef}
          gradientPreview={gradientPreview}
          setGradientPreview={setGradientPreview}
          gradientPreviewRef={gradientPreviewRef}
          transformBox={transformBox}
          transformRotation={transformRotation}
          editingMask={editingMask}
        />
        <aside className="ed-panels">
          {d0 && (
            <LayersPanel
              doc={d0}
              version={version}
              onCommit={commit}
              onSelect={(id) => { stageApi.selectLayer(id); setEditingMask(false); }}
              editingMask={editingMask}
              setEditingMask={setEditingMask}
            />
          )}
          <HistoryPanel history={history} redoCount={redoStack.length} onJump={jumpHistory} />
          <ColorPanel color={color} setColor={setColor} secondaryColor={secondaryColor} setSecondaryColor={setSecondaryColor} />
        </aside>
      </div>
      <footer className="ed-statusbar">
        <span>{d0 ? `${d0.name} — ${d0.w} × ${d0.h}px` : "No document"}</span>
        <span>{d0Active ? `Layer: ${d0Active.name}` : ""}</span>
        {d0?.selection && <span>Sel: {Math.round(d0.selection.w)} × {Math.round(d0.selection.h)}</span>}
        <span className="ed-status-zoom">{Math.round(zoom * 100)}%</span>
      </footer>

      <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void openFile(f); e.target.value = ""; }} />
      <input ref={importInputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importAsLayer(f); e.target.value = ""; }} />

      {dialog?.type === "new" && <NewDocDialog onClose={() => setDialog(null)} onCreate={newDoc} />}
      {dialog?.type === "imageSize" && d0 && (
        <SizeDialog title="Image Size" initialW={d0.w} initialH={d0.h} okLabel="Resize" onClose={() => setDialog(null)} onOk={(w, h) => { if (docRef.current) commit("Image Size", imageSizeDoc(docRef.current, w, h)); setDialog(null); requestAnimationFrame(() => setTimeout(fitToScreen, 50)); }} />
      )}
      {dialog?.type === "canvasSize" && d0 && (
        <SizeDialog title="Canvas Size" initialW={d0.w} initialH={d0.h} okLabel="Resize" onClose={() => setDialog(null)} onOk={(w, h) => { if (docRef.current) commit("Canvas Size", canvasSizeDoc(docRef.current, w, h)); setDialog(null); }} />
      )}
      {dialog?.type === "exportJpg" && d0 && (
        <ExportJpgDialog onClose={() => setDialog(null)} onExport={(q) => { setDialog(null); void exportImage("jpeg", q); }} />
      )}
      {dialog?.type === "text" && (
        <TextDialog initial={dialog.layerId ? d0?.layers.find((l) => l.id === dialog.layerId)?.text ?? defaultText(d0?.h ?? 800) : defaultText(d0?.h ?? 800)} onClose={() => setDialog(null)} onOk={(data) => applyText(data, dialog.x, dialog.y, dialog.layerId)} />
      )}
      {dialog?.type === "filter" && d0 && (
        <FilterDialog
          filter={dialog.filter}
          initial={dialog.filter.default}
          onPreview={(v) => { const l = activeLayer(docRef.current ?? d0); if (l) setPreview({ layerId: l.id, css: dialog.filter.css(v) }); }}
          onClose={() => { setPreview(null); setDialog(null); }}
          onOk={(v) => { const l = activeLayer(docRef.current ?? d0); setPreview(null); setDialog(null); if (docRef.current && l) commit(dialog.filter.label, bakeFilter(docRef.current, l.id, dialog.filter.css(v))); }}
        />
      )}
      {dialog?.type === "about" && <AboutDialog onClose={() => setDialog(null)} />}
      {dialog?.type === "shortcuts" && <ShortcutsDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
