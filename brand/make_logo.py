"""OpenCamp contour mark: an asymmetric hill drawn as topo contours, with a thicker
index contour and a surveyed-summit triangle. Writes the full logo set as SVG."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from textshape import shaped  # noqa: E402  (HarfBuzz shaping helper)

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "contour")
OUT.mkdir(parents=True, exist_ok=True)

DEEP = "#0f4d33"     # index contour, summit, wordmark
MID = "#2f8a5a"      # ordinary contours
TILE = "#14583b"     # favicon / app icon tile
ON_TILE = "#e9f6ee"  # contours on the tile
ON_TILE_2 = "#9fd6b4"


SHAPE = (0.06, -0.5, 0.16, 0.5, 0.05, -1.2)


def outer(theta: float) -> float:
    """Outline of the hill's base: a lopsided, gently lobed shape."""
    a1, p1, a2, p2, a3, p3 = SHAPE
    return 1 + a1 * math.cos(theta + p1) + a2 * math.cos(2 * theta + p2) + a3 * math.cos(3 * theta + p3)


VALLEY = 1.95          # direction of the valley (radians, bottom, slightly left)
VALLEY_DEPTH = 0.0
VALLEY_WIDTH = 0.24


def ring(t: float, cx=256, cy=262, R=200, summit=(318, 214), n=180, squash=0.9):
    """Contour at fraction t (1 = base, 0 = summit). Rings close in on an off-centre
    summit, so lines bunch on the steep (right) side and spread on the gentle left."""
    sx, sy = summit
    pts = []
    for i in range(n):
        th = 2 * math.pi * i / n
        r = R * outer(th) * (1 + 0.03 * (1 - t) * math.sin(4 * th + 2.3 * t))
        # A stream valley on the gentle side: contours bend into V's pointing uphill.
        dth = (th - VALLEY + math.pi) % (2 * math.pi) - math.pi
        r *= 1 - VALLEY_DEPTH * min(1.0, t * 1.4) * max(0.0, 1 - abs(dth) / VALLEY_WIDTH)
        bx, by = cx + r * math.cos(th), cy + r * math.sin(th) * squash
        pts.append((sx + (bx - sx) * t, sy + (by - sy) * t))
    return pts


def smooth(pts) -> str:
    """Closed Catmull-Rom spline through the points, as cubic Beziers."""
    n = len(pts)
    d = f"M{pts[0][0]:.1f} {pts[0][1]:.1f}"
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
        c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
        d += f" C{c1[0]:.1f} {c1[1]:.1f} {c2[0]:.1f} {c2[1]:.1f} {p2[0]:.1f} {p2[1]:.1f}"
    return d + " Z"


def summit_mark(x, y, size, fill):
    h = size * 0.87
    return f'<path d="M{x:.1f} {y - h * 0.62:.1f} L{x + size / 2:.1f} {y + h * 0.38:.1f} L{x - size / 2:.1f} {y + h * 0.38:.1f} Z" fill="{fill}" stroke="{fill}" stroke-width="{size * 0.12:.1f}" stroke-linejoin="round"/>'


def mark_lines(levels, widths, colours, tri, tri_col, **kw):
    out = []
    for t, w, c in zip(levels, widths, colours):
        out.append(f'<path d="{smooth(ring(t, **kw))}" fill="none" stroke="{c}" stroke-width="{w}" stroke-linejoin="round"/>')
    sx, sy = kw.get("summit", (318, 214))
    out.append(summit_mark(sx, sy, tri, tri_col))
    return "".join(out)


def full_mark():
    # Base contour is the index contour (thick); then four ordinary ones.
    levels = [1.0, 0.78, 0.57, 0.38, 0.2]
    widths = [17, 9, 9, 9, 9]
    colours = [DEEP, MID, MID, MID, MID]
    return mark_lines(levels, widths, colours, 30, DEEP)


def tile(inner_scale=0.78, radius=0.22, levels=(1.0, 0.62, 0.3), widths=(30, 24, 24), tri=50):
    s = 512
    body = mark_lines(levels, widths, [ON_TILE, ON_TILE_2, ON_TILE_2], tri, ON_TILE)
    k = inner_scale
    off = (s - s * k) / 2
    return (f'<rect width="{s}" height="{s}" rx="{s * radius:.0f}" fill="{TILE}"/>'
            f'<g transform="translate({off:.1f} {off + 6:.1f}) scale({k})">{body}</g>')


def wrap(w, h, body):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}">{body}</svg>\n'


def word(text, font, size, x, y, fill, tracking):
    glyphs, w = shaped(text, font, size, tracking)
    return "".join(f'<path transform="translate({x + gx:.2f} {y:.2f})" d="{g}" fill="{fill}"/>' for g, gx, _ in glyphs), w


def lockup(font, size, tracking, fill, mark_body, sub_font=None, sub_fill=None):
    """Mark, then the name with an italic "California Edition" beneath it."""
    m = 330
    gap = 34
    name_base, sub_base = 184, 286
    wd, ww = word("OpenCamp", font, size, m + gap, name_base, fill, tracking)
    parts = [f'<g transform="translate(-14 10) scale({m / 512})">{mark_body}</g>', wd]
    w = m + gap + ww
    if sub_font:
        sd, sw = word("California Edition", sub_font, 56, m + gap + 4, sub_base, sub_fill or fill, 0.0)
        parts.append(sd)
        w = max(w, m + gap + 4 + sw)
    # Crop to the artwork with even margins (measured for this layout).
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-25 41 1177 284" width="1177" height="284">{"".join(parts)}</svg>\n'


if __name__ == "__main__":
    mark = full_mark()
    mark_dark = mark.replace(DEEP, "#e9f6ee").replace(MID, "#6cc493")
    files = {
        "opencamp-mark.svg": wrap(512, 512, mark),
        "opencamp-mark-dark.svg": wrap(512, 512, mark_dark),
        "favicon.svg": wrap(512, 512, tile(0.86, 0.22, (1.0, 0.55), (40, 34), 70)),
        "favicon-16.svg": wrap(512, 512, tile(0.9, 0.2, (1.0,), (56,), 120)),
        "app-icon.svg": wrap(512, 512, tile()),
        "app-icon-maskable.svg": wrap(512, 512, tile(0.6, 0, (1.0, 0.62, 0.3), (30, 24, 24), 50)),
    }
    SUB = "fraunces-latin-400-italic.ttf"
    files["opencamp-logo.svg"] = lockup("overpass-latin-700-normal.ttf", 152, -0.01, DEEP, mark, SUB, MID)
    files["opencamp-logo-dark.svg"] = lockup("overpass-latin-700-normal.ttf", 152, -0.01, "#ffffff", mark_dark, SUB, "#9fd6b4")
    for name, svg in files.items():
        (OUT / name).write_text(svg)
    print("wrote", len(files))
