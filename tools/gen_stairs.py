"""Draw the module's own stair art (assets/props/stairs_up.png and stairs_down.png).

Both pictures cover the same footprint: a straight flight 3 squares long and 1.1 deep at 160 px a square,
drawn with the wall along the TOP edge, the open side along the BOTTOM, the bottom step on the LEFT and the top step on the RIGHT.

- stairs_up: the flight as seen on the lower floor. Steps get lighter toward the top, a handrail runs along the open side.
- stairs_down: the opening in the upper floor over the same flight. The steps fade into the dark toward the bottom step,
  and a railing runs along the open side and across the bottom end, leaving the last square at the top step open as the way in.

Run from the module folder:  python3 tools/gen_stairs.py
"""
import math
import random
from PIL import Image, ImageDraw, ImageFilter

SQ = 160            # pixels per grid square in the built-in art
S = 2               # drawn at twice the size, then scaled down for smooth edges
W, H = int(3 * SQ), int(1.1 * SQ)
N = 10              # number of treads
TOP, BOT = 12, H - 30          # treads run between the wall stringer and the handrail
OUT = (34, 21, 10, 255)


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def mottle(img, box, rng, n, light, dark):
    """Soft blotches like the rest of the built-in wood."""
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    for _ in range(n):
        cx, cy = rng.uniform(x0, x1), rng.uniform(y0, y1)
        rx, ry = rng.uniform(6, 22) * S, rng.uniform(3, 9) * S
        col = light if rng.random() < 0.5 else dark
        d.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=col + (rng.randint(10, 26),))
    layer = layer.filter(ImageFilter.GaussianBlur(3 * S))
    mask = Image.new("L", img.size, 0)
    ImageDraw.Draw(mask).rectangle(box, fill=255)
    img.paste(Image.alpha_composite(img, layer), (0, 0), mask)


CARPET = None      # (colour) a runner down the middle of the treads, for the grand stair


def treads(img, rng, colour_of):
    """N treads from left (bottom step) to right (top step); each higher step's nosing overhangs the one below."""
    d = ImageDraw.Draw(img)
    tw = (W * S) / N
    for i in range(N):
        x0, x1 = round(i * tw), round((i + 1) * tw)
        c = colour_of(i / (N - 1))
        d.rectangle((x0, TOP * S, x1, BOT * S), fill=c + (255,))
        mottle(img, (x0, TOP * S, x1, BOT * S), rng, 10, (255, 230, 190), (40, 20, 5))
        # grain lines across the tread
        y = TOP * S + (BOT - TOP) * S * rng.uniform(0.3, 0.7)
        d.line((x0 + 4 * S, y, x1 - 6 * S, y + rng.uniform(-2, 2) * S), fill=lerp(c, (30, 18, 8), 0.3) + (45,), width=S)
        if CARPET:
            t = i / (N - 1); m = (TOP + BOT) / 2 * S; hw = (BOT - TOP) * S * 0.26
            dark = colour_of(0)[0] < 40  # the opening seen from above: the runner fades into the dark with the steps
            d.rectangle((x0, m - hw, x1, m + hw), fill=(lerp((8, 5, 4), CARPET, t ** 1.6) if dark else lerp(CARPET, colour_of(t), 0.15)) + (255,))
            d.line((x0, m - hw, x1, m - hw), fill=(200, 160, 60, 255), width=S)
            d.line((x0, m + hw, x1, m + hw), fill=(200, 160, 60, 255), width=S)
    for i in range(N):
        x0, x1 = round(i * tw), round((i + 1) * tw)
        c = colour_of(i / (N - 1))
        if i < N - 1:  # shadow cast by the next (higher) step's nosing onto this one
            sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
            ImageDraw.Draw(sh).rectangle((x1 - 7 * S, TOP * S, x1, BOT * S), fill=(10, 5, 0, 120))
            img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(2 * S)))
        d = ImageDraw.Draw(img)
        if i > 0:  # nosing: the lit front edge of this step
            d.line((x0 + S, TOP * S, x0 + S, BOT * S), fill=lerp(c, (255, 240, 210), 0.45) + (255,), width=2 * S)
        d.line((x0, TOP * S, x0, BOT * S), fill=OUT, width=S)


def wood(d, box, base, r=3):
    x0, y0, x1, y1 = box
    d.rounded_rectangle(box, radius=r * S, fill=base + (255,), outline=OUT, width=2 * S)
    d.line((x0 + 3 * S, y0 + 3 * S, x1 - 3 * S, y0 + 3 * S), fill=lerp(base, (255, 235, 200), 0.4) + (255,), width=S)


def post(d, cx, cy, size, base):
    h = size * S / 2
    d.rounded_rectangle((cx - h, cy - h, cx + h, cy + h), radius=2 * S, fill=base + (255,), outline=OUT, width=2 * S)
    d.rectangle((cx - h * 0.45, cy - h * 0.45, cx + h * 0.45, cy + h * 0.45), fill=lerp(base, (255, 235, 200), 0.3) + (255,))


def stairs_up(rng):
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    treads(img, rng, lambda t: lerp((92, 58, 30), (205, 150, 90), t))
    d = ImageDraw.Draw(img)
    wood(d, (0, 0, W * S, TOP * S), (78, 50, 26), r=1)                     # stringer against the wall
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))                           # the handrail's shadow on the steps
    ImageDraw.Draw(sh).rectangle((0, (BOT - 6) * S, W * S, BOT * S), fill=(0, 0, 0, 90))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3 * S)))
    d = ImageDraw.Draw(img)
    rail_y = (BOT + 10) * S
    wood(d, (0, BOT * S, W * S, (H - 6) * S), (98, 62, 32), r=2)            # handrail along the open side
    for k in range(1, 6):
        post(d, k * W * S / 6, rail_y, 10, (86, 54, 28))
    post(d, 13 * S, rail_y - 2 * S, 24, (110, 70, 36))                      # newel post at the bottom step
    post(d, W * S - 9 * S, rail_y, 14, (96, 60, 31))
    d.rectangle((0, 0, W * S - 1, BOT * S), outline=OUT, width=2 * S)
    return img


def stairs_down(rng):
    img = Image.new("RGBA", (W * S, H * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W * S, BOT * S), fill=(14, 11, 9, 255))             # the drop (the railing band below it stays floor)
    d.rectangle((0, BOT * S, W * S - SQ * S, H * S), fill=(14, 11, 9, 255))
    treads(img, rng, lambda t: lerp((16, 11, 8), (190, 136, 80), t ** 1.6))
    # the floor edge throws shadow down the opening on the wall side and the bottom-step end
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ds = ImageDraw.Draw(sh)
    ds.rectangle((0, 0, W * S, 16 * S), fill=(0, 0, 0, 170))
    ds.rectangle((0, 0, 30 * S, H * S), fill=(0, 0, 0, 200))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8 * S)))
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W * S, 4 * S), fill=(40, 26, 14, 255))               # floor edge against the wall
    open_from = W * S - SQ * S                                              # the last square at the top step stays open
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).rectangle((0, (BOT - 8) * S, open_from, BOT * S), fill=(0, 0, 0, 120))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3 * S)))
    d = ImageDraw.Draw(img)
    rail_y = (BOT + 10) * S
    wood(d, (0, BOT * S, open_from, (H - 6) * S), (98, 62, 32), r=2)       # railing along the open side
    wood(d, (0, 0, 14 * S, (H - 6) * S), (98, 62, 32), r=2)                # railing across the bottom-step end
    for k in range(1, 4):
        post(d, k * open_from / 4, rail_y, 10, (86, 54, 28))
    for y in (H * S * 0.35, H * S * 0.62):
        post(d, 7 * S, y, 10, (86, 54, 28))
    post(d, 10 * S, rail_y - 2 * S, 24, (110, 70, 36))                      # corner newel
    post(d, open_from, rail_y - 2 * S, 22, (110, 70, 36))                   # newel where the way in starts
    d.line((W * S - 2 * S, 4 * S, W * S - 2 * S, BOT * S), fill=(230, 190, 140, 255), width=2 * S)  # lit edge of the top step
    return img


def ring(d, cx, cy, r, w, col, a0=0, a1=360):
    d.arc((cx - r, cy - r, cx + r, cy + r), a0, a1, fill=col, width=w)


def spiral(rng, down):
    """A spiral stair 2 x 2 squares round a newel post, in the same frame as the flights: wall at the top, bottom step at the
    left, top step coming out at the bottom right. Seen from below it climbs clockwise; seen from above it is a round opening
    with a railing all round except where the top step meets the floor."""
    Z = 2 * SQ * S; img = Image.new("RGBA", (Z, Z), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    c = Z / 2; R0, R1 = 20 * S, Z / 2 - 14 * S
    A0, SWEEP, K = 180, 250, 13          # first tread points west (the bottom step), then round through north and east
    if down:
        d.ellipse((c - R1 - 6 * S, c - R1 - 6 * S, c + R1 + 6 * S, c + R1 + 6 * S), fill=(14, 11, 9, 255))
    for k in range(K):
        t = k / (K - 1); a = A0 + SWEEP * k / K; b = A0 + SWEEP * (k + 1) / K
        col = lerp((16, 11, 8), (190, 136, 80), t ** 1.6) if down else lerp((92, 58, 30), (205, 150, 90), t)
        d.pieslice((c - R1, c - R1, c + R1, c + R1), a, b, fill=col + (255,), outline=OUT, width=S)
        # lit nosing on the leading edge
        ex, ey = c + R1 * math.cos(math.radians(a)), c + R1 * math.sin(math.radians(a))
        d.line((c, c, ex, ey), fill=lerp(col, (255, 240, 210), 0.4) + (255,), width=2 * S)
    if down:  # shadow of the floor edge falls into the well
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse((c - R1, c - R1, c + R1, c + R1), outline=(0, 0, 0, 200), width=26 * S)
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8 * S))); d = ImageDraw.Draw(img)
    else:     # the outer stone wall of the stair
        ring(d, c, c, R1 + 5 * S, 12 * S, (88, 82, 76, 255)); ring(d, c, c, R1 + 11 * S, 2 * S, OUT); ring(d, c, c, R1 - 1 * S, 2 * S, OUT)
    d.ellipse((c - R0, c - R0, c + R0, c + R0), fill=(98, 62, 32, 255), outline=OUT, width=2 * S)   # newel post
    d.ellipse((c - R0 * 0.45, c - R0 * 0.45, c + R0 * 0.45, c + R0 * 0.45), fill=(140, 95, 52, 255))
    if down:  # railing round the well, open where the top step comes out (bottom right)
        gap0, gap1 = 20, 85
        ring(d, c, c, R1 + 3 * S, 10 * S, (98, 62, 32, 255), gap1, gap0 + 360)
        for k in range(10):
            a = math.radians(gap1 + (360 - (gap1 - gap0)) * k / 9)
            post(d, c + (R1 + 3 * S) * math.cos(a), c + (R1 + 3 * S) * math.sin(a), 10, (86, 54, 28))
    return img


def plank(d, box, rng, base, horiz=True, grain=4):
    """A wooden board with a lit edge, a dark edge and a little grain."""
    x0, y0, x1, y1 = box
    d.rectangle(box, fill=base + (255,), outline=OUT, width=S)
    for _ in range(grain):
        if horiz:
            y = rng.uniform(y0 + 2 * S, y1 - 2 * S); d.line((x0 + 3 * S, y, x1 - 3 * S, y + rng.uniform(-1, 1) * S), fill=lerp(base, (40, 26, 14), 0.35) + (150,), width=S)
        else:
            x = rng.uniform(x0 + 2 * S, x1 - 2 * S); d.line((x, y0 + 3 * S, x + rng.uniform(-1, 1) * S, y1 - 3 * S), fill=lerp(base, (40, 26, 14), 0.35) + (150,), width=S)
    if horiz:
        d.line((x0 + S, y0 + S, x1 - S, y0 + S), fill=lerp(base, (255, 235, 200), 0.45) + (255,), width=2 * S)
    else:
        d.line((x0 + S, y0 + S, x0 + S, y1 - S), fill=lerp(base, (255, 235, 200), 0.45) + (255,), width=2 * S)


def ladder(rng):
    """Seen from straight above (top-down, like every picture in the module). A steep wooden ladder (a ship's companion ladder: flat treads, not rungs) seen from above, the top toward the TOP edge,
    going up through a hatch: light falls down it from the open hatch above."""
    Z = SQ * S; img = Image.new("RGBA", (Z, Z), (0, 0, 0, 0))
    glow = Image.new("RGBA", img.size, (0, 0, 0, 0))
    ImageDraw.Draw(glow).rectangle((26 * S, 0, 134 * S, 132 * S), fill=(255, 236, 190, 70))   # daylight from the hatch above
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(14 * S)))
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).polygon([(42 * S, 6 * S), (128 * S, 6 * S), (136 * S, 156 * S), (36 * S, 156 * S)], fill=(0, 0, 0, 120))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(5 * S))); d = ImageDraw.Draw(img)
    x0, x1 = 40 * S, 120 * S
    n = 7
    for k in range(n):         # treads, the top ones nearest the eye and lit by the hatch
        t = k / (n - 1); y = (8 + k * 20.5) * S
        base = lerp((196, 146, 92), (128, 86, 48), t)
        plank(d, (x0 + 2 * S, y, x1 - 2 * S, y + 15 * S), rng, base, True, 2)
        d.rectangle((x0 + 2 * S, y + 15 * S, x1 - 2 * S, y + 19 * S), fill=(30, 20, 12, 200))   # the riser's shadow under the tread
    for xa in (x0 - 9 * S, x1 - 1 * S):   # stringers
        plank(d, (xa, 2 * S, xa + 10 * S, 156 * S), rng, (118, 78, 42), False, 3)
    for k in range(n):                     # treenails where the treads meet the stringers
        y = (15 + k * 20.5) * S
        for xa in (x0 - 4 * S, x1 + 4 * S):
            d.ellipse((xa - 2 * S, y - 2 * S, xa + 2 * S, y + 2 * S), fill=(60, 40, 22, 255))
    return img


def hatch(rng):
    """The hatch over the ladder, seen from the deck or floor above: a raised coaming round the opening, the ladder's treads going
    down into the dark, and the lid lying open beside it (TOP), with its iron straps and ring."""
    Z = SQ * S; img = Image.new("RGBA", (Z, Z), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    # the lid, laid open on the deck above the opening
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rectangle((26 * S, 8 * S, 140 * S, 40 * S), fill=(0, 0, 0, 120))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S))); d = ImageDraw.Draw(img)
    for k in range(4):
        plank(d, ((22 + k * 29) * S, 4 * S, (22 + (k + 1) * 29) * S, 34 * S), rng, lerp((150, 104, 60), (124, 84, 46), rng.random()), False, 2)
    for xx in (36 * S, 114 * S):
        d.rectangle((xx, 4 * S, xx + 9 * S, 34 * S), fill=(70, 70, 74, 255), outline=OUT, width=S)
    d.ellipse((74 * S, 13 * S, 86 * S, 25 * S), outline=(60, 60, 64, 255), width=3 * S)
    # the coaming, a raised frame of four timbers, its shadow on the deck
    cx0, cy0, cx1, cy1 = 20 * S, 42 * S, 140 * S, 156 * S
    sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rectangle((cx0 + 4 * S, cy0 + 5 * S, cx1 + 5 * S, cy1 + 3 * S), fill=(0, 0, 0, 130))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4 * S))); d = ImageDraw.Draw(img)
    ix0, iy0, ix1, iy1 = cx0 + 13 * S, cy0 + 13 * S, cx1 - 13 * S, cy1 - 13 * S
    d.rectangle((ix0, iy0, ix1, iy1), fill=(10, 8, 6, 255))
    # the treads going down, seen from straight above: the same width, each lower one further into the dark (top-down: no perspective)
    n = 6; tx0, tx1 = ix0 + 16 * S, ix1 - 16 * S
    for k in range(n):
        t = k / (n - 1); y = iy0 + (4 + k * 13.5) * S
        col = lerp((176, 128, 78), (30, 22, 14), t ** 0.8)
        d.rectangle((tx0, y, tx1, y + 9 * S), fill=col + (255,))
        d.line((tx0, y, tx1, y), fill=lerp(col, (255, 235, 200), 0.3) + (255,), width=S)
    for xa in (tx0 - 7 * S, tx1 + 1 * S):   # the stringers, straight and parallel, fading down
        for k in range(n):
            t = k / (n - 1); y0s = iy0 + k * 13.5 * S
            d.rectangle((xa, y0s, xa + 6 * S, y0s + 13.5 * S), fill=lerp((110, 74, 40), (24, 16, 10), t ** 0.8) + (255,))
    shade = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(shade).rectangle((ix0, iy0 + 40 * S, ix1, iy1), fill=(0, 0, 0, 170))
    m = Image.new("L", img.size, 0); ImageDraw.Draw(m).rectangle((ix0, iy0, ix1, iy1), fill=255)
    shade = shade.filter(ImageFilter.GaussianBlur(14 * S)); img.paste(Image.alpha_composite(img, shade), (0, 0), m)
    inner = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(inner).rectangle((ix0, iy0, ix1, iy1), outline=(0, 0, 0, 220), width=8 * S)
    img.alpha_composite(inner.filter(ImageFilter.GaussianBlur(3 * S)), (0, 0)); d = ImageDraw.Draw(img)
    for box, horiz in (((cx0, cy0, cx1, cy0 + 13 * S), True), ((cx0, cy1 - 13 * S, cx1, cy1), True), ((cx0, cy0 + 13 * S, cx0 + 13 * S, cy1 - 13 * S), False), ((cx1 - 13 * S, cy0 + 13 * S, cx1, cy1 - 13 * S), False)):
        plank(d, box, rng, (132, 90, 50), horiz, 2)
    for xx, yy in ((cx0, cy0), (cx1 - 13 * S, cy0), (cx0, cy1 - 13 * S), (cx1 - 13 * S, cy1 - 13 * S)):   # iron corner straps
        d.rectangle((xx + 2 * S, yy + 2 * S, xx + 11 * S, yy + 11 * S), fill=(74, 74, 78, 255), outline=OUT, width=S)
    return img


# ---- stairs that turn on a landing, drawn from the same frame and railings as scripts/stairs.js ----
def flight_box(img, rng, box, rise, n, t0, t1, colour_of):
    """n treads filling box (in squares), climbing in direction rise ('+u', '-u', '+v'); colour by height t0..t1."""
    d = ImageDraw.Draw(img)
    u0, v0, u1, v1 = [c * SQ * S for c in box]
    for i in range(n):
        t = t0 + (t1 - t0) * i / max(1, n - 1); c = colour_of(t)
        if rise in ("+u", "-u"):
            a = u0 + (u1 - u0) * (i if rise == "+u" else n - 1 - i) / n; b = u0 + (u1 - u0) * (i + 1 if rise == "+u" else n - i) / n
            r = (round(a), v0, round(b), v1); nose = (r[0], v0, r[0], v1) if rise == "+u" else (r[2], v0, r[2], v1)
        else:
            a = v0 + (v1 - v0) * i / n; b = v0 + (v1 - v0) * (i + 1) / n
            r = (u0, round(a), u1, round(b)); nose = (u0, r[1], u1, r[1])
        d.rectangle(r, fill=c + (255,))
        mottle(img, r, rng, 6, (255, 230, 190), (40, 20, 5)); d = ImageDraw.Draw(img)
        if i > 0:  # the shadow of this step's nosing on the step below, then the lit nosing itself
            sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).line(nose, fill=(10, 5, 0, 150), width=8 * S)
            img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(2 * S))); d = ImageDraw.Draw(img)
            d.line(nose, fill=lerp(c, (255, 240, 210), 0.5) + (255,), width=3 * S)
        d.line(nose, fill=OUT, width=S)


def landing_box(img, rng, box, c):
    d = ImageDraw.Draw(img); r = tuple(v * SQ * S for v in box)
    d.rectangle(r, fill=c + (255,)); mottle(img, r, rng, 8, (255, 230, 190), (40, 20, 5)); d = ImageDraw.Draw(img)
    for k in range(1, 4):  # floor boards
        y = r[1] + (r[3] - r[1]) * k / 4; d.line((r[0], y, r[2], y), fill=lerp(c, (30, 18, 8), 0.4) + (120,), width=S)
    d.rectangle(r, outline=OUT, width=S)


def rails(img, segs):
    d = ImageDraw.Draw(img); w = 7 * S
    for (a, b, c2, e) in segs:
        x0, y0, x1, y1 = [v * SQ * S for v in (a, b, c2, e)]
        # a railing on the picture's edge is drawn just inside it
        x0, x1 = [min(max(x, w), img.width - w) for x in (x0, x1)]; y0, y1 = [min(max(y, w), img.height - w) for y in (y0, y1)]
        box = (min(x0, x1) - w, min(y0, y1) - w, max(x0, x1) + w, max(y0, y1) + w)
        wood(d, box, (98, 62, 32), r=2)
        steps = max(1, round(math.hypot(x1 - x0, y1 - y0) / (SQ * S * 0.6)))
        for k in range(steps + 1):
            post(d, x0 + (x1 - x0) * k / steps, y0 + (y1 - y0) * k / steps, 11 if k in (0, steps) else 8, (86, 54, 28))


def turning(rng, kind, down):
    W, H = (3.5, 2) if kind == "u" else (3, 3)
    img = Image.new("RGBA", (int(W * SQ * S), int(H * SQ * S)), (0, 0, 0, 0))
    col = (lambda t: lerp((16, 11, 8), (190, 136, 80), t ** 1.6)) if down else (lambda t: lerp((92, 58, 30), (205, 150, 90), t))
    if kind == "u":
        parts = [("f", (0, 1, W - 1, 2), "+u", 0.0, 0.45), ("l", (W - 1, 0, W, 2), 0.5), ("f", (0, 0, W - 1, 1), "-u", 0.55, 1.0)]
        low = [(0, H, W, H), (W, H, W, 0), (0, 0, 0, H / 2), (0, H / 2, W - 1, H / 2)]
        high = [(0, H, W, H), (W, H, W, 0), (0, H / 2, 0, H)]
        shapes = [(0, 0, W, H)]
    else:
        parts = [("f", (0, 0, W - 1, 1), "+u", 0.0, 0.45), ("l", (W - 1, 0, W, 1), 0.5), ("f", (W - 1, 1, W, H), "+v", 0.55, 1.0)]
        low = [(W, H, W - 1, H), (W - 1, H, W - 1, 1), (W - 1, 1, 0, 1)]
        high = [(W - 1, H, W - 1, 1), (W - 1, 1, 0, 1), (0, 1, 0, 0)]
        shapes = [(0, 0, W, 1), (W - 1, 1, W, H)]
    if down:
        d = ImageDraw.Draw(img)
        for b in shapes: d.rectangle(tuple(v * SQ * S for v in b), fill=(14, 11, 9, 255))
    for p in parts:
        if p[0] == "f": flight_box(img, rng, p[1], p[2], 7, p[3], p[4], col)
        else: landing_box(img, rng, p[1], col(p[2]))
    if down:  # the floor edge throws shadow into the opening
        sh = Image.new("RGBA", img.size, (0, 0, 0, 0)); ds = ImageDraw.Draw(sh)
        for b in shapes: ds.rectangle(tuple(v * SQ * S for v in b), outline=(0, 0, 0, 170), width=14 * S)
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(6 * S)))
    rails(img, high if down else low)
    return img, (int(W * SQ), int(H * SQ))


def save(img, path, size):
    img.resize(size, Image.LANCZOS).save(path, optimize=True)


if __name__ == "__main__":
    save(stairs_up(random.Random(7)), "assets/props/stairs_up.png", (W, H))
    save(stairs_down(random.Random(8)), "assets/props/stairs_down.png", (W, H))
    # the grand stair: four squares long, a square and a half deep, stone with a carpet runner
    W, H = int(4 * SQ), int(1.6 * SQ); BOT = H - 30; N = 14; CARPET = (130, 28, 30)
    save(stairs_up(random.Random(9)), "assets/props/grand_stairs_up.png", (W, H))
    save(stairs_down(random.Random(10)), "assets/props/grand_stairs_down.png", (W, H))
    save(spiral(random.Random(11), False), "assets/props/spiral_stairs_up.png", (2 * SQ, 2 * SQ))
    save(spiral(random.Random(12), True), "assets/props/spiral_stairs_down.png", (2 * SQ, 2 * SQ))
    save(ladder(random.Random(13)), "assets/props/ladder_up.png", (SQ, SQ))
    save(hatch(random.Random(14)), "assets/props/hatch_down.png", (SQ, SQ))
    save(hatch(random.Random(15)), "assets/props/ladder_hatch.png", (SQ, SQ))   # (the basics pack's ship hatch: the same, so every hatch matches)
    SQ = 160
    for kind in ("l", "u"):
        for down in (False, True):
            im, size = turning(random.Random(20 + down + (2 if kind == "u" else 0)), kind, down)
            save(im, f"assets/props/{kind}shape_stairs_{'down' if down else 'up'}.png", size)
    print("wrote the stair art")
