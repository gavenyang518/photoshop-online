"use client";

import {
  Blend,
  Brush,
  Crop,
  Eraser,
  Hand,
  Move,
  PaintBucket,
  Pipette,
  Shapes,
  SquareDashed,
  Type,
  ZoomIn,
} from "lucide-react";
import type { ToolId } from "@/lib/editor/types";

const TOOLS: { id: ToolId; label: string; sc: string; Icon: typeof Move }[] = [
  { id: "move", label: "Move", sc: "V", Icon: Move },
  { id: "marquee", label: "Marquee Select", sc: "M", Icon: SquareDashed },
  { id: "brush", label: "Brush", sc: "B", Icon: Brush },
  { id: "eraser", label: "Eraser", sc: "E", Icon: Eraser },
  { id: "bucket", label: "Paint Bucket", sc: "G", Icon: PaintBucket },
  { id: "shape", label: "Shape", sc: "U", Icon: Shapes },
  { id: "gradient", label: "Gradient", sc: "⇧G", Icon: Blend },
  { id: "text", label: "Text", sc: "T", Icon: Type },
  { id: "crop", label: "Crop", sc: "C", Icon: Crop },
  { id: "eyedropper", label: "Eyedropper", sc: "I", Icon: Pipette },
  { id: "hand", label: "Hand", sc: "H", Icon: Hand },
  { id: "zoom", label: "Zoom", sc: "Z", Icon: ZoomIn },
];

export function Toolbox({ tool, setTool }: { tool: ToolId; setTool: (t: ToolId) => void }) {
  return (
    <div className="ed-toolbox">
      {TOOLS.map(({ id, label, sc, Icon }) => (
        <button
          key={id}
          className={`ed-tool${tool === id ? " active" : ""}`}
          title={`${label} (${sc})`}
          aria-label={label}
          aria-pressed={tool === id}
          onClick={() => setTool(id)}
        >
          <Icon size={18} strokeWidth={1.8} />
        </button>
      ))}
    </div>
  );
}

