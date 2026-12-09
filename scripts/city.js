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
import { hash01 } from "./layout.js";

export const GRAND = { cols: 560, rows: 420 };

/** The kinds of ward, what each is called, and how its blocks are cut: amax (squares) is the biggest a block may be, grid: ruled. */
export const WARD_KINDS = {
  market: { name: "Market Ward", amax: 500 },
  castle: { name: "Castle Ward", amax: 600 },
  temple: { name: "Temple Ward", amax: 650 },
  noble: { name: "Noble Ward", amax: 1300 },
  trades: { name: "Trades Ward", amax: 700, grid: true },
  docks: { name: "Dock Ward", amax: 600 },
  poor: { name: "Poor Ward", amax: 380 },
  homes: { name: "Ward", amax: 600 },
  dead: { name: "City of the Dead" },
  fields: { name: "Field Ward", amax: 2600 }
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
const ROAD_W = { avenue: 9, street: 4.2, lane: 2.4, alley: 1.6, wall: 3, ring: 3.4, quay: 5, river: 18, edge: 0, plaza: 2.2 }; // (a river: 10 squares of water and a street along each bank)
const half = t => (t == null ? 0 : typeof t === "number" ? ROAD_W.street / 2 : (ROAD_W[t] ?? 0) / 2);

/**
 * Plan a grand city. o: { water: none|river|coast|bay, climate, walls, seed } (the town builder's options; those it has no use for
 * are left alone). Returns a plan the town builder shows and builds like a town's (grand: true).
 */
export function makeCity(seed, o = {}) {
  const R = rng(`${seed}:grand`), { cols, rows } = GRAND, W = cols, H = rows;
  const water = ["river", "coast", "bay"].includes(o.water) ? o.water : "none", walled = o.walls !== false;
  // ---- the sea: along one side (the south or north), its shore a gentle wave; a bay bites deeper into the land ----
  let sea = null;
  if (water === "coast" || water === "bay") {
    const sd = R() < 0.5 ? 1 : -1, base = sd > 0 ? H * 0.74 : H * 0.26, P = R.int(160, 260), ph = R() * 6.28, A = R.int(8, 18);
    const bx = W * (0.35 + R() * 0.3), bw = W * 0.22, bd = water === "bay" ? H * 0.16 : 0;
    const line = x => base + sd * A * Math.sin((x * 6.283) / P + ph) - sd * bd * Math.exp(-(((x - bx) / bw) ** 2));
    sea = { side: sd, line, pts: Array.from({ length: Math.ceil(W / 4) + 1 }, (_, i) => ({ x: i * 4, y: line(i * 4) })) };
  }
  const wet = (x, y) => !!sea && (sea.side > 0 ? y > sea.line(x) : y < sea.line(x));
  // ---- the outline the city grew to: an oval that bulges and dips, pushed down to the shore if there is one ----
  const cx = W / 2 + (R() - 0.5) * W * 0.06, cy0 = H / 2 + (R() - 0.5) * H * 0.06, cy = sea ? cy0 + sea.side * H * 0.06 : cy0;
  const rx = W * 0.4, ry = H * (sea ? 0.36 : 0.38), harm = [2, 3, 4, 5].map(k => ({ k, a: (R() * 0.16) / (0.6 + k * 0.4), ph: R() * 6.283 }));
  const inBlob = (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, t = Math.atan2(dy, dx), f = 1 + harm.reduce((a, h) => a + h.a * Math.cos(h.k * t + h.ph), 0); return Math.hypot(dx, dy) < f; };
  // ---- points the wards grow round: closer together inside the city, scattered outside (they only bound it) ----
  const pts = [], minIn = 54, minOut = 96;
  for (let k = 0; k < 6000 && pts.length < 400; k++) {
    const x = 4 + R() * (W - 8), y = 4 + R() * (H - 8), inside = inBlob(x, y) && !wet(x, y), m = inside ? minIn : minOut;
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
  for (let it = 0; it < 2; it++) { pts.forEach((p, i) => { if (p.in && cells[i].length) { const c = centroid(cells[i]); if (inBlob(c.x, c.y) && !wet(c.x, c.y)) { p.x = c.x; p.y = c.y; } } }); cells = cellsOf(); }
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
  for (const e of E.values()) { const j = e.cells[0].j; e.kind = e.cells.length > 1 ? "street" : isSea(j) ? "quay" : "wall"; e.len = Math.hypot(e.a.x - e.b.x, e.a.y - e.b.y); }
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
  const market = byC[0]; kind.set(market, "market");
  // the docks: every ward on the water; the castle: on the edge, away from the docks (on the highest ground, where there is a hill)
  if (sea) for (const i of city) if (onSea(i)) kind.set(i, "docks");
  const free = () => city.filter(i => !kind.has(i));
  const far = (i, from) => Math.hypot(cen(i).x - from.x, cen(i).y - from.y);
  const castle = free().filter(onEdge).sort((a, b) => (sea ? -Math.abs(cen(a).y - sea.line(cen(a).x)) + Math.abs(cen(b).y - sea.line(cen(b).x)) : R() - 0.5))[0];
  if (castle != null) kind.set(castle, "castle");
  const castleC = castle != null ? cen(castle) : { x: cx, y: cy };
  // the rich round the castle; the temples by the market; the trades between the market and the docks or gates; the poor at the
  // edge by the docks; the dead and the fields at the edge, away from the market
  for (const j of castle != null ? nbs(castle) : []) if (isIn(j) && !kind.has(j) && R() < 0.8) kind.set(j, "noble");
  const tc = free().filter(i => nbs(market).includes(i)).sort(() => R() - 0.5)[0]; if (tc != null) kind.set(tc, "temple");
  const edgeFree = () => free().filter(onEdge).sort((a, b) => far(b, castleC) - far(a, castleC));
  const dead = edgeFree().filter(i => !onSea(i))[0]; if (dead != null) kind.set(dead, "dead");
  const nf = city.length > 26 ? 2 : 1; for (const i of edgeFree().filter(i => far(i, cen(market)) > rx * 0.55).slice(0, nf)) kind.set(i, "fields");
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
  if (walled) for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const v = wallV.filter(v => !isSeaCorner(v) && !onRiver(v)).sort((p, q) => Math.abs(angDiff(ang(p), a)) - Math.abs(angDiff(ang(q), a)))[0];
    if (v && Math.abs(angDiff(ang(v), a)) < 0.6 && !gates.some(g => g.v === v)) gates.push({ v, a, dir: { 0: "East", [Math.PI / 2]: "South", [Math.PI]: "West", [-Math.PI / 2]: "North" }[a] });
  }
  function isSeaCorner(v) { return [...v.nb].some(nk => eOf(v, V.get(nk)).kind === "quay") || wet(v.x, v.y); }
  function angDiff(p, q) { let d = p - q; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
  // ---- the avenues: from each gate to the market, the cheapest way along the ward edges (not along the wall or the river) ----
  // (an avenue crosses the river by a bridge, over the middle of one stretch of it; it may not run along the river or the wall)
  const mk = new Set(cells[market].map(p => vtx(p).k)), avenues = [], bridges = [];
  const avCost = e => (e.kind === "wall" || e.kind === "quay" ? Infinity : e.kind === "river" ? e.len * 2 + 60 : e.len * (e.kind === "avenue" ? 0.6 : 1));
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
  const tagOf = (i, C, a) => sideKind(i, C[a], C[(a + 1) % C.length]);
  const wardPoly = i => cells[i].map((p, a) => ({ x: p.x, y: p.y, t: tagOf(i, cells[i], a) }));
  // (a side on the wall: the wall's own width and the street inside it)
  const w0 = t => (t === "wall" ? half("wall") + ROAD_W.ring : half(t));
  const split = (P, amax, grid, dir, depth, out, BR) => {
    const A = Math.abs(area(P));
    if (A <= amax || depth > 12) { out.push(P); return; }
    let d = grid ? dir : longWay(P); if (!grid) { const a = Math.atan2(d.y, d.x) + (BR() - 0.5) * 0.5; d = { x: Math.cos(a), y: Math.sin(a) }; }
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
    const dir = longWay(inner), cut0 = [];
    for (const pc of pieces) split(pc, spec.amax, !!spec.grid, dir, 0, cut0, BR);
    for (const b of cut0) { const bi = inset(b, t => (t === "plaza" ? 0 : half(t))); if (!bi) continue; const a = Math.abs(area(bi));
      if (a < 30) { if (K !== "fields") greens.push({ ward: i, poly: bi, kind: "yard" }); continue; }
      blocks.push({ ward: i, kind: K === "fields" && a > 400 ? "field" : K, poly: bi });
    }
  }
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
  for (const w of wards) { if (w.kind === "homes") w.name = `${dirName(w.x, w.y)} Ward`; else if (count[w.name] > 1) w.name = `${dirName(w.x, w.y)} ${w.name}`; }
  // still the same name (two in the same part of the city): named by where each lies from the others of that name
  const groups = {}; for (const w of wards) (groups[w.name] ??= []).push(w);
  for (const [nm, G] of Object.entries(groups)) { if (G.length < 2) continue; const base = WARD_KINDS[G[0].kind].name, mx = G.reduce((a, w) => a + w.x, 0) / G.length, my = G.reduce((a, w) => a + w.y, 0) / G.length;
    const wide = Math.max(...G.map(w => Math.abs(w.x - mx))) >= Math.max(...G.map(w => Math.abs(w.y - my)));
    const tags = G.length === 2 ? (wide ? ["West", "East"] : ["Upper", "Lower"]) : ["First", "Second", "Third", "Fourth", "Fifth"];
    [...G].sort((a, b) => (wide ? a.x - b.x : a.y - b.y)).forEach((w, k) => { w.name = G[0].kind === "homes" ? `${tags[k]} ${nm}` : `${tags[k]} ${base}`; }); }
  const c2 = {}; for (const w of wards) c2[w.name] = (c2[w.name] ?? 0) + 1; const k2 = {};
  for (const w of wards) if (c2[w.name] > 1) { k2[w.name] = (k2[w.name] ?? 0) + 1; if (k2[w.name] > 1) w.name = `${w.name} ${k2[w.name]}`; }
  // ---- the wall: every ward edge on the outside, towers at the corners, a gatehouse at each gate; roads out from the gates ----
  const wallSegs = [...E.values()].filter(e => e.kind === "wall").map(e => ({ a: { x: e.a.x, y: e.a.y }, b: { x: e.b.x, y: e.b.y } }));
  const towers = walled ? wallV.filter(v => !gates.some(g => g.v === v)).map(v => ({ x: v.x, y: v.y, r: 3.2 })) : [];
  const roadsOut = gates.map(g => { const RR = rng(`${seed}:road:${g.dir}`), o = [{ x: g.v.x, y: g.v.y }]; let x = g.v.x, y = g.v.y, a = Math.atan2(g.v.y - cy, g.v.x - cx);
    for (let k = 0; k < 80 && x > -10 && y > -10 && x < W + 10 && y < H + 10; k++) { a += (RR() - 0.5) * 0.22; x += Math.cos(a) * 12; y += Math.sin(a) * 12; if (wet(x, y)) break; o.push({ x, y }); } return { pts: o, w: 5 }; });
  // ---- outside: fields along the roads and round the wall, woods further out ----
  const fields = [], FR = rng(`${seed}:fields`);
  cells.forEach((C, i) => { if (isIn(i) || isSea(i) || !C.length || pts[i].far) return;
    const touch = nbs(i).some(isIn), c = centroid(C), road = roadsOut.some(r => r.pts.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 60));
    if (!(touch && FR() < 0.75) && !(road && FR() < 0.6)) return; const inner = inset(C.map(p => ({ ...p, t: "lane" })), half); if (!inner) return;
    const parts = []; split(inner, 900, false, longWay(inner), 0, parts, FR);
    for (const f of parts) { const fi = inset(f, () => 0.8); if (fi && !fi.some(p => wet(p.x, p.y))) fields.push({ poly: fi, crop: FR.int(0, 3) }); } });
  const trees = []; for (let k = 0; k < 900; k++) { const x = R() * W, y = R() * H; if (inBlob(x, y) || wet(x, y)) continue; if (fields.some(f => pipXY(f.poly, x, y))) continue; if (roadsOut.some(r => r.pts.some(p => Math.hypot(p.x - x, p.y - y) < 6))) continue; trees.push({ x, y, r: 2 + R() * 2.5 }); }
  // ---- names on the map ----
  const places = wards.map(w => ({ x: w.x, y: w.y, text: w.name, kind: "ward" }));
  for (const g of gates) places.push({ x: g.v.x, y: g.v.y, text: `${g.dir} Gate`, kind: "gate" });
  for (const b of bridges) places.push({ x: b.x, y: b.y - 6, text: "Bridge", kind: "bridge" });
  for (const p of plazas) { const c = centroid(p.poly); places.push({ x: c.x, y: c.y + 6, text: "The Market", kind: "market" }); }
  for (const c of closes) if (c.kind !== "dead") { const q = centroid(c.poly); places.push({ x: q.x, y: q.y + 4, text: c.kind === "castle" ? "Castle" : "Great Temple", kind: c.kind }); }
  // a ward's name above its square, castle or temple, so the two names do not sit on each other
  for (const w of wards) if (["market", "castle", "temple"].includes(w.kind)) { w.y -= 22; places.find(p => p.text === w.name).y = w.y; }
  const cityPolys = city.map(i => cells[i]);
  return { grand: true, seed: String(seed), size: "grand", cols, rows, climate: o.climate ?? "temperate", water, walled,
    sea, river, cityPolys, blocks, plazas, greens, closes, wards, wall: walled ? { segs: wallSegs, towers, gates: gates.map(g => ({ x: g.v.x, y: g.v.y, dir: g.dir, a: Math.atan2(g.v.y - cy, g.v.x - cx) })) } : null,
    roadsOut, fields, trees, places, bridges: bridges.map(({ x, y, a }) => ({ x, y, a })), avenues: avenues.map(P => P.map(v => ({ x: v.x, y: v.y }))),
    // (what the town builder looks for in a town's plan)
    buildings: [], missing: [], yards: [], roads: [], squares: [], extras: [], grid: new Uint8Array(cols * rows) };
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

/** The colours of the city's own ground: cobbles, the plaza, the blocks of each kind of ward (until they are filled with houses). */
const BLOCK_TINT = { market: "#9c5a40", castle: "#7d6a5a", temple: "#8c6a58", noble: "#8a5644", trades: "#946048", docks: "#7f6450", poor: "#8f6a4c", homes: "#99603f", fields: "#8a6646" };

/**
 * Paint a grand city on a 2D context whose units are squares (the caller sets the scale). pal: the climate's colours (TOWN_PAL).
 */
export function paintCity(g, C, pal, { labels = true, px = 0.2 } = {}) {
  const P = pal;
  g.fillStyle = P.ground; g.fillRect(0, 0, C.cols, C.rows);
  const R = rng(`${C.seed}:paint`);
  for (let k = 0; k < C.cols * C.rows / 60; k++) { g.fillStyle = P.speck[k % P.speck.length]; g.fillRect(R() * C.cols, R() * C.rows, 1 + R() * 2, 1 + R() * 2); }
  // fields, the sea, the roads out, the river outside
  for (const f of C.fields) { const cr = P.crops[f.crop]; polyPath(g, f.poly); g.fillStyle = cr[0]; g.fill(); g.strokeStyle = cr[1]; g.lineWidth = 0.5; g.save(); g.clip();
    const c = centroid(f.poly), d = longWay(f.poly); g.beginPath(); for (let t = -80; t < 80; t += 2.2) { g.moveTo(c.x + d.x * -120 - d.y * t, c.y + d.y * -120 + d.x * t); g.lineTo(c.x + d.x * 120 - d.y * t, c.y + d.y * 120 + d.x * t); } g.stroke(); g.restore();
    polyPath(g, f.poly); g.strokeStyle = P.hedge; g.lineWidth = 0.7; g.stroke(); }
  const blue = P.snow ? "#9fbccb" : "#3f6a80";
  if (C.sea) { const s = C.sea, fy = s.side > 0 ? C.rows + 5 : -5; g.beginPath(); s.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.lineTo(C.cols + 5, fy); g.lineTo(-5, fy); g.closePath();
    g.fillStyle = blue; g.fill(); g.strokeStyle = "#d9c896"; g.lineWidth = 2.5; linePath(g, s.pts); g.stroke(); }
  g.lineCap = "round"; g.lineJoin = "round";
  for (const r of C.roadsOut) { linePath(g, r.pts); g.strokeStyle = P.road; g.lineWidth = r.w; g.stroke(); }
  if (C.river) { linePath(g, C.river.pts); g.strokeStyle = P.road; g.lineWidth = C.river.w + 3; g.stroke(); linePath(g, C.river.pts); g.strokeStyle = blue; g.lineWidth = C.river.w; g.stroke(); }
  for (const t of C.trees) { g.fillStyle = "#3a5e2e"; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 6.3); g.fill(); }
  // the city: all of it cobbles first (what is not a block is a street), then the river and quays, then the blocks
  g.fillStyle = P.road; for (const c of C.cityPolys) { polyPath(g, c); g.fill(); g.strokeStyle = P.road; g.lineWidth = 0.6; g.stroke(); }
  if (C.river) { linePath(g, C.river.inner ?? C.river.pts); g.strokeStyle = "#8d877c"; g.lineWidth = C.river.w + 1.4; g.stroke(); linePath(g, C.river.inner ?? C.river.pts); g.strokeStyle = blue; g.lineWidth = C.river.w - 1; g.stroke();
    for (const b of C.bridges ?? []) { g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.fillStyle = "#8d877c"; g.fillRect(-C.river.w / 2 - 3, -3, C.river.w + 6, 6); g.fillStyle = P.road; g.fillRect(-C.river.w / 2 - 3, -2.2, C.river.w + 6, 4.4); g.restore(); } }
  for (const p of C.plazas) { roundPath(g, p.poly, 3); g.fillStyle = "#a49d90"; g.fill(); }
  for (const q of C.greens) { roundPath(g, q.poly, 1.5); g.fillStyle = P.lawn; g.fill(); }
  for (const b of C.blocks) {
    roundPath(g, b.poly, b.kind === "field" ? 2 : 1.6);
    if (b.kind === "field") { g.fillStyle = P.crops[1][0]; g.fill(); g.strokeStyle = P.hedge; g.lineWidth = 0.6; g.stroke(); continue; }
    g.fillStyle = BLOCK_TINT[b.kind] ?? BLOCK_TINT.homes; g.fill(); g.strokeStyle = "rgba(40,25,15,.55)"; g.lineWidth = 0.5; g.stroke();
  }
  for (const c of C.closes) {
    if (c.kind === "dead") { roundPath(g, c.poly, 2); g.fillStyle = P.green; g.fill(); g.strokeStyle = "#8a857a"; g.lineWidth = 1.6; g.stroke();
      g.save(); roundPath(g, c.poly, 2); g.clip(); const RR = rng(`${C.seed}:graves`), bb = bbox(c.poly);
      for (let y = bb.y0 + 3; y < bb.y1; y += 3.2) for (let x = bb.x0 + 3; x < bb.x1; x += 2.6) { if (RR() < 0.12) { g.fillStyle = "#3a5e2e"; g.beginPath(); g.arc(x, y, 1.6, 0, 6.3); g.fill(); } else if (RR() < 0.8) { g.fillStyle = "#c9c4b8"; g.fillRect(x - 0.5, y - 0.35, 1, 0.7); } }
      g.restore(); continue; }
    if (c.kind === "castle") { roundPath(g, c.poly, 1); g.fillStyle = "#b4a688"; g.fill(); g.strokeStyle = "#86827a"; g.lineWidth = 2.4; g.stroke();
      const q = centroid(c.poly); g.fillStyle = "#5c6474"; g.fillRect(q.x - 9, q.y - 7, 18, 14); for (const p of c.poly) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 6.3); g.fill(); } continue; }
    if (c.kind === "temple") { roundPath(g, c.poly, 1.5); g.fillStyle = "#a49d90"; g.fill(); const q = centroid(c.poly); g.fillStyle = "#6a7080"; g.fillRect(q.x - 6, q.y - 10, 12, 20); g.fillRect(q.x - 10, q.y - 4, 20, 6); }
  }
  // the wall, its towers and gates
  if (C.wall) { g.strokeStyle = "#86827a"; g.lineWidth = 3; g.lineCap = "round"; for (const s of C.wall.segs) { g.beginPath(); g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); g.stroke(); }
    for (const t of C.wall.towers) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(t.x, t.y, t.r, 0, 6.3); g.fill(); }
    for (const gt of C.wall.gates) { const ux = Math.cos(gt.a), uy = Math.sin(gt.a); g.fillStyle = "#4f5462"; g.save(); g.translate(gt.x, gt.y); g.rotate(gt.a); g.fillRect(-4, -4.5, 8, 9); g.restore();
      for (const s of [-1, 1]) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(gt.x - uy * 5 * s, gt.y + ux * 5 * s, 3.6, 0, 6.3); g.fill(); } } }
  if (labels) paintLabels(g, C, px);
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
