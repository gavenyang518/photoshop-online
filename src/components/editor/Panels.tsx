"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  Layers as LayersIcon,
  Merge,
  Plus,
  Trash2,
} from "lucide-react";
import type { Doc, HistoryEntry, Layer } from "@/lib/editor/types";
import { BLEND_MODES } from "@/lib/editor/types";
import { activeLayer, addLayer, deleteLayer, duplicateLayer, reorderLayer } from "@/lib/editor/doc";
import { mergeDown, rasterizeLayer } from "@/lib/editor/ops";
import { layerThumb } from "@/lib/editor/render";

function PanelShell({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <section className="ed-panel">
      <header className="ed-panel-head">
        <span>{title}</span>
        <span className="ed-panel-actions">{actions}</span>
      </header>
      {children}
    </section>
  );
}

function IconBtn({
  title,
  onClick,
  disabled,
  children,
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button className="ed-icon-btn" title={title} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function LayerRow({
  layer,
  active,
  version,
  onSelect,
  onToggleVisible,
  onRename,
}: {
  layer: Layer;
  active: boolean;
  version: number;
  onSelect: () => void;
  onToggleVisible: () => void;
  onRename: (name: string) => void;
}) {
  const thumbRef = useRef<HTMLCanvasElement>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(layer.name);

  useEffect(() => {
    const cv = thumbRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const t = layerThumb(layer, cv.width, cv.height);
    if (t) ctx.drawImage(t, 0, 0);
    else {
      ctx.fillStyle = layer.kind === "text" ? "#5b7d9e" : "#666";
      ctx.fillRect(0, 0, cv.width, cv.height);
    }
  }, [layer, version]);

  return (
    <div
      className={`ed-layer-row${active ? " active" : ""}`}
      onClick={onSelect}
      onDoubleClick={() => {
        setDraft(layer.name);
        setEditing(true);
      }}
    >
      <button
        className="ed-eye"
        title={layer.visible ? "Hide layer" : "Show layer"}
        onClick={(e) => {
          e.stopPropagation();
          onToggleVisible();
        }}
      >
        {layer.visible ? <Eye size={13} /> : <EyeOff size={13} />}
      </button>
      <canvas ref={thumbRef} width={34} height={26} className="ed-layer-thumb" />
      {editing ? (
        <input
          autoFocus
          className="ed-rename"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            onRename(draft.trim() || layer.name);
            setEditing(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setEditing(false);
          }}
          onClick={(e) => e.stopPropagation()}
        />
      ) : (
        <span className="ed-layer-name" title={layer.name}>
          {layer.kind === "text" ? "T  " : ""}
          {layer.name}
        </span>
      )}
    </div>
  );
}

function addLayerCommit(d: Doc) {
  return addLayer(d).doc;
}
function duplicateCommit(d: Doc) {
  return duplicateLayer(d);
}
function reorderCommit(d: Doc, dir: 1 | -1) {
  return reorderLayer(d, dir);
}
function deleteCommit(d: Doc) {
  return deleteLayer(d);
}
function mergeCommit(d: Doc) {
  let d2 = d;
  const act = activeLayer(d);
  if (act && act.kind === "text") d2 = rasterizeLayer(d, act.id);
  return mergeDown(d2);
}

export function LayersPanel({
  doc,
  version,
  onCommit,
  onSelect,
  editingMask,
  setEditingMask,
}: {
  doc: Doc;
  version: number;
  onCommit: (label: string, next: Doc) => void;
  onSelect: (id: string) => void;
  editingMask: boolean;
  setEditingMask: (v: boolean) => void;
}) {
  const act = activeLayer(doc);
  const setBlend = (mode: string) => {
    if (!act) return;
    onCommit(
      "Blend Mode",
      { ...doc, layers: doc.layers.map((l) => (l.id === act.id ? { ...l, blendMode: mode as Layer["blendMode"] } : l)) },
    );
  };
  const setOpacity = (v: number) => {
    if (!act) return;
    onCommit(
      "Layer Opacity",
      { ...doc, layers: doc.layers.map((l) => (l.id === act.id ? { ...l, opacity: v } : l)) },
    );
  };
  return (
    <PanelShell
      title="Layers"
      actions={
        <>
          <IconBtn title="New layer" onClick={() => onCommit("New Layer", addLayerCommit(doc))}>
            <Plus size={13} />
          </IconBtn>
          <IconBtn title="Duplicate layer" disabled={!act} onClick={() => onCommit("Duplicate Layer", duplicateCommit(doc))}>
            <Copy size={13} />
          </IconBtn>
          <IconBtn title="Move up" disabled={!act} onClick={() => onCommit("Reorder Layer", reorderCommit(doc, 1))}>
            <ArrowUp size={13} />
          </IconBtn>
          <IconBtn title="Move down" disabled={!act} onClick={() => onCommit("Reorder Layer", reorderCommit(doc, -1))}>
            <ArrowDown size={13} />
          </IconBtn>
          <IconBtn title="Merge down" disabled={!act} onClick={() => onCommit("Merge Down", mergeCommit(doc))}>
            <Merge size={13} />
          </IconBtn>
          <IconBtn title="Delete layer" disabled={!act} onClick={() => onCommit("Delete Layer", deleteCommit(doc))}>
            <Trash2 size={13} />
          </IconBtn>
        </>
      }
    >
      <div className="ed-layer-list">
        {doc.layers.length === 0 && (
          <p className="ed-panel-empty"><LayersIcon size={14} /> No layers yet</p>
        )}
        {[...doc.layers].reverse().map((l) => (
          <LayerRow
            key={l.id}
            layer={l}
            version={version}
            active={l.id === doc.activeLayerId}
            onSelect={() => onSelect(l.id)}
            onToggleVisible={() =>
              onCommit(
                "Toggle Visibility",
                { ...doc, layers: doc.layers.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)) },
              )
            }
            onRename={(name) =>
              onCommit("Rename Layer", { ...doc, layers: doc.layers.map((x) => (x.id === l.id ? { ...x, name } : x)) })
            }
          />
        ))}
      </div>
      {act && (
        <div className="ed-opacity-row">
          <span className="ed-opt-label">Blend</span>
          <select className="ed-blend-select" value={act.blendMode} onChange={(e) => setBlend(e.target.value)} aria-label="Blend mode">
            {BLEND_MODES.map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </div>
      )}
      {act && (
        <div className="ed-opacity-row">
          <span className="ed-opt-label">Opacity</span>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(act.opacity * 100)}
            onChange={(e) => setOpacity(Number(e.target.value) / 100)}
          />
          <span className="ed-opt-value">{Math.round(act.opacity * 100)}%</span>
        </div>
      )}
      {act && act.mask && (
        <div className={`ed-mask-row${editingMask ? " active" : ""}`}>
          <button
            className="ed-mask-toggle"
            title="Click to paint on the mask (black hides, white reveals)"
            onClick={() => setEditingMask(!editingMask)}
          >
            {editingMask ? "Painting: MASK" : "Painting: PIXELS"}
          </button>
        </div>
      )}
    </PanelShell>
  );
}

export function HistoryPanel({
  history,
  redoCount,
  onJump,
}: {
  history: HistoryEntry[];
  redoCount: number;
  onJump: (index: number) => void;
}) {
  return (
    <PanelShell title={redoCount > 0 ? `History (+${redoCount})` : "History"}>
      <div className="ed-history-list">
        {history.map((h, i) => (
          <button
            key={i}
            className={`ed-history-item${i === history.length - 1 ? " active" : ""}`}
            onClick={() => onJump(i)}
          >
            {h.label}
          </button>
        ))}
      </div>
    </PanelShell>
  );
}

export function ColorPanel({
  color,
  setColor,
  secondaryColor,
  setSecondaryColor,
}: {
  color: string;
  setColor: (c: string) => void;
  secondaryColor: string;
  setSecondaryColor: (c: string) => void;
}) {
  const swatches = [
    "#000000", "#ffffff", "#ef4444", "#f97316", "#eab308",
    "#22c55e", "#3b82f6", "#8b5cf6", "#ec4899", "#78716c",
  ];
  return (
    <PanelShell title="Color">
      <div className="ed-color-row">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(color) ? color : "#000000"}
          onChange={(e) => setColor(e.target.value)}
          className="ed-color-input big"
          aria-label="Primary color"
        />
        <input
          type="text"
          className="ed-color-text"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          aria-label="Primary color value"
        />
      </div>
      <div className="ed-color-row">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(secondaryColor) ? secondaryColor : "#ffffff"}
          onChange={(e) => setSecondaryColor(e.target.value)}
          className="ed-color-input"
          aria-label="Secondary color"
        />
        <input
          type="text"
          className="ed-color-text"
          value={secondaryColor}
          onChange={(e) => setSecondaryColor(e.target.value)}
          aria-label="Secondary color value"
        />
      </div>
      <div className="ed-swatches">
        {swatches.map((s) => (
          <button
            key={s}
            className="ed-swatch"
            style={{ background: s }}
            title={s}
            onClick={() => setColor(s)}
            aria-label={`Set color ${s}`}
          />
        ))}
      </div>
    </PanelShell>
  );
}
