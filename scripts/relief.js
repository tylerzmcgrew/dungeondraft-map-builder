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

/** A seeded random number generator (0..1). */
export function prng(seed) { let a = [...String(seed)].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/**
 * Where the land painted by hand (landPaint: one value a square) is value v, softened at its edges: a function (x, y) → 0..1, or null
 * if none is painted.
 */
export function softMask(landPaint, cols, rows, v, r = 3) {
  if (!landPaint?.some(q => q === v)) return null; let A = Float32Array.from(landPaint, q => (q === v ? 1 : 0));
  for (let pass = 0; pass < 2; pass++) { const B = new Float32Array(cols * rows); // (a box blur, across then down, twice)
    for (let y = 0; y < rows; y++) { let a = 0; for (let x = -r; x < cols + r; x++) { if (x + r < cols) a += A[y * cols + x + r]; if (x - r - 1 >= 0) a -= A[y * cols + x - r - 1]; if (x >= 0 && x < cols) B[y * cols + x] = a / (2 * r + 1); } }
    const C = new Float32Array(cols * rows); for (let x = 0; x < cols; x++) { let a = 0; for (let y = -r; y < rows + r; y++) { if (y + r < rows) a += B[(y + r) * cols + x]; if (y - r - 1 >= 0) a -= B[(y - r - 1) * cols + x]; if (y >= 0 && y < rows) C[y * cols + x] = a / (2 * r + 1); } }
    A = C; }
  return (x, y) => { const xi = Math.min(cols - 1.001, Math.max(0, x - 0.5)), yi = Math.min(rows - 1.001, Math.max(0, y - 0.5)), i = Math.floor(xi), j = Math.floor(yi), fx = xi - i, fy = yi - j;
    return (A[j * cols + i] * (1 - fx) + A[j * cols + i + 1] * fx) * (1 - fy) + (A[(j + 1) * cols + i] * (1 - fx) + A[(j + 1) * cols + i + 1] * fx) * fy; };
}

/** The water and marsh painted by hand (T.landPaint), on a context whose units are squares: pools with a muddy shore, reeds in the marsh. */
export function paintLand(g, T, R = { x: 0, y: 0, w: T.cols, h: T.rows }) {
  const L = T.landPaint; if (!L) return;
  const hs = [...String(T.seed)].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 11), cellHash = (x, y, k) => { let h = Math.imul(x * 73856093 ^ y * 19349663 ^ k * 83492791 ^ hs, 2654435761) >>> 0; h ^= h >>> 15; return (Math.imul(h, 2246822519) >>> 0) / 4294967296; };
  const { cols, rows } = T, snow = T.climate === "snow", x0 = Math.max(0, Math.floor(R.x) - 2), y0 = Math.max(0, Math.floor(R.y) - 2), x1 = Math.min(cols, Math.ceil(R.x + R.w) + 2), y1 = Math.min(rows, Math.ceil(R.y + R.h) + 2);
  const v = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows ? L[y * cols + x] : 0), blobs = (want, r, test = () => true) => { g.beginPath();
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (v(x, y) === want && test(x, y)) { g.moveTo(x + 0.5 + r, y + 0.5); g.arc(x + 0.5, y + 0.5, r, 0, 6.3); } };
  const inner = want => (x, y) => v(x - 1, y) === want && v(x + 1, y) === want && v(x, y - 1) === want && v(x, y + 1) === want;
  // the marsh: wet ground, small pools, reeds
  blobs(26, 1.1); g.fillStyle = "rgba(78,92,58,.55)"; g.fill();
  const RM = prng(`${T.seed}:marsh`); g.fillStyle = "#4d6a5e"; g.beginPath();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (v(x, y) === 26 && cellHash(x, y, 1) < 0.12) { const r = 0.5 + RM() * 0.7; g.moveTo(x + 0.5 + r, y + 0.5); g.ellipse(x + 0.5, y + 0.5, r * 1.3, r, 0, 0, 6.3); }
  g.fill(); g.strokeStyle = "rgba(120,130,70,.9)"; g.lineWidth = 0.07; g.beginPath();
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (v(x, y) === 26 && cellHash(x, y, 2) < 0.5) for (let k = 0; k < 3; k++) { const bx = x + RM(), by = y + RM(); g.moveTo(bx, by); g.lineTo(bx + (RM() - 0.5) * 0.5, by - 0.35 - RM() * 0.4); }
  g.stroke();
  // the water: a muddy shore, the water, darker where it is deep
  blobs(25, 1.15); g.fillStyle = snow ? "#c8d4d8" : "#7a6a48"; g.fill();
  blobs(25, 0.92); g.fillStyle = snow ? "#b5cdd9" : "#4f8396"; g.fill();
  blobs(25, 0.85, inner(25)); g.fillStyle = snow ? "#a6c2d0" : "#3d6478"; g.fill();
}

