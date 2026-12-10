/**
 * Grand cities: a city of many wards, seen from above, for a city that should feel huge (a capital, a great port).
 *
 * Not laid out square by square like a town (town.js), but as shapes, the way big old cities grew: the land inside the wall is cut
 * into wards (cells round scattered points, as districts grew round a church, a market, a gate or a castle), each ward into blocks by
 * its streets and alleys. The streets are simply the ground between the blocks: wide avenues run from each gate to the market,
 * ordinary streets along the edges of the wards, lanes and alleys between the blocks inside them. Each ward has its own kind (the
 * market, the docks, the trades, the castle, the rich, the poor, the temples, the dead, the fields inside the wall) and its own name.
 *
 * Units are squares of 5 feet, as in town.js. makeCity() only plans (no canvas: it runs in tests); paintCity() draws.
 */
import { hash01, shuffled } from "./layout.js";
import { noiseOf, reliefImage, softMask, paintLand } from "./relief.js";
import { tl } from "./text.js";
import { SHIP_KINDS } from "./ship.js";

export const GRAND = { cols: 560, rows: 420 };

/** The kinds of ward, what each is called, and how its blocks are cut: amax (squares) is the biggest a block may be, grid: ruled. */
/** The brushes for painting wards by hand (the value painted in each square of o.paint, and the kind of ward it makes). */
export const WARD_BRUSHES = [[11, "market", "#c9c3b4"], [12, "castle", "#8a8fa0"], [13, "temple", "#d8d0f0"], [14, "noble", "#e8c35a"], [15, "trades", "#c07a40"], [16, "docks", "#5a8aa8"], [17, "poor", "#8a5a3c"], [18, "homes", "#d08a6a"], [19, "dead", "#6a8a5a"], [20, "fields", "#a8c860"]];
/** How crowded a grand city is: its blocks' size, the gaps between houses, how many rows deep the houses go. */
const CROWD = { roomy: { amax: 0.8, gap: 0.18, rings: -1 }, usual: { amax: 1, gap: 0, rings: 0 }, packed: { amax: 1.3, gap: -1, rings: 2 } };
const D = d => tl(`Map.Dir.${d}`, d); // North, Upper, First...
const ROAD_NAMES = { Coast: "Coast Road", Salt: "Salt Road", Quarry: "Quarry Road", Hill: "Hill Road", River: "River Road", Mill: "Mill Road", Drovers: "Drovers' Road", Market: "Market Road", Pilgrims: "Pilgrims' Way", Old: "Old Road", Wool: "Wool Road", Forest: "Forest Road" };
export const WARD_KINDS = {
  market: { name: "Market Ward", brush: "Market", amax: 950 },
  castle: { name: "Castle Ward", brush: "Castle", amax: 1000 },
  temple: { name: "Temple Ward", brush: "Temple", amax: 1000 },
  noble: { name: "Noble Ward", brush: "Noble", amax: 1300 },
  trades: { name: "Trades Ward", brush: "Trades", amax: 1200, grid: true },
  docks: { name: "Dock Ward", brush: "Dock", amax: 1100 },
  poor: { name: "Poor Ward", brush: "Poor", amax: 650 },
  homes: { name: "Ward", brush: "Houses", amax: 1100 },
  dead: { name: "Cemetery Ward", brush: "Cemetery" },
  fields: { name: "Field Ward", brush: "Field", amax: 2600 }
};

function rng(seed) {
  let st = Math.floor(hash01(String(seed)) * 4294967296) >>> 0;
  const R = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  R.int = (a, b) => a + Math.floor(R() * (b - a + 1));
  R.pick = a => a[Math.floor(R() * a.length)];
  return R;
}

// ---------- shapes: a polygon is [{ x, y, t }], t the tag of the side from this corner to the next (what lies along it) ----------
const area = P => { let s = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) s += (P[j].x * P[i].y - P[i].x * P[j].y); return s / 2; };
const centroid = P => { let a = 0, x = 0, y = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const f = P[j].x * P[i].y - P[i].x * P[j].y; a += f; x += (P[j].x + P[i].x) * f; y += (P[j].y + P[i].y) * f; }
  return Math.abs(a) < 1e-9 ? { x: P[0].x, y: P[0].y } : { x: x / (3 * a), y: y / (3 * a) }; };
export const pipXY = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[j], b = P[i]; if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
/** Keep the part of a polygon where nx*x + ny*y <= c; the new side along the cut gets `tag`. */
function clip(P, nx, ny, c, tag) {
  const out = [], n = P.length; if (!n) return out;
  for (let i = 0; i < n; i++) {
    const p = P[i], q = P[(i + 1) % n], dp = nx * p.x + ny * p.y - c, dq = nx * q.x + ny * q.y - c;
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) { const s = dp / (dp - dq), I = { x: p.x + (q.x - p.x) * s, y: p.y + (q.y - p.y) * s };
      if (dp <= 0) { out[out.length - 1] = { ...p }; out.push({ ...I, t: tag }); } else out.push({ ...I, t: p.t }); }
  }
  // (a corner left on the cut line by the inside-to-outside step keeps its own side's tag; the cut runs from the exit point)
  return out.length >= 3 ? out : [];
}
/**
 * The polygon moved in from each side by w(tag of that side) (convex: the cells and blocks here all are). null if it vanishes.
 * Each corner moves to where its two moved sides meet.
 */
function inset(P, w) {
  const n = P.length, s = Math.sign(area(P)) || 1, L = [];
  for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    const nx = (s * dy) / l, ny = (-s * dx) / l, d = w(a.t); L.push({ px: a.x - nx * d, py: a.y - ny * d, dx: dx / l, dy: dy / l, t: a.t }); }
  // (nx, ny points out of the polygon; moving against it moves in.) A short side squeezed out between its neighbours (it would
  // turn round) is left out, its neighbours meeting instead, and the rest tried again: a ward with a tiny side is not lost.
  let act = L.map((_, i) => i);
  while (act.length >= 3) {
    const m = act.length, out = [];
    for (let k = 0; k < m; k++) { const A = L[act[(k + m - 1) % m]], B = L[act[k]], den = A.dx * B.dy - A.dy * B.dx;
      if (Math.abs(den) < 1e-6) { out.push({ x: B.px, y: B.py, t: B.t }); continue; }
      const u = ((B.px - A.px) * B.dy - (B.py - A.py) * B.dx) / den; out.push({ x: A.px + A.dx * u, y: A.py + A.dy * u, t: B.t }); }
    let bad = -1;
    for (let k = 0; k < m && bad < 0; k++) { const a = out[k], b = out[(k + 1) % m], Ln = L[act[k]]; if ((b.x - a.x) * Ln.dx + (b.y - a.y) * Ln.dy < -1e-6) bad = k; }
    if (bad < 0) { const o = out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(q.x - p.x, q.y - p.y) > 0.05; });
      return o.length >= 3 && Math.sign(area(o)) === s ? o : null; }
    act.splice(bad, 1);
  }
  return null;
}
/** Cut a polygon in two by the line through (px, py) along (dx, dy); both new sides get `tag`. */
function cut(P, px, py, dx, dy, tag) { const nx = -dy, ny = dx, c = nx * px + ny * py; return [clip(P, nx, ny, c, tag), clip(P, -nx, -ny, -c, tag)].filter(q => q.length >= 3); }
/** Its long way: the direction of its longest side (blocks are cut across it, so they come out roughly square). */
function longWay(P) { let best = 0, d = { x: 1, y: 0 }; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l > best) { best = l; d = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }; } } return d; }
/** How long the polygon is along (dx, dy). */
function spanAlong(P, dx, dy) { let lo = 1e9, hi = -1e9; for (const p of P) { const v = p.x * dx + p.y * dy; lo = Math.min(lo, v); hi = Math.max(hi, v); } return hi - lo; }

/** How wide what lies along a side is, in squares; half of it is taken from the block on each side. */
const ROAD_W = { avenue: 9, street: 4.2, lane: 2.2, alley: 1.3, wall: 3, ring: 3.4, quay: 5, river: 18, edge: 0, plaza: 2.2, cliff: 8 }; // (a river: 10 squares of water and a street along each bank)
const half = t => (t == null ? 0 : typeof t === "number" ? ROAD_W.street / 2 : (ROAD_W[t] ?? 0) / 2);

/**
 * Plan a grand city. o: { water: none|river|coast|bay, climate, walls, seed } (the town builder's options; those it has no use for
 * are left alone). Returns a plan the town builder shows and builds like a town's (grand: true).
 */
export function makeCity(seed, o = {}, TB = null) {
  const R = rng(`${seed}:grand`), { cols, rows } = GRAND, W = cols, H = rows;
  const water = ["river", "coast", "bay"].includes(o.water) ? o.water : "none", walled = o.walls !== false;
  // ---- the sea: along one side (the south or north), its shore a gentle wave; a bay bites deeper into the land ----
  let sea = null;
  if (water === "coast" || water === "bay") {
    const sd = R() < 0.5 ? 1 : -1, base = water === "bay" ? (sd > 0 ? H * 0.8 : H * 0.2) : sd > 0 ? H * 0.74 : H * 0.26, P = R.int(160, 260), ph = R() * 6.28, A = R.int(8, 18);
    const bx = W * (0.35 + R() * 0.3), bw = W * 0.2, bd = water === "bay" ? H * 0.13 : 0;
    const line = x => base + sd * A * Math.sin((x * 6.283) / P + ph) - sd * bd * Math.exp(-(((x - bx) / bw) ** 2));
    sea = { side: sd, line, pts: Array.from({ length: Math.ceil(W / 4) + 1 }, (_, i) => ({ x: i * 4, y: line(i * 4) })) };
  }
  const wet = (x, y) => !!sea && (sea.poly ? pipXY(sea.poly, x, y) : sea.side > 0 ? y > sea.line(x) : y < sea.line(x));
  // ---- the land: a cliff along one side (the side away from the sea), with high ground above it; the city stops at its foot ----
  const land = new Set(o.land ?? []), climate = o.climate ?? "temperate";
  if (climate === "mountain") land.add("cliffs");
  let cliff = null;
  if (land.has("cliffs")) { const th = sea ? (sea.side > 0 ? Math.PI / 2 : -Math.PI / 2) + (R() - 0.5) * 0.2 : R.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]) + (R() - 0.5) * 0.2;
    const ux = Math.cos(th), uy = Math.sin(th), dist = Math.abs(ux) > 0.7 ? W * 0.3 : H * 0.28, px0 = W / 2 - ux * dist, py0 = H / 2 - uy * dist;
    cliff = { ux, uy, c: ux * px0 + uy * py0, x0: px0, y0: py0 }; } // (u: from the cliff toward the city; above it: u·p < c)
  const high = (x, y) => !!cliff && cliff.ux * x + cliff.uy * y < cliff.c;
  // ---- the outline the city grew to: an oval that bulges and dips, pushed down to the shore if there is one ----
  const cx = W / 2 + (R() - 0.5) * W * 0.06 + (cliff && !sea ? cliff.ux * W * 0.05 : 0), cy0 = H / 2 + (R() - 0.5) * H * 0.06, cy = sea ? cy0 + sea.side * H * 0.06 : cy0 + (cliff ? cliff.uy * H * 0.05 : 0);
  const rx = W * 0.4, ry = H * (sea ? 0.36 : 0.38), harm = [2, 3, 4, 5].map(k => ({ k, a: (R() * 0.16) / (0.6 + k * 0.4), ph: R() * 6.283 }));
  const inBlob = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, t = Math.atan2(dy, dx), f = 1 + harm.reduce((a, h) => a + h.a * Math.cos(h.k * t + h.ph), 0); return Math.hypot(dx, dy) < f; };
  // ---- points the wards grow round: closer together inside the city, scattered outside (they only bound it) ----
  const pts = [], minIn = 54, minOut = 96;
  for (let k = 0; k < 6000 && pts.length < 400; k++) {
    const x = 4 + R() * (W - 8), y = 4 + R() * (H - 8), inside = inBlob(x, y) && !wet(x, y) && !high(x, y), m = inside ? minIn : minOut;
    if (pts.some(p => Math.hypot(p.x - x, p.y - y) < (p.in && inside ? minIn : Math.max(m, p.in ? minIn : minOut) * 0.8))) continue;
    pts.push({ x, y, in: inside, sea: wet(x, y) });
  }
  // and far round the edge of the map, so no cell runs off to infinity
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; pts.push({ x: W / 2 + Math.cos(a) * W * 1.2, y: H / 2 + Math.sin(a) * H * 1.2, in: false, sea: wet(W / 2 + Math.cos(a) * W * 0.49, H / 2 + Math.sin(a) * H * 0.49), far: true }); }
  /** The cell of each point: the box of the map, cut by the line halfway to every other point. Each side is tagged with the other point. */
  const box = [{ x: -W, y: -H, t: -1 }, { x: 2 * W, y: -H, t: -1 }, { x: 2 * W, y: 2 * H, t: -1 }, { x: -W, y: 2 * H, t: -1 }];
  const cellsOf = () => pts.map((p, i) => { let C = box; for (let j = 0; j < pts.length && C.length; j++) { if (j === i) continue; const q = pts[j], nx = q.x - p.x, ny = q.y - p.y; C = clip(C, nx, ny, (nx * (p.x + q.x) + ny * (p.y + q.y)) / 2, j); } return C; });
  let cells = cellsOf();
  // the city's points moved twice to the middle of their cells, so the wards come out evenly sized
  for (let it = 0; it < 2; it++) { pts.forEach((p, i) => { if (p.in && cells[i].length) { const c = centroid(cells[i]); if (inBlob(c.x, c.y) && !wet(c.x, c.y) && !high(c.x, c.y)) { p.x = c.x; p.y = c.y; } } }); cells = cellsOf(); }
  // the wards at the cliff end at its foot (that side is tagged -2: the cliff)
  if (cliff) cells = cells.map((C, i) => (pts[i].in && C.length ? clip(C, -cliff.ux, -cliff.uy, -cliff.c, -2) : C));
  pts.forEach((p, i) => { if (p.in && Math.abs(area(cells[i])) < 400) p.in = false; });
  // a ward must lie on the map, away from its edge (only its water side may run off it)
  pts.forEach((p, i) => { if (p.in && cells[i].some(q => !wet(q.x, q.y) && (q.x < 14 || q.y < 14 || q.x > W - 14 || q.y > H - 14))) p.in = false; });
  const isIn = i => i >= 0 && pts[i].in, isSea = i => i >= 0 && pts[i].sea;
  // ---- the network of ward edges: corners shared by cells (keyed by position), the sides between them ----
  const key = p => `${Math.round(p.x * 8)},${Math.round(p.y * 8)}`, V = new Map(), E = new Map();
  const vtx = p => { const k = key(p); if (!V.has(k)) V.set(k, { k, x: p.x, y: p.y, nb: new Set() }); return V.get(k); };
  const city = [];
  cells.forEach((C, i) => { if (!isIn(i) || !C.length) return; city.push(i);
    for (let a = 0; a < C.length; a++) { const p = vtx(C[a]), q = vtx(C[(a + 1) % C.length]); if (p === q) continue; p.nb.add(q.k); q.nb.add(p.k);
      const ek = p.k < q.k ? `${p.k}|${q.k}` : `${q.k}|${p.k}`; if (!E.has(ek)) E.set(ek, { a: p, b: q, cells: [] }); E.get(ek).cells.push({ i, j: C[a].t }); } });
  for (const e of E.values()) { const j = e.cells[0].j; e.kind = e.cells.length > 1 ? "street" : j === -2 ? "cliff" : isSea(j) ? "quay" : "wall"; e.len = Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y); }
  // the shore follows the quays where the city meets the sea: no strip of land before them, no houses out over the water
  if (sea) { const qs = [...E.values()].filter(e => e.kind === "quay"), adj = new Map();
    for (const e of qs) for (const v of [e.a, e.b]) { if (!adj.has(v.k)) adj.set(v.k, []); adj.get(v.k).push(e); }
    const used = new Set(), chains = [];
    for (const [k, l] of adj) { if (l.length !== 1 || used.has(l[0])) continue; const ch = [V.get(k)]; let v = V.get(k), e = l[0];
      while (e && !used.has(e)) { used.add(e); v = e.a === v ? e.b : e.a; ch.push(v); e = (adj.get(v.k) ?? []).find(f => !used.has(f)); }
      chains.push(ch[0].x <= ch[ch.length - 1].x ? ch : ch.reverse()); }
    chains.sort((a, b) => a[0].x - b[0].x);
    let shore = [{ x: -300, y: sea.line(-300) }, ...sea.pts, { x: W + 300, y: sea.line(W + 300) }];
    for (const ch of chains) { const xa = ch[0].x, xb = ch[ch.length - 1].x; if (xb - xa < 4) continue;
      shore = [...shore.filter(p => p.x < xa), ...ch.map(v => ({ x: v.x, y: v.y })), ...shore.filter(p => p.x > xb)]; }
    const far = sea.side > 0 ? H + 400 : -400;
    sea.pts = shore; sea.poly = [...shore, { x: W + 300, y: far }, { x: -300, y: far }]; }
  const eOf = (p, q) => E.get(p.k < q.k ? `${p.k}|${q.k}` : `${q.k}|${p.k}`);
  const path = (from, goal, cost) => { // the cheapest way along the ward edges from a corner to any corner in goal (a Set of keys)
    const dist = new Map([[from.k, 0]]), prev = new Map(), open = [from.k], done = new Set();
    while (open.length) { open.sort((a, b) => dist.get(a) - dist.get(b)); const k = open.shift(); if (done.has(k)) continue; done.add(k); if (goal.has(k)) { const out = [k]; let c = k; while (prev.has(c)) { c = prev.get(c); out.unshift(c); } return out.map(x => V.get(x)); }
      const v = V.get(k); for (const nk of v.nb) { const e = eOf(v, V.get(nk)), w = cost(e); if (!isFinite(w)) continue; const d = dist.get(k) + w; if (d < (dist.get(nk) ?? 1e18)) { dist.set(nk, d); prev.set(nk, k); open.push(nk); } } }
    return null; };
  // corners on the wall with a street leading in from them (a gate, or where a river comes in, must have one)
  const wallV = [...V.values()].filter(v => [...v.nb].some(nk => eOf(v, V.get(nk)).kind === "wall") && [...v.nb].some(nk => eOf(v, V.get(nk)).kind === "street"));
  const ang = v => Math.atan2((v.y - cy) / ry, (v.x - cx) / rx);
  // ---- the kinds of ward ----
  const kind = new Map(), cen = i => centroid(cells[i]), dC = i => { const c = cen(i); return Math.hypot((c.x - cx) / rx, (c.y - cy) / ry); };
  const nbs = i => [...new Set(cells[i].map(p => p.t).filter(j => j >= 0))];
  const onEdge = i => cells[i].some(p => !isIn(p.t)), onSea = i => cells[i].some(p => isSea(p.t));
  const byC = [...city].sort((a, b) => dC(a) - dC(b));
  // the wards painted by hand first: a cell takes the kind painted over a quarter of it or more
  const painted = new Map(), PAINT = o.paint && o.paint.length === cols * rows ? o.paint : null;
  if (PAINT) for (const i of city) { const b = bbox(cells[i]), n = {}; let all = 0;
    for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(rows, b.y1); y += 2) for (let x = Math.max(0, Math.floor(b.x0)); x < Math.min(cols, b.x1); x += 2) if (pipXY(cells[i], x + 0.5, y + 0.5)) { all++; const v = PAINT[y * cols + x]; if (v && v < 21) n[v] = (n[v] ?? 0) + 1; } // (21 and up: the land, not wards)
    const best = Object.entries(n).sort((a, b) => b[1] - a[1])[0], k = best && WARD_BRUSHES.find(w => w[0] === Number(best[0]));
    if (k && best[1] >= all * 0.25) { painted.set(i, k[1]); kind.set(i, k[1]); } }
  const has = k => [...painted.values()].includes(k);
  const market = has("market") ? [...painted].filter(([, k]) => k === "market").map(([i]) => i).sort((a, b) => dC(a) - dC(b))[0] : byC.find(i => !kind.has(i)) ?? byC[0];
  kind.set(market, "market");
  // the docks: every ward on the water; the castle: on the edge, away from the docks (on the highest ground, where there is a hill)
  if (sea) for (const i of city) if (onSea(i) && !painted.has(i) && i !== market) kind.set(i, "docks");
  const free = () => city.filter(i => !kind.has(i));
  const far = (i, from) => Math.hypot(cen(i).x - from.x, cen(i).y - from.y);
  const onCliff = i => cells[i].some(p => p.t === -2);
  // up on the high ground above the cliff, over the middle of the city, with a road climbing to it (in the mountains always, else most times)
  let hiCastle = null;
  if (cliff && !has("castle") && (climate === "mountain" || R() < 0.7)) { const foot = city.filter(onCliff).sort((a, b) => Math.hypot(cen(a).x - cx, cen(a).y - cy) - Math.hypot(cen(b).x - cx, cen(b).y - cy))[0];
    if (foot != null) { const C0 = cells[foot], ci = C0.findIndex(p => p.t === -2), A = C0[(ci + C0.length - 1) % C0.length], B = C0[ci]; // (the cliff side runs from A to B)
      const fx = (A.x + B.x) / 2, fy = (A.y + B.y) / 2, kx = fx - cliff.ux * 46, ky = fy - cliff.uy * 46, r = 24;
      if (kx > r + 8 && ky > r + 8 && kx < W - r - 8 && ky < H - r - 8 && !wet(kx, ky)) {
        const poly = Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * 6.283 + 0.39, rr = r * (0.85 + R() * 0.25); return { x: kx + Math.cos(a) * rr * 1.25, y: ky + Math.sin(a) * rr, t: "street" }; });
        hiCastle = { poly, foot, fx, fy, kx, ky }; } } }
  const castle = has("castle") ? [...painted].find(([, k]) => k === "castle")[0] : hiCastle ? null : free().filter(onEdge).map(i => ({ i, k: sea ? 0 : R() })).sort((p, q) => { const a = p.i, b = q.i; return (cliff ? onCliff(b) - onCliff(a) : 0) || (sea ? -Math.abs(cen(a).y - sea.line(cen(a).x)) + Math.abs(cen(b).y - sea.line(cen(b).x)) : p.k - q.k); })[0]?.i;
  if (castle != null) kind.set(castle, "castle");
  if (hiCastle && !kind.has(hiCastle.foot)) kind.set(hiCastle.foot, "noble");
  const castleC = castle != null ? cen(castle) : hiCastle ? { x: hiCastle.fx, y: hiCastle.fy } : { x: cx, y: cy };
  // the rich round the castle; the temples by the market; the trades between the market and the docks or gates; the poor at the
  // edge by the docks; the dead and the fields at the edge, away from the market
  for (const j of castle != null ? nbs(castle) : hiCastle ? nbs(hiCastle.foot) : []) if (isIn(j) && !kind.has(j) && R() < 0.8) kind.set(j, "noble");
  const tc = has("temple") ? null : shuffled(free().filter(i => nbs(market).includes(i)), R)[0]; if (tc != null) kind.set(tc, "temple");
  const edgeFree = () => free().filter(onEdge).sort((a, b) => far(b, castleC) - far(a, castleC));
  const dead = has("dead") ? null : edgeFree().filter(i => !onSea(i))[0]; if (dead != null) kind.set(dead, "dead");
  const nf = has("fields") ? 0 : city.length > 26 ? 2 : 1; for (const i of edgeFree().filter(i => far(i, cen(market)) > rx * 0.55).slice(0, nf)) kind.set(i, "fields");
  for (const i of free()) { const d = dC(i), dk = sea ? Math.min(...city.filter(j => kind.get(j) === "docks").map(j => Math.hypot(cen(j).x - cen(i).x, cen(j).y - cen(i).y)), 1e9) : 1e9;
    kind.set(i, dk < 70 ? (R() < 0.6 ? "poor" : "trades") : d < 0.45 ? (R() < 0.5 ? "trades" : "homes") : onEdge(i) ? (R() < 0.55 ? "poor" : "homes") : R() < 0.4 ? "trades" : "homes"); }
  // ---- a river: along the ward edges from the wall on one side to the wall (or the sea) on the other ----
  let river = null;
  if (water === "river" || (water !== "none" && R() < 0.5)) {
    const a0 = R() * Math.PI, ends = [a0, a0 + Math.PI].map(a => wallV.sort((p, q) => Math.abs(angDiff(ang(p), a)) - Math.abs(angDiff(ang(q), a)))[0]);
    let to = ends[1]; if (sea) to = [...V.values()].filter(isSeaCorner).sort((p, q) => Math.hypot(p.x - ends[0].x, p.y - ends[0].y) - Math.hypot(q.x - ends[0].x, q.y - ends[0].y)).pop();
    const RR = rng(`${seed}:river`), wig = new Map();
    const P = ends[0] && to ? path(ends[0], new Set([to.k]), e => (e.kind === "street" ? e.len * (0.6 + (wig.get(e) ?? (wig.set(e, RR()), wig.get(e)))) : Infinity)) : null;
    if (P && P.length > 2) { for (let k = 0; k + 1 < P.length; k++) eOf(P[k], P[k + 1]).kind = "river";
      // out past the wall to the edge of the map, gently bending
      const out = (v, w) => { const dx = v.x - w.x, dy = v.y - w.y, l = Math.hypot(dx, dy) || 1, o = []; let x = v.x, y = v.y, ux = dx / l, uy = dy / l;
        for (let k = 0; k < 60 && x > -20 && y > -20 && x < W + 20 && y < H + 20; k++) { const a = Math.atan2(uy, ux) + (RR() - 0.5) * 0.25; ux = Math.cos(a); uy = Math.sin(a); x += ux * 14; y += uy * 14; if (wet(x, y)) break; o.push({ x, y }); } return o; };
      river = { pts: [...out(P[0], P[1]).reverse(), ...P.map(v => ({ x: v.x, y: v.y })), ...(sea ? [] : out(P[P.length - 1], P[P.length - 2]))], w: 10, inner: P.map(v => ({ x: v.x, y: v.y })) };
    }
  }
  // ---- the gates: where the main roads come in, one toward each side of the land (not the sea) ----
  const gates = [], onRiver = v => [...v.nb].some(nk => eOf(v, V.get(nk)).kind === "river");
  // (the four main ways first, then the ways between them where the wall is long enough to want another gate)
  const DIRS = [[0, "East"], [Math.PI / 2, "South"], [Math.PI, "West"], [-Math.PI / 2, "North"], [Math.PI / 4, "Southeast"], [3 * Math.PI / 4, "Southwest"], [-3 * Math.PI / 4, "Northwest"], [-Math.PI / 4, "Northeast"]];
  if (walled) for (const [a, dir] of DIRS) {
    if (gates.length >= (city.length > 30 ? 6 : 5)) break;
    const v = wallV.filter(v => !isSeaCorner(v) && !onRiver(v) && !high(v.x - (cliff?.ux ?? 0) * 30, v.y - (cliff?.uy ?? 0) * 30)).sort((p, q) => Math.abs(angDiff(ang(p), a)) - Math.abs(angDiff(ang(q), a)))[0];
    if (v && Math.abs(angDiff(ang(v), a)) < (dir.length > 5 ? 0.35 : 0.6) && !gates.some(g => g.v === v || Math.hypot(g.v.x - v.x, g.v.y - v.y) < 110)) gates.push({ v, a, dir });
  }
  function isSeaCorner(v) { return [...v.nb].some(nk => eOf(v, V.get(nk)).kind === "quay") || wet(v.x, v.y); }
  function angDiff(p, q) { let d = p - q; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  // ---- the avenues: from each gate to the market, the cheapest way along the ward edges (not along the wall or the river) ----
  // (an avenue crosses the river by a bridge, over the middle of one stretch of it; it may not run along the river or the wall)
  const mk = new Set(cells[market].map(p => vtx(p).k)), avenues = [], bridges = [];
  const avCost = e => (e.kind === "wall" || e.kind === "quay" || e.kind === "cliff" ? Infinity : e.kind === "river" ? e.len * 2 + 60 : e.len * (e.kind === "avenue" ? 0.6 : 1));
  const lay = P => { for (let k = 0; k + 1 < P.length; k++) { const e = eOf(P[k], P[k + 1]);
    if (e.kind === "river") { if (!bridges.some(b => b.e === e)) bridges.push({ e, x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2, a: Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) + Math.PI / 2 }); }
    else e.kind = "avenue"; } avenues.push(P); };
  for (const g of gates) { const P = path(g.v, mk, avCost); if (P) lay(P); }
  // more bridges: a city on a river has several, a long way apart (each from the street along one bank to the other's)
  if (river) { const rv = river.inner; for (let k = 1; k + 1 < rv.length && bridges.length < 4; k += 2) { const e = eOf(vtx(rv[k]), vtx(rv[k + 1])), x = (e.a.x + e.b.x) / 2, y = (e.a.y + e.b.y) / 2;
    if (e.len < 18 || bridges.some(b => Math.hypot(b.x - x, b.y - y) < 70)) continue; bridges.push({ e, x, y, a: Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x) + Math.PI / 2 }); } }
  // from the market down to the docks too
  if (sea) { const dk = new Set(); for (const i of city) if (kind.get(i) === "docks") for (const p of cells[i]) if (isSea(p.t)) dk.add(vtx(p).k);
    const P = path(vtx(cells[market][0]), dk, avCost); if (P) lay(P); }
  // ---- each ward cut into blocks ----
  const sideKind = (i, p, q) => eOf(vtx(p), vtx(q))?.kind ?? "wall";
  const blocks = [], plazas = [], greens = [], closes = [];
  const streets = ["organic", "mixed", "grid"].includes(o.streets) ? o.streets : "mixed", crowd = CROWD[o.crowd] ?? CROWD.usual;
  const gridDir = (() => { const a = (R() - 0.5) * 0.5; return { x: Math.cos(a), y: Math.sin(a) }; })();
  const tagOf = (i, C, a) => sideKind(i, C[a], C[(a + 1) % C.length]);
  const wardPoly = i => cells[i].map((p, a) => ({ x: p.x, y: p.y, t: tagOf(i, cells[i], a) }));
  // (a side on the wall: the wall's own width and the street inside it)
  const w0 = t => (t === "wall" ? half("wall") + ROAD_W.ring : half(t));
  const split = (P, amax, grid, dir, depth, out, BR) => {
    const A = Math.abs(area(P));
    if (A <= amax || depth > 12) { out.push(P); return; }
    let d = grid ? dir : longWay(P); if (!grid) { const a = Math.atan2(d.y, d.x) + (BR() - 0.5) * (streets === "organic" ? 0.9 : 0.5); d = { x: Math.cos(a), y: Math.sin(a) }; }
    const along = spanAlong(P, d.x, d.y), across = spanAlong(P, -d.y, d.x);
    if (grid && across > along * 1.6) d = { x: -d.y, y: d.x }; // (a ruled ward is cut both ways)
    const c = centroid(P), f = (BR() - 0.5) * 0.3 * spanAlong(P, d.x, d.y);
    const tag = depth < 2 && A > amax * 6 ? "street" : depth < 4 ? "lane" : "alley";
    // the cut runs across the long way: its line is along the perpendicular
    const parts = cut(P, c.x + d.x * f, c.y + d.y * f, -d.y, d.x, tag);
    if (parts.length < 2) { out.push(P); return; }
    for (const q of parts) split(q, amax, grid, dir, depth + 1, out, BR);
  };
  for (const i of city) {
    const K = kind.get(i), spec = WARD_KINDS[K], BR = rng(`${seed}:ward:${i}`), P = wardPoly(i);
    const inner = inset(P, w0); if (!inner) continue;
    if (K === "dead") { closes.push({ kind: "dead", ward: i, poly: inner }); continue; }
    if (K === "castle") { // the castle in the part of the ward nearest the wall: a walled bailey; the rest of the ward round it
      const c = centroid(inner), wv = cells[i].filter((p, a) => tagOf(i, cells[i], a) === "wall")[0] ?? c, s = 0.55;
      const bx = c.x + (wv.x - c.x) * 0.25, by = c.y + (wv.y - c.y) * 0.25, bail = inner.map(p => ({ x: bx + (p.x - bx) * s, y: by + (p.y - by) * s, t: "street" }));
      closes.push({ kind: "castle", ward: i, poly: bail });
      for (const piece of ringAround(inner, bail, "street")) { const pi = inset(piece, half); if (pi) blocks.push({ ward: i, kind: K, poly: pi }); }
      continue;
    }
    let pieces = [inner];
    if (K === "market") { // a great square in the middle of the ward, the blocks in a ring round it
      const c = centroid(inner), pz = inner.map(p => ({ x: c.x + (p.x - c.x) * 0.5, y: c.y + (p.y - c.y) * 0.5, t: "plaza" }));
      plazas.push({ ward: i, poly: pz }); pieces = ringAround(inner, pz, "street");
    }
    if (K === "temple") { // the temple close: a square in front of the great temple, in the middle of the ward
      const c = centroid(inner), q = inner.map(p => ({ x: c.x + (p.x - c.x) * 0.38, y: c.y + (p.y - c.y) * 0.38, t: "street" }));
      closes.push({ kind: "temple", ward: i, poly: q }); pieces = ringAround(inner, q, "street");
    }
    // (street style: planned, every ward ruled one way across the whole city; winding, none; mixed, the trades wards ruled)
    const ruled = streets === "grid" ? K !== "fields" : streets === "organic" ? false : !!spec.grid;
    const dir = streets === "grid" ? gridDir : longWay(inner), cut0 = [];
    for (const pc of pieces) split(pc, spec.amax * crowd.amax, ruled, dir, 0, cut0, BR);
    for (const b of cut0) { const bi = inset(b, t => (t === "plaza" ? 0 : half(t))); if (!bi) continue; const a = Math.abs(area(bi));
      if (a < 30) { if (K !== "fields") greens.push({ ward: i, poly: bi, kind: "yard" }); continue; }
      blocks.push({ ward: i, kind: K === "fields" && a > 400 ? "field" : K, poly: bi });
    }
  }
  if (hiCastle) { closes.push({ kind: "castle", ward: -1, poly: hiCastle.poly, high: true }); // (and the road up to it: back and forth up the cliff)
    const { fx, fy, kx, ky } = hiCastle, tx = -cliff.uy, ty = cliff.ux, P = [{ x: fx, y: fy }];
    for (let k = 1; k <= 4; k++) { const d = (k / 4) * 46 - (k === 4 ? 20 : 0), sw = k === 4 ? 0 : (k % 2 ? 1 : -1) * 9; P.push({ x: fx - cliff.ux * d + tx * sw, y: fy - cliff.uy * d + ty * sw }); }
    hiCastle.ramp = P; }
  // ---- the wards, each a group of cells of one kind side by side, with one name ----
  const wards = [], seenW = new Set(), dirName = (x, y) => { const a = Math.atan2((y - cy) / ry, (x - cx) / rx);
    return Math.abs(a) < 0.5 ? "East" : Math.abs(a) > 2.6 ? "West" : a > 0 ? (a < 1.1 ? "Southeast" : a > 2.0 ? "Southwest" : "South") : a > -1.1 ? "Northeast" : a < -2.0 ? "Northwest" : "North"; };
  for (const i of city) { if (seenW.has(i)) continue; const K = kind.get(i), grp = [i], st = [i]; seenW.add(i);
    while (st.length) { const j = st.pop(); for (const k of nbs(j)) if (isIn(k) && !seenW.has(k) && kind.get(k) === K && K !== "market") { seenW.add(k); grp.push(k); st.push(k); } }
    let ax = 0, ay = 0, at = 0; for (const j of grp) { const c = cen(j), a = Math.abs(area(cells[j])); ax += c.x * a; ay += c.y * a; at += a; }
    wards.push({ kind: K, cells: grp, x: ax / at, y: ay / at, name: WARD_KINDS[K].name });
  }
  // the same name twice: told apart by where they are ("North Ward", "Poor Ward" and "South Poor Ward")
  const count = {}; for (const w of wards) count[w.name] = (count[w.name] ?? 0) + 1;
  for (const w of wards) { if (w.kind === "homes") w.name = tl("Map.DirWard", "{dir} Ward", { dir: D(dirName(w.x, w.y)) }); else if (count[w.name] > 1) w.name = tl("Map.DirName", "{dir} {name}", { dir: D(dirName(w.x, w.y)), name: w.name }); }
  // still the same name (two in the same part of the city): named by where each lies from the others of that name
  const groups = {}; for (const w of wards) (groups[w.name] ??= []).push(w);
  for (const [nm, G] of Object.entries(groups)) { if (G.length < 2) continue; const base = WARD_KINDS[G[0].kind].name, mx = G.reduce((a, w) => a + w.x, 0) / G.length, my = G.reduce((a, w) => a + w.y, 0) / G.length;
    const wide = Math.max(...G.map(w => Math.abs(w.x - mx))) >= Math.max(...G.map(w => Math.abs(w.y - my)));
    const tags = G.length === 2 ? (wide ? ["West", "East"] : ["Upper", "Lower"]) : ["First", "Second", "Third", "Fourth", "Fifth"];
    [...G].sort((a, b) => (wide ? a.x - b.x : a.y - b.y)).forEach((w, k) => { w.name = tl("Map.DirName", "{dir} {name}", { dir: D(tags[k]), name: G[0].kind === "homes" ? nm : base }); }); }
  const c2 = {}; for (const w of wards) c2[w.name] = (c2[w.name] ?? 0) + 1; const k2 = {};
  for (const w of wards) if (c2[w.name] > 1) { k2[w.name] = (k2[w.name] ?? 0) + 1; if (k2[w.name] > 1) w.name = tl("Map.Numbered", "{name} {n}", { name: w.name, n: k2[w.name] }); }
  // ---- the wall: every ward edge on the outside, towers at the corners, a gatehouse at each gate; roads out from the gates ----
  const wallSegs = [...E.values()].filter(e => e.kind === "wall").map(e => ({ a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y } }));
  const towers = walled ? wallV.filter(v => !gates.some(g => g.v === v)).map(v => ({ x: v.x, y: v.y, r: 3.2 })) : [];
  const roadsOut = gates.map(g => { const RR = rng(`${seed}:road:${g.dir}`), o = [{ x: g.v.x, y: g.v.y }]; let x = g.v.x, y = g.v.y, a = Math.atan2(g.v.y - cy, g.v.x - cx);
    for (let k = 0; k < 80 && x > -10 && y > -10 && x < W + 10 && y < H + 10; k++) { a += (RR() - 0.5) * 0.22; x += Math.cos(a) * 12; y += Math.sin(a) * 12; if (wet(x, y) || high(x, y)) break; o.push({ x, y }); } return { pts: o, w: 5, gate: g.dir }; });
  { // each road out named, from a list of plain names (a road's way, or what lies along it)
    const NR = rng(`${seed}:roadnames`), pool = [...(sea ? ["Coast", "Salt"] : []), ...(cliff ? ["Quarry", "Hill"] : []), ...(river ? ["River", "Mill"] : []), "Drovers", "Market", "Pilgrims", "Old", "Wool", "Forest"]; pool.splice(0, pool.length, ...shuffled(pool, NR));
    roadsOut.forEach((r, k) => { r.name = NR() < 0.45 || !pool.length ? tl("Map.DirRoad", "{dir} Road", { dir: D(r.gate) }) : tl(`Map.Road.${pool.at(-1)}`, ROAD_NAMES[pool.pop()]); }); }
  // ---- outside: fields along the roads and round the wall, woods further out ----
  const fields = [], FR = rng(`${seed}:fields`);
  // the desert: an oasis outside the city when there is no other water; fields only near water there
  const oasis = climate === "desert" && !sea && water === "none" ? (() => { for (let k = 0; k < 60; k++) { const a = R() * 6.283, x = cx + Math.cos(a) * rx * 1.35, y = cy + Math.sin(a) * ry * 1.35; if (x > 30 && y > 30 && x < W - 30 && y < H - 30 && !high(x, y)) return { x, y, r: 16 + R() * 8 }; } return null; })() : null;
  const nearWater = (x, y) => (sea && Math.abs(y - sea.line(x)) < 70) || (river && river.pts.some(p => Math.hypot(p.x - x, p.y - y) < 60)) || (oasis && Math.hypot(oasis.x - x, oasis.y - y) < oasis.r + 55);
  const woods = land.has("woods");
  cells.forEach((C, i) => { if (isIn(i) || isSea(i) || !C.length || pts[i].far) return;
    const touch = nbs(i).some(isIn), c = centroid(C), road = roadsOut.some(r => r.pts.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 60));
    if (climate === "desert" && !nearWater(c.x, c.y)) return;
    if (woods && !touch && FR() < 0.7) return;
    if ((land.has("marsh") || climate === "swamp") && FR() < 0.55) return;
    if (!(touch && FR() < 0.75) && !(road && FR() < 0.6)) return; const inner = inset(C.map(p => ({ ...p, t: "lane" })), half); if (!inner) return;
    const parts = []; split(inner, 900, false, longWay(inner), 0, parts, FR);
    for (const f of parts) { const fi = inset(f, () => 0.8); if (fi && !fi.some(p => wet(p.x, p.y) || high(p.x, p.y) !== high(c.x, c.y) || (climate === "mountain" && cliff && cliff.c - (cliff.ux * p.x + cliff.uy * p.y) > 14)) && !(oasis && fi.some(p => Math.hypot(p.x - oasis.x, p.y - oasis.y) < oasis.r + 3))) fields.push({ poly: fi, crop: FR.int(0, 3) }); } });
  // ponds and reeds in a marsh or swamp; hills; trees (palms by the water in the desert, pines in the snow and mountains)
  const pools = [], mounds = [];
  if (land.has("marsh") || climate === "swamp") for (let k = 0; k < 80 && pools.length < 22; k++) { const x = R() * W, y = R() * H, r = 5 + R() * 10; if (inBlob(x, y) || wet(x, y) || high(x, y) || fields.some(f => pipXY(f.poly, x, y))) continue; if (Math.hypot((x - cx) / rx, (y - cy) / ry) < 1.15) continue;
    pools.push({ x, y, pts: Array.from({ length: 12 }, (_, j) => { const a = (j / 12) * 6.283, rr = r * (0.7 + R() * 0.5); return { x: x + Math.cos(a) * rr * 1.3, y: y + Math.sin(a) * rr }; }) }); }
  if (land.has("hills") || climate === "mountain") for (let k = 0; k < 14; k++) mounds.push({ x: R() * W, y: R() * H, r: 40 + R() * 70 });
  const treeK = climate === "desert" ? "palm" : climate === "snow" || climate === "mountain" ? "pine" : climate === "tropical" ? "palm" : climate === "swamp" ? "willow" : "oak";
  const trees = []; for (let k = 0; k < (woods ? 3200 : 900); k++) { const x = R() * W, y = R() * H; if (inBlob(x, y) || wet(x, y)) continue;
    if (climate === "desert" && !nearWater(x, y) && R() < 0.9) continue; if (oasis && Math.hypot(oasis.x - x, oasis.y - y) < oasis.r + 1) continue; if (pools.some(q => Math.hypot(q.x - x, q.y - y) < 14)) continue;
    if (woods && Math.hypot((x - cx) / rx, (y - cy) / ry) < 1.25 && R() < 0.7) continue; if (hiCastle && Math.hypot(x - hiCastle.kx, y - hiCastle.ky) < 40) continue; if (fields.some(f => pipXY(f.poly, x, y))) continue; if (roadsOut.some(r => r.pts.some(p => Math.hypot(p.x - x, p.y - y) < 6))) continue; trees.push({ x, y, r: 2 + R() * 2.5, k: treeK }); }
  if (oasis) for (let k = 0; k < 14; k++) { const a = R() * 6.283, d = oasis.r + 2 + R() * 6; trees.push({ x: oasis.x + Math.cos(a) * d * 1.2, y: oasis.y + Math.sin(a) * d, r: 2.4 + R(), k: "palm" }); }
  // ---- the harbour: a sea wall along the quays, piers out from them with ships beside, ships at anchor, a breakwater with a lighthouse ----
  const piers = [], ships = [], HB = rng(`${seed}:harbour`), quays = [...E.values()].filter(e => e.kind === "quay");
  let breakwater = null;
  const wetAll = (x, y, ux, uy, L, w) => [0.15, 0.5, 0.85, 1].every(f => [-1, 1].every(s => wet(x + ux * L * f - uy * w * s, y + uy * L * f + ux * w * s)));
  for (const e of quays) { const i = e.cells[0].i, c = cen(i), mx = (e.a.x + e.b.x) / 2, my = (e.a.y + e.b.y) / 2, tx = (e.b.x - e.a.x) / e.len, ty = (e.b.y - e.a.y) / e.len;
    let nx = -ty, ny = tx; if (nx * (mx - c.x) + ny * (my - c.y) < 0) { nx = -nx; ny = -ny; }
    for (let t = 6; t < e.len - 5; t += 13 + HB() * 4) { const x = e.a.x + tx * t, y = e.a.y + ty * t, L = 14 + HB() * 12;
      // (from the quay out to deep water: past any strip of shore between)
      let s0 = 0; while (s0 < 30 && !wet(x + nx * s0, y + ny * s0)) s0 += 1; if (s0 >= 30) continue;
      if (!wetAll(x + nx * s0, y + ny * s0, nx, ny, L, 2)) continue;
      piers.push({ x1: x, y1: y, x2: x + nx * (s0 + L), y2: y + ny * (s0 + L), w: 2.6 });
      for (const sd of [-1, 1]) if (HB() < 0.55) { // a ship tied up alongside, her bow to the sea: a fishing boat, a cog or a carrack, at her real size (the ship builder builds her)
        const kind = pickKind(HB, L >= 24 ? [["carrack", 0.35], ["cog", 0.4], ["fishing", 0.25]] : L >= 18 ? [["cog", 0.6], ["fishing", 0.4]] : [["fishing", 1]]), K = SHIP_KINDS[kind], len = K.len, bw = K.beam;
        const f = s0 + Math.max(len / 2 + 1, Math.min(L * (0.35 + HB() * 0.4), L - len / 2 + 1)), off = 1.3 + bw / 2 + 1.1, sx = x + nx * f + tx * sd * off, sy = y + ny * f + ty * sd * off;
        const sh = { x: sx, y: sy, a: Math.atan2(ny, nx), len, w: bw, kind, c: HB.int(0, 3), sail: HB() < 0.3 };
        if (wet(sx + nx * len / 2, sy + ny * len / 2) && wet(sx - nx * len / 2, sy - ny * len / 2) && !ships.some(q => boxHit(q, sh, 0.8))) ships.push(sh); } } }
  const pierBoxes = piers.map(p => ({ x: (p.x1 + p.x2) / 2, y: (p.y1 + p.y2) / 2, a: Math.atan2(p.y2 - p.y1, p.x2 - p.x1), len: Math.hypot(p.x2 - p.x1, p.y2 - p.y1), w: p.w }));
  for (let i = ships.length - 1; i >= 0; i--) if (pierBoxes.some(q => boxHit(q, ships[i], 0.3))) ships.splice(i, 1); // (a pier built after a ship was tied up beside the one before it)
  if (sea && quays.length) {
    // ships at anchor out in the harbour
    const qx = quays.flatMap(e => [e.a.x, e.b.x]), x0 = Math.min(...qx), x1 = Math.max(...qx);
    for (let k = 0; k < 80 && ships.length < piers.length + 9; k++) { const kind = pickKind(HB, [["galleon", 0.25], ["carrack", 0.35], ["cog", 0.3], ["longship", 0.1]]), K = SHIP_KINDS[kind], len = K.len;
      const x = x0 + HB() * (x1 - x0), y = sea.line(x) + sea.side * (40 + HB() * 60), a = HB() * 6.283, sh = { x, y, a, len, w: K.beam, kind, c: HB.int(0, 3), sail: HB() < 0.6 };
      if (!wet(x + Math.cos(a) * len * 0.6, y + Math.sin(a) * len * 0.6) || !wet(x - Math.cos(a) * len * 0.6, y - Math.sin(a) * len * 0.6) || y < 4 || y > H - 4) continue;
      if ([...ships, ...pierBoxes].some(q => boxHit(q, sh, 6))) continue; // (room to swing at anchor)
      ships.push(sh); }
    // the breakwater: from the end of the quays out to sea, then along the shore across the harbour mouth; the lighthouse at its end
    for (const end of HB() < 0.5 ? [x0, x1] : [x1, x0]) { const sx = end, sy = sea.line(sx), dir = end === x0 ? 1 : -1, P = [{ x: sx, y: sy }];
      let x = sx, y = sy, ok = true; for (let k = 0; k < 4; k++) { y += sea.side * 9; P.push({ x, y }); }
      for (let k = 0; k < 7; k++) { x += dir * 9; y += sea.side * 2; if (!wet(x, y) || x < 6 || x > W - 6 || y < 6 || y > H - 6) { ok = k > 2; break; } P.push({ x, y }); }
      if (ok && P.slice(2).every(q => wet(q.x, q.y))) { breakwater = { pts: P, light: P[P.length - 1] }; break; } } }
  // ---- where things are, square by square: 0 outside the city, 1 a street or square, 2 a block, 3 a close (castle, temple, cemetery) ----
  const K = new Uint8Array(cols * rows), blockAt = new Int32Array(cols * rows).fill(-1);
  const raster = (P, f) => { const b = bbox(P); for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(rows, Math.ceil(b.y1)); y++) for (let x = Math.max(0, Math.floor(b.x0)); x < Math.min(cols, Math.ceil(b.x1)); x++) if (pipXY(P, x + 0.5, y + 0.5)) f(y * cols + x); };
  for (const i of city) raster(cells[i], k => { K[k] = 1; });
  closes.forEach(c => raster(c.poly, k => { K[k] = 3; }));
  blocks.forEach((b, bi) => raster(b.poly, k => { K[k] = 2; blockAt[k] = bi; }));
  // ---- the important buildings: real Map Builder buildings (they can be built with their rooms), square to the map, each in a
  // block with its front door on a street (or in its close: the castle's keep, the great temple), where each belongs ----
  const buildings = [], missing = [], PR = rng(`${seed}:important`);
  if (TB) { // (the town builder's own helpers, passed in: candidate, facing, cellars, townMustOf, TOWN_TYPES)
    const pools = new Map();
    const pool = (type, rooms, floors) => { const k = `${type}:${rooms}:${floors}`; if (!pools.has(k)) { const l = []; for (let n = 0; n < 10 && l.length < 4; n++) { const c = TB.candidate(`${seed}:${k}:${n}`, type, rooms, floors); if (c) l.push(c); } pools.set(k, l); } return pools.get(k); };
    const ROOFS = { desert: ["tile"], tropical: ["thatch", "tile"], snow: ["shingle", "shake"], mountain: ["shingle", "shake"], swamp: ["thatch", "shake"] }[o.climate];
    const taken = [], free = (x, y, w, h) => !taken.some(t => x < t.x + t.w + 1 && x + w + 1 > t.x && y < t.y + t.h + 1 && y + h + 1 > t.y);
    /** Fit a building of `spec` in region Q (convex): every corner inside, a door out onto a square of a kind in `outs`. near: a point to be close to. */
    const masks = new WeakMap();
    /** Which squares lie wholly inside Q (a little in from its sides), summed so a box can be tested at once. */
    const maskOf = Q => { if (masks.has(Q)) return masks.get(Q);
      const s = Math.sign(area(Q)) || 1, inQ = (x, y) => { for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length]; if (s * ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) < 0.25 * Math.hypot(b.x - a.x, b.y - a.y)) return false; } return true; };
      const bb = bbox(Q), X0 = Math.floor(bb.x0), Y0 = Math.floor(bb.y0), w = Math.ceil(bb.x1) - X0, h = Math.ceil(bb.y1) - Y0, S = new Int32Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = X0 + x, Y = Y0 + y, v = inQ(X, Y) && inQ(X + 1, Y) && inQ(X, Y + 1) && inQ(X + 1, Y + 1) ? 1 : 0;
        S[(y + 1) * (w + 1) + x + 1] = v + S[y * (w + 1) + x + 1] + S[(y + 1) * (w + 1) + x] - S[y * (w + 1) + x]; }
      const m = { X0, Y0, w, h, all: (x, y, bw, bh) => { const a = x - X0, b = y - Y0; if (a < 0 || b < 0 || a + bw > w || b + bh > h) return false; const W1 = w + 1; return S[(b + bh) * W1 + a + bw] - S[b * W1 + a + bw] - S[(b + bh) * W1 + a] + S[b * W1 + a] === bw * bh; } };
      masks.set(Q, m); return m; };
    const fit = (spec, Q, outs, near) => {
      const M = maskOf(Q); let best = null;
      const sizes = TB.townMustOf(spec.type, spec.label).rooms, more = [...sizes, ...[sizes.at(-1) - 1, sizes.at(-1) - 2].filter(r => r >= 3)];
      for (const rooms of more) { for (const c0 of pool(spec.type, rooms, spec.floors ?? TB.townMustOf(spec.type).floors)) for (const want of ["N", "S", "E", "W"]) {
        const c = TB.facing(c0, want); if (!c || c.w > M.w || c.h > M.h) continue;
        for (let y = M.Y0; y + c.h <= M.Y0 + M.h; y++) for (let x = M.X0; x + c.w <= M.X0 + M.w; x++) {
          if (!M.all(x, y, c.w, c.h) || !free(x, y, c.w, c.h)) continue;
          // a door out onto the street, or onto a step of the block's own ground with the street just past it (a slanting block)
          const kAt = (X, Y) => (X >= 0 && Y >= 0 && X < cols && Y < rows ? K[Y * cols + X] : 0);
          if (!c.outs.some(p => { const X = x + p.x, Y = y + p.y; if (X >= x && Y >= y && X < x + c.w && Y < y + c.h) return false;
            const dx = p.x < 0 ? -1 : p.x >= c.w ? 1 : 0, dy = p.y < 0 ? -1 : p.y >= c.h ? 1 : 0;
            return outs.includes(kAt(X, Y)) || (kAt(X, Y) === 2 && (outs.includes(kAt(X + dx, Y + dy)) || (kAt(X + dx, Y + dy) === 2 && outs.includes(kAt(X + 2 * dx, Y + 2 * dy))))); })) continue;
          const d = near ? Math.hypot(x + c.w / 2 - near.x, y + c.h / 2 - near.y) : PR();
          if (!best || d < best.d) best = { d, c, x, y, want, rooms };
        }
        if (best && !near) break;
      } if (best) break; } // (the biggest size that fits)
      if (!best) return null;
      const { c, x, y, want } = best; taken.push({ x, y, w: c.w, h: c.h });
      const L = pool(spec.type, best.rooms, spec.floors ?? TB.townMustOf(spec.type).floors); L.splice(L.indexOf(L.find(q => q.seed === c.seed)), 1);
      const roofStyle = ROOFS ? PR.pick(ROOFS) : spec.type === "temple" || spec.type === "keep" || spec.type === "manor" || spec.type === "townhall" ? "shingle" : PR.pick(["tile", "tile", "shingle", "shake"]);
      const b = { id: buildings.length, type: spec.type, label: spec.label ?? TB.TOWN_TYPES[spec.type] ?? o.names?.[spec.type] ?? spec.type, rooms: best.rooms, floors: spec.floors ?? TB.townMustOf(spec.type).floors,
        basements: TB.cellars(spec.type), ...(spec.tag ? { tag: spec.tag } : {}), seed: c.seed, mirror: c.mirror, roofStyle, x, y, w: c.w, h: c.h, ox: x - c.x0, oy: y - c.y0, pc: c.pc, pr: c.pr, cells: Array.from(c.cells), front: want, important: true };
      buildings.push(b); return b;
    };
    // the castle's keep in its bailey, the great temple in its close
    for (const cl of closes) {
      if (cl.kind === "castle") cl.b = fit({ type: "keep", label: tl("Map.CastleKeep", "Castle keep"), tag: "keep", floors: 3 }, cl.poly, [3], centroid(cl.poly));
      if (cl.kind === "temple") cl.b = fit({ type: "temple", label: tl("Map.GreatTemple", "Great Temple"), tag: "great", floors: 1 }, cl.poly, [3, 1], centroid(cl.poly));
    }
    // then what the city always has (the town builder's list), each where it belongs
    const plazaC = plazas.map(p => centroid(p.poly)), gateP = gates.map(g => ({ x: g.v.x, y: g.v.y })), avP = avenues.flat();
    const nearest = (ps, x, y) => ps.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.y - y)), 1e9);
    const want = Object.entries(o.must ?? {}).flatMap(([type, n]) => Array.from({ length: Math.min(12, n | 0) }, () => type));
    const order = { temple: 0, townhall: 1, office: 2, manor: 3, inn: 4, guardhouse: 5, storehouse: 6, stables: 7 };
    want.sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
    for (const type of want) {
      const M = TB.townMustOf(type, o.names?.[type]), near = M.near;
      const okWard = k => (type === "manor" ? k === "noble" : near === "edge" ? ["docks", "trades", "poor"].includes(k) : near === "square" ? k === "market" || k === "temple" : !["dead", "fields", "noble"].includes(k) || type === "tower");
      const score = b => { const c = centroid(b.poly); return near === "square" ? nearest(plazaC, c.x, c.y) : near === "gate" ? nearest(gateP, c.x, c.y) : near === "main" ? nearest(avP, c.x, c.y) + PR() * 40 : PR() * 100; };
      const cands = blocks.map((b, bi) => ({ b, bi, s: 0 })).filter(q => okWard(q.b.kind) && Math.abs(area(q.b.poly)) > 60);
      for (const q of cands) q.s = score(q.b);
      cands.sort((a, b) => a.s - b.s);
      let put = null;
      for (const q of cands) { put = fit({ type }, q.b.poly, [1], near === "square" ? (plazaC[0] ?? null) : null); if (put) { put.block = q.bi; break; } }
      if (!put) { // anywhere it fits, then
        const any = blocks.map((b, bi) => ({ b, bi })).filter(q => !["dead", "field"].includes(q.b.kind) && Math.abs(area(q.b.poly)) > 120).sort((a, b) => Math.abs(area(b.b.poly)) - Math.abs(area(a.b.poly)));
        for (const q of any) { put = fit({ type }, q.b.poly, [1], null); if (put) { put.block = q.bi; break; } } }
      if (!put) missing.push(type);
    }
  }
  // ---- the houses: every block lined with them, front to the street, side by side; what is behind them by the kind of ward ----
  const LOOK = { // depth and frontage of a house (squares), gap: how often there is a gap beside one, rings: rows inside the first
    market: { d: [6, 8], f: [4, 7], gap: 0, rings: 3, inner: "yard" },
    poor: { d: [4, 6], f: [3, 5], gap: 0.03, rings: 5, inner: "yard" },
    homes: { d: [5, 7], f: [4, 7], gap: 0.08, rings: 2, inner: "yard" },
    temple: { d: [5, 7], f: [4, 7], gap: 0.08, rings: 2, inner: "garden" },
    castle: { d: [5, 7], f: [4, 7], gap: 0.06, rings: 2, inner: "yard" },
    trades: { d: [6, 9], f: [5, 9], gap: 0.05, rings: 2, inner: "work" },
    docks: { d: [8, 12], f: [7, 12], gap: 0.04, rings: 2, inner: "work" },
    fields: { d: [5, 7], f: [5, 8], gap: 0.5, rings: 0, inner: "garden" }
  };
  const houses = [], props = [], gardens = [];
  const sat = (A, B) => { for (const [ux, uy] of [[A.ux, A.uy], [-A.uy, A.ux], [B.ux, B.uy], [-B.uy, B.ux]]) { const d = Math.abs((B.x - A.x) * ux + (B.y - A.y) * uy);
      const ra = (A.w / 2) * Math.abs(A.ux * ux + A.uy * uy) + (A.d / 2) * Math.abs(-A.uy * ux + A.ux * uy), rb = (B.w / 2) * Math.abs(B.ux * ux + B.uy * uy) + (B.d / 2) * Math.abs(-B.uy * ux + B.ux * uy);
      if (d >= ra + rb - 0.05) return false; } return true; };
  const corners = h => { const nx = -h.uy, ny = h.ux, a = h.w / 2, b = h.d / 2; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([p, q]) => ({ x: h.x + h.ux * p + nx * q, y: h.y + h.uy * p + ny * q })); };
  const insideC = (P, s, x, y) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (s * ((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x)) < -0.02 * Math.hypot(b.x - a.x, b.y - a.y)) return false; } return true; };
  const bigB = buildings.map(b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, ux: 1, uy: 0, w: b.w + 1.5, d: b.h + 1.5 }));
  /** Line the sides of P with houses (a row inward from each side); returns how deep the rows went. */
  const rows1 = (P, L, HR, out, bi) => {
    const s = Math.sign(area(P)) || 1, n = P.length, order = P.map((_, i) => i).sort((a, b) => Math.hypot(P[(b + 1) % n].x - P[b].x, P[(b + 1) % n].y - P[b].y) - Math.hypot(P[(a + 1) % n].x - P[a].x, P[(a + 1) % n].y - P[a].y));
    let dmax = 0;
    for (const i of order) {
      const a = P[i], b = P[(i + 1) % n], len = Math.hypot(b.x - a.x, b.y - a.y); if (len < 3) continue;
      const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len, nx = s > 0 ? -uy : uy, ny = s > 0 ? ux : -ux; // (n: into the block)
      let t = 0;
      while (t < len - 2.4) {
        let w = L.f[0] + HR() * (L.f[1] - L.f[0]); if (len - t - w < L.f[0] * 0.7) w = len - t; if (w < 2.4) break;
        let d = L.d[0] + HR() * (L.d[1] - L.d[0]), ok = false, h = null;
        for (const dd of [d, d * 0.72, d * 0.5]) { if (dd < 2.6) break;
          h = { x: a.x + ux * (t + w / 2) + nx * dd / 2, y: a.y + uy * (t + w / 2) + ny * dd / 2, ux, uy, w: w - 0.06, d: dd, ward: L.kind, bi, fs: s > 0 ? -1 : 1 };
          if (corners(h).every(p => insideC(P, s, p.x, p.y)) && !out.some(q => q.bi === bi && sat(h, q)) && !bigB.some(q => sat(h, q))) { ok = true; d = dd; break; } }
        if (ok) { out.push(h); dmax = Math.max(dmax, d); t += w; if (HR() < L.gap) t += 1 + HR() * 1.5; }
        else if (w > L.f[0] + 0.5) { // a narrower one there (the end of a row, a tight corner)
          const w2 = Math.max(2.6, w * 0.55); let ok2 = false;
          for (const dd of [d, d * 0.72]) { const h2 = { x: a.x + ux * (t + w2 / 2) + nx * dd / 2, y: a.y + uy * (t + w2 / 2) + ny * dd / 2, ux, uy, w: w2 - 0.06, d: dd, ward: L.kind, bi, fs: s > 0 ? -1 : 1 };
            if (corners(h2).every(p => insideC(P, s, p.x, p.y)) && !out.some(q => q.bi === bi && sat(h2, q)) && !bigB.some(q => sat(h2, q))) { out.push(h2); dmax = Math.max(dmax, dd); ok2 = true; break; } }
          t += ok2 ? w2 : 1; }
        else t += 1;
      }
    }
    return dmax;
  };
  const HR = rng(`${seed}:houses`);
  blocks.forEach((B, bi) => {
    if (B.kind === "field") return;
    if (B.kind === "noble") { // a few big houses, each in its garden, the rest lawn, hedges and trees
      gardens.push({ poly: B.poly, kind: "park" });
      const s = Math.sign(area(B.poly)), c = centroid(B.poly), u = longWay(B.poly), A = Math.abs(area(B.poly)), n = A > 900 ? 2 : 1;
      for (let k = 0; k < n; k++) { const off = n === 2 ? (k ? 1 : -1) * spanAlong(B.poly, u.x, u.y) * 0.22 : 0;
        for (const sc of [1, 0.8, 0.6, 0.45]) { const h = { x: c.x + u.x * off, y: c.y + u.y * off, ux: u.x, uy: u.y, w: Math.min(18, spanAlong(B.poly, u.x, u.y) * (n === 2 ? 0.36 : 0.55)) * sc, d: Math.min(12, spanAlong(B.poly, -u.y, u.x) * 0.5) * sc, ward: "noble", bi, big: true };
          if (h.w > 4 && h.d > 4 && corners(h).every(p => insideC(B.poly, s, p.x, p.y)) && !bigB.some(q => sat(h, q)) && !houses.some(q => q.bi === bi && sat(h, q))) { houses.push(h); break; } } }
      const bb = bbox(B.poly); for (let k = 0; k < A / 40; k++) { const x = bb.x0 + HR() * (bb.x1 - bb.x0), y = bb.y0 + HR() * (bb.y1 - bb.y0); if (pipXY(B.poly, x, y) && !houses.some(q => q.bi === bi && sat({ x, y, ux: 1, uy: 0, w: 3, d: 3 }, q))) props.push({ x, y, k: "tree", r: 1.2 + HR() * 1.4 }); }
      return;
    }
    const L0 = LOOK[B.kind] ?? LOOK.homes, L = { ...L0, kind: B.kind, gap: crowd.gap < 0 ? L0.gap * 0.2 : L0.gap + crowd.gap, rings: Math.max(0, L0.rings + crowd.rings), inner: crowd.rings < 0 && L0.inner === "yard" ? "garden" : L0.inner };
    let P = B.poly, ring = 0;
    gardens.push({ poly: P, kind: L.inner });
    while (P && ring <= L.rings) { const d = rows1(P, L, HR, houses, bi); if (!d) break; P = inset(P, () => d + (ring === 0 ? 0.8 : 0.3)); ring++; if (P && Math.abs(area(P)) < 20) break; }
    // what is left in the middle: a work yard (crates, barrels, timber), or gardens with a tree or two
    if (P && Math.abs(area(P)) > 12) { const bb = bbox(P), A = Math.abs(area(P));
      for (let k = 0; k < A / (L.inner === "work" ? 9 : 30); k++) { const x = bb.x0 + HR() * (bb.x1 - bb.x0), y = bb.y0 + HR() * (bb.y1 - bb.y0); if (!pipXY(P, x, y)) continue;
        props.push(L.inner === "work" ? { x, y, k: HR() < 0.6 ? "crate" : HR() < 0.5 ? "barrel" : "timber", a: HR() * 3.14 } : { x, y, k: "tree", r: 1 + HR() * 1.3 }); } }
  });
  // the field wards: a farmstead or two on their fields
  // ---- the market's stalls, a well in the middle; the cemetery's graves and tombs ----
  for (const p of plazas) { const c = centroid(p.poly), bb = bbox(p.poly), SR = rng(`${seed}:stalls`);
    props.push({ x: c.x, y: c.y, k: "well" });
    for (let k = 0; k < Math.abs(area(p.poly)) / 14; k++) { const x = bb.x0 + SR() * (bb.x1 - bb.x0), y = bb.y0 + SR() * (bb.y1 - bb.y0);
      if (!pipXY(p.poly, x, y) || Math.hypot(x - c.x, y - c.y) < 5 || props.some(q => q.k === "stall" && Math.hypot(q.x - x, q.y - y) < 2.6)) continue;
      props.push({ x, y, k: "stall", c: SR.int(0, 5), a: SR() < 0.5 ? 0 : 1.5708 }); } }
  // ---- names on the map ----
  for (const w of wards) for (let k = 0; k < 40 && wet(w.x, w.y); k++) { const d = Math.hypot(cx - w.x, cy - w.y) || 1; w.x += ((cx - w.x) / d) * 4; w.y += ((cy - w.y) / d) * 4; } // (a name on land, not out on the harbour)
  const places = wards.map(w => ({ x: w.x, y: w.y, text: w.name, kind: "ward" }));
  for (const g of gates) places.push({ x: g.v.x, y: g.v.y, text: tl("Map.CityGate", "{dir} Gate", { dir: D(g.dir) }), kind: "gate" });
  for (const b of bridges) places.push({ x: b.x, y: b.y - 6, text: tl("Map.Bridge", "Bridge"), kind: "bridge" });
  for (const r of roadsOut) { const q = r.pts[Math.min(r.pts.length - 1, 4)]; if (r.pts.length > 3 && q.x > 20 && q.y > 8 && q.x < W - 20 && q.y < H - 8) places.push({ x: q.x, y: q.y, text: r.name, kind: "road" }); }
  if (breakwater) places.push({ x: breakwater.light.x, y: breakwater.light.y + sea.side * 9, text: tl("Map.Lighthouse", "Lighthouse"), kind: "lighthouse" });
  if (piers.length) { const px = piers.reduce((a, p) => a + p.x2, 0) / piers.length, py = piers.reduce((a, p) => a + p.y2, 0) / piers.length; places.push({ x: px, y: py + sea.side * 14, text: tl("Map.Harbour", "The Harbour"), kind: "harbour" }); }
  for (const p of plazas) { const c = centroid(p.poly); places.push({ x: c.x, y: c.y + 6, text: tl("Map.TheMarket", "The Market"), kind: "market" }); }
  for (const c of closes) if (c.kind !== "dead" && !c.b) { const q = centroid(c.poly); places.push({ x: q.x, y: q.y + 4, text: c.kind === "castle" ? tl("Map.Castle", "Castle") : tl("Map.GreatTemple", "Great Temple"), kind: c.kind }); }
  for (const b of buildings) places.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, text: b.label, kind: "building", id: b.id, type: b.type });
  { const n = {}, k = {}; for (const p of places) if (p.kind === "building") n[p.text] = (n[p.text] ?? 0) + 1; // ("Inn 1", "Inn 2": each can be told apart)
    for (const p of places) if (p.kind === "building" && n[p.text] > 1) { k[p.text] = (k[p.text] ?? 0) + 1; p.text = tl("Map.Numbered", "{name} {n}", { name: p.text, n: k[p.text] }); } }
  // a ward's name above its square, castle or temple, so the two names do not sit on each other
  for (const w of wards) if (["market", "castle", "temple"].includes(w.kind)) { w.y -= 22; places.find(p => p.text === w.name).y = w.y; }
  const cityPolys = city.map(i => cells[i]);
  // ---- the land painted by hand (o.paint 21 and up), outside the city: woods, clear ground, hills, mountains, water, marsh ----
  let landPaint = null;
  if (PAINT && PAINT.some(v => v >= 21)) { landPaint = new Uint8Array(cols * rows); const bbs = cityPolys.map(bbox);
    const inCity = (x, y) => cityPolys.some((P, k) => x >= bbs[k].x0 && x <= bbs[k].x1 && y >= bbs[k].y0 && y <= bbs[k].y1 && pipXY(P, x, y));
    for (let i = 0; i < cols * rows; i++) { const v = PAINT[i]; if (v < 21) continue; const x = (i % cols) + 0.5, y = Math.floor(i / cols) + 0.5;
      if (wet(x, y) || inCity(x, y) || roadsOut.some(r => r.pts.some(p => Math.abs(p.x - x) < 4 && Math.abs(p.y - y) < 4))) continue; landPaint[i] = v; }
    const lp = (x, y) => (x >= 0 && y >= 0 && x < cols && y < rows ? landPaint[Math.floor(y) * cols + Math.floor(x)] : 0), RL = rng(`${seed}:land`);
    const keep = trees.filter(t => { const v = lp(t.x, t.y); return !v || v === 21 || v === 23 || (v === 24 && RL() < 0.35) || (v === 26 && RL() < 0.25); }); trees.length = 0; trees.push(...keep);
    for (let y = 0; y < rows; y += 3) for (let x = 0; x < cols; x += 3) if (lp(x, y) === 21 && RL() < 0.8) trees.push({ x: x + RL() * 3, y: y + RL() * 3, r: 2 + RL() * 2.5, k: treeK });
    for (let k = fields.length - 1; k >= 0; k--) { const c = centroid(fields[k].poly), v = lp(c.x, c.y); if (v && v !== 23) fields.splice(k, 1); } } // (no ploughing in painted woods, water, marsh, mountains)
  return { grand: true, landPaint, landSig: landPaint ? landPaint.reduce((a, v, i) => (v ? (a * 33 + v * (i + 1)) >>> 0 : a), 5381) : 0, seed: String(seed), size: "grand", cols, rows, climate: o.climate ?? "temperate", water, walled,
    sea, river, cityPolys, blocks, plazas, greens, closes, wards, wall: walled ? { segs: wallSegs, towers, gates: gates.map(g => ({ x: g.v.x, y: g.v.y, dir: g.dir, a: Math.atan2(g.v.y - cy, g.v.x - cx) })) } : null,
    roadsOut, fields, trees, places, bridges: bridges.map(({ x, y, a }) => ({ x, y, a })), avenues: avenues.map(P => P.map(v => ({ x: v.x, y: v.y }))),
    houses, props, gardens, cliff: cliff ? { ...cliff } : null, ramp: hiCastle?.ramp ?? null, pools, mounds, oasis, piers, ships: ships.map((q, id) => ({ ...q, id })), breakwater, quays: quays.map(e => ({ a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y } })),
    // (what the town builder looks for in a town's plan)
    buildings, missing, yards: [], roads: [], squares: [], extras: [], grid: new Uint8Array(cols * rows) };
}

/** The ring between a polygon and a smaller one inside it (with as many corners), cut into one piece per side by streets from corner to corner. */
function ringAround(outer, innerP, tag) {
  const n = outer.length, out = [];
  if (innerP.length !== n) return [outer];
  for (let k = 0; k < n; k++) { const a = outer[k], b = outer[(k + 1) % n], c = innerP[(k + 1) % n], d = innerP[k];
    out.push([{ x: a.x, y: a.y, t: a.t }, { x: b.x, y: b.y, t: tag }, { x: c.x, y: c.y, t: c.t }, { x: d.x, y: d.y, t: tag }]); }
  return out;
}

/** A polygon's path with its corners rounded (radius r, or less on a short side). */
function roundPath(g, P, r) {
  const n = P.length; g.beginPath();
  const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }), m0 = mid(P[n - 1], P[0]); g.moveTo(m0.x, m0.y);
  for (let i = 0; i < n; i++) { const p = P[i], q = P[(i + 1) % n], m = mid(p, q), pr = P[(i + n - 1) % n];
    const rr = Math.min(r, Math.hypot(p.x - pr.x, p.y - pr.y) / 2, Math.hypot(q.x - p.x, q.y - p.y) / 2); g.arcTo(p.x, p.y, m.x, m.y, Math.max(0, rr)); }
  g.closePath();
}
const polyPath = (g, P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); };
const linePath = (g, P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); };

/**
 * The lie of the land: a height at every point, from smooth noise. Low hills everywhere (rolling where the land is hilly), and above a
 * cliff the high ground climbing away from its edge into ridges and peaks (higher and sharper in the mountains).
 */
function reliefOf(C) {
  const { fbm, ridge } = noiseOf(C.seed);
  const mtn = C.climate === "mountain", hilly = mtn || (C.land ?? []).includes?.("hills") || (C.mounds ?? []).length > 0, cl = C.cliff;
  const hillAmp = hilly ? 9 : 3, pH = softMask(C.landPaint, C.cols, C.rows, 23, 5), pM = softMask(C.landPaint, C.cols, C.rows, 24, 5); // (and the hills and mountains painted by hand)
  const H = (x, y) => {
    let h = fbm(x / 70, y / 70) * hillAmp;
    if (pH) h += pH(x, y) * 10 * (0.7 + 0.6 * fbm(x / 20, y / 20));
    if (pM) h += pM(x, y) ** 1.5 * 34 * (0.45 + 1.3 * ridge(x / 22, y / 22));
    if (cl) { const d = cl.c - (cl.ux * x + cl.uy * y); // how far up onto the high ground (negative: below the cliff)
      if (d > 0) { const rise = Math.min(1, d / (mtn ? 25 : 40)); h += 6 + rise * (mtn ? 18 : 8) * (0.5 + 1.2 * ridge(x / 55, y / 55)) + (mtn ? d * 0.18 : 0); } }
    return h;
  };
  H.pM = pM; return H;
}
/** The height of a grand city's land at (x, y), in squares (see reliefOf). */
const CITY_HEIGHT = new WeakMap();
export function cityHeight(C) { if (!CITY_HEIGHT.has(C)) CITY_HEIGHT.set(C, reliefOf(C)); return CITY_HEIGHT.get(C); }
const RELIEF = new Map(); // (a city's shading is drawn once and kept, so a redraw costs nothing)
function paintRelief(g, C, P) {
  const key = `${C.seed}|${C.climate}|${C.cols}x${C.rows}|${C.cliff ? C.cliff.c.toFixed(1) : ""}|${C.landSig ?? 0}`;
  let img = RELIEF.get(key);
  if (!img) {
    const H = reliefOf(C), mtn = C.climate === "mountain", cl = C.cliff;
    const rock = (x, y, h) => { const pm = H.pM ? H.pM(x, y) : 0;
      if (pm > 0.25) { const t = Math.min(1, (pm - 0.25) * 2.5), sn = Math.min(1, Math.max(0, (h - (mtn || C.climate === "snow" ? 26 : 34)) / 6)); // (mountains painted by hand: rock, snow on the tops)
        return [118, 122, 96].map((v, q) => v + ([136, 132, 120][q] - v) * t).map((v, q) => v + ([228, 233, 238][q] - v) * sn).concat(Math.round(255 * Math.min(1, t * 1.5))); }
      const dd = cl ? cl.c - (cl.ux * x + cl.uy * y) : -1; if (!(mtn && dd > 0)) return null; // bare mountain above the cliff: pine slopes, rock, snow on the far heights
      const t = Math.min(1, Math.max(0, (h - 16) / 22)), sn = Math.min(1, Math.max(0, (h - 36 - 4 * Math.sin(x * 0.07 + y * 0.05)) / 7)) * Math.min(1, Math.max(0, (dd - 35) / 20));
      const lo = [98, 116, 76], hi = [138, 134, 122]; return lo.map((v, q) => v + (hi[q] - v) * t).map((v, q) => v + ([228, 233, 238][q] - v) * sn); };
    img = reliefImage(H, 0, 0, C.cols, C.rows, 2, rock, { strength: 4.5, maxA: 0.8 }); RELIEF.set(key, img); if (RELIEF.size > 6) RELIEF.delete(RELIEF.keys().next().value);
  }
  g.save(); g.imageSmoothingEnabled = true; g.drawImage(img, 0, 0, img.width, img.height, -1, -1, img.width * 2, img.height * 2); g.restore();
}

/** The colours of the city's own ground: cobbles, the plaza, the blocks of each kind of ward (until they are filled with houses). */
const BLOCK_TINT = { market: "#9c5a40", castle: "#7d6a5a", temple: "#8c6a58", noble: "#8a5644", trades: "#946048", docks: "#7f6450", poor: "#8f6a4c", homes: "#99603f", fields: "#8a6646" };

/**
 * Paint a grand city on a 2D context whose units are squares (the caller sets the scale). pal: the climate's colours (TOWN_PAL).
 */
export function paintCity(g, C, pal, { labels = true, px = 0.2, realRoofs = false, skipShips = null } = {}) {
  const P = pal;
  g.fillStyle = P.ground; g.fillRect(0, 0, C.cols, C.rows);
  const R = rng(`${C.seed}:paint`);
  for (let k = 0; k < C.cols * C.rows / 60; k++) { g.fillStyle = P.speck[k % P.speck.length]; g.fillRect(R() * C.cols, R() * C.rows, 1 + R() * 2, 1 + R() * 2); }
  // hills, lit from the top left; the high ground above the cliff, rockier; pools and reeds; the oasis
  // (the hills are in the relief, drawn over the fields below)
  const cl = C.cliff, mtn = C.climate === "mountain";
  if (cl) { const up = clip([{ x: -5, y: -5 }, { x: C.cols + 5, y: -5 }, { x: C.cols + 5, y: C.rows + 5 }, { x: -5, y: C.rows + 5 }], cl.ux, cl.uy, cl.c, -1);
    if (!mtn) { polyPath(g, up); g.fillStyle = "rgba(60,50,30,.16)"; g.fill(); }
    const RK = rng(`${C.seed}:rocks`), bb = bbox(up); for (let k = 0; k < (bb.x1 - bb.x0) * (bb.y1 - bb.y0) / (mtn ? 90 : 260); k++) { const x = bb.x0 + RK() * (bb.x1 - bb.x0), y = bb.y0 + RK() * (bb.y1 - bb.y0); if (cl.ux * x + cl.uy * y > cl.c - 4) continue;
      const r = 0.8 + RK() * 2.2; g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.arc(x + 0.4, y + 0.4, r, 0, 6.3); g.fill(); g.fillStyle = RK() < 0.5 ? "#8e897e" : "#9d978a"; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); } }
  for (const q of C.pools ?? []) { polyPath(g, q.pts); g.fillStyle = "#4d6a5e"; g.fill(); g.strokeStyle = "#6f8a4a"; g.lineWidth = 0.6; const c = centroid(q.pts);
    for (const p of q.pts) { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + (p.x - c.x) * 0.12, p.y + (p.y - c.y) * 0.12 - 1.4); g.stroke(); } }
  if (C.oasis) { const o = C.oasis; g.fillStyle = "#6f8a4a"; g.beginPath(); g.ellipse(o.x, o.y, o.r * 1.45, o.r * 1.2, 0, 0, 6.3); g.fill(); g.fillStyle = "#3f7a8a"; g.beginPath(); g.ellipse(o.x, o.y, o.r * 1.2, o.r, 0, 0, 6.3); g.fill(); }
  // fields, the sea, the roads out, the river outside
  for (const f of C.fields) { const cr = P.crops[f.crop]; polyPath(g, f.poly); g.fillStyle = cr[0]; g.fill(); g.strokeStyle = cr[1]; g.lineWidth = 0.5; g.save(); g.clip();
    const c = centroid(f.poly), d = longWay(f.poly); g.beginPath(); for (let t = -80; t < 80; t += 2.2) { g.moveTo(c.x + d.x * -120 - d.y * t, c.y + d.y * -120 + d.x * t); g.lineTo(c.x + d.x * 120 - d.y * t, c.y + d.y * 120 + d.x * t); } g.stroke(); g.restore();
    polyPath(g, f.poly); g.strokeStyle = P.hedge; g.lineWidth = 0.7; g.stroke(); }
  paintRelief(g, C, P); paintLand(g, C); // the lie of the land: hills shaded over the ground and the fields, the mountains above the cliff
  const blue = P.snow ? "#9fbccb" : "#3f6a80";
  if (C.sea) { const s = C.sea, fy = s.side > 0 ? C.rows + 5 : -5; g.beginPath(); s.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.lineTo(C.cols + 5, fy); g.lineTo(-5, fy); g.closePath();
    g.fillStyle = blue; g.fill(); g.strokeStyle = "#d9c896"; g.lineWidth = 2.5; linePath(g, s.pts); g.stroke(); }
  g.lineCap = "round"; g.lineJoin = "round";
  for (const r of C.roadsOut) { linePath(g, r.pts); g.strokeStyle = P.road; g.lineWidth = r.w; g.stroke(); }
  if (C.river) { linePath(g, C.river.pts); g.strokeStyle = P.road; g.lineWidth = C.river.w + 3; g.stroke(); linePath(g, C.river.pts); g.strokeStyle = blue; g.lineWidth = C.river.w; g.stroke(); }
  for (const t of C.trees) paintTree(g, t, P);
  // the city: all of it cobbles first (what is not a block is a street), then the river and quays, then the blocks
  g.fillStyle = P.road; for (const c of C.cityPolys) { polyPath(g, c); g.fill(); g.strokeStyle = P.road; g.lineWidth = 0.6; g.stroke(); }
  if (C.river) { linePath(g, C.river.inner ?? C.river.pts); g.strokeStyle = "#8d877c"; g.lineWidth = C.river.w + 1.4; g.stroke(); linePath(g, C.river.inner ?? C.river.pts); g.strokeStyle = blue; g.lineWidth = C.river.w - 1; g.stroke();
    for (const b of C.bridges ?? []) { g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = "#8d877c"; g.fillRect(-C.river.w / 2 - 3, -3, C.river.w + 6, 6); g.fillStyle = P.road; g.fillRect(-C.river.w / 2 - 3, -2.2, C.river.w + 6, 4.4); g.restore(); } }
  // the harbour: the sea wall along the quays, the breakwater and its lighthouse, the piers, the ships
  if (C.quays?.length) { g.strokeStyle = "#7d776c"; g.lineWidth = 2.6; g.lineCap = "round"; for (const q of C.quays) { g.beginPath(); g.moveTo(q.a.x, q.a.y); g.lineTo(q.b.x, q.b.y); g.stroke(); } }
  if (C.breakwater) { const B = C.breakwater; linePath(g, B.pts); g.strokeStyle = "#6e6a62"; g.lineWidth = 5; g.stroke(); linePath(g, B.pts); g.strokeStyle = "#8d877c"; g.lineWidth = 3.4; g.stroke();
    const L = B.light; g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(L.x + 0.6, L.y + 0.6, 4.2, 0, 6.3); g.fill(); g.fillStyle = "#d8d4ca"; g.beginPath(); g.arc(L.x, L.y, 4, 0, 6.3); g.fill();
    g.fillStyle = "#a8523a"; g.beginPath(); g.arc(L.x, L.y, 2.3, 0, 6.3); g.fill(); g.fillStyle = "#ffe9a0"; g.beginPath(); g.arc(L.x, L.y, 1, 0, 6.3); g.fill(); }
  for (const q of C.piers ?? []) { const a = Math.atan2(q.y2 - q.y1, q.x2 - q.x1), L = Math.hypot(q.x2 - q.x1, q.y2 - q.y1); g.save(); g.translate(q.x1, q.y1); g.rotate(a);
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0.4, -q.w / 2 + 0.5, L, q.w); g.fillStyle = "#8a6a44"; g.fillRect(0, -q.w / 2, L, q.w); g.strokeStyle = "#6a4e30"; g.lineWidth = 0.12;
    g.beginPath(); for (let t = 0.6; t < L; t += 0.6) { g.moveTo(t, -q.w / 2); g.lineTo(t, q.w / 2); } g.stroke(); g.fillStyle = "#4e3a24"; for (let t = 1; t < L; t += 4) for (const s2 of [-1, 1]) { g.beginPath(); g.arc(t, s2 * q.w / 2, 0.35, 0, 6.3); g.fill(); } g.restore(); }
  for (const sh of C.ships ?? []) if (!skipShips?.has(sh.id)) paintShip(g, sh); // (a ship built in place there is not painted under her)
  for (const p of C.plazas) { roundPath(g, p.poly, 3); g.fillStyle = "#a49d90"; g.fill(); }
  for (const q of C.greens) { roundPath(g, q.poly, 1.5); g.fillStyle = P.lawn; g.fill(); }
  // the blocks: the ground behind the houses (yards, gardens, work yards, the lawns of the great houses), then the houses' roofs
  const GROUND = { yard: P.yard, garden: P.garden, work: "#8f7a5c", park: P.lawn };
  for (const b of C.blocks) if (b.kind === "field") { roundPath(g, b.poly, 2); g.fillStyle = P.crops[1][0]; g.fill(); g.strokeStyle = P.hedge; g.lineWidth = 0.6; g.stroke(); }
  for (const gd of C.gardens ?? []) { roundPath(g, gd.poly, 1.6); g.fillStyle = GROUND[gd.kind] ?? P.yard; g.fill(); if (gd.kind === "park") { g.strokeStyle = P.hedge; g.lineWidth = 0.9; g.stroke(); } }
  if (!C.gardens) for (const b of C.blocks) if (b.kind !== "field") { roundPath(g, b.poly, 1.6); g.fillStyle = BLOCK_TINT[b.kind] ?? BLOCK_TINT.homes; g.fill(); }
  for (const q of C.props ?? []) if (q.k === "tree") { g.fillStyle = "rgba(0,0,0,.18)"; g.beginPath(); g.arc(q.x + 0.4, q.y + 0.5, q.r, 0, 6.3); g.fill(); g.fillStyle = q.r > 1.8 ? "#3f6331" : "#4c7334"; g.beginPath(); g.arc(q.x, q.y, q.r, 0, 6.3); g.fill(); }
  for (const c of C.closes) {
    if (c.kind === "dead") { roundPath(g, c.poly, 2); g.fillStyle = P.green; g.fill(); g.strokeStyle = "#8a857a"; g.lineWidth = 1.6; g.stroke();
      g.save(); roundPath(g, c.poly, 2); g.clip(); const RR = rng(`${C.seed}:graves`), bb = bbox(c.poly);
      for (let y = bb.y0 + 3; y < bb.y1; y += 3.2) for (let x = bb.x0 + 3; x < bb.x1; x += 2.6) { if (RR() < 0.025) { g.fillStyle = "#7a7c80"; g.fillRect(x - 1.4, y - 1, 2.8, 2.2); g.fillStyle = "#9a9ca0"; g.fillRect(x - 1.4, y - 1, 2.8, 0.7); } else if (RR() < 0.12) { g.fillStyle = "#3a5e2e"; g.beginPath(); g.arc(x, y, 1.6, 0, 6.3); g.fill(); } else if (RR() < 0.8) { g.fillStyle = "#c9c4b8"; g.fillRect(x - 0.5, y - 0.35, 1, 0.7); } }
      g.restore(); continue; }
    if (c.kind === "castle") { roundPath(g, c.poly, 1); g.fillStyle = "#b4a688"; g.fill(); g.strokeStyle = "#86827a"; g.lineWidth = 2.4; g.stroke();
      const q = centroid(c.poly); if (!(C.buildings ?? []).some(b => b.tag === "keep")) { g.fillStyle = "#5c6474"; g.fillRect(q.x - 9, q.y - 7, 18, 14); } for (const p of c.poly) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 6.3); g.fill(); } continue; }
    if (c.kind === "temple") { roundPath(g, c.poly, 1.5); g.fillStyle = "#a49d90"; g.fill(); if (!(C.buildings ?? []).some(b => b.tag === "great")) { const q = centroid(c.poly); g.fillStyle = "#6a7080"; g.fillRect(q.x - 6, q.y - 10, 12, 20); g.fillRect(q.x - 10, q.y - 4, 20, 6); } }
  }
  paintHouses(g, C, P);
  for (const q of C.props ?? []) {
    if (q.k === "crate") { g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = "#9a7444"; g.fillRect(-0.55, -0.55, 1.1, 1.1); g.strokeStyle = "#5a4024"; g.lineWidth = 0.12; g.strokeRect(-0.55, -0.55, 1.1, 1.1); g.restore(); }
    else if (q.k === "barrel") { g.fillStyle = "#7a5432"; g.beginPath(); g.arc(q.x, q.y, 0.48, 0, 6.3); g.fill(); g.strokeStyle = "#4a3220"; g.lineWidth = 0.1; g.stroke(); }
    else if (q.k === "timber") { g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = "#a07a4c"; for (let i = 0; i < 3; i++) g.fillRect(-1.6, -0.6 + i * 0.42, 3.2, 0.32); g.restore(); }
    else if (q.k === "stall") { const cols = ["#b83c3c", "#3c6cb8", "#d8b040", "#3c9a5c", "#e8e0d0", "#8a4cb0"]; g.save(); g.translate(q.x, q.y); g.rotate(q.a); g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(-0.9, -0.6, 2, 1.5); g.fillStyle = cols[q.c]; g.fillRect(-1.1, -0.8, 2.2, 1.6); g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(-1.1, -0.8, 2.2, 0.35); g.restore(); }
    else if (q.k === "well") { g.fillStyle = "#7a7a78"; g.beginPath(); g.arc(q.x, q.y, 2.2, 0, 6.3); g.fill(); g.fillStyle = "#3f6a80"; g.beginPath(); g.arc(q.x, q.y, 1.4, 0, 6.3); g.fill(); }
  }
  // the real buildings (they can be built with their rooms): in the preview a plain roof; the map built paints their own roofs over it
  if (!realRoofs) for (const b of C.buildings ?? []) { g.fillStyle = b.roofStyle === "tile" ? "#a8523a" : b.roofStyle === "thatch" ? "#b8995a" : b.roofStyle === "shake" ? "#705438" : "#5c6474";
    for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x]) g.fillRect(b.x + x, b.y + y, 1.03, 1.03); }
  // the cliff: its face of rock along the foot of the high ground, the road climbing it to the castle
  if (cl) { const tx = -cl.uy, ty = cl.ux, RF = rng(`${C.seed}:cliff`), at = k => ({ x: cl.x0 + tx * k, y: cl.y0 + ty * k });
    // the face: from its foot (a straight line, where the city stops) up to a broken top edge, crags jutting out; shadow cast below the foot
    const top = []; let off = 6; for (let k = -900; k <= 900; k += 3) { off = Math.max(3, Math.min(12, off + (RF() - 0.5) * 5)); const q = at(k); top.push({ x: q.x - cl.ux * off, y: q.y - cl.uy * off, off }); }
    const A = at(-900), B = at(900);
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(B.x + cl.ux * 6, B.y + cl.uy * 6); g.lineTo(A.x + cl.ux * 6, A.y + cl.uy * 6); g.closePath();
    const sg = g.createLinearGradient(cl.x0, cl.y0, cl.x0 + cl.ux * 6, cl.y0 + cl.uy * 6); sg.addColorStop(0, "rgba(10,12,16,.38)"); sg.addColorStop(1, "rgba(10,12,16,0)"); g.fillStyle = sg; g.fill();
    g.beginPath(); g.moveTo(A.x, A.y); for (const p of top) g.lineTo(p.x, p.y); g.lineTo(B.x, B.y); g.closePath();
    const fg = g.createLinearGradient(cl.x0 - cl.ux * 10, cl.y0 - cl.uy * 10, cl.x0, cl.y0); fg.addColorStop(0, "#857d70"); fg.addColorStop(1, "#4b463f"); g.fillStyle = fg; g.fill();
    g.lineCap = "round"; g.lineWidth = 0.45; // the strata and the cracks running down the face
    for (let i = 0; i < top.length - 1; i++) { const p = top[i]; for (let n = 0; n < 3; n++) { const f = RF(), x = p.x + (top[i + 1].x - p.x) * f, y = p.y + (top[i + 1].y - p.y) * f, l = p.off * (0.5 + RF() * 0.5);
      g.strokeStyle = RF() < 0.5 ? "rgba(35,32,28,.55)" : "rgba(160,152,138,.45)"; g.beginPath(); g.moveTo(x, y); g.lineTo(x + cl.ux * l + tx * (RF() - 0.5) * 1.5, y + cl.uy * l + ty * (RF() - 0.5) * 1.5); g.stroke(); } }
    g.beginPath(); top.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.strokeStyle = "rgba(225,220,205,.75)"; g.lineWidth = 1; g.stroke(); // lit lip
    for (let k = -900; k < 900; k += 2.2) { if (RF() < 0.55) continue; const q = at(k + RF() * 2); if (q.x < -5 || q.y < -5 || q.x > C.cols + 5 || q.y > C.rows + 5) continue; // fallen rock at the foot
      const r = 0.5 + RF() * 1.3, x = q.x + cl.ux * (0.6 + RF() * 3), y = q.y + cl.uy * (0.6 + RF() * 3);
      g.fillStyle = "rgba(0,0,0,.25)"; g.beginPath(); g.arc(x + 0.3, y + 0.35, r, 0, 6.3); g.fill(); g.fillStyle = RF() < 0.5 ? "#8e897e" : "#a39d90"; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
    g.lineCap = "round"; }
  if (C.ramp) { linePath(g, C.ramp); g.strokeStyle = "#6e6a62"; g.lineWidth = 6; g.stroke(); linePath(g, C.ramp); g.strokeStyle = P.road; g.lineWidth = 4.4; g.stroke(); }
  // the wall, its towers and gates
  if (C.wall) { g.strokeStyle = "#86827a"; g.lineWidth = 3; g.lineCap = "round"; for (const s of C.wall.segs) { g.beginPath(); g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); g.stroke(); }
    for (const t of C.wall.towers) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 6.3); g.fill(); }
    for (const gt of C.wall.gates) { const ux = Math.cos(gt.a), uy = Math.sin(gt.a); g.fillStyle = "#4f5462"; g.save(); g.translate(gt.x, gt.y); g.rotate(gt.a); g.fillRect(-4, -4.5, 8, 9); g.restore();
      for (const s of [-1, 1]) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(gt.x - uy * 5 * s, gt.y + ux * 5 * s, 3.6, 0, 6.3); g.fill(); } } }
  if (labels) paintLabels(g, C, px);
}

/**
 * The walls of a part of a grand city (R: { x, y, w, h } in squares), for a scene at full size: round every house (a door in the middle of
 * its front, on the street), and the city wall (open at its gates). The important buildings get theirs from the town builder.
 * Returns [{ x1, y1, x2, y2, door }] in squares.
 */
export function cityWalls(C, R) {
  const out = [], inR = (x, y) => x >= R.x - 1 && y >= R.y - 1 && x <= R.x + R.w + 1 && y <= R.y + R.h + 1;
  const seg = (p, q, door = false) => { if (inR(p.x, p.y) || inR(q.x, q.y)) out.push({ x1: p.x, y1: p.y, x2: q.x, y2: q.y, door }); };
  for (const h of C.houses ?? []) {
    if (!inR(h.x, h.y)) continue;
    const nx = -h.uy, ny = h.ux, a = h.w / 2, b = h.d / 2, at = (p, q) => ({ x: h.x + h.ux * p + nx * q, y: h.y + h.uy * p + ny * q });
    const c = [at(-a, -b), at(a, -b), at(a, b), at(-a, b)], fq = h.fs * b; // (fq: the front's side)
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4], front = i === (h.fs < 0 ? 0 : 2);
      if (!front || h.w < 2.6) { seg(p, q); continue; }
      // the front: wall, a door five feet wide in the middle, wall
      const m = h.fs < 0 ? [at(-0.5, fq), at(0.5, fq)] : [at(0.5, fq), at(-0.5, fq)];
      seg(p, m[0]); seg(m[0], m[1], true); seg(m[1], q); }
  }
  for (const s of C.wall?.segs ?? []) { // the city wall, as a line down its middle, open where a gate is
    let p = s.a, q = s.b; const L = Math.hypot(q.x - p.x, q.y - p.y); if (L < 0.5) continue;
    const ux = (q.x - p.x) / L, uy = (q.y - p.y) / L, gate = v => (C.wall.gates ?? []).some(g => Math.hypot(g.x - v.x, g.y - v.y) < 0.5);
    if (gate(p)) p = { x: p.x + ux * 3, y: p.y + uy * 3 }; if (gate(q)) q = { x: q.x - ux * 3, y: q.y - uy * 3 };
    if (Math.hypot(q.x - p.x, q.y - p.y) > 0.5) seg(p, q);
  }
  return out;
}

/** A tree from above: a round crown (an oak), a pine's star, a palm's fronds, a willow's soft crown. */
function paintTree(g, t, P) {
  const k = t.k ?? "oak";
  g.fillStyle = "rgba(0,0,0,.2)"; g.beginPath(); g.arc(t.x + t.r * 0.25, t.y + t.r * 0.3, t.r * (k === "palm" ? 0.7 : 1), 0, 6.3); g.fill();
  if (k === "pine") { g.fillStyle = P.snow ? "#3a5244" : "#2f4a2c"; g.beginPath(); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, r = i % 2 ? t.r * 0.55 : t.r; i ? g.lineTo(t.x + Math.cos(a) * r, t.y + Math.sin(a) * r) : g.moveTo(t.x + r, t.y); } g.closePath(); g.fill();
    if (P.snow) { g.fillStyle = "rgba(240,244,248,.7)"; g.beginPath(); g.arc(t.x - t.r * 0.2, t.y - t.r * 0.2, t.r * 0.4, 0, 6.3); g.fill(); } return; }
  if (k === "palm") { g.strokeStyle = "#5f9440"; g.lineWidth = t.r * 0.28; g.lineCap = "round"; g.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + t.x; g.moveTo(t.x, t.y); g.lineTo(t.x + Math.cos(a) * t.r, t.y + Math.sin(a) * t.r); } g.stroke(); g.fillStyle = "#6e5a38"; g.beginPath(); g.arc(t.x, t.y, t.r * 0.16, 0, 6.3); g.fill(); return; }
  g.fillStyle = k === "willow" ? "#56703a" : "#3a5e2e"; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 6.3); g.fill();
  g.fillStyle = "rgba(255,250,200,.12)"; g.beginPath(); g.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.5, 0, 6.3); g.fill();
}
/** a kind of ship, by weight: [[kind, weight], ...] */
function pickKind(R, list) { let r = R() * list.reduce((a, q) => a + q[1], 0); for (const [k, w] of list) if ((r -= w) <= 0) return k; return list[0][0]; }
/** do two boxes (centre x, y, turned a, len along, w across) come within m of each other? (separating axes) */
function boxHit(p, q, m = 0) {
  const axes = [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2], half = (b, ax) => Math.abs(Math.cos(ax - b.a)) * b.len / 2 + Math.abs(Math.sin(ax - b.a)) * b.w / 2;
  return axes.every(ax => Math.abs((q.x - p.x) * Math.cos(ax) + (q.y - p.y) * Math.sin(ax)) < half(p, ax) + half(q, ax) + m);
}
/** the harbour ship at a point of the map, if any: { ship, i } */
export function shipAt(C, fx, fy) {
  const list = C?.ships ?? [];
  for (let i = list.length - 1; i >= 0; i--) { const s = list[i], dx = fx - s.x, dy = fy - s.y, u = dx * Math.cos(s.a) + dy * Math.sin(s.a), v = -dx * Math.sin(s.a) + dy * Math.cos(s.a);
    if (Math.abs(u) <= s.len / 2 && Math.abs(v) <= s.w / 2 + 0.4) return s; }
  return null;
}
/** A ship from above: a pointed hull, its deck, a mast or two; under sail, the sails across it. */
function paintShip(g, s) {
  const L = s.len / 2, w = s.w / 2, hull = ["#6a4a2e", "#5a3e26", "#7a5636", "#4e3a2a"][s.c];
  g.save(); g.translate(s.x, s.y); g.rotate(s.a);
  const shape = () => { g.beginPath(); g.moveTo(L, 0); g.quadraticCurveTo(L * 0.5, -w * 1.05, -L * 0.2, -w); g.lineTo(-L, -w * 0.8); g.lineTo(-L, w * 0.8); g.lineTo(-L * 0.2, w); g.quadraticCurveTo(L * 0.5, w * 1.05, L, 0); g.closePath(); };
  g.fillStyle = "rgba(0,0,0,.3)"; g.translate(0.5, 0.6); shape(); g.fill(); g.translate(-0.5, -0.6);
  shape(); g.fillStyle = hull; g.fill(); g.save(); g.scale(0.82, 0.72); shape(); g.fillStyle = "#a8865a"; g.fill(); g.restore();
  g.strokeStyle = "rgba(60,40,20,.5)"; g.lineWidth = 0.1; g.beginPath(); for (let x = -L * 0.8; x < L * 0.6; x += 0.7) { g.moveTo(x, -w * 0.6); g.lineTo(x, w * 0.6); } g.stroke();
  const masts = SHIP_KINDS[s.kind]?.masts.map(f => -L + f * s.len) ?? (s.len > 13 ? [L * 0.2, -L * 0.35] : [L * 0.05]);
  for (const m of masts) { if (s.sail) { g.fillStyle = "rgba(236,228,206,.92)"; g.fillRect(m - 0.5, -w * 1.5, 1.2, w * 3); } g.fillStyle = "#3e2c1c"; g.beginPath(); g.arc(m, 0, 0.45, 0, 6.3); g.fill(); }
  g.restore();
}

/** The houses' roofs: a gable roof on each, its two slopes lit and shaded from the top left, the ridge along its long way; flat roofs in the desert. */
const ROOF_COLS = {
  temperate: { def: ["#9c4a32", "#a85a3a", "#8e4b33", "#94633f", "#7f4a38", "#a0563c"], noble: ["#5c6474", "#66707e", "#525a68"], poor: ["#8a6a44", "#9a7a50", "#7a5e3c", "#86643e"], docks: ["#6a6058", "#5c6068", "#77655a", "#6e5a48"], trades: ["#8a5a3c", "#7c6450", "#965c3c", "#6e6a70"] },
  desert: { def: ["#d2b48a", "#c9a77a", "#dcc29a", "#bf9c70"] }, snow: { def: ["#e6eaee", "#dde3e8", "#eef1f4"] }, tropical: { def: ["#b8995a", "#a88a4e", "#c4a466", "#9a7c46"] },
  mountain: { def: ["#5c6474", "#6a6e78", "#555c6a", "#766a5c"] }, swamp: { def: ["#8a7a52", "#7a6a48", "#96865c"] }
};
function paintHouses(g, C, P) {
  const cl = ROOF_COLS[C.climate] ?? ROOF_COLS.temperate, flat = C.climate === "desert", R = rng(`${C.seed}:roofs`);
  const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, gg = (n >> 8) & 255, b = n & 255, m = v => Math.max(0, Math.min(255, Math.round(v * f))); return `rgb(${m(r)},${m(gg)},${m(b)})`; };
  g.lineJoin = "miter";
  for (const h of C.houses ?? []) {
    const list = cl[h.big ? "noble" : h.ward] ?? cl.def, col = list[Math.floor(R() * list.length)], f = 0.9 + R() * 0.2;
    g.save(); g.translate(h.x, h.y); g.transform(h.ux, h.uy, -h.uy, h.ux, 0, 0);
    const a = h.w / 2, b = h.d / 2;
    g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(-a + 0.35, -b + 0.35, h.w, h.d); // (its shadow)
    if (flat) { g.fillStyle = shade(col, f); g.fillRect(-a, -b, h.w, h.d); g.fillStyle = shade(col, f * 1.08); g.fillRect(-a + 0.45, -b + 0.45, h.w - 0.9, h.d - 0.9); g.strokeStyle = shade(col, 0.6); g.lineWidth = 0.12; g.strokeRect(-a, -b, h.w, h.d); g.restore(); continue; }
    // the ridge along its long way; which slope faces the light (from the top left of the map)
    const along = h.w >= h.d, lx = -0.7071, ly = -0.7071, nx = along ? -h.uy : h.ux, ny = along ? h.ux : h.uy, lit = nx * lx + ny * ly > 0 ? -1 : 1; // (lit: which half is lit: -1 the low side)
    g.fillStyle = shade(col, f * 1.12); if (along) g.fillRect(-a, lit < 0 ? -b : 0, h.w, b); else g.fillRect(lit < 0 ? -a : 0, -b, a, h.d);
    g.fillStyle = shade(col, f * 0.82); if (along) g.fillRect(-a, lit < 0 ? 0 : -b, h.w, b); else g.fillRect(lit < 0 ? 0 : -a, -b, a, h.d);
    g.strokeStyle = shade(col, 0.55); g.lineWidth = 0.14; g.beginPath(); if (along) { g.moveTo(-a, 0); g.lineTo(a, 0); } else { g.moveTo(0, -b); g.lineTo(0, b); } g.stroke();
    g.strokeStyle = "rgba(30,18,10,.6)"; g.lineWidth = 0.12; g.strokeRect(-a, -b, h.w, h.d);
    if (h.w * h.d > 22 && R() < 0.35) { g.fillStyle = "#6e665e"; g.fillRect(along ? a * (R() - 0.5) : -0.4, along ? -0.4 : b * (R() - 0.5), 0.8, 0.8); } // a chimney
    g.restore();
  }
}

/** The names, as tags: big for a ward, small for a gate or a square. px: the size of a screen pixel in squares. */
export function paintLabels(g, C, px) {
  g.textAlign = "center"; g.textBaseline = "middle";
  for (const p of C.places) {
    if (p.kind === "ward") { const fs = Math.max(7, 22 * px); g.font = `700 ${fs}px Signika, sans-serif`; g.lineWidth = fs * 0.22; g.strokeStyle = "rgba(25,20,15,.85)"; g.strokeText(p.text.toUpperCase(), p.x, p.y); g.fillStyle = "#fff6e0"; g.fillText(p.text.toUpperCase(), p.x, p.y); continue; }
    const fs = Math.max(3.2, 11 * px); g.font = `600 ${fs}px sans-serif`; const w = g.measureText(p.text).width + fs * 0.8, h = fs * 1.5;
    g.fillStyle = p.kind === "gate" ? "rgba(40,44,56,.85)" : "rgba(20,20,20,.78)"; g.fillRect(p.x - w / 2, p.y - h / 2, w, h); g.fillStyle = "#fff"; g.fillText(p.text, p.x, p.y + fs * 0.05);
  }
}
function bbox(P) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; }
