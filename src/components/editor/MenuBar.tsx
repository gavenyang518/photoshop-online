"use client";

import { useEffect, useRef, useState } from "react";

export interface MenuItem {
  label?: string;
  shortcut?: string;
  action?: () => void;
  disabled?: boolean;
  sep?: boolean;
}

export interface MenuDef {
  label: string;
  items: MenuItem[];
}

export function MenuBar({ menus }: { menus: MenuDef[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open === null) return;
    const close = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(null);
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [open]);

  return (
    <div className="ed-menubar" ref={rootRef}>
      {menus.map((m, i) => (
        <div key={m.label} className="ed-menu">
          <button
            className={`ed-menu-title${open === i ? " open" : ""}`}
            onMouseDown={(e) => {
              e.preventDefault();
              setOpen(open === i ? null : i);
            }}
            onMouseEnter={() => {
              if (open !== null) setOpen(i);
            }}
          >
            {m.label}
          </button>
          {open === i && (
            <div className="ed-menu-pop">
              {m.items.map((it, j) =>
                it.sep ? (
                  <div key={j} className="ed-menu-sep" />
                ) : (
                  <button
                    key={j}
                    className="ed-menu-item"
                    disabled={it.disabled}
                    onClick={() => {
                      setOpen(null);
                      it.action?.();
                    }}
                  >
                    <span>{it.label}</span>
                    {it.shortcut && <span className="ed-menu-sc">{it.shortcut}</span>}
                  </button>
                ),
              )}
            </div>
          )}
        </div>
      ))}
      <div className="ed-menubar-right">PixelForge</div>
    </div>
  );
}

