/**
 * The lie of the land, for the town and city painters: smooth noise, ridges, and a shaded-relief image of a height field.
 */

/** Smooth value noise from a seed: { fbm(x, y), ridge(x, y) }, both about 0..1. */
export function noiseOf(seed) {
  const hs = [...String(seed)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
  const hash = (i, j) => { let h = (i * 374761393 + j * 668265263 + hs * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), fx = sm(x - i), fy = sm(y - j);
    const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
  const fbm = (x, y, n = 4) => { let v = 0, amp = 0.5, f = 1; for (let k = 0; k < n; k++) { v += amp * noise(x * f, y * f); amp *= 0.5; f *= 2.03; } return v; };
  const ridge = (x, y) => { let v = 0, amp = 0.55, f = 1; for (let k = 0; k < 4; k++) { v += amp * (1 - Math.abs(2 * noise(x * f + 17, y * f + 9) - 1)) ** 2; amp *= 0.5; f *= 2.1; } return v; };
  return { fbm, ridge };
}

/**
 * A shaded-relief image of the box (x0, y0, w, h), sampled every st units, lit from the top left.
 * H(x, y): the height. rock(x, y, h): null for ground (only light and shade are drawn, over what is beneath), or an [r, g, b]
 * to paint there solid (bare rock, snow), shaded. Draw it with drawImage over the box.
 */
export function reliefImage(H, x0, y0, w, h, st, rock = () => null, { strength = 4.5, maxA = 0.8 } = {}) {
  const nx = Math.ceil(w / st) + 1, ny = Math.ceil(h / st) + 1, cv = document.createElement("canvas"); cv.width = nx; cv.height = ny;
  const x2 = cv.getContext("2d"), id = x2.createImageData(nx, ny), d = id.data, L = [-0.55, -0.65, 0.52], ln = Math.hypot(...L);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * st, y = y0 + j * st, hh = H(x, y), hx = (H(x + st, y) - H(x - st, y)) / (2 * st), hy = (H(x, y + st) - H(x, y - st)) / (2 * st);
    const nl = Math.hypot(hx, hy, 1), sh = (-hx * L[0] - hy * L[1] + L[2]) / (nl * ln) - L[2] / ln, o = (j * nx + i) * 4; // (0 on the flat; lit slopes +)
    const base = rock(x, y, hh, Math.hypot(hx, hy));
    if (base) { const k = Math.max(0.55, Math.min(1.22, 1 + sh * 1.3)); d[o] = Math.min(255, base[0] * k); d[o + 1] = Math.min(255, base[1] * k); d[o + 2] = Math.min(255, base[2] * k); d[o + 3] = base[3] ?? 255; }
    else { const a = Math.min(maxA, Math.abs(sh) * strength); if (sh > 0) { d[o] = 255; d[o + 1] = 246; d[o + 2] = 215; d[o + 3] = Math.round(a * 120); } else { d[o] = 20; d[o + 1] = 26; d[o + 2] = 30; d[o + 3] = Math.round(a * 150); } }
  }
  x2.putImageData(id, 0, 0); return cv;
}
