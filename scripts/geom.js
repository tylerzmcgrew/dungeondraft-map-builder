/** Small geometry helpers for room outlines. Points are {x, y} in cell units. */
import { rng } from "./layout.js";

export const r2 = v => Math.round(v * 100) / 100;

export function pointInPoly(pts, x, y) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distToPoly(pts, x, y) {
  let d = Infinity;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; d = Math.min(d, segDist(x, y, a.x, a.y, b.x, b.y)); }
  return d;
}

/** Where the line through (ox,oy) in direction (dx,dy) meets the outline, nearest to the origin (either way). t > 0 is along (dx,dy). */
export function rayHit(pts, ox, oy, dx, dy, maxT = 3) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const ex = b.x - a.x, ey = b.y - a.y, den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - ox) * ey - (a.y - oy) * ex) / den, s = ((a.x - ox) * dy - (a.y - oy) * dx) / den;
    if (s < -1e-9 || s > 1 + 1e-9 || Math.abs(t) > maxT) continue;
    if (!best || Math.abs(t) < Math.abs(best.t) - 1e-9) best = { t, x: ox + t * dx, y: oy + t * dy, i };
  }
  return best;
}

/** Does any pair of edges that are not neighbours cross? */
export function selfIntersects(pts) {
  const n = pts.length;
  const ccw = (a, b, c) => (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = pts[i], b = pts[(i + 1) % n], c = pts[j], d = pts[(j + 1) % n];
    if (ccw(a, c, d) * ccw(b, c, d) < 0 && ccw(a, b, c) * ccw(a, b, d) < 0) return true;
  }
  return false;
}

export function centroid(pts) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length], f = p.x * q.y - q.x * p.y;
    a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
  }
  return Math.abs(a) < 1e-9 ? { x: pts[0].x, y: pts[0].y } : { x: cx / (3 * a), y: cy / (3 * a) };
}

/** Does the polygon cover any part of the cell? (sampled) */
export function cellTouched(pts, x, y) {
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (pointInPoly(pts, x + (i + 0.5) / 5, y + (j + 0.5) / 5)) return true;
  return false;
}

export function boundsOf(pts) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of pts) { x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y); x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y); }
  return { x1, y1, x2, y2 };
}

/** The outline of a room (absolute cell units). Rectangles give their four corners; custom rooms use their own points (stored relative to the room). */
export function shapePoly(r) {
  const { x, y, w, h } = r, shape = r.shape || "rect", v = r.sd | 0;
  const P = a => a.map(([px, py]) => ({ x: x + px, y: y + py }));
  if (shape === "custom" && r.pts?.length >= 3) return r.pts.map(p => ({ x: x + p.x, y: y + p.y }));
  if (shape === "round") {
    const n = Math.max(16, Math.min(56, Math.round(Math.max(w, h) * 3.5)));
    const rad = Math.min(w, h) / 2; // a true circle, centred in the room's box
    return Array.from({ length: n }, (_, k) => { const a = (k / n) * Math.PI * 2; return { x: x + w / 2 + Math.cos(a) * rad, y: y + h / 2 + Math.sin(a) * rad }; });
  }
  if (shape === "octagon") { const k = Math.max(1, Math.floor(Math.min(w, h) / 3)); return P([[k, 0], [w - k, 0], [w, k], [w, h - k], [w - k, h], [k, h], [0, h - k], [0, k]]); }
  if (shape === "cross") { const a = Math.floor(w / 3), b = w - a, c = Math.floor(h / 3), d = h - c; return P([[a, 0], [b, 0], [b, c], [w, c], [w, d], [b, d], [b, h], [a, h], [a, d], [0, d], [0, c], [a, c]]); }
  if (shape === "L") {
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), q = v % 4;
    return P([[0, 0], [hw, 0], [hw, hh], [w, hh], [w, h], [0, h]].map(([px, py]) => [q === 1 || q === 2 ? w - px : px, q === 2 || q === 3 ? h - py : py]));
  }
  if (shape === "cave") {
    const R = rng(`cave:${r.id}:${v}`), ph = [R() * 6.28, R() * 6.28, R() * 6.28], am = [0.16 + R() * 0.1, 0.1 + R() * 0.08, 0.06 + R() * 0.06];
    const n = 30;
    return Array.from({ length: n }, (_, k) => {
      const a = (k / n) * Math.PI * 2;
      const rad = Math.max(0.5, 1 - am[0] * (1 + Math.sin(2 * a + ph[0])) * 0.7 - am[1] * (1 + Math.sin(3 * a + ph[1])) * 0.5 - am[2] * (1 + Math.sin(5 * a + ph[2])) * 0.5);
      return { x: x + w / 2 + (Math.cos(a) * rad * w) / 2, y: y + h / 2 + (Math.sin(a) * rad * h) / 2 };
    });
  }
  return P([[0, 0], [w, 0], [w, h], [0, h]]);
}

/** The point of the outline closest to (x, y). */
export function nearestOnPoly(pts, x, y) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)) : 0, px = a.x + t * dx, py = a.y + t * dy, d = Math.hypot(x - px, y - py);
    if (!best || d < best.d) best = { x: px, y: py, d, i };
  }
  return best;
}
