# PixelForge import fixtures

Small files for comparing PixelForge with Photopea or another editor. The
`raster`, `vector`, and `edge-cases` files are generated locally and are free to
use within this project. Run `python3 test-fixtures/generate-fixtures.py` to
recreate them.

## Coverage

- Raster: alpha PNG, progressive JPG, alpha WebP, AVIF, BMP, CMYK JPG, animated GIF.
- Vector / print: SVG, PostScript (`.ps`), and EPS.
- Photoshop: layered PSD, text-layer PSD, layer-mask PSD, transparent PSD, PSB.
- Edge cases: 1×1 alpha PNG, 2048×1280 JPG, corrupt PNG, empty PNG.

Expected metadata is in `manifest.json`. Comparative results belong in
`comparison-results.md` so new editor behavior can be retested later.

## Third-party PSD provenance

Files in `photoshop/` come from the MIT-licensed
[`psd-tools/psd-tools`](https://github.com/psd-tools/psd-tools) test fixture
collection. Their original filenames are listed in `manifest.json`, and the
upstream license is preserved in `third-party/psd-tools-LICENSE.txt`.
