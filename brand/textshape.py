import math
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONTS = Path(__file__).parent / "fontpkg/package/files"
_cache = {}


def shaped(text, font, size, tracking=0.0):
    """Return (list of (glyph svg path d, x, advance)), total width, for text at size."""
    if font not in _cache:
        p = FONTS / font
        tt = TTFont(str(p))
        _cache[font] = (hb.Font(hb.Face(hb.Blob.from_file_path(str(p)))), tt, tt.getGlyphSet(), tt.getGlyphOrder(), tt["head"].unitsPerEm)
    hfont, tt, gs, order, upem = _cache[font]
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hfont, buf, {"kern": True})
    k = size / upem
    glyphs, cx = [], 0.0
    for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
        pen = SVGPathPen(gs)
        gs[order[info.codepoint]].draw(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
        glyphs.append((pen.getCommands(), cx * k, pos.x_advance * k))
        cx += pos.x_advance + tracking * upem
    return glyphs, cx * k


