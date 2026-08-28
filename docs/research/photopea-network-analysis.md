# Photopea Network Analysis (MITM Capture)

**Capture method**: mitmdump (upstream-chained through local proxy) + headless Chrome driven by Playwright; landing load → CTA click → editor boot → settle. 195 HTTP flows captured on 2026-08-27.

> Scope note: this documents network structure (URLs, sizes, timing, cache policy) as factual engineering data for building an independent implementation. No third-party code is reused.

## 1. First-party loading sequence

| Phase | Time | Resource | Size | Cache |
|---|---|---|---|---|
| Landing | +4.31s | `GET /\` (HTML, inline CSS+JS) | 15.7 KB | 1 h |
| Landing | +4.82s | `promo/icon512.png` + 3 × `img/*.webp` | 196 KB | 1 h (icon 14 d) |
| Landing | +5.70s | `img/goats.mp4` (206 partial) | 114.7 KB | 1 h |
| **Editor** | **+10.18s** | `vecpea.com/style/all10.css` | 35.7 KB | 4 h |
| **Editor** | **+10.18s** | `vecpea.com/code/dbs/DBS1781343324.js` | 1.16 MB | 14 d |
| **Editor** | **+10.18s** | `vecpea.com/code/ext/ext1787746256.js` | 1.41 MB | 14 d |
| **Editor** | **+10.18s** | `vecpea.com/code/pp/pp1787781973.js` | 2.64 MB | 14 d |
| Post-boot | +12.13s | `/rsrc/basic/basic.zip` | 60.5 KB | 1 h |
| Post-boot | +12.24s | `/code/lang/22.js` (locale pack) | 10.6 KB | — |
| Post-boot | +12.83s | `www.vecpea.com/promo/*.png` ×3 | 80.6 KB | 14 d |
| Font | +13.20s | Open Sans woff2 (Google Fonts) | 48.2 KB | 1 y immutable |

Editor payload ≈ **5.24 MB across 4 files, fetched in parallel after the CTA click, ~1.2 s wall time on this connection.**

## 2. Architecture findings

1. **Two-tier loading.** The landing page is a ~16 KB shell with inline CSS/JS. The editor engine is not referenced by the HTML at all — the inline script appends 4 versioned URLs (`<link>` + 3 `<script async=false>`) only when `addPP()` fires (CTA click, URL `#`/`=`, or `localStorage._ppp.capShown === "false"`).
2. **CDN split.** Landing media on `www.photopea.com`; the heavy engine on `vecpea.com` (cookie-free static host), with a same-origin fallback when not on `www.photopea.com` or when embedded in certain origins (e.g. Figma).
3. **Versioned filenames + long TTL.** Bundle URLs embed build timestamps (`pp1787781973.js`), served with `max-age=1209600` (14 d). Changing a build = new URL = instant cache bust.
4. **Deferred runtime resources.** After engine boot: a resource pack (`basic.zip`), one locale file, promo icons — all lazy, none block first editor paint.
5. **No editing backend.** Every flow outside the ad stack is static file delivery. Editing, filters, layers, export are 100% client-side; the only first-party "API" is `papi/event.php?id=...` analytics beacons (`no-store`).
6. **The ad ecosystem is ~90/195 flows** (Prebid/RTB: doubleclick, pubmatic, rubicon, criteo, id5, 360yield …). It is the monetization layer, orthogonal to the product — not needed for replication.

## 3. How this maps to PixelForge (reproduction checklist)

| Finding | PixelForge status | Action |
|---|---|---|
| Tiny landing shell, editor never in initial payload | ✅ done (editor mounts on CTA) | Improve: `next/dynamic` import so editor JS is a separate route chunk not shipped with landing |
| CTA/hash/localStorage entry state machine | ✅ done (`pixelforge.capShown`) | — |
| Parallel engine fetch, ordered execution | Partial (single React chunk) | Split editor lib into parallel-loadable chunks if it grows |
| Versioned asset URLs + 14 d cache | ⚠️ default Next caching | Add `Cache-Control` headers for `/_next/static` (Next already fingerprints; set long TTL) |
| CDN/static domain split | ❌ not needed locally | Optional at deploy time (put static on separate host) |
| Runtime resource packs (basic.zip, locale) | ❌ not needed at current size | Add only when fonts/templates ship |
| Client-only editing, no product API | ✅ done (validates architecture) | — |
| Event beacons | ❌ skipped by design | Optional privacy-friendly local counter; do not replicate ad stack |

**Bottom line**: the reference is a static-first, two-tier app — a kilobyte-scale marketing shell plus a lazily fetched, aggressively cached, versioned 5 MB engine, with zero server round-trips for editing. PixelForge already follows this shape; the remaining gap is editor code-splitting and explicit cache headers.

