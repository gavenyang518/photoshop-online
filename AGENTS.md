<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# PixelForge — Free Online Photo Editor

## What This Is
A pure-client photo editor (layers, brushes, filters, text, crop, export) with a Photopea-inspired Home workspace, built on the scaffold of JCodesMore/ai-website-cloner-template (MIT).

## Tech Stack
- **Framework:** Next.js 16 (App Router, React 19, TypeScript strict, Turbopack)
- **Styling:** Tailwind CSS v4 tokens + scoped `ed-` Home/editor CSS classes in `src/app/globals.css`
- **Icons:** Lucide React
- **No backend:** everything runs in the browser on the Canvas API

## Commands
- `npm run dev` — Start dev server
- `npm run build` — Production build
- `npm run lint` — ESLint check
- `npm run typecheck` — TypeScript check
- `npm run check` — lint + typecheck + build (the gate before declaring work done)

## Code Style
- TypeScript strict mode, no `any`
- Named exports, PascalCase components, camelCase utils
- Editor state flows through `docRef` (synchronous source of truth) mirrored into React state; never read refs during render — pass state-derived props instead
- Landing/editor visual parity values (gradients, font sizes, pill CTA, pair layout) live in `globals.css` under `lp-` classes; keep them in sync with the QA expectations

## Project Structure
```
src/
  app/                 # route, layout, globals.css, icon.svg
  components/site/     # SiteApp (state machine), Landing, Logo, Mocks
  components/editor/   # EditorApp, Stage, MenuBar, Toolbox, OptionsBar, Panels, Dialogs
  lib/editor/          # types, doc model, ops, render, imageio
```

## Notes
- `next.config.ts` uses `output: "standalone"`; prefer `npm run dev` or `next start` for local preview.
- QA scripts used during development wrote screenshots and DOM assertions against `http://localhost:<port>`; re-run `npm run check` after structural changes.
