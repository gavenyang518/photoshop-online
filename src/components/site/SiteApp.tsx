"use client";

import dynamic from "next/dynamic";

const EditorApp = dynamic(() => import("@/components/editor/EditorApp").then((m) => m.EditorApp), {
  ssr: false,
  loading: () => <div className="ed-boot" aria-label="Loading PixelForge" />,
});

export function SiteApp() {
  return <EditorApp />;
}
