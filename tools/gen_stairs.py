"""Draw the module's own stair art (assets/props/stairs_up.png and stairs_down.png).

Both pictures cover the same footprint: a straight flight 3 squares long and 1.1 deep at 160 px a square,
drawn with the wall along the TOP edge, the open side along the BOTTOM, the bottom step on the LEFT and the top step on the RIGHT.

- stairs_up: the flight as seen on the lower floor. Steps get lighter toward the top, a handrail runs along the open side.
- stairs_down: the opening in the upper floor over the same flight. The steps fade into the dark toward the bottom step,
  and a railing runs along the open side and across the bottom end, leaving the last square at the top step open as the way in.

Run from the module folder:  python3 tools/gen_stairs.py
"""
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


def save(img, path):
    img.resize((W, H), Image.LANCZOS).save(path, optimize=True)


if __name__ == "__main__":
    save(stairs_up(random.Random(7)), "assets/props/stairs_up.png")
    save(stairs_down(random.Random(8)), "assets/props/stairs_down.png")
    print("wrote assets/props/stairs_up.png and stairs_down.png", W, "x", H)
