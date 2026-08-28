# PixelForge vs Photopea — file opening comparison

Tested on 2026-08-28 with PixelForge at `http://localhost:3001/` and the live
Photopea editor. All files came from this directory. “Open” means the document
was visibly created; it does not imply full edit/export fidelity.

## Summary

- PixelForge opens browser-decodable raster formats reliably, but imports each
  file as one raster layer.
- Photopea retains substantially more source structure: GIF frames, SVG text
  and vector objects, PostScript paths, PSD layers, text, masks, and PSB layers.
- PixelForge rejects PSD/PSB and PS/EPS with an inline error. Photopea opened all
  of those test files.
- Both applications rejected the corrupt and empty PNG. PixelForge showed an
  explicit inline error; Photopea remained on Home without opening a document.

## Matrix

| Fixture | PixelForge observed result | Photopea observed result |
| --- | --- | --- |
| `raster/01-alpha-gradient.png` | Open, 640×400, 1 raster layer | Open, 1 `Background` layer |
| `raster/02-quality-85.jpg` | Open, 640×400, 1 raster layer | Open, 1 `Background` layer |
| `raster/03-alpha.webp` | Open, 640×400, 1 raster layer | Open, 1 `Background` layer |
| `raster/04-color.avif` | Open, 640×400, 1 raster layer | Open, 1 `Background` layer |
| `raster/05-uncompressed.bmp` | Open, 640×400, 1 raster layer | Open, 1 `Background` layer |
| `raster/06-cmyk.jpg` | Open, 640×400, converted by browser, 1 layer | Open, 1 `Background` layer |
| `raster/07-animated.gif` | Open, 320×200, only one raster layer | Open with 12 timed frame layers (`_a_frm0,90` … `_a_frm11,90`) |
| `vector/01-vector-gradient.svg` | Open at 640×400 but rasterized to 1 layer | Open with editable text, clip path, and multiple vector layers |
| `vector/02-postscript.ps` | Rejected: `That file is not an image.` | Open as `Page 1` with text and three path layers |
| `vector/03-encapsulated.eps` | Rejected: `That file is not an image.` | Open as `Page 1` with text and three path layers |
| `photoshop/01-two-layers.psd` | Rejected: could not decode | Open with two layers (`Слой`, `Фон`) |
| `photoshop/02-text-layer.psd` | Rejected: could not decode | Open with editable text layer plus background |
| `photoshop/03-layer-mask.psd` | Rejected: could not decode | Open with three source layers and mask-related structure |
| `photoshop/04-transparent-background.psd` | Rejected: could not decode | Not included in the focused live Photopea pass |
| `photoshop/05-two-layers-large.psb` | Rejected: could not decode | Open with two layers (`Слой`, `Фон`) |
| `edge-cases/01-tiny-alpha.png` | Open, 1×1, 1 raster layer | Open, 1 `Background` layer |
| `edge-cases/02-large-2048x1280.jpg` | Open, 2048×1280, 1 raster layer | Open, 1 `Background` layer |
| `edge-cases/03-corrupt-image.png` | Rejected with inline decode error | No document opened; remained on Home |
| `edge-cases/04-empty.png` | Rejected with inline decode error | No document opened; remained on Home |

## Largest compatibility gaps

1. **PSD/PSB parsing:** PixelForge currently delegates decoding to
   `HTMLImageElement`, which cannot parse Photoshop documents.
2. **Structure preservation:** even when SVG and GIF open, PixelForge flattens
   the source to one canvas-backed layer.
3. **PostScript/EPS:** rejected by MIME/type validation before decoding.
4. **User feedback:** PixelForge gives a useful inline error for invalid files;
   the tested Photopea state gave no visible error for the corrupt/empty PNG.

## Test provenance

The PSD/PSB files are upstream fixtures from the MIT-licensed
[`psd-tools/psd-tools`](https://github.com/psd-tools/psd-tools) project. All
other fixtures were generated locally by `generate-fixtures.py`.
