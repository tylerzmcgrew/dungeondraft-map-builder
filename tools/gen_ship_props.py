"""Draw the module's own ship props (top-down, in the style of the other props): a mast at deck level, a cannon on its carriage, a
hammock, a ship's wheel, a capstan and a hatch grating; and the deck planking as a floor pattern.
Run from the module folder: python3 tools/gen_ship_props.py  (writes assets/props/*.png and assets/floors/ship_deck.webp; then add them to assets/index.json)."""
import math
import random
from PIL import Image, ImageDraw, ImageFilter

S = 4  # drawn at 4x, then scaled down for smooth edges
PX = 160  # pixels to a square, as the other props (BASICS_PX)
OUT = "assets/props/"
WOOD = (148, 103, 60)
DARK = (70, 45, 24)
IRON = (58, 58, 62)


def canvas(w, h):
    return Image.new("RGBA", (round(w * PX) * S, round(h * PX) * S), (0, 0, 0, 0))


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


def shade(c, d):
    return tuple(max(0, min(255, v + d)) for v in c[:3])


def grain(g, box, rnd, base, along="x", n=10):
    x0, y0, x1, y1 = box
    for _ in range(n):
        if along == "x":
            yy = rnd.uniform(y0 + 2 * S, y1 - 2 * S); xs = rnd.uniform(x0, max(x0 + 1, x1 - 30 * S))
            g.line([xs, yy, min(x1, xs + rnd.uniform(15, 50) * S), yy], fill=shade(base, -24), width=S)
        else:
            xx = rnd.uniform(x0 + 2 * S, x1 - 2 * S); ys = rnd.uniform(y0, max(y0 + 1, y1 - 30 * S))
            g.line([xx, ys, xx, min(y1, ys + rnd.uniform(15, 50) * S)], fill=shade(base, -24), width=S)


def mast():
    """A mast seen from above where it comes through the deck: the round spar with iron hoops, and the wooden partners round its foot."""
    rnd = random.Random(11); im = canvas(1.1, 1.1); g = ImageDraw.Draw(im); W, H = im.size; c = W / 2
    g.rounded_rectangle([W * 0.06, H * 0.06, W * 0.94, H * 0.94], radius=10 * S, fill=shade(WOOD, -12), outline=DARK, width=3 * S)  # the partners
    for k in range(4):  # the wedges round the mast
        a = k * math.pi / 2 + math.pi / 4
        g.polygon([(c + math.cos(a - 0.3) * W * 0.30, c + math.sin(a - 0.3) * W * 0.30), (c + math.cos(a + 0.3) * W * 0.30, c + math.sin(a + 0.3) * W * 0.30), (c + math.cos(a) * W * 0.40, c + math.sin(a) * W * 0.40)], fill=shade(WOOD, -30))
    r = W * 0.30
    g.ellipse([c - r, c - r, c + r, c + r], fill=(160, 112, 66), outline=DARK, width=3 * S)
    for k in range(5):  # rings of the grain on the cut top
        rr = r * (0.85 - k * 0.16); g.ellipse([c - rr, c - rr, c + rr, c + rr], outline=shade((160, 112, 66), -18 - 4 * k), width=S)
    g.ellipse([c - r * 0.98, c - r * 0.98, c + r * 0.98, c + r * 0.98], outline=IRON, width=4 * S)  # an iron hoop
    g.ellipse([c - r * 0.25, c - r * 0.25 - r * 0.2, c + r * 0.25, c + r * 0.25 - r * 0.2], fill=(255, 255, 255, 30))
    finish(im, "ship_mast.png")


def cannon():
    """A gun on its truck carriage, its muzzle to the top (run out through the port when its back is to the room)."""
    rnd = random.Random(12); im = canvas(0.9, 1.8); g = ImageDraw.Draw(im); W, H = im.size
    # the carriage: two cheeks and the bed, four trucks (wheels) seen from above
    for x0 in (0.10, 0.70):
        g.rounded_rectangle([W * x0, H * 0.34, W * (x0 + 0.20), H * 0.92], radius=4 * S, fill=WOOD, outline=DARK, width=2 * S)
        grain(g, (W * x0, H * 0.34, W * (x0 + 0.2), H * 0.92), rnd, WOOD, along="y", n=4)
    g.rectangle([W * 0.28, H * 0.55, W * 0.72, H * 0.90], fill=shade(WOOD, -20), outline=DARK, width=2 * S)
    for (x, y) in [(0.02, 0.38), (0.82, 0.38), (0.02, 0.78), (0.82, 0.78)]:
        g.rounded_rectangle([W * x, H * y, W * (x + 0.16), H * (y + 0.12)], radius=3 * S, fill=(90, 60, 32), outline=DARK, width=2 * S)
        g.line([W * (x + 0.08), H * y, W * (x + 0.08), H * (y + 0.12)], fill=IRON, width=2 * S)  # the axle
    # the barrel: wide at the breech, a knob (cascabel) at the back, rings along it, the muzzle swell at the top
    br = [(W * 0.30, H * 0.80), (W * 0.70, H * 0.80), (W * 0.62, H * 0.12), (W * 0.38, H * 0.12)]
    g.polygon(br, fill=(52, 54, 58), outline=(25, 25, 28))
    g.ellipse([W * 0.42, H * 0.80, W * 0.58, H * 0.89], fill=(52, 54, 58), outline=(25, 25, 28), width=2 * S)
    g.rectangle([W * 0.35, H * 0.05, W * 0.65, H * 0.13], fill=(62, 64, 68), outline=(25, 25, 28), width=2 * S)
    for y in (0.62, 0.44, 0.26):
        t = (0.80 - y) / 0.68; hw = 0.20 - 0.08 * t
        g.line([W * (0.5 - hw - 0.01), H * y, W * (0.5 + hw + 0.01), H * y], fill=(30, 30, 34), width=3 * S)
    g.line([W * 0.47, H * 0.15, W * 0.47, H * 0.75], fill=(120, 122, 130), width=3 * S)  # the shine along the top
    g.ellipse([W * 0.42, H * 0.06, W * 0.58, H * 0.12], fill=(15, 15, 18))  # the bore
    finish(im, "cannon.png")


def hammock():
    """A canvas hammock slung lengthwise, the ropes gathered to a ring at each end."""
    rnd = random.Random(13); im = canvas(0.7, 2.0); g = ImageDraw.Draw(im); W, H = im.size
    for y0, y1 in ((0.02, 0.18), (0.98, 0.82)):
        for k in range(5):
            g.line([W * 0.5, H * y0, W * (0.18 + 0.16 * k), H * y1], fill=(120, 100, 70), width=2 * S)
        g.ellipse([W * 0.42, H * y0 - 8 * S, W * 0.58, H * y0 + 8 * S], outline=IRON, width=3 * S)
    g.rounded_rectangle([W * 0.12, H * 0.17, W * 0.88, H * 0.83], radius=40 * S, fill=(214, 202, 172), outline=(140, 125, 95), width=3 * S)
    for k in range(1, 6):  # the folds of the sagging canvas
        y = H * (0.17 + 0.66 * k / 6); g.arc([W * 0.14, y - 18 * S, W * 0.86, y + 18 * S], 20, 160, fill=(185, 172, 140), width=2 * S)
    g.rounded_rectangle([W * 0.26, H * 0.24, W * 0.74, H * 0.40], radius=16 * S, fill=(160, 150, 125))  # a rolled blanket
    finish(im, "hammock.png")


def wheel():
    """A ship's wheel on its stand, seen from above: the rim edge-on across the picture, its handles sticking out, the drum behind."""
    rnd = random.Random(14); im = canvas(0.7, 1.6); g = ImageDraw.Draw(im); W, H = im.size
    g.rounded_rectangle([W * 0.08, H * 0.32, W * 0.62, H * 0.68], radius=6 * S, fill=shade(WOOD, -10), outline=DARK, width=2 * S)  # the stand and drum
    grain(g, (W * 0.08, H * 0.32, W * 0.62, H * 0.68), rnd, WOOD, along="y", n=5)
    g.ellipse([W * 0.20, H * 0.44, W * 0.48, H * 0.56], fill=IRON)  # the axle boss
    g.rounded_rectangle([W * 0.64, H * 0.06, W * 0.80, H * 0.94], radius=8 * S, fill=(130, 84, 44), outline=DARK, width=2 * S)  # the rim, edge on
    for k in range(9):  # the handles (spokes past the rim)
        y = H * (0.06 + 0.88 * k / 8)
        g.rounded_rectangle([W * 0.80, y - 5 * S, W * 0.98, y + 5 * S], radius=4 * S, fill=(150, 100, 56), outline=DARK, width=S)
    g.line([W * 0.70, H * 0.08, W * 0.70, H * 0.92], fill=(175, 125, 75), width=2 * S)
    finish(im, "ship_wheel.png")


def capstan():
    """A capstan: the round drum with its whelps, the bar holes in its head, and the bars shipped for heaving."""
    rnd = random.Random(15); im = canvas(1.4, 1.4); g = ImageDraw.Draw(im); W, H = im.size; c = W / 2
    for k in range(6):  # the bars
        a = k * math.pi / 3
        x1, y1 = c + math.cos(a) * W * 0.48, c + math.sin(a) * W * 0.48
        g.line([c, c, x1, y1], fill=DARK, width=11 * S); g.line([c, c, x1, y1], fill=(150, 104, 60), width=8 * S)
    r = W * 0.24
    g.ellipse([c - r * 1.15, c - r * 1.15, c + r * 1.15, c + r * 1.15], fill=shade(WOOD, -25), outline=DARK, width=2 * S)  # the whelps
    g.ellipse([c - r, c - r, c + r, c + r], fill=(160, 112, 66), outline=DARK, width=3 * S)
    for k in range(6):
        a = k * math.pi / 3 + math.pi / 6
        x, y = c + math.cos(a) * r * 0.65, c + math.sin(a) * r * 0.65
        g.rectangle([x - 5 * S, y - 5 * S, x + 5 * S, y + 5 * S], fill=(60, 38, 20))
    g.ellipse([c - r * 0.25, c - r * 0.25, c + r * 0.25, c + r * 0.25], fill=IRON)
    finish(im, "capstan.png")


def grating():
    """A hatch grating: a raised coaming round a lattice of crossed battens, dark below."""
    rnd = random.Random(16); im = canvas(2, 2); g = ImageDraw.Draw(im); W, H = im.size
    g.rectangle([0, 0, W, H], fill=WOOD, outline=DARK, width=4 * S)
    grain(g, (0, 0, W, H * 0.1), rnd, WOOD, n=3); grain(g, (0, H * 0.9, W, H), rnd, WOOD, n=3)
    m = W * 0.11; g.rectangle([m, m, W - m, H - m], fill=(28, 20, 12))
    n = 9
    for k in range(n + 1):
        t = m + (W - 2 * m) * k / n
        g.line([t, m, t, H - m], fill=(120, 82, 46), width=7 * S)
        g.line([m, t, W - m, t], fill=(135, 94, 54), width=7 * S)
    g.rectangle([m, m, W - m, H - m], outline=DARK, width=3 * S)
    finish(im, "hatch_grating.png")


def deck():
    """Deck planking, 2 squares a side: long planks fore and aft, tarred seams, butt ends staggered, a pair of treenails at each beam."""
    rnd = random.Random(17); N = 512; im = Image.new("RGB", (N, N), (0, 0, 0)); g = ImageDraw.Draw(im)
    rows = 14; ph = N / rows
    for i in range(rows):
        y0, y1 = round(i * ph), round((i + 1) * ph)
        x0 = rnd.randint(0, 255); x = x0  # planks round the row, the last one meeting the first across the edge (so it tiles)
        while x < x0 + N:
            L = min(rnd.choice([320, 448, 512]), x0 + N - x)
            base = shade((176, 146, 104), rnd.randint(-16, 12)); lines = [(rnd.uniform(y0 + 3, y1 - 3), rnd.uniform(0, L - 40), rnd.uniform(30, 120)) for _ in range(5)]
            for off in (0, -N):
                xa = x + off
                g.rectangle([xa, y0, xa + L, y1], fill=base)
                for yy, dx, ln in lines: g.line([xa + dx, yy, xa + dx + ln, yy], fill=shade(base, -18), width=1)
                g.line([xa, y0, xa, y1], fill=(60, 45, 30), width=2)  # the butt end
                for bx in range(0, N + 64, 64):  # treenails where the plank crosses a beam
                    if xa < bx < xa + L:
                        for yy in (y0 + ph * 0.3, y0 + ph * 0.7): g.ellipse([bx - 2, yy - 2, bx + 2, yy + 2], fill=(110, 82, 52))
            x += L
        g.line([0, y1 - 1, N, y1 - 1], fill=(48, 36, 24), width=2)  # the tarred seam
    im.save("assets/floors/ship_deck.webp", quality=88)
    print("ship_deck.webp", im.size)


def boat():
    """The ship's boat, carried upside-right on skids in the waist: a clinker-built hull pointed at the bow (top), its thwarts and oars."""
    rnd = random.Random(18); im = canvas(1.5, 3.6); g = ImageDraw.Draw(im); W, H = im.size; c = W / 2
    def hull(k):  # the outline, k: how far in from the outside
        pts = []
        for i in range(41):
            t = i / 40; y = H * 0.03 + k * 1.2 + (H * 0.94 - k * 1.6) * t
            f = math.sin(math.pi / 2 * t / 0.55) ** 0.6 if t < 0.55 else 1 - 0.32 * ((t - 0.55) / 0.45) ** 2  # pointed bow, broad transom
            pts.append((c + (W / 2 - k) * 0.96 * f, y))
        return pts + [(2 * c - x, y) for (x, y) in reversed(pts)]
    g.polygon(hull(0), fill=(118, 78, 42), outline=DARK)
    for k, col in ((10 * S, (138, 94, 52)), (20 * S, (150, 104, 60)), (30 * S, (162, 116, 70))):  # the strakes (clinker planks)
        g.line(hull(k) + [hull(k)[0]], fill=shade(col, -30), width=2 * S)
    g.polygon(hull(36 * S), fill=(168, 124, 78))
    for y in (0.30, 0.48, 0.66, 0.82):  # the thwarts
        g.rectangle([W * 0.14, H * y - 9 * S, W * 0.86, H * y + 9 * S], fill=(126, 84, 46), outline=DARK, width=S)
    for x in (0.36, 0.64):  # two oars laid fore and aft
        g.line([W * x, H * 0.18, W * x, H * 0.92], fill=(200, 170, 120), width=7 * S)
        g.rounded_rectangle([W * x - 9 * S, H * 0.80, W * x + 9 * S, H * 0.93], radius=6 * S, fill=(205, 176, 128), outline=DARK, width=S)
    g.line([c, H * 0.05, c, H * 0.95], fill=DARK, width=3 * S)  # the keelson
    finish(im, "ships_boat.png")


def ballista():
    """A ship's ballista on its swivel, seen from above, pointing to the top: the stock, the bow arms and string, a bolt laid in."""
    rnd = random.Random(19); im = canvas(1.4, 1.6); g = ImageDraw.Draw(im); W, H = im.size; c = W / 2
    g.ellipse([c - W * 0.22, H * 0.62 - W * 0.22, c + W * 0.22, H * 0.62 + W * 0.22], fill=shade(WOOD, -25), outline=DARK, width=2 * S)  # the swivel post
    g.rounded_rectangle([c - W * 0.07, H * 0.10, c + W * 0.07, H * 0.95], radius=4 * S, fill=WOOD, outline=DARK, width=2 * S)  # the stock
    grain(g, (c - W * 0.07, H * 0.1, c + W * 0.07, H * 0.95), rnd, WOOD, along="y", n=4)
    g.rounded_rectangle([c - W * 0.18, H * 0.26, c + W * 0.18, H * 0.36], radius=4 * S, fill=shade(WOOD, -15), outline=DARK, width=2 * S)  # the frame
    for sx in (-1, 1):  # the arms, swept back, and the string to the trigger
        g.line([c + sx * W * 0.16, H * 0.31, c + sx * W * 0.46, H * 0.42], fill=DARK, width=9 * S); g.line([c + sx * W * 0.16, H * 0.31, c + sx * W * 0.46, H * 0.42], fill=(150, 104, 60), width=6 * S)
        g.line([c + sx * W * 0.46, H * 0.42, c, H * 0.78], fill=(225, 215, 190), width=2 * S)
    g.line([c, H * 0.04, c, H * 0.76], fill=(70, 70, 74), width=4 * S)  # the bolt
    g.polygon([(c, H * 0.01), (c - 7 * S, H * 0.07), (c + 7 * S, H * 0.07)], fill=IRON)
    g.ellipse([c - 10 * S, H * 0.84 - 10 * S, c + 10 * S, H * 0.84 + 10 * S], fill=IRON)  # the windlass
    finish(im, "ballista.png")


def helm_token():
    """The ship's wheel seen face on, for the token that steers the ship: a rim, eight spokes with handles, a brass hub."""
    im = Image.new("RGBA", (256 * S, 256 * S), (0, 0, 0, 0)); g = ImageDraw.Draw(im); W = im.size[0]; c = W / 2
    for k in range(8):
        a = k * math.pi / 4
        x1, y1 = c + math.cos(a) * W * 0.47, c + math.sin(a) * W * 0.47
        g.line([c, c, x1, y1], fill=DARK, width=17 * S); g.line([c, c, x1, y1], fill=(156, 104, 56), width=12 * S)
        hx, hy = c + math.cos(a) * W * 0.43, c + math.sin(a) * W * 0.43
        g.ellipse([hx - 12 * S, hy - 12 * S, hx + 12 * S, hy + 12 * S], fill=(166, 114, 64), outline=DARK, width=3 * S)
    for r, col, w in ((0.33, DARK, 26), (0.33, (130, 84, 44), 19), (0.33, (170, 120, 70), 4)):
        g.ellipse([c - W * r, c - W * r, c + W * r, c + W * r], outline=col, width=w * S)
    g.ellipse([c - W * 0.12, c - W * 0.12, c + W * 0.12, c + W * 0.12], fill=(196, 158, 72), outline=(110, 80, 30), width=4 * S)
    g.ellipse([c - W * 0.05, c - W * 0.05, c + W * 0.05, c + W * 0.05], fill=(120, 90, 40))
    out = im.resize((256, 256), Image.LANCZOS)
    a = out.split()[3].point(lambda v: int(v * 0.5)); sh = Image.new("RGBA", out.size, (0, 0, 0, 255)); sh.putalpha(a)
    base = Image.new("RGBA", out.size, (0, 0, 0, 0)); base.paste(sh, (3, 4), sh); base = base.filter(ImageFilter.GaussianBlur(4))
    base.alpha_composite(out); base.save("assets/tokens/helm_token.png"); print("helm_token.png", base.size)


mast(); cannon(); hammock(); wheel(); capstan(); grating(); deck(); boat(); ballista(); helm_token()
