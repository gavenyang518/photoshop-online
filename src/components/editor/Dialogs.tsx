"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import type { FilterDef, TextData } from "@/lib/editor/types";

export type DialogState =
  | { type: "new" }
  | { type: "imageSize" }
  | { type: "canvasSize" }
  | { type: "exportJpg" }
  | { type: "text"; x: number; y: number; layerId?: string }
  | { type: "filter"; filter: FilterDef }
  | { type: "about" }
  | { type: "shortcuts" }
  | { type: "templates" }
  | null;

export const HOME_TEMPLATES = [
  { name: "Sunset Study", src: "/media/templates/sunset.png" },
  { name: "Ocean Glass", src: "/media/templates/ocean.png" },
  { name: "Forest Light", src: "/media/templates/forest.png" },
  { name: "Neon Shapes", src: "/media/templates/neon.png" },
  { name: "Monochrome", src: "/media/templates/mono.png" },
  { name: "Ember Glow", src: "/media/templates/ember.png" },
] as const;

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="ed-modal-overlay" onMouseDown={onClose}>
      <div
        className={`ed-modal${wide ? " wide" : ""}`}
        onMouseDown={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="ed-modal-head">{title}</header>
        {children}
      </div>
    </div>
  );
}

function Footer({ onCancel, onOk, okLabel }: { onCancel: () => void; onOk: () => void; okLabel: string }) {
  return (
    <footer className="ed-modal-foot">
      <button className="ed-btn" onClick={onCancel}>Cancel</button>
      <button className="ed-btn ed-btn-primary" onClick={onOk}>{okLabel}</button>
    </footer>
  );
}

export function NewDocDialog({
  onClose,
  onCreate,
}: {
  onClose: () => void;
  onCreate: (w: number, h: number, bg: "white" | "transparent") => void;
}) {
  const [w, setW] = useState(1280);
  const [h, setH] = useState(800);
  const [bg, setBg] = useState<"white" | "transparent">("white");
  const presets: [string, number, number][] = [
    ["Custom", 0, 0],
    ["1920 × 1080", 1920, 1080],
    ["1280 × 800", 1280, 800],
    ["1080 × 1080", 1080, 1080],
    ["1080 × 1920", 1080, 1920],
    ["800 × 600", 800, 600],
  ];
  return (
    <Modal title="New Canvas" onClose={onClose}>
      <div className="ed-form">
        <label>Preset</label>
        <select
          onChange={(e) => {
            const p = presets[Number(e.target.value)];
            if (p[1] > 0) {
              setW(p[1]);
              setH(p[2]);
            }
          }}
        >
          {presets.map((p, i) => (
            <option key={p[0]} value={i}>{p[0]}</option>
          ))}
        </select>
        <label>Width</label>
        <input type="number" min={1} max={8192} value={w} onChange={(e) => setW(Number(e.target.value))} />
        <label>Height</label>
        <input type="number" min={1} max={8192} value={h} onChange={(e) => setH(Number(e.target.value))} />
        <label>Background</label>
        <div className="ed-radio-row">
          <label className="ed-radio">
            <input type="radio" checked={bg === "white"} onChange={() => setBg("white")} /> White
          </label>
          <label className="ed-radio">
            <input type="radio" checked={bg === "transparent"} onChange={() => setBg("transparent")} /> Transparent
          </label>
        </div>
      </div>
      <Footer onCancel={onClose} onOk={() => onCreate(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), bg)} okLabel="Create" />
    </Modal>
  );
}

export function SizeDialog({
  title,
  initialW,
  initialH,
  onClose,
  onOk,
  okLabel,
}: {
  title: string;
  initialW: number;
  initialH: number;
  onClose: () => void;
  onOk: (w: number, h: number) => void;
  okLabel: string;
}) {
  const [w, setW] = useState(initialW);
  const [h, setH] = useState(initialH);
  const [lock, setLock] = useState(true);
  const ratio = initialW / initialH;
  return (
    <Modal title={title} onClose={onClose}>
      <div className="ed-form">
        <label>Width</label>
        <input
          type="number" min={1} max={8192} value={w}
          onChange={(e) => {
            const nw = Number(e.target.value);
            setW(nw);
            if (lock && nw > 0) setH(Math.round(nw / ratio));
          }}
        />
        <label>Height</label>
        <input
          type="number" min={1} max={8192} value={h}
          onChange={(e) => {
            const nh = Number(e.target.value);
            setH(nh);
            if (lock && nh > 0) setW(Math.round(nh * ratio));
          }}
        />
        {title === "Image Size" && (
          <label className="ed-radio">
            <input type="checkbox" checked={lock} onChange={(e) => setLock(e.target.checked)} /> Keep aspect ratio
          </label>
        )}
      </div>
      <Footer onCancel={onClose} onOk={() => onOk(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))} okLabel={okLabel} />
    </Modal>
  );
}

export function ExportJpgDialog({
  onClose,
  onExport,
}: {
  onClose: () => void;
  onExport: (quality: number) => void;
}) {
  const [q, setQ] = useState(92);
  return (
    <Modal title="Export JPG" onClose={onClose}>
      <div className="ed-form">
        <label>Quality</label>
        <input type="range" min={10} max={100} value={q} onChange={(e) => setQ(Number(e.target.value))} />
        <span className="ed-opt-value">{q}%</span>
      </div>
      <Footer onCancel={onClose} onOk={() => onExport(q / 100)} okLabel="Export" />
    </Modal>
  );
}

const FONTS = [
  "Arial, Helvetica, sans-serif",
  "Georgia, serif",
  "'Times New Roman', Times, serif",
  "'Courier New', Courier, monospace",
  "Verdana, Geneva, sans-serif",
  "'Trebuchet MS', sans-serif",
  "system-ui, sans-serif",
];

export function TextDialog({
  initial,
  onClose,
  onOk,
}: {
  initial: TextData;
  onClose: () => void;
  onOk: (data: TextData) => void;
}) {
  const [data, setData] = useState<TextData>(initial);
  return (
    <Modal title="Text" onClose={onClose}>
      <div className="ed-form">
        <label>Content</label>
        <textarea
          rows={3}
          value={data.text}
          onChange={(e) => setData({ ...data, text: e.target.value })}
          placeholder="Type your text"
        />
        <label>Font</label>
        <select value={data.font} onChange={(e) => setData({ ...data, font: e.target.value })}>
          {FONTS.map((f) => (
            <option key={f} value={f}>{f.split(",")[0].replace(/'/g, "")}</option>
          ))}
        </select>
        <label>Size</label>
        <input
          type="number" min={6} max={512} value={data.size}
          onChange={(e) => setData({ ...data, size: Number(e.target.value) })}
        />
        <label>Color</label>
        <input
          type="color" value={/^#[0-9a-f]{6}$/i.test(data.color) ? data.color : "#000000"}
          onChange={(e) => setData({ ...data, color: e.target.value })}
          className="ed-color-input"
        />
        <label>Style</label>
        <div className="ed-radio-row">
          <label className="ed-radio">
            <input type="checkbox" checked={data.bold} onChange={(e) => setData({ ...data, bold: e.target.checked })} /> Bold
          </label>
          <label className="ed-radio">
            <input type="checkbox" checked={data.italic} onChange={(e) => setData({ ...data, italic: e.target.checked })} /> Italic
          </label>
        </div>
      </div>
      <Footer onCancel={onClose} onOk={() => onOk({ ...data, text: data.text || "Text" })} okLabel="OK" />
    </Modal>
  );
}

export function FilterDialog({
  filter,
  initial,
  onPreview,
  onClose,
  onOk,
}: {
  filter: FilterDef;
  initial: number;
  onPreview: (value: number) => void;
  onClose: () => void;
  onOk: (value: number) => void;
}) {
  const [v, setV] = useState(initial);
  useEffect(() => {
    onPreview(v);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <Modal title={filter.label} onClose={onClose}>
      <div className="ed-form">
        <label>Amount</label>
        <input type="range" min={0} max={100} value={v} onChange={(e) => setV(Number(e.target.value))} />
        <span className="ed-opt-value">{v}%</span>
      </div>
      <Footer
        onCancel={() => {
          onPreview(initial);
          onClose();
        }}
        onOk={() => onOk(v)}
        okLabel="Apply"
      />
    </Modal>
  );
}

export function TemplateDialog({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (src: string, name: string) => void;
}) {
  return (
    <Modal title="Start From a Template" onClose={onClose} wide>
      <div className="ed-template-grid">
        {HOME_TEMPLATES.map((template) => (
          <button
            key={template.src}
            type="button"
            className="ed-template-card"
            onClick={() => onSelect(template.src, template.name)}
          >
            <Image src={template.src} alt="" width={320} height={200} />
            <span>{template.name}</span>
          </button>
        ))}
      </div>
      <footer className="ed-modal-foot">
        <button className="ed-btn" type="button" onClick={onClose}>Cancel</button>
      </footer>
    </Modal>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="About PixelForge" onClose={onClose}>
      <div className="ed-about">
        <p><strong>PixelForge</strong> — a free, private, browser-based photo editor.</p>
        <p>
          Built with Next.js and the Canvas API. Everything runs locally on your device;
          images never leave your browser.
        </p>
        <p className="ed-dim">v1.0 · MIT-licensed scaffold</p>
      </div>
      <footer className="ed-modal-foot">
        <button className="ed-btn ed-btn-primary" onClick={onClose}>Close</button>
      </footer>
    </Modal>
  );
}

const SHORTCUTS: [string, string][] = [
  ["V", "Move tool"], ["M", "Marquee select"], ["B", "Brush"], ["E", "Eraser"],
  ["G", "Paint bucket"], ["⇧G", "Gradient"], ["U", "Shape"], ["T", "Text"],
  ["C", "Crop"], ["I", "Eyedropper"], ["H", "Hand"], ["Z", "Zoom"],
  ["Space + drag", "Pan with any tool"], ["⌘/Ctrl + Z", "Undo"], ["⇧⌘/Ctrl + Z", "Redo"],
  ["⌘/Ctrl + N", "New canvas"], ["⌘/Ctrl + O", "Open image"], ["⌘/Ctrl + S", "Export PNG"],
  ["⇧⌘/Ctrl + S", "Export JPG"], ["[ / ]", "Brush size"], ["0", "Fit on screen"], ["1", "Zoom 100%"],
  ["⌘/Ctrl + T", "Free transform"], ["⌘/Ctrl + A", "Select all"], ["⌘/Ctrl + D", "Deselect"],
  ["Enter", "Apply crop / transform"], ["Esc", "Cancel crop / transform"], ["Delete", "Delete active layer"],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keyboard Shortcuts" onClose={onClose} wide>
      <div className="ed-shortcuts">
        {SHORTCUTS.map(([k, d]) => (
          <div key={k} className="ed-shortcut-row">
            <kbd>{k}</kbd>
            <span>{d}</span>
          </div>
        ))}
      </div>
      <footer className="ed-modal-foot">
        <button className="ed-btn ed-btn-primary" onClick={onClose}>Close</button>
      </footer>
    </Modal>
  );
}
