#!/usr/bin/env python3
"""Generate original PixelForge file-opening fixtures.

The generated files are intentionally small, deterministic, and visually
distinct so that editor import differences are easy to spot.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parent
RASTER = ROOT / "raster"
VECTOR = ROOT / "vector"
EDGE = ROOT / "edge-cases"


def font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            pass
    return ImageFont.load_default()


def base_art() -> Image.Image:
    width, height = 640, 400
    image = Image.new("RGBA", (width, height), (18, 24, 42, 255))
    pixels = image.load()
    for y in range(height):
        for x in range(width):
            t = x / (width - 1)
            u = y / (height - 1)
            pixels[x, y] = (
                int(28 + 190 * t),
                int(64 + 95 * (1 - u)),
                int(155 + 78 * u),
                255,
            )

    draw = ImageDraw.Draw(image, "RGBA")
    for cx, cy, radius, color in [
        (125, 105, 78, (48, 218, 255, 185)),
        (320, 235, 118, (255, 92, 160, 155)),
        (520, 115, 66, (255, 210, 72, 205)),
    ]:
        draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=color)

    draw.rounded_rectangle((34, 298, 606, 365), radius=18, fill=(10, 16, 31, 175), outline=(255, 255, 255, 95), width=2)
    draw.text((58, 312), "PIXELFORGE  •  FORMAT TEST", font=font(28), fill=(255, 255, 255, 245))

    # A transparent corner makes alpha loss immediately visible.
    alpha = image.getchannel("A")
    alpha_draw = ImageDraw.Draw(alpha)
    alpha_draw.rounded_rectangle((0, 0, 92, 92), radius=24, fill=0)
    image.putalpha(alpha)
    return image


def write_svg(path: Path) -> None:
    path.write_text(
        """<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#233fbd"/>
      <stop offset="1" stop-color="#e85d76"/>
    </linearGradient>
    <clipPath id="clip"><rect x="30" y="30" width="580" height="340" rx="34"/></clipPath>
  </defs>
  <rect width="640" height="400" fill="url(#bg)"/>
  <g clip-path="url(#clip)">
    <circle cx="150" cy="130" r="105" fill="#4de7ff" fill-opacity=".72"/>
    <circle cx="360" cy="235" r="135" fill="#ff5fa8" fill-opacity=".62"/>
    <path d="M430 55 L585 200 L430 345 L330 200 Z" fill="#ffd755" fill-opacity=".84"/>
  </g>
  <rect x="30" y="30" width="580" height="340" rx="34" fill="none" stroke="white" stroke-opacity=".7" stroke-width="4"/>
  <text x="320" y="215" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="white">SVG VECTOR TEST</text>
</svg>
""",
        encoding="utf-8",
    )


def write_postscript(path: Path) -> None:
    path.write_text(
        """%!PS-Adobe-3.0
%%Title: PixelForge PostScript Test
%%BoundingBox: 0 0 640 400
%%Pages: 1
%%EndComments
/Helvetica-Bold findfont 34 scalefont setfont
0.10 0.18 0.42 setrgbcolor 0 0 640 400 rectfill
0.20 0.80 0.95 setrgbcolor 70 90 160 160 rectfill
0.95 0.35 0.55 setrgbcolor 270 120 230 190 rectfill
1 1 1 setrgbcolor 128 205 moveto (POSTSCRIPT TEST) show
showpage
%%EOF
""",
        encoding="ascii",
    )


def main() -> None:
    for directory in (RASTER, VECTOR, EDGE):
        directory.mkdir(parents=True, exist_ok=True)

    art = base_art()
    art.save(RASTER / "01-alpha-gradient.png", optimize=True)
    art.convert("RGB").save(RASTER / "02-quality-85.jpg", quality=85, progressive=True)
    art.save(RASTER / "03-alpha.webp", quality=88, method=6)
    art.convert("RGB").save(RASTER / "04-color.avif", quality=72)
    art.convert("RGB").save(RASTER / "05-uncompressed.bmp")
    art.convert("CMYK").save(RASTER / "06-cmyk.jpg", quality=90)

    frames: list[Image.Image] = []
    for index in range(12):
        frame = Image.new("RGBA", (320, 200), (27, 29, 36, 255))
        draw = ImageDraw.Draw(frame, "RGBA")
        x = 34 + index * 23
        y = 100 + int(math.sin(index / 11 * math.pi * 2) * 48)
        draw.ellipse((x - 24, y - 24, x + 24, y + 24), fill=(62, 196, 255, 255))
        draw.text((16, 14), f"FRAME {index + 1:02d}", font=font(20), fill=(255, 255, 255, 255))
        frames.append(frame.convert("P", palette=Image.Palette.ADAPTIVE))
    frames[0].save(
        RASTER / "07-animated.gif",
        save_all=True,
        append_images=frames[1:],
        duration=90,
        loop=0,
        disposal=2,
    )

    write_svg(VECTOR / "01-vector-gradient.svg")
    write_postscript(VECTOR / "02-postscript.ps")
    write_postscript(VECTOR / "03-encapsulated.eps")

    Image.new("RGBA", (1, 1), (255, 0, 255, 128)).save(EDGE / "01-tiny-alpha.png")
    art.resize((2048, 1280), Image.Resampling.LANCZOS).convert("RGB").save(
        EDGE / "02-large-2048x1280.jpg", quality=88
    )
    (EDGE / "03-corrupt-image.png").write_bytes(b"not a real image\x00\x01\x02")
    (EDGE / "04-empty.png").write_bytes(b"")

    manifest = {
        "generated": {
            "raster/01-alpha-gradient.png": {"size": [640, 400], "alpha": True},
            "raster/02-quality-85.jpg": {"size": [640, 400], "lossy": True},
            "raster/03-alpha.webp": {"size": [640, 400], "alpha": True},
            "raster/04-color.avif": {"size": [640, 400], "lossy": True},
            "raster/05-uncompressed.bmp": {"size": [640, 400]},
            "raster/06-cmyk.jpg": {"size": [640, 400], "colorMode": "CMYK"},
            "raster/07-animated.gif": {"size": [320, 200], "frames": 12},
            "vector/01-vector-gradient.svg": {"size": [640, 400], "vector": True},
            "vector/02-postscript.ps": {"size": [640, 400], "postscript": True},
            "vector/03-encapsulated.eps": {"size": [640, 400], "postscript": True},
            "edge-cases/01-tiny-alpha.png": {"size": [1, 1], "alpha": True},
            "edge-cases/02-large-2048x1280.jpg": {"size": [2048, 1280]},
            "edge-cases/03-corrupt-image.png": {"expected": "reject"},
            "edge-cases/04-empty.png": {"expected": "reject"},
        },
        "thirdParty": {
            "photoshop/01-two-layers.psd": {"source": "psd-tools/2layers.psd"},
            "photoshop/02-text-layer.psd": {"source": "psd-tools/text.psd"},
            "photoshop/03-layer-mask.psd": {"source": "psd-tools/mask.psd"},
            "photoshop/04-transparent-background.psd": {"source": "psd-tools/transparentbg.psd"},
            "photoshop/05-two-layers-large.psb": {"source": "psd-tools/2layers.psb"},
        },
    }
    (ROOT / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
