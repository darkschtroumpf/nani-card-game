"""Dessine les runes de Givre, d'Impact, d'Esprit et du Voile (Pillow uniquement).

Usage : python3 packages/app/scripts/make_runes.py
"""
from math import cos, pi, sin
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE = 1024          # dessin, réduit ensuite pour lisser les bords
OUT = 512
C = SIZE / 2
DEST = Path(__file__).resolve().parent.parent / "assets" / "images"


def polar(radius: float, degrees: float) -> tuple[float, float]:
    a = (degrees - 90) * pi / 180
    return C + radius * cos(a), C + radius * sin(a)


def ring(d: ImageDraw.ImageDraw, radius: float, width: int) -> None:
    d.ellipse([C - radius, C - radius, C + radius, C + radius], outline=255, width=width)


def dot(d: ImageDraw.ImageDraw, p: tuple[float, float], r: float) -> None:
    d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=255)


def line(d: ImageDraw.ImageDraw, pts: list, width: int, closed: bool = False) -> None:
    if closed:
        pts = [*pts, pts[0], pts[1]]
    d.line(pts, fill=255, width=width, joint="curve")
    for p in pts:
        dot(d, p, width / 2 - 1)


def frame(d: ImageDraw.ImageDraw, ticks: int) -> None:
    ring(d, 400, 16)
    ring(d, 362, 5)
    for i in range(ticks):
        a = 360 * i / ticks
        line(d, [polar(372, a), polar(392, a)], 7)
    for i in range(4):
        x, y = polar(440, 90 * i)
        d.polygon([(x, y - 16), (x + 16, y), (x, y + 16), (x - 16, y)], fill=255)


def frost(d: ImageDraw.ImageDraw) -> None:
    frame(d, 36)
    for i in range(6):
        a = 60 * i
        line(d, [(C, C), polar(310, a)], 20)
        for r, length in ((150, 70), (225, 60)):
            for side in (-1, 1):
                x, y = polar(r, a)
                b = (a + side * 48 - 90) * pi / 180
                line(d, [(x, y), (x + length * cos(b), y + length * sin(b))], 15)
        dot(d, polar(318, a), 17)
    line(d, [polar(92, 30 + 60 * i) for i in range(6)], 12, closed=True)


def impact(d: ImageDraw.ImageDraw) -> None:
    frame(d, 24)
    star = [polar(312 if i % 2 == 0 else 150, 22.5 * i) for i in range(16)]
    line(d, star, 18, closed=True)
    ring(d, 112, 14)
    line(d, [polar(74, 90 * i) for i in range(4)], 14, closed=True)
    for i in range(8):
        line(d, [polar(150, 45 * i), polar(228, 45 * i)], 12)


def mind(d: ImageDraw.ImageDraw) -> None:
    frame(d, 48)
    line(d, [polar(312, 120 * i) for i in range(3)], 20, closed=True)
    line(d, [polar(196, 120 * i) for i in range(3)], 7, closed=True)
    spiral = [polar(8 + 78 * t / 90, 9 * t) for t in range(91)]
    line(d, spiral, 14)
    for i in range(3):
        dot(d, polar(312, 120 * i), 26)
        ring_at = polar(236, 60 + 120 * i)
        d.ellipse([ring_at[0] - 34, ring_at[1] - 34, ring_at[0] + 34, ring_at[1] + 34], outline=255, width=12)


def unsight(d: ImageDraw.ImageDraw) -> None:
    frame(d, 36)
    half, bulge = 290, 170
    upper = [(C - half + 2 * half * t / 60, C - bulge * sin(pi * t / 60)) for t in range(61)]
    lower = [(x, 2 * C - y) for x, y in upper]
    line(d, upper, 20)
    line(d, lower, 20)
    ring(d, 104, 16)
    dot(d, (C, C), 40)
    # Le trait qui barre l'œil, détaché du dessin par un vide
    d.line([polar(318, 45), polar(318, 225)], fill=0, width=64)
    line(d, [polar(306, 45), polar(306, 225)], 22)
    for a in (-32, 0, 32):
        line(d, [polar(225, a), polar(285, a)], 13)
        line(d, [polar(225, 180 + a), polar(285, 180 + a)], 13)


RUNES = {
    "frost": (frost, (136, 204, 238), (10, 26, 44)),
    "impact": (impact, (232, 160, 84), (38, 22, 12)),
    "mind": (mind, (196, 128, 255), (26, 12, 44)),
    "unsight": (unsight, (160, 182, 200), (14, 20, 28)),
}


def render(draw_glyph, color: tuple, base: tuple) -> Image.Image:
    mask = Image.new("L", (SIZE, SIZE), 0)
    draw_glyph(ImageDraw.Draw(mask))

    # Fond : halo radial au centre, bords sombres
    halo = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(halo).ellipse([90, 90, SIZE - 90, SIZE - 90], fill=190)
    halo = halo.filter(ImageFilter.GaussianBlur(130))
    dark = Image.new("RGB", (SIZE, SIZE), tuple(c // 3 for c in base))
    lit = Image.new("RGB", (SIZE, SIZE), tuple(min(255, int(c * 1.7)) for c in base))
    img = Image.composite(lit, dark, halo)

    # Lueur large puis lueur serrée, puis le trait
    for blur, strength in ((46, 0.55), (14, 0.6)):
        glow = mask.filter(ImageFilter.GaussianBlur(blur)).point(lambda v, s=strength: int(v * s))
        layer = Image.composite(Image.new("RGB", img.size, color), Image.new("RGB", img.size), glow)
        img = ImageChops.screen(img, layer)
    top = Image.new("RGB", img.size, tuple(min(255, c + 45) for c in color))
    bottom = Image.new("RGB", img.size, tuple(int(c * 0.8) for c in color))
    stroke = Image.composite(bottom, top, Image.linear_gradient("L").resize(img.size))
    img.paste(stroke, mask=mask)
    return img.resize((OUT, OUT), Image.LANCZOS)


if __name__ == "__main__":
    for name, (glyph, color, base) in RUNES.items():
        path = DEST / f"ward_{name}.webp"
        render(glyph, color, base).save(path, quality=88, method=6)
        print(path.name, path.stat().st_size // 1024, "Ko")
