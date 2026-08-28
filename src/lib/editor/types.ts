export type ToolId =
  | "move"
  | "brush"
  | "eraser"
  | "text"
  | "crop"
  | "eyedropper"
  | "hand"
  | "zoom"
  | "marquee"
  | "bucket"
  | "shape"
  | "gradient"
  | "transform";

export type LayerKind = "raster" | "text";

export interface TextData {
  text: string;
  font: string;
  size: number;
  color: string;
  bold: boolean;
  italic: boolean;
}

export interface Layer {
  id: string;
  name: string;
  kind: LayerKind;
  visible: boolean;
  opacity: number; // 0..1
  x: number; // doc-space offset of the layer canvas
  y: number;
  canvas: HTMLCanvasElement | null; // raster pixels; text layers keep null
  text: TextData | null;
  blendMode: BlendMode;
  mask: HTMLCanvasElement | null;
  maskEnabled: boolean;
}

export type BlendMode =
  | "normal"
  | "multiply"
  | "screen"
  | "overlay"
  | "darken"
  | "lighten"
  | "color-dodge"
  | "color-burn"
  | "hard-light"
  | "soft-light"
  | "difference"
  | "exclusion"
  | "hue"
  | "saturation"
  | "color"
  | "luminosity";

export const BLEND_MODES: { id: BlendMode; label: string }[] = [
  { id: "normal", label: "Normal" },
  { id: "multiply", label: "Multiply" },
  { id: "screen", label: "Screen" },
  { id: "overlay", label: "Overlay" },
  { id: "darken", label: "Darken" },
  { id: "lighten", label: "Lighten" },
  { id: "color-dodge", label: "Color Dodge" },
  { id: "color-burn", label: "Color Burn" },
  { id: "hard-light", label: "Hard Light" },
  { id: "soft-light", label: "Soft Light" },
  { id: "difference", label: "Difference" },
  { id: "exclusion", label: "Exclusion" },
  { id: "hue", label: "Hue" },
  { id: "saturation", label: "Saturation" },
  { id: "color", label: "Color" },
  { id: "luminosity", label: "Luminosity" },
];

export interface Doc {
  id: string;
  name: string;
  w: number;
  h: number;
  layers: Layer[]; // index 0 = bottom
  activeLayerId: string | null;
  selection: Selection | null;
}

export interface Selection {
  kind: "rect" | "ellipse";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HistoryEntry {
  label: string;
  doc: Doc;
}

export interface BrushSettings {
  size: number;
  hardness: number; // 0..1
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type FilterId =
  | "brightness"
  | "contrast"
  | "saturation"
  | "hue"
  | "blur"
  | "grayscale"
  | "invert";

export interface FilterDef {
  id: FilterId;
  label: string;
  css: (v: number) => string;
  default: number;
}

export const FILTERS: FilterDef[] = [
  { id: "brightness", label: "Brightness", default: 100, css: (v) => `brightness(${v}%)` },
  { id: "contrast", label: "Contrast", default: 100, css: (v) => `contrast(${v}%)` },
  { id: "saturation", label: "Saturation", default: 100, css: (v) => `saturate(${v}%)` },
  { id: "hue", label: "Hue Rotation", default: 0, css: (v) => `hue-rotate(${Math.round(v * 3.6)}deg)` },
  { id: "blur", label: "Gaussian Blur", default: 0, css: (v) => `blur(${(v / 10).toFixed(1)}px)` },
  { id: "grayscale", label: "Grayscale", default: 0, css: (v) => `grayscale(${v}%)` },
  { id: "invert", label: "Invert", default: 100, css: (v) => `invert(${v}%)` },
];
