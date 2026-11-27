#!/usr/bin/env python3
"""Turn a TrueType font into a pixel font that still shapes Khmer correctly.

Every glyph is rasterised on a coarse grid (--grid pixels per em) and redrawn as
square pixels. Glyph IDs, metrics and the OpenType GSUB/GPOS tables are kept, so
subscripts, vowels and marks still stack and reorder exactly as in the original.

    python3 tools/pixelate_font.py SRC.woff2 OUT.woff2 --grid 16 --name "Peak Pixel"

Needs: pip install fonttools brotli freetype-py
"""
import argparse, io
import freetype
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen


def pixel_runs(face, gid, grid, threshold):
    face.set_pixel_sizes(grid, grid)
    face.load_glyph(gid, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    g = face.glyph
    bm = g.bitmap
    rows, width, pitch, buf = bm.rows, bm.width, bm.pitch, bm.buffer
    runs = []  # (row_from_top, x0, x1) in pixel coordinates relative to bitmap origin
    for r in range(rows):
        c = 0
        while c < width:
            if buf[r * pitch + c] >= threshold:
                s = c
                while c < width and buf[r * pitch + c] >= threshold:
                    c += 1
                runs.append((r, s, c))
            else:
                c += 1
    return runs, g.bitmap_left, g.bitmap_top


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("out")
    ap.add_argument("--grid", type=int, default=16, help="pixels per em")
    ap.add_argument("--threshold", type=int, default=110, help="0-255 coverage needed to fill a pixel")
    ap.add_argument("--name", required=True, help="new family name (OFL: don't reuse the original name)")
    a = ap.parse_args()

    font = TTFont(a.src)
    buf = io.BytesIO()
    plain = TTFont(a.src); plain.flavor = None; plain.save(buf)
    face = freetype.Face(io.BytesIO(buf.getvalue()))

    upem = font["head"].unitsPerEm
    u = upem / a.grid
    glyf = font["glyf"]
    order = font.getGlyphOrder()
    for gid, name in enumerate(order):
        old = glyf[name]
        if old.isComposite() or old.numberOfContours == 0:
            if old.isComposite():  # draw composites as plain pixels too
                pass
            else:
                continue
        runs, left, top = pixel_runs(face, gid, a.grid, a.threshold)
        pen = TTGlyphPen(None)
        e = max(1, round(u * 0.02))  # tiny overlap between rows so no hairline seams show
        for r, x0, x1 in runs:
            X0, X1 = round((left + x0) * u), round((left + x1) * u)
            Y1 = round((top - r) * u) + e
            Y0 = round((top - r - 1) * u)
            pen.moveTo((X0, Y0)); pen.lineTo((X0, Y1)); pen.lineTo((X1, Y1)); pen.lineTo((X1, Y0)); pen.closePath()
        glyf[name] = pen.glyph()
        glyf[name].recalcBounds(glyf)

    for t in ("fpgm", "prep", "cvt ", "hdmx", "LTSH", "VDMX"):
        if t in font: del font[t]
    font["gasp"].gaspRange = {0xFFFF: 0x000A} if "gasp" in font else None
    font["maxp"].maxZones = 1; font["maxp"].maxTwilightPoints = 0; font["maxp"].maxStorage = 0
    font["maxp"].maxFunctionDefs = 0; font["maxp"].maxInstructionDefs = 0; font["maxp"].maxStackElements = 0
    for rec in font["name"].names:
        if rec.nameID in (1, 4, 16, 21):
            rec.string = a.name
        elif rec.nameID == 6:
            rec.string = a.name.replace(" ", "") + "-Regular"
        elif rec.nameID == 3:
            rec.string = a.name + " " + str(a.grid) + "px"
    if "STAT" in font: del font["STAT"]
    font.flavor = "woff2"
    font.save(a.out)


if __name__ == "__main__":
    main()
