"use client";

import Image from "next/image";
import type { CSSProperties, DragEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Aperture,
  BookOpen,
  Clock3,
  FileImage,
  FilePlus2,
  Files,
  FolderOpen,
  Frame,
  Home,
  Image as ImageIcon,
  Keyboard,
  Layers3,
  LayoutTemplate,
  Monitor,
  PanelsTopLeft,
  PenTool,
  ShieldCheck,
  Sparkles,
  Square,
  Upload,
} from "lucide-react";

export interface HomeScreenActions {
  onNewProject: () => void;
  onOpenComputer: () => void;
  onOpenTemplates: () => void;
  onSquareCanvas: () => void;
  onOpenSample: () => void;
  onKeyboardGuide: () => void;
  onDropFile: (file: File) => void;
}

interface HomeScreenProps extends HomeScreenActions {
  error: string | null;
}

interface NavItem {
  label: string;
  Icon: LucideIcon;
  action?: () => void;
  active?: boolean;
}

interface FormatItem {
  label: string;
  Icon: LucideIcon;
  color: string;
}

const FORMATS: FormatItem[] = [
  { label: "PNG", Icon: FileImage, color: "#35c2ff" },
  { label: "JPG", Icon: ImageIcon, color: "#ff9d3c" },
  { label: "WEBP", Icon: PanelsTopLeft, color: "#db4dff" },
  { label: "GIF", Icon: Sparkles, color: "#ff6459" },
  { label: "SVG", Icon: PenTool, color: "#ffc83d" },
  { label: "BMP", Icon: Frame, color: "#ff655f" },
  { label: "AVIF", Icon: Aperture, color: "#b7bdc8" },
  { label: "ANY", Icon: Files, color: "#f2f2f2" },
];

export function HomeScreen(props: HomeScreenProps) {
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const primaryNav: NavItem[] = [
    { label: "Home", Icon: Home, active: true },
    { label: "This Device", Icon: Monitor, action: props.onOpenComputer },
    { label: "Recent Files", Icon: Clock3, action: () => setNotice("No recent files in this session yet.") },
    { label: "Templates", Icon: LayoutTemplate, action: props.onOpenTemplates },
    { label: "Keyboard Guide", Icon: Keyboard, action: props.onKeyboardGuide },
  ];
  const productNav: NavItem[] = [
    { label: "PixelForge Editor", Icon: Layers3, active: true },
    { label: "New Canvas", Icon: FilePlus2, action: props.onNewProject },
    { label: "Open Image", Icon: FolderOpen, action: props.onOpenComputer },
  ];

  const acceptDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) props.onDropFile(file);
  };

  const openByKeyboard = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      props.onOpenComputer();
    }
  };

  const renderNav = (items: NavItem[]) =>
    items.map(({ label, Icon, action, active }) => (
      <button
        key={label}
        className={`ed-home-nav-item${active ? " active" : ""}`}
        type="button"
        onClick={action}
        aria-current={label === "Home" ? "page" : undefined}
      >
        <Icon size={23} strokeWidth={1.8} aria-hidden />
        <span>{label}</span>
      </button>
    ));

  return (
    <div className="ed-home" data-testid="editor-home">
      <header className="ed-home-mobile-head">
        <Image src="/media/pixelforge-logo.svg" alt="" width={36} height={36} priority />
        <strong>PixelForge</strong>
      </header>

      <aside className="ed-home-sidebar" aria-label="Home navigation">
        <nav>{renderNav(primaryNav)}</nav>
        <div className="ed-home-nav-sep" />
        <nav>{renderNav(productNav)}</nav>
      </aside>

      <main className="ed-home-main">
        <section className="ed-home-hero" aria-labelledby="ed-home-title">
          <div className="ed-home-brand">
            <Image
              className="ed-home-logo"
              src="/media/pixelforge-logo.svg"
              alt="PixelForge logo"
              width={128}
              height={128}
              priority
            />
            <h1 id="ed-home-title">PixelForge</h1>
          </div>

          <div className="ed-home-actions" aria-label="Start editing">
            <div className="ed-home-action-row primary">
              <button type="button" onClick={props.onNewProject}><FilePlus2 aria-hidden />New Project</button>
              <button type="button" onClick={props.onOpenComputer}><Monitor aria-hidden />Open From Computer</button>
              <button type="button" onClick={props.onOpenTemplates}><LayoutTemplate aria-hidden />Templates</button>
            </div>
            <div className="ed-home-action-row secondary">
              <button type="button" onClick={props.onSquareCanvas}><Square aria-hidden />Square Canvas</button>
              <button type="button" onClick={props.onOpenSample}><ImageIcon aria-hidden />Open Sample</button>
              <button type="button" onClick={props.onKeyboardGuide}><BookOpen aria-hidden />Keyboard Guide</button>
            </div>
          </div>

          <div
            className={`ed-home-drop${dragging ? " dragging" : ""}${props.error ? " error" : ""}`}
            role="button"
            tabIndex={0}
            onClick={props.onOpenComputer}
            onKeyDown={openByKeyboard}
            onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={acceptDrop}
            aria-label="Drop an image here or open one from your computer"
          >
            <Upload size={28} strokeWidth={1.6} aria-hidden />
            <span>{props.error ?? (dragging ? "Release to open image" : "Drop any image here")}</span>
          </div>
          {notice && (
            <button className="ed-home-notice" type="button" onClick={() => setNotice(null)}>
              {notice} <span aria-hidden>×</span>
            </button>
          )}
        </section>

        <section className="ed-home-formats" aria-label="Supported image formats">
          {FORMATS.map(({ label, Icon, color }) => (
            <div className="ed-format" key={label} style={{ "--format-color": color } as CSSProperties}>
              <span className="ed-format-icon"><Icon aria-hidden /></span>
              <span>.{label}</span>
            </div>
          ))}
        </section>
      </main>

      <aside className="ed-home-rail" aria-label="PixelForge highlights">
        <button type="button" onClick={props.onKeyboardGuide}>
          <ShieldCheck size={36} strokeWidth={1.5} aria-hidden />
          <strong>Private by default</strong>
          <span>Your images stay on this device.</span>
        </button>
        <button type="button" onClick={props.onOpenTemplates}>
          <Sparkles size={36} strokeWidth={1.5} aria-hidden />
          <strong>Starter templates</strong>
          <span>Open one of six original designs.</span>
        </button>
      </aside>
    </div>
  );
}
