"""Draw the module's own stable props (top-down, in the style of the other props): a hay manger, a water trough and a saddle on its stand.
Run from the module folder: python3 tools/gen_stable_props.py  (writes assets/props/*.png; then add them to assets/index.json)."""
import random
from PIL import Image, ImageDraw, ImageFilter

S = 4  # drawn at 4x, then scaled down for smooth edges
PX = 160  # pixels to a square, as the other props (BASICS_PX)
OUT = "assets/props/"


def canvas(w, h):
    return Image.new("RGBA", (w * S, h * S), (0, 0, 0, 0))


def finish(im, name, pad=8):
    w, h = im.size[0] // S, im.size[1] // S
    small = im.resize((w, h), Image.LANCZOS)
    out = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    a = small.split()[3].point(lambda v: int(v * 0.55))
    sh = Image.new("RGBA", small.size, (0, 0, 0, 255)); sh.putalpha(a)
    shadow = Image.new("RGBA", out.size, (0, 0, 0, 0)); shadow.paste(sh, (pad + 2, pad + 3), sh)
    shadow = shadow.filter(ImageFilter.GaussianBlur(4))
    out = Image.alpha_composite(shadow, out)
    out.alpha_composite(small, (pad, pad))
    out.save(OUT + name)
    print(name, out.size)


def planks(g, box, rnd, base=(148, 103, 60), along="x", n=None):
    x0, y0, x1, y1 = box
    L = (y1 - y0) if along == "x" else (x1 - x0)
    n = n or max(2, round(L / (34 * S)))
    for i in range(n):
        c = tuple(max(0, min(255, v + rnd.randint(-14, 14))) for v in base)
        if along == "x":
            a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n
            g.rectangle([x0, a, x1, b], fill=c)
            for _ in range(6):
                yy = rnd.uniform(a + 2 * S, b - 2 * S); xs = rnd.uniform(x0, x1 - 40 * S)
                g.line([xs, yy, xs + rnd.uniform(20, 60) * S, yy], fill=tuple(v - 22 for v in c), width=S)
            g.line([x0, b, x1, b], fill=(80, 52, 28), width=2 * S)
        else:
            a, b = x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n
            g.rectangle([a, y0, b, y1], fill=c)
            for _ in range(6):
                xx = rnd.uniform(a + 2 * S, b - 2 * S); ys = rnd.uniform(y0, y1 - 40 * S)
                g.line([xx, ys, xx, ys + rnd.uniform(20, 60) * S], fill=tuple(v - 22 for v in c), width=S)
            g.line([b, y0, b, y1], fill=(80, 52, 28), width=2 * S)


def box_frame(g, box, rnd, rim=17):
    """an open wooden box seen from above: a plank rim round a sunken inside; returns the inside"""
    x0, y0, x1, y1 = box; r = rim * S
    g.rounded_rectangle(box, radius=4 * S, fill=(70, 45, 24))
    planks(g, (x0 + 2 * S, y0 + 2 * S, x1 - 2 * S, y1 - 2 * S), rnd, along="x", n=1)
    inner = (x0 + r, y0 + r, x1 - r, y1 - r)
    g.rectangle(inner, fill=(60, 38, 20))
    for (cx, cy) in [(x0 + r / 2, y0 + r / 2), (x1 - r / 2, y0 + r / 2), (x0 + r / 2, y1 - r / 2), (x1 - r / 2, y1 - r / 2)]:
        g.ellipse([cx - 2 * S, cy - 2 * S, cx + 2 * S, cy + 2 * S], fill=(200, 170, 90))  # nail heads
    g.rounded_rectangle(box, radius=4 * S, outline=(55, 34, 18), width=3 * S)
    return inner


def hay(g, box, rnd, n=650):
    x0, y0, x1, y1 = box
    for _ in range(n):
        x = rnd.uniform(x0, x1); y = rnd.uniform(y0, y1); l = rnd.uniform(10, 26) * S
        import math
        a = rnd.uniform(0, math.pi)
        c = rnd.choice([(222, 190, 80), (204, 168, 64), (236, 210, 110), (180, 145, 55)])
        g.line([x, y, max(x0, min(x1, x + l * math.cos(a))), max(y0, min(y1, y + l * math.sin(a)))], fill=c, width=2 * S)


def manger():
    rnd = random.Random(7); w, h = int(1.9 * PX), int(0.9 * PX)
    im = canvas(w, h); g = ImageDraw.Draw(im)
    inner = box_frame(g, (0, 0, w * S - 1, h * S - 1), rnd)
    hay(g, inner, rnd)
    finish(im, "hay_feeder.png")


def trough():
    rnd = random.Random(11); w, h = int(1.9 * PX), int(0.9 * PX)
    im = canvas(w, h); g = ImageDraw.Draw(im)
    x0, y0, x1, y1 = box_frame(g, (0, 0, w * S - 1, h * S - 1), rnd)
    g.rectangle([x0, y0, x1, y1], fill=(80, 140, 190))
    for _ in range(900):  # the water's speckle, as the bath
        x = rnd.uniform(x0, x1); y = rnd.uniform(y0, y1); c = rnd.choice([(70, 128, 178), (92, 152, 200), (86, 146, 194)])
        g.ellipse([x - 2 * S, y - 2 * S, x + 2 * S, y + 2 * S], fill=c)
    for _ in range(5):  # ripples
        cx = rnd.uniform(x0 + 20 * S, x1 - 20 * S); cy = rnd.uniform(y0 + 8 * S, y1 - 8 * S); r = rnd.uniform(8, 16) * S
        g.arc([cx - r, cy - r / 2, cx + r, cy + r / 2], 200, 340, fill=(150, 195, 225), width=S * 2)
    g.rectangle([x0, y0, x1, y0 + 4 * S], fill=(50, 92, 130))  # the shade under the rim
    finish(im, "water_trough.png")


def saddle_stand():
    rnd = random.Random(5); w = h = int(0.9 * PX)
    im = canvas(w, h); g = ImageDraw.Draw(im); W, H = w * S, h * S
    # the stand: a wooden rail on two legs
    for lx in (0.14, 0.86):
        g.rectangle([W * lx - 7 * S, H * 0.12, W * lx + 7 * S, H * 0.88], fill=(110, 74, 40), outline=(55, 34, 18), width=2 * S)
    g.rounded_rectangle([W * 0.08, H * 0.44, W * 0.92, H * 0.56], radius=4 * S, fill=(140, 98, 56), outline=(55, 34, 18), width=2 * S)
    # the saddle over it: the seat, the flaps hanging down each side and the stirrups
    g.rounded_rectangle([W * 0.26, H * 0.14, W * 0.74, H * 0.86], radius=26 * S, fill=(120, 62, 30), outline=(60, 30, 14), width=3 * S)
    g.ellipse([W * 0.33, H * 0.30, W * 0.67, H * 0.70], fill=(146, 80, 40), outline=(90, 45, 20), width=2 * S)
    g.rounded_rectangle([W * 0.40, H * 0.08, W * 0.60, H * 0.22], radius=8 * S, fill=(100, 50, 24), outline=(60, 30, 14), width=2 * S)  # the pommel
    for sy in (0.06, 0.94):
        g.line([W * 0.5, H * (0.2 if sy < 0.5 else 0.8), W * 0.5, H * sy], fill=(70, 40, 20), width=3 * S)
    for sx in (0.22, 0.78):
        g.rectangle([W * sx - 6 * S, H * 0.46, W * sx + 6 * S, H * 0.54], fill=(170, 170, 175), outline=(80, 80, 85), width=S * 2)  # stirrups
    for y in (0.36, 0.5, 0.64):  # stitching
        g.line([W * 0.36, H * y, W * 0.64, H * y], fill=(170, 110, 60), width=S)
    finish(im, "saddle_stand.png")


manger(); trough(); saddle_stand()
