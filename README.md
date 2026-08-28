# photoshop-online

**PixelForge** is a browser-based photo editor built with Next.js 16, React 19,
TypeScript, Tailwind CSS v4, and the Canvas API. Editing happens locally in the
browser; the application has no image-upload backend.

## What's inside

- **Home workspace** (`/`): responsive three-column launcher with New, Open,
  Templates, Square Canvas, Sample, Keyboard Guide, and drag-and-drop actions.
- **Editor**: a practical, pure-client image editor mounted after creating or
  opening a document.
  - Layers: add, duplicate, delete, rename, reorder, show/hide, opacity, merge down
  - Blend modes: 16 canvas-native modes (Multiply, Screen, Overlay, Soft Light, …)
  - Selections: rectangular/elliptical marquee with marching ants; Select All/Deselect; tools honor the selection
  - Layer masks: add, paint (black hides / white reveals), apply, delete
  - Free Transform (⌘T): move, scale (Shift = uniform), rotate, Enter/Esc
  - Tools: Move (V), Marquee (M), Brush (B), Eraser (E), Paint Bucket (G, flood fill with tolerance), Gradient (⇧G), Shape (U: rect/ellipse/line, outline or filled), Text (T), Crop (C), Eyedropper (I), Hand (H), Zoom (Z)
  - Adjustments: brightness, contrast, saturation, hue, blur, grayscale, invert — with live preview
  - History: undo/redo stack (30 steps) with a jump-to-state history panel
  - Files: new canvas with presets, open/drag-drop browser-supported images,
    import as layer, export PNG/JPG/WebP
- **Compatibility fixtures**: `test-fixtures/` contains generated raster,
  vector, PostScript, PSD/PSB, and invalid-file samples plus comparison notes.

## Getting started

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # lint + typecheck + static production build
```

The production build is a static export in `out/`. For Cloudflare Pages use
`pnpm build` as the build command and `out` as the output directory.

> Requires Node >= 24 (works on 23 with `engine-strict=false`).

## Project layout

```
src/
  app/                  # route, layout, global styles, icon
  components/site/      # root client entry and lazy editor loading
  components/editor/    # editor shell: menu, toolbox, options, stage, panels, dialogs
  lib/editor/           # document model, rendering, ops, filters, image I/O
test-fixtures/          # local import compatibility samples and results
tests/                  # Playwright regression tests
```

## Credits

Scaffolded from
[JCodesMore/ai-website-cloner-template](https://github.com/JCodesMore/ai-website-cloner-template)
(MIT — see `LICENSE`). PixelForge uses original branding, assets, and an
independent Canvas API editor implementation.
