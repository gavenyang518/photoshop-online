"use client";

import type { BrushSettings, Rect, Selection, ToolId } from "@/lib/editor/types";

interface Props {
  tool: ToolId;
  brush: BrushSettings;
  setBrush: (b: BrushSettings) => void;
  color: string;
  setColor: (c: string) => void;
  cropRect: Rect | null;
  applyCrop: () => void;
  cancelCrop: () => void;
  zoom: number;
  setZoom: (z: number) => void;
  fit: () => void;
  hasDoc: boolean;
  marqueeKind: "rect" | "ellipse";
  setMarqueeKind: (k: "rect" | "ellipse") => void;
  bucketTolerance: number;
  setBucketTolerance: (t: number) => void;
  shapeKind: "rect" | "ellipse" | "line";
  setShapeKind: (k: "rect" | "ellipse" | "line") => void;
  shapeFill: boolean;
  setShapeFill: (f: boolean) => void;
  gradientKind: "fg-transparent" | "fg-bg";
  setGradientKind: (k: "fg-transparent" | "fg-bg") => void;
  transformActive: boolean;
  transformApply: () => void;
  transformCancel: () => void;
  selection: Selection | null;
  deselect: () => void;
}

function Label({ children }: { children: React.ReactNode }) {
  return <span className="ed-opt-label">{children}</span>;
}

export function OptionsBar(p: Props) {
  if (!p.hasDoc) {
    return (
      <div className="ed-options">
        <span className="ed-opt-hint">Create or open a canvas to start editing.</span>
      </div>
    );
  }
  const selInfo = p.selection ? (
    <>
      <span className="ed-opt-value">Sel {Math.round(p.selection.w)}×{Math.round(p.selection.h)} {p.selection.kind}</span>
      <button className="ed-btn" onClick={p.deselect}>Deselect</button>
    </>
  ) : null;

  switch (p.tool) {
    case "brush":
    case "eraser":
      return (
        <div className="ed-options">
          <Label>{p.tool === "brush" ? "Brush" : "Eraser"}</Label>
          <Label>Size</Label>
          <input type="range" min={1} max={300} value={p.brush.size} onChange={(e) => p.setBrush({ ...p.brush, size: Number(e.target.value) })} />
          <span className="ed-opt-value">{p.brush.size}px</span>
          <Label>Hardness</Label>
          <input type="range" min={5} max={100} value={Math.round(p.brush.hardness * 100)} onChange={(e) => p.setBrush({ ...p.brush, hardness: Number(e.target.value) / 100 })} />
          <span className="ed-opt-value">{Math.round(p.brush.hardness * 100)}%</span>
          {p.tool === "brush" && (
            <>
              <Label>Color</Label>
              <input type="color" value={p.color} onChange={(e) => p.setColor(e.target.value)} className="ed-color-input" aria-label="Brush color" />
            </>
          )}
          <span className="ed-opt-hint">[ / ] resize</span>
          {selInfo}
        </div>
      );
    case "marquee":
      return (
        <div className="ed-options">
          <Label>Marquee</Label>
          <button className={`ed-btn${p.marqueeKind === "rect" ? " ed-btn-primary" : ""}`} onClick={() => p.setMarqueeKind("rect")}>Rect</button>
          <button className={`ed-btn${p.marqueeKind === "ellipse" ? " ed-btn-primary" : ""}`} onClick={() => p.setMarqueeKind("ellipse")}>Ellipse</button>
          <span className="ed-opt-hint">Drag to select. ⌘A all · ⌘D deselect · tools honor the selection.</span>
          {selInfo}
        </div>
      );
    case "bucket":
      return (
        <div className="ed-options">
          <Label>Paint Bucket</Label>
          <Label>Tolerance</Label>
          <input type="range" min={0} max={100} value={p.bucketTolerance} onChange={(e) => p.setBucketTolerance(Number(e.target.value))} />
          <span className="ed-opt-value">{p.bucketTolerance}</span>
          <span className="ed-opt-hint">Click to fill a similar-color region.</span>
          {selInfo}
        </div>
      );
    case "shape":
      return (
        <div className="ed-options">
          <Label>Shape</Label>
          <button className={`ed-btn${p.shapeKind === "rect" ? " ed-btn-primary" : ""}`} onClick={() => p.setShapeKind("rect")}>Rect</button>
          <button className={`ed-btn${p.shapeKind === "ellipse" ? " ed-btn-primary" : ""}`} onClick={() => p.setShapeKind("ellipse")}>Ellipse</button>
          <button className={`ed-btn${p.shapeKind === "line" ? " ed-btn-primary" : ""}`} onClick={() => p.setShapeKind("line")}>Line</button>
          <button className={`ed-btn${p.shapeFill ? " ed-btn-primary" : ""}`} onClick={() => p.setShapeFill(!p.shapeFill)}>{p.shapeFill ? "Filled" : "Outline"}</button>
          <span className="ed-opt-hint">Drag to draw on the active layer.</span>
          {selInfo}
        </div>
      );
    case "gradient":
      return (
        <div className="ed-options">
          <Label>Gradient</Label>
          <button className={`ed-btn${p.gradientKind === "fg-transparent" ? " ed-btn-primary" : ""}`} onClick={() => p.setGradientKind("fg-transparent")}>Color → Transparent</button>
          <button className={`ed-btn${p.gradientKind === "fg-bg" ? " ed-btn-primary" : ""}`} onClick={() => p.setGradientKind("fg-bg")}>Color → Background</button>
          <span className="ed-opt-hint">Drag on the canvas to set direction.</span>
          {selInfo}
        </div>
      );
    case "transform":
      return (
        <div className="ed-options">
          <Label>Free Transform</Label>
          {p.transformActive ? (
            <>
              <span className="ed-opt-hint">Drag inside to move · corner handles scale (Shift = uniform) · Enter applies · Esc cancels</span>
              <button className="ed-btn ed-btn-primary" onClick={p.transformApply}>Apply</button>
              <button className="ed-btn" onClick={p.transformCancel}>Cancel</button>
            </>
          ) : (
            <span className="ed-opt-hint">Click the canvas to start transforming the active layer (⌘T).</span>
          )}
        </div>
      );
    case "text":
      return (
        <div className="ed-options">
          <Label>Text</Label>
          <span className="ed-opt-hint">Click the canvas to add text. Double-click a text layer to edit it.</span>
        </div>
      );
    case "crop":
      return (
        <div className="ed-options">
          <Label>Crop</Label>
          {p.cropRect && p.cropRect.w > 4 ? (
            <>
              <span className="ed-opt-value">{Math.round(p.cropRect.w)} × {Math.round(p.cropRect.h)}</span>
              <button className="ed-btn ed-btn-primary" onClick={p.applyCrop}>Apply</button>
              <button className="ed-btn" onClick={p.cancelCrop}>Cancel</button>
              <span className="ed-opt-hint">Enter applies · Esc cancels</span>
            </>
          ) : (
            <span className="ed-opt-hint">Drag on the canvas to define a crop area.</span>
          )}
        </div>
      );
    case "eyedropper":
      return (
        <div className="ed-options">
          <Label>Eyedropper</Label>
          <span className="ed-opt-hint">Click anywhere on the canvas to sample a color.</span>
        </div>
      );
    case "hand":
    case "zoom":
      return (
        <div className="ed-options">
          <Label>{p.tool === "hand" ? "Hand" : "Zoom"}</Label>
          <button className="ed-btn" onClick={() => p.setZoom(p.zoom * 1.25)}>+</button>
          <button className="ed-btn" onClick={() => p.setZoom(p.zoom / 1.25)}>−</button>
          <button className="ed-btn" onClick={p.fit}>Fit</button>
          <button className="ed-btn" onClick={() => p.setZoom(1)}>100%</button>
          <span className="ed-opt-value">{Math.round(p.zoom * 100)}%</span>
          {p.tool === "zoom" && <span className="ed-opt-hint">Click to zoom in · Alt-click to zoom out</span>}
          {p.tool === "hand" && <span className="ed-opt-hint">Drag to pan · Space works with any tool</span>}
        </div>
      );
    case "move":
      return (
        <div className="ed-options">
          <Label>Move</Label>
          <span className="ed-opt-hint">Drag to move the active layer. Click a pixel to select its layer.</span>
          {selInfo}
        </div>
      );
  }
}

