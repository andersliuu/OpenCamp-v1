"""Eight unrelated OpenCamp logo directions. Each writes a lockup SVG (mark + name)
and a standalone mark SVG for favicon use."""
import math
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "concepts")
OUT.mkdir(parents=True, exist_ok=True)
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


def text(t, font, size, x, y, fill, tracking=0.0, anchor="start"):
    glyphs, w = shaped(t, font, size, tracking)
    if anchor == "middle":
        x -= w / 2
    d = "".join(f'<path transform="translate({x + gx:.2f} {y:.2f})" d="{g}"/>' for g, gx, _ in glyphs)
    return f'<g fill="{fill}">{d}</g>', w


def svg(w, h, body, bg=None):
    b = f'<rect width="{w}" height="{h}" fill="{bg}"/>' if bg else ""
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">{b}{body}</svg>\n'


def lockup(mark_body, word_svg, word_w, bg=None, mark_size=300):
    """Mark in a 300 box on the left, name to its right."""
    gap = 50
    w = mark_size + gap + word_w + 40
    return svg(w, 340, f'<g transform="translate(20 20)">{mark_body}</g><g transform="translate({20 + mark_size + gap} 0)">{word_svg}</g>', bg)


concepts = {}

# 1. Survey marker: the brass benchmark disc set into public land by surveyors.
BRASS, BRASS_D, INK1 = "#c4962f", "#7d5a14", "#1e2622"
m = (f'<circle cx="150" cy="150" r="140" fill="{BRASS}" stroke="{BRASS_D}" stroke-width="10"/>'
     f'<circle cx="150" cy="150" r="104" fill="none" stroke="{BRASS_D}" stroke-width="5"/>'
     f'<path d="M150 98 L196 178 H104 Z" fill="{BRASS_D}"/>'
     f'<path d="M150 46 V82 M150 218 V254 M46 150 H82 M218 150 H254" stroke="{BRASS_D}" stroke-width="8" stroke-linecap="round"/>'
     f'<circle cx="150" cy="150" r="7" fill="{BRASS}"/>')
w1, ww = text("OpenCamp", "overpass-latin-800-normal.ttf", 150, 0, 220, INK1, -0.01)
concepts["1-survey-marker"] = (m, w1, ww, None, "Survey marker: the brass benchmark disc surveyors set into public land")

# 2. Checkerboard: BLM's alternating square-mile parcels, one claimed for the night.
G2, G2L, AMB = "#2b8a57", "#cfe8d8", "#f2a23a"
cells = []
for r in range(4):
    for c in range(4):
        x, y = 6 + c * 72, 6 + r * 72
        if (r, c) == (1, 2):
            fill = AMB
        elif (r + c) % 2 == 0:
            fill = G2
        else:
            fill = G2L
        cells.append(f'<rect x="{x}" y="{y}" width="64" height="64" rx="8" fill="{fill}"/>')
w2, ww = text("OpenCamp", "public-sans-latin-700-normal.ttf", 150, 0, 220, "#17543a", -0.02)
concepts["2-checkerboard"] = ("".join(cells), w2, ww, None, "Checkerboard: BLM's alternating square-mile parcels, one marked as tonight's spot")

# 3. Fire ring: the O of Open is a ring of stones with a flame.
STONE, FLAME, FLAME2, INK3 = "#4a4540", "#ef6a2c", "#ffb238", "#26211d"
stones = []
for i in range(10):
    a = i / 10 * 2 * math.pi
    cx, cy = 150 + 118 * math.cos(a), 160 + 118 * math.sin(a) * 0.98
    stones.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="30" ry="24" transform="rotate({math.degrees(a) + 90:.0f} {cx:.1f} {cy:.1f})" fill="{STONE}"/>')
flame = (f'<path d="M150 70 C190 120 214 150 204 192 C196 226 172 244 150 244 C128 244 104 226 96 192 C88 158 118 140 128 108 C136 136 146 146 156 150 C160 124 156 98 150 70 Z" fill="{FLAME}"/>'
         f'<path d="M150 150 C170 172 180 188 176 208 C172 228 162 236 150 236 C138 236 126 228 124 210 C122 192 136 184 142 168 C146 180 150 184 154 186 C156 174 154 162 150 150 Z" fill="{FLAME2}"/>')
w3, ww = text("penCamp", "fraunces-latin-600-normal.ttf", 168, -18, 224, INK3, -0.01)
concepts["3-fire-ring"] = ("".join(stones) + flame, w3, ww - 18, None, "Fire ring: the O of Open is a ring of stones around a campfire")

# 4. Open gate: a ranch gate swung wide.
INK4, SKY4 = "#203a32", "#d9eef7"
gate = (f'<circle cx="150" cy="150" r="146" fill="{SKY4}"/>'
        f'<rect x="52" y="78" width="22" height="196" rx="4" fill="{INK4}"/>'
        f'<rect x="232" y="96" width="20" height="170" rx="4" fill="{INK4}"/>'
        f'<g stroke="{INK4}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none">'
        f'<path d="M74 104 L156 80 L156 244 L74 228 Z"/>'
        f'<path d="M74 145 L156 134 M74 186 L156 189"/>'
        f'<path d="M74 228 L156 80"/></g>'
        f'<path d="M24 268 Q150 252 276 268" stroke="{INK4}" stroke-width="8" fill="none" stroke-linecap="round"/>')
w4, ww = text("OPENCAMP", "barlow-condensed-latin-700-normal.ttf", 170, 0, 228, INK4, 0.04)
concepts["4-open-gate"] = (gate, w4, ww, None, "Open gate: a ranch gate swung wide onto open land")

# 5. Contour lines: topo map rings around a summit.
G5, G5D = "#2d7a4c", "#123b26"
rings = []
for i, s in enumerate([1.0, 0.8, 0.6, 0.4, 0.2]):
    r = 130 * s
    pts = []
    for j in range(73):
        a = j / 72 * 2 * math.pi
        wob = 1 + 0.09 * math.sin(3 * a + i * 0.6) + 0.05 * math.sin(5 * a - i)
        pts.append((150 + r * wob * math.cos(a), 156 + r * wob * math.sin(a) * 0.86 - (1 - s) * 22))
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts) + " Z"
    rings.append(f'<path d="{d}" fill="none" stroke="{G5}" stroke-width="{9 if i == 0 else 7}" stroke-linejoin="round"/>')
rings.append(f'<circle cx="150" cy="{156 - 0.8 * 22:.0f}" r="10" fill="{G5D}"/>')
w5, ww = text("OpenCamp", "public-sans-latin-600-normal.ttf", 150, 0, 220, G5D, -0.02)
concepts["5-contours"] = ("".join(rings), w5, ww, None, "Contour lines: topo-map rings around a summit, read like a map legend")

# 6. Highway guide sign: the green road sign you follow off the highway.
SIGN = "#00703c"
nm, nw = text("OpenCamp", "overpass-latin-700-normal.ttf", 150, 0, 0, "#ffffff", 0.0)
sw = nw + 120
sign = (f'<rect x="0" y="40" width="{sw:.0f}" height="250" rx="34" fill="{SIGN}"/>'
        f'<rect x="14" y="54" width="{sw - 28:.0f}" height="222" rx="24" fill="none" stroke="#fff" stroke-width="8"/>'
        f'<g transform="translate(60 222)">{nm}</g>')
concepts["6-guide-sign"] = ("", sign, sw, None, "Highway guide sign: the green sign you follow off the highway (favicon: an OC sign)")

# 7. Night ridge: a crescent moon and stars over a ridgeline.
NAVY, NAVY2, MOON = "#1d2c4f", "#121c35", "#f4c95d"
night = (f'<clipPath id="n"><circle cx="150" cy="150" r="146"/></clipPath>'
         f'<g clip-path="url(#n)"><rect width="300" height="300" fill="{NAVY}"/>'
         f'<mask id="cres"><rect width="300" height="300" fill="#fff"/><circle cx="214" cy="80" r="40" fill="#000"/></mask>'
         f'<circle cx="192" cy="98" r="46" fill="{MOON}" mask="url(#cres)"/>'
         + "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#f6efe0"/>' for x, y, r in [(80, 90, 6), (120, 56, 4), (60, 150, 4), (110, 130, 3)])
         + f'<path d="M0 230 L70 170 L112 204 L170 140 L230 196 L262 176 L300 206 V300 H0 Z" fill="{NAVY2}"/></g>')
w7, ww = text("OpenCamp", "fraunces-latin-600-normal.ttf", 156, 0, 220, NAVY, -0.01)
concepts["7-night-ridge"] = (night, w7, ww, None, "Night ridge: a crescent moon and stars over a ridgeline, the reason to camp out")

# 8. Passport stamp: a round ink stamp, like collecting places.
STAMP = "#1f5f7a"
letters = []
glyphs, _ = shaped("OPEN CAMP · CALIFORNIA · ", "barlow-condensed-latin-700-normal.ttf", 34, 0.2)
total = sum(a for _, _, a in glyphs) + len(glyphs) * 0.2 * 34
ang = -90.0
for g, _, adv in glyphs:
    step = (adv + 0.2 * 34) / total * 360
    a = ang + step / 2
    rad = math.radians(a)
    x, y = 150 + 112 * math.cos(rad), 150 + 112 * math.sin(rad)
    letters.append(f'<path transform="translate({x:.1f} {y:.1f}) rotate({a + 90:.1f}) translate({-adv / 2:.1f} 12)" d="{g}"/>')
    ang += step
oc, ocw = text("OC", "barlow-condensed-latin-700-normal.ttf", 120, 150, 192, STAMP, 0.02, "middle")
stamp = (f'<g transform="rotate(-8 150 150)">'
         f'<circle cx="150" cy="150" r="142" fill="none" stroke="{STAMP}" stroke-width="9"/>'
         f'<circle cx="150" cy="150" r="84" fill="none" stroke="{STAMP}" stroke-width="5"/>'
         f'<g fill="{STAMP}">{"".join(letters)}</g>{oc}</g>')
w8, ww = text("OpenCamp", "barlow-condensed-latin-700-normal.ttf", 176, 0, 226, STAMP, 0.01)
concepts["8-passport-stamp"] = (stamp, w8, ww, None, "Passport stamp: a round ink stamp, like collecting the places you've slept")

# Favicon-size marks for each.
fav = {
    "1-survey-marker": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{concepts["1-survey-marker"][0]}</svg>',
    "2-checkerboard": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{concepts["2-checkerboard"][0]}</svg>',
    "3-fire-ring": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{concepts["3-fire-ring"][0]}</svg>',
    "4-open-gate": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{gate}</svg>',
    "5-contours": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{concepts["5-contours"][0]}</svg>',
    "6-guide-sign": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><rect x="10" y="10" width="280" height="280" rx="54" fill="{SIGN}"/><rect x="26" y="26" width="248" height="248" rx="40" fill="none" stroke="#fff" stroke-width="10"/>{text("OC", "overpass-latin-800-normal.ttf", 150, 150, 206, "#fff", 0.0, "middle")[0]}</svg>',
    "7-night-ridge": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{night}</svg>',
    "8-passport-stamp": f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">{stamp}</svg>',
}

for key, (mark_body, word, ww, bg, label) in concepts.items():
    if key == "3-fire-ring":
        word_only, wpc = text("penCamp", "fraunces-latin-600-normal.ttf", 168, 0, 224, INK3, -0.01)
        body = f'<g transform="translate(20 86) scale(0.48)">{mark_body}</g><g transform="translate({20 + 150} 0)">{word_only}</g>'
        (OUT / f"{key}.svg").write_text(svg(20 + 150 + wpc + 40, 340, body))
    elif key == "6-guide-sign":
        (OUT / f"{key}.svg").write_text(svg(ww + 40, 340, f'<g transform="translate(20 0)">{word}</g>'))
    else:
        (OUT / f"{key}.svg").write_text(lockup(mark_body, word, ww, bg))
    (OUT / f"{key}-mark.svg").write_text(fav[key])
    (OUT / f"{key}.txt").write_text(label)
print("wrote", len(concepts))
