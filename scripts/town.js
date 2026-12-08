/**
 * Towns and cities: a whole settlement seen from above, its streets, market and houses.
 *
 * Laid out the way real medieval towns grew or were planned: a main street that widens into the market place, long narrow plots
 * (burgage plots) along every street with the house on the street front and its garden or yard behind, back lanes along the ends
 * of the plots, and in a town or city a wall round it all with a gate on every road. A hamlet or village has a road or a crossroads
 * with a green, and fields round it. Every house is a real Map Builder building (the same seed gives the same rooms inside), turned
 * so its front door faces the street; any of them can be built with its rooms inside.
 *
 * One square is 5 feet, as in a building. makeTown() only plans; bakeTown() paints it (in the browser).
 */
import { makePlan, buildLayout, hash01 } from "./layout.js";
import { RECIPE_RESET } from "./recipes.js";

export const TOWN_SIZES = {
  hamlet: { name: "Hamlet", cols: 96, rows: 72, text: "a few houses on a road" },
  village: { name: "Village", cols: 136, rows: 100, text: "a crossroads with a green" },
  town: { name: "Town", cols: 176, rows: 132, text: "a market street, lanes and a wall" },
  city: { name: "City", cols: 230, rows: 176, text: "a big market, many streets, a wall" }
};
export const TOWN_TYPES = { cottage: "House", inn: "Inn", smithy: "Smithy", alchemist: "Apothecary", workshop: "Workshop", temple: "Temple", manor: "Manor", keep: "Keep" };

const FREE = 0, ROAD = 1, SQUARE = 2, WALL = 3, HOUSE = 4, YARD = 5, OUT = 6, BAILEY = 7, WATER = 8, BANK = 9, PARK = 10;
/** Quarters painted by hand (o.paint, one per square): a market, a rich quarter, a poor quarter, a park. */
export const DISTRICTS = { 1: "market", 2: "rich", 3: "poor", 4: "park" };

function rng(seed) {
  let st = Math.floor(hash01(String(seed)) * 4294967296) >>> 0;
  const R = () => { st = (st + 0x6D2B79F5) >>> 0; let t = st; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  R.int = (a, b) => a + Math.floor(R() * (b - a + 1));
  R.pick = a => a[Math.floor(R() * a.length)];
  return R;
}

/** The options a town building is made with (and built with later, so its rooms match its roof). */
export function townBuildingOpts(b) {
  return { ...RECIPE_RESET, levels: {}, levelSalt: {}, layout: "house", buildingType: b.type, rooms: b.rooms, cols: 40, rows: 30, floors: b.floors, basements: b.basements ?? 0,
    roof: true, roofStyle: b.roofStyle, windows: "some", footprint: "auto", floor: 0, ...(b.mirror ? { mirror: b.mirror } : {}) };
}

/** An inn has a cellar, a keep its undercroft. Measured with it, as a cellar can change where the doors go. */
const cellars = type => (type === "inn" || type === "keep" ? 1 : 0);

/** A building of the given kind, made and measured: where its walls are and which ways its doors face. */
function candidate(seed, type, rooms, floors) {
  const b = { type, rooms, floors, basements: cellars(type), roofStyle: "shingle" };
  const o = townBuildingOpts(b), plan = makePlan(seed, o), L = buildLayout(plan, o, seed);
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) if (L.type[y * L.cols + x]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, cells = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = L.type[(y + y0) * L.cols + x + x0] ? 1 : 0;
  // the front door: the first door out (the one into the room where business is done), and every side that has a door
  const sides = new Set((plan.exits ?? []).map(e => e.dir));
  return { seed, type, rooms, floors, w, h, x0, y0, pc: L.cols, pr: L.rows, cells, front: plan.exits?.[0]?.dir, sides };
}

/** The candidate turned (flipped) so a door faces `want`; null if it cannot be. */
function facing(c, want) {
  const opp = { N: "S", S: "N", E: "W", W: "E" };
  const order = c.front === want ? [""] : c.front === opp[want] ? [want === "N" || want === "S" ? "y" : "x"] : [];
  if (!order.length) { if (c.sides.has(want)) order.push(""); else if (c.sides.has(opp[want])) order.push(want === "N" || want === "S" ? "y" : "x"); }
  if (!order.length) return null;
  const m = order[0], w = c.w, h = c.h, cells = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells[y * w + x] = c.cells[(m.includes("y") ? h - 1 - y : y) * w + (m.includes("x") ? w - 1 - x : x)];
  // where the plan's own grid starts, relative to the walls, once flipped
  const x0 = m.includes("x") ? c.pc - (c.x0 + w) : c.x0, y0 = m.includes("y") ? c.pr - (c.y0 + h) : c.y0;
  return { ...c, mirror: m || undefined, cells, x0, y0 };
}

/**
 * Plan a town. o: { size: hamlet|village|town|city, walls: true|false|"auto" }
 * Returns { seed, size, cols, rows, grid, roads, squares, buildings, yards, wall, fields, trees }.
 */
export function makeTown(seed, o = {}) {
  const size = TOWN_SIZES[o.size] ? o.size : "village", Z = TOWN_SIZES[size], R = rng(`${seed}:town`);
  const cols = Z.cols, rows = Z.rows, G = new Uint8Array(cols * rows), at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? OUT : G[y * cols + x]);
  const fillR = (r, v) => { for (let y = Math.max(0, r.y); y < Math.min(rows, r.y + r.h); y++) for (let x = Math.max(0, r.x); x < Math.min(cols, r.x + r.w); x++) G[y * cols + x] = v; };
  const big = size === "town" || size === "city", walled = o.walls === "auto" || o.walls == null ? big : !!o.walls;
  const cx = Math.round(cols / 2 + (R() - 0.5) * cols * 0.08), cy = Math.round(rows / 2 + (R() - 0.5) * rows * 0.08);
  const roads = [], squares = [];
  /**
   * A street that is not ruled straight: short stretches of 10 to 20 squares, each nudged up to half its width from the last (so the
   * way stays open at every jog), and a joint over each jog so the corner is not a sharp step. `zero`: stretches kept on the line
   * (where it meets the market or a crossroads). dev(t): how far it may stray at t. Returns { segs, kind, x, y, w, h } (the line it follows).
   */
  const wavy = (ax, base, a0, a1, w, kind, dev, zero = []) => {
    const segs = [], ms = Math.max(1, w >> 1), inZero = t => zero.some(([p, q]) => t >= p && t < q);
    let off = 0, t = a0;
    while (t < a1) {
      let len = R.int(10, 20);
      const next = zero.map(([p]) => p).filter(p => p > t); if (next.length) len = Math.min(len, Math.min(...next) - t);
      if (inZero(t)) { const z = zero.find(([p, q]) => t >= p && t < q); len = z[1] - t; }
      len = Math.max(1, Math.min(len, a1 - t));
      const D = dev(t);
      let nxt = inZero(t) ? 0 : Math.max(-D, Math.min(D, off + R.int(-ms, ms)));
      if (Math.abs(nxt - off) > ms) { nxt = off + Math.sign(nxt - off) * ms; if (inZero(t)) len = Math.min(len, 3); } // ease back onto the line
      if (segs.length && nxt !== off) { const lo = Math.min(off, nxt), hi = Math.max(off, nxt); // the joint over the jog
        const jr = ax === "x" ? { x: t - 1, y: base + lo, w: 2, h: w + hi - lo } : { x: base + lo, y: t - 1, w: w + hi - lo, h: 2 }; roads.push({ ...jr, kind: "joint", base }); }
      off = nxt;
      const r = ax === "x" ? { x: t, y: base + off, w: len, h: w, kind, base } : { x: base + off, y: t, w, h: len, kind, base };
      roads.push(r); segs.push(r); t += len;
    }
    return ax === "x" ? { segs, kind, x: a0, y: base, w: a1 - a0, h: w } : { segs, kind, x: base, y: a0, w, h: a1 - a0 };
  };
  // the main road runs right through, east to west; a village or bigger has a road crossing it; the market is the main street
  // widened for a stretch beside the crossing (a town or city), or a green at the crossroads (a village)
  const mw = big ? 4 : 3, cw = mw - 1;
  const crossX = size === "hamlet" ? null : big ? cx + Math.round((R() - 0.5) * 16) : cx;
  let mx0 = cx, mx1 = cx;
  if (big) { const len = size === "city" ? 56 : 40, side = R() < 0.5 ? -1 : 1; mx0 = side < 0 ? crossX - 1 - len : crossX - 1 + cw; mx1 = mx0 + len; }
  const half = size === "city" ? 8 : 6;
  const wallLR = big ? [Math.max(6, cx - Math.round(cols * (size === "city" ? 0.42 : 0.4))), Math.min(cols - 6, cx + Math.round(cols * (size === "city" ? 0.42 : 0.4)))] : null;
  const outX = t => (wallLR ? t < wallLR[0] - 2 || t > wallLR[1] + 2 : Math.abs(t - cx) > (size === "hamlet" ? 32 : 48));
  // a river: across the main road, away from the market and the crossroads, as towns grew at a bridge or a ford. It bends gently;
  // one bridge carries the main road over it. rows[y] = [x0, x1): the water in that row.
  let river = null;
  if (o.water === "river") {
    const away = big ? (mx0 < crossX ? 1 : -1) : R() < 0.5 ? -1 : 1, from = crossX ?? cx;
    const rx = from + away * (size === "city" ? R.int(30, 44) : size === "town" ? R.int(24, 34) : size === "village" ? R.int(18, 26) : R.int(10, 18));
    const rw = { hamlet: 5, village: 5, town: 6, city: 8 }[size], A = big ? 2.5 : 4, P = R.int(50, 80), ph = R() * 6.28, rowsW = [], mid = [];
    const at0 = y => rx + A * Math.sin((y - cy) * 6.283 / P + ph) - A * Math.sin(ph);
    for (let y = 0; y <= rows; y++) mid.push(at0(y)); // the line it follows, for the painting
    for (let y = 0; y < rows; y++) { const xm = at0(y + 0.5); rowsW.push([Math.round(xm - rw / 2), Math.round(xm - rw / 2) + rw]); }
    let lo = 1e9, hi = -1e9; for (const [a, b] of rowsW) { lo = Math.min(lo, a); hi = Math.max(hi, b); }
    river = { rows: rowsW, mid, x: lo, w: hi - lo, rw, bridges: [] };
  }
  /** Where a row-band [y0, y1) meets the river, with a square of bank each side: [x0, x1), or null. */
  const wet = (y0, y1) => { if (!river) return null; let a = 1e9, b = -1e9; for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) { a = Math.min(a, river.rows[y][0]); b = Math.max(b, river.rows[y][1]); } return a > b ? null : [a - 1, b + 1]; };
  // the sea along one side (north or south, so the main road runs along the shore): a stone quay in front of the town, lined with
  // houses, the cross street running down to it, wooden jetties out into the water; outside the town the shore wanders, with a beach.
  // sea.side: 1 = the sea is to the south, -1 = to the north. Water is past edge(x) (a row number, a fraction).
  let sea = null;
  if (o.water === "coast") {
    const sd = R() < 0.5 ? 1 : -1, dep = size === "city" ? 21 : 22;
    const base = big ? (sd > 0 ? cy + half + dep : cy - half - dep - 3) : cy + sd * (size === "village" ? 26 : 18) + (sd < 0 ? -3 : 0); // where the quay's road runs
    const qy = sd > 0 ? base : base - 1, qx0 = big ? wallLR[0] + 2 : Math.max(2, (crossX ?? cx) - (size === "village" ? 40 : 26)), qx1 = big ? wallLR[1] - 2 : Math.min(cols - 2, (crossX ?? cx) + (size === "village" ? 40 : 26));
    const line = sd > 0 ? qy + 4 : qy, P = R.int(40, 70), ph = R() * 6.28;
    const edge = x => { const d = x < qx0 ? qx0 - x : x > qx1 ? x - qx1 : 0, k = Math.min(1, d / 10); return line + sd * k * (2.5 + 3.5 * Math.sin(x * 6.283 / P + ph)); };
    const pts = []; for (let x = 0; x <= cols; x++) pts.push(edge(x));
    sea = { side: sd, quay: { x: qx0, y: qy, w: qx1 - qx0, h: 4, kind: "quay" }, line, edge: pts, cell: x => edge(x + 0.5), piers: [], boats: [] };
  }
  const mainZero = [...(crossX != null ? [[crossX - 10, crossX + cw + 10]] : []), ...(big ? [[mx0 - 4, mx1 + 4]] : []), ...(river ? [[river.x - 6, river.x + river.w + 6]] : [])];
  const main = wavy("x", cy - (mw >> 1), 0, cols, mw, "main", t => (outX(t) ? 5 : size === "hamlet" || size === "village" ? 2 : 1), mainZero);
  let cross = null;
  if (crossX != null) {
    const outY = t => (big ? Math.abs(t - cy) > rows * 0.36 : Math.abs(t - cy) > 38);
    cross = wavy("y", crossX - 1, sea && sea.side < 0 ? sea.quay.y + 4 : 0, sea && sea.side > 0 ? sea.quay.y : rows, cw, "main", t => (outY(t) ? 4 : 1), [[cy - half - 6, cy + half + 6]]);
  }
  if (big) squares.push({ x: mx0, y: cy - half, w: mx1 - mx0, h: half * 2, kind: "market" });
  else if (size === "village") squares.push({ x: crossX - 9, y: cy - 7, w: 16 + cw, h: 14, kind: "green" });
  // quarters painted by hand
  const paint = o.paint && o.paint.length === cols * rows ? o.paint : null, dist = (x, y) => (paint && x >= 0 && y >= 0 && x < cols && y < rows ? paint[y * cols + x] : 0);
  if (paint) { // each patch painted as a market becomes a cobbled square, as big as the patch
    const seen = new Uint8Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) {
      if (paint[i] !== 1 || seen[i]) continue;
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; const st = [i]; seen[i] = 1;
      while (st.length) { const j = st.pop(), x = j % cols, y = (j / cols) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
        for (const k of [j - 1, j + 1, j - cols, j + cols]) if (k >= 0 && k < cols * rows && Math.abs((k % cols) - x) <= 1 && paint[k] === 1 && !seen[k]) { seen[k] = 1; st.push(k); } }
      if (x1 - x0 >= 5 && y1 - y0 >= 5) squares.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, kind: "market", painted: true });
    }
  }
  // back lanes along the ends of the plots, and side streets between them (a town or city)
  const lanes = [], depth = size === "city" ? 21 : 22;
  let wallBox = null, castle = null;
  if (big) {
    const rings = size === "city" ? 2 : 1, ys = [];
    for (const sd of [-1, 1]) { let y = sd < 0 ? cy - half - depth - 3 : cy + half + depth; for (let k = 0; k < rings; k++) { if (!sea || sea.side !== sd) ys.push(y); y += sd * (depth * 2 + 3); } }
    let top = Math.max(6, Math.min(...ys) - depth - 2), bot = Math.min(rows - 6, Math.max(...ys) + 3 + depth + 2);
    if (sea) { if (sea.side > 0) bot = sea.line + 3; else top = sea.line - 3; } // the wall runs down into the water and stops there
    wallBox = { x: wallLR[0], y: top, w: wallLR[1] - wallLR[0], h: bot - top };
    // lanes stop at the wall (they wander a square or two)
    for (const y of ys) lanes.push(wavy("x", y, wallBox.x + 2, wallBox.x + wallBox.w - 2, 3, "lane", () => 2, cross ? [[crossX - 6, crossX + cw + 6]] : []));
    // a lane ends at the river on either side (the one bridge is the main road's)
    if (river) for (const l of lanes) for (const r of [...l.segs]) {
      const wx = wet(r.y - 1, r.y + r.h + 1); if (!wx || r.x >= wx[1] || r.x + r.w <= wx[0]) continue;
      const e = r.x + r.w; r.w = Math.max(0, wx[0] - r.x);
      if (e > wx[1]) { const nr = { ...r, x: wx[1], w: e - wx[1] }; roads.push(nr); l.segs.push(nr); }
    }
    if (river) for (const r of roads) if (r.kind === "joint") { const wx = wet(r.y - 1, r.y + r.h + 1); if (wx && r.x < wx[1] + 1 && r.x + r.w > wx[0] - 1) r.w = 0; }
    if (sea) { roads.push(sea.quay); lanes.push({ segs: [sea.quay], kind: "quay" }); ys.push(sea.side > 0 ? sea.quay.y : sea.quay.y + 1); }
    for (const l of lanes) for (const r of l.segs) fillR(r, ROAD);
    for (const r of roads) fillR(r, ROAD);
    // side streets cross between the outermost lanes every 30 to 44 squares, from lane to lane
    const yTop = Math.min(...ys), yBot = Math.max(...ys) + 3;
    for (let x = wallBox.x + R.int(24, 34); x < wallBox.x + wallBox.w - 20; x += R.int(30, 44)) {
      if (Math.abs(x - crossX) < 16 || (x > mx0 - 4 && x < mx1 + 4)) continue; // not beside the cross street, nor into the market
      if (river && x + 3 > river.x - 6 && x < river.x + river.w + 6) continue; // nor along the river
      let a = yTop - 3; while (a < yTop + 4 && at(x + 1, a) !== ROAD) a++;
      let b = yBot + 3; while (b > yBot - 4 && at(x + 1, b - 1) !== ROAD) b--;
      if (b - a < 20) continue;
      wavy("y", x, a, b, 3, "street", () => 1, [[a, a + 4], [b - 4, b], [cy - half - 3, cy + half + 3]]);
    }
    // a city's castle: in a corner of the town wall, as the castles of walled towns were (Conwy, Caernarfon, the Norman borough castles),
    // cut off from the streets by its own curtain wall, a gatehouse facing into town, the keep at the far end of its bailey
    if (size === "city" && walled && (o.castle ?? true)) {
      const topSide = sea ? sea.side > 0 : R() < 0.5;
      const laneY = topSide ? ys.filter(y => y < cy).sort((p, q) => q - p)[0] : ys.filter(y => y > cy).sort((p, q) => p - q)[0]; // the lane nearest the middle
      // as far in as the first side street, if that leaves room enough, else the second (the first then stops at the castle)
      const sts = roads.filter(r => r.kind === "street"), lines = [...new Set(sts.map(r => r.base))].sort((p, q) => p - q);
      const edge = (lf, k) => { const L = lf ? lines : [...lines].reverse(); if (k >= L.length) return null; const xs = sts.filter(r => r.base === L[k]);
        return lf ? Math.min(...xs.map(r => r.x)) - 2 : Math.max(...xs.map(r => r.x + r.w)) + 2; };
      const width = (lf, e) => (e == null ? 0 : lf ? e - wallBox.x : wallBox.x + wallBox.w - e);
      const opts = [];
      for (const lf of [true, false]) for (const k of [0, 1]) { const e = edge(lf, k), wd = width(lf, e); if (wd >= 28 && wd <= 52 && !(river && (lf ? river.x - 3 < e : river.x + river.w + 3 > e))) opts.push({ lf, e, k }); }
      opts.sort((p, q) => p.k - q.k || R() - 0.5);
      const pick = opts[0], left = pick?.lf ?? R() < 0.5, sx = pick ? pick.e : left ? wallBox.x + 34 : wallBox.x + wallBox.w - 34;
      const x0 = left ? wallBox.x : sx, x1 = left ? sx : wallBox.x + wallBox.w;
      const y0 = topSide ? wallBox.y : laneY + 3 + 3, y1 = topSide ? laneY - 2 - 1 : wallBox.y + wallBox.h;
      if (x1 - x0 >= 24 && y1 - y0 >= 24) {
        const K = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        // the streets that ran there go
        for (const r of roads) {
          if (!(r.x < K.x + K.w && r.x + r.w > K.x && r.y < K.y + K.h && r.y + r.h > K.y)) continue;
          if (r.x >= K.x && r.x + r.w <= K.x + K.w) { // inside it across: cut it at the castle's edge, above or below
            if (topSide) { const e = r.y + r.h; r.y = Math.max(r.y, K.y + K.h); r.h = e - r.y; } else r.h = Math.min(r.y + r.h, K.y) - r.y;
            continue;
          }
          if (left) { const e = r.x + r.w; r.x = K.x + K.w; r.w = e - r.x; } else r.w = K.x - r.x;
        }
        for (let y = K.y; y < K.y + K.h; y++) for (let x = K.x; x < K.x + K.w; x++) G[y * cols + x] = BAILEY;
        // the curtain on the two sides facing the town (the town wall makes the other two), two squares thick
        const t2 = 2, cv = left ? K.x + K.w - t2 : K.x, ch = topSide ? K.y + K.h - t2 : K.y;
        for (let y = K.y; y < K.y + K.h; y++) for (let x = cv; x < cv + t2; x++) G[y * cols + x] = WALL;
        for (let y = ch; y < ch + t2; y++) for (let x = K.x; x < K.x + K.w; x++) G[y * cols + x] = WALL;
        // the gatehouse in the middle of the side toward the middle of town, and a way out to the lane
        const gw = 3, gx = K.x + Math.round(K.w / 2) - 1;
        for (let y = ch; y < ch + t2; y++) for (let x = gx; x < gx + gw; x++) G[y * cols + x] = BAILEY;
        const ry0 = topSide ? K.y + K.h : null; let way = null;
        if (topSide) { let e = ry0; while (e < ry0 + 8 && at(gx + 1, e) !== ROAD) e++; way = { x: gx, y: ry0, w: gw, h: e - ry0 }; }
        else { let e = K.y - 1; while (e > K.y - 8 && at(gx + 1, e) !== ROAD) e--; way = { x: gx, y: e + 1, w: gw, h: K.y - e - 1 }; }
        if (way.h > 0) roads.push({ ...way, kind: "street" });
        // the inside, less the walls (the town wall's and the curtain's)
        const ix0 = left ? K.x + 2 : K.x + t2, ix1 = left ? K.x + K.w - t2 : K.x + K.w - 2, iy0 = topSide ? K.y + 2 : K.y + t2, iy1 = topSide ? K.y + K.h - t2 : K.y + K.h - 2;
        const towers = [[cv + 1, topSide ? K.y + K.h - 1 : K.y + 1, 2.8], [cv + 1, topSide ? K.y + 1 : K.y + K.h - 1, 2.2], [left ? K.x + 1 : K.x + K.w - 1, ch + 1, 2.2], [gx - 0.6, ch + 1, 1.7], [gx + gw + 0.6, ch + 1, 1.7]].map(([x, y, r]) => ({ x, y, r }));
        castle = { ...K, front: topSide ? "S" : "N", inner: { x: ix0, y: iy0, w: ix1 - ix0, h: iy1 - iy0 }, gate: { x: gx, y: ch, w: gw, h: t2 }, towers, keep: null, well: { x: gx + 1.5, y: topSide ? iy1 - 6 : iy0 + 6 } };
      }
    }
  }
  if (sea && !big) {
    roads.push(sea.quay); lanes.push({ segs: [sea.quay], kind: "quay" });
    if (!cross) wavy("y", cx - 1, sea.side > 0 ? cy + 2 : sea.quay.y + 4, sea.side > 0 ? sea.quay.y : cy - 1, 3, "street", () => 1, []); // a hamlet: a way down to the water
  }
  // jetties out from the quay, a boat or two tied up at each, more lying off
  if (sea) {
    const q = sea.quay;
    for (let x = q.x + R.int(6, 12); x < q.x + q.w - 6; x += R.int(18, 28)) {
      if (cross && Math.abs(x - crossX) < 4) continue;
      const L = R.int(7, 12), p = { x, y: sea.side > 0 ? q.y + q.h : q.y - L, w: 2, h: L, kind: "pier" };
      roads.push(p); sea.piers.push(p);
      for (const dx of [-2.4, 3.4]) if (R() < 0.7) sea.boats.push({ x: x + dx, y: p.y + L * (0.35 + R() * 0.3), len: R.int(4, 6), w: 1.6, a: Math.PI / 2 });
    }
    for (let k = 0; k < cols / 30; k++) { const x = 4 + R() * (cols - 8), e = sea.cell(x | 0), y = e + sea.side * R.int(14, 30); if (y > 3 && y < rows - 3) sea.boats.push({ x, y, len: R.int(5, 8), w: 2, a: R() * 6.28 }); }
  }
  for (let i = roads.length; i--;) if (roads[i].w <= 0 || roads[i].h <= 0) roads.splice(i, 1);
  for (const r of roads) if (!castle || !(r.x < castle.x + castle.w && r.x + r.w > castle.x && r.y < castle.y + castle.h && r.y + r.h > castle.y)) fillR(r, ROAD);
  // a market painted by hand stays inside the wall, off the castle, on one side of the river
  for (let i = squares.length; i--;) { const q = squares[i]; if (!q.painted) continue;
    if (wallBox && walled) { const x0 = Math.max(q.x, wallBox.x + 3), y0 = Math.max(q.y, wallBox.y + 3), x1 = Math.min(q.x + q.w, wallBox.x + wallBox.w - 3), y1 = Math.min(q.y + q.h, wallBox.y + wallBox.h - 3); Object.assign(q, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); }
    const wx = wet(q.y, q.y + q.h); if (wx && q.x < wx[1] && q.x + q.w > wx[0]) { const lw = wx[0] - q.x, rw2 = q.x + q.w - wx[1]; if (lw >= rw2) q.w = lw; else { q.w = rw2; q.x = wx[1]; } }
    if (castle && q.x < castle.x + castle.w && q.x + q.w > castle.x && q.y < castle.y + castle.h && q.y + q.h > castle.y) q.w = 0;
    if (sea) { if (sea.side > 0) q.h = Math.min(q.y + q.h, sea.quay.y) - q.y; else { const e = q.y + q.h; q.y = Math.max(q.y, sea.quay.y + 4); q.h = e - q.y; } }
    if (q.w < 6 || q.h < 6) squares.splice(i, 1); }
  for (const s of squares) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) if (at(x, y) !== OUT && at(x, y) !== WALL && at(x, y) !== BAILEY) G[y * cols + x] = SQUARE;
  // a park: no houses, lawn and trees
  if (paint) for (let i = 0; i < cols * rows; i++) if (paint[i] === 4 && G[i] === FREE) G[i] = PARK;
  // the river over everything but the bridge, and a square of bank along each side (no house is built on the bank)
  if (river) {
    for (let y = 0; y < rows; y++) { const [a, b] = river.rows[y];
      for (let x = a; x < b; x++) if (at(x, y) !== OUT && at(x, y) !== ROAD) G[y * cols + x] = WATER;
      for (const x of [a - 1, b]) if (at(x, y) === FREE) G[y * cols + x] = BANK; }
    // the bridge: where the main road is over water
    for (const r of main.segs) { const wx = wet(r.y, r.y + r.h); if (wx && r.x < wx[1] && r.x + r.w > wx[0]) river.bridges.push({ x: Math.max(r.x, wx[0]), y: r.y, w: Math.min(r.x + r.w, wx[1]) - Math.max(r.x, wx[0]), h: r.h }); }
  }
  // the sea over everything past the shore but the jetties; a beach along the shore outside the quay
  if (sea) for (let x = 0; x < cols; x++) {
    const e = Math.round(sea.cell(x)), q = sea.quay, onQuay = x >= q.x && x < q.x + q.w;
    for (let y = 0; y < rows; y++) {
      const past = sea.side > 0 ? y >= e : y < e, beach = !onQuay && (sea.side > 0 ? y >= e - 2 && y < e : y >= e && y < e + 2);
      if (past && at(x, y) !== ROAD) G[y * cols + x] = WATER;
      else if (past) { if (!sea.piers.some(p => x >= p.x && x < p.x + p.w)) G[y * cols + x] = WATER; } // a road running on into the sea stops at the shore
      else if (beach && at(x, y) === FREE) G[y * cols + x] = BANK;
    }
  }
  // the town wall: two squares thick, a tower at each corner and every 28 or so squares, a gate where a road goes through
  let wall = null;
  if (walled) {
    if (!wallBox) { const hw = Math.round(cols * 0.36), hh = Math.round(rows * 0.34); wallBox = { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 }; }
    const B = wallBox, T = 2, towers = [], gates = [];
    for (const [x, y, w, h] of [[B.x, B.y, B.w, T], [B.x, B.y + B.h - T, B.w, T], [B.x, B.y, T, B.h], [B.x + B.w - T, B.y, T, B.h]])
      for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) { if (at(xx, yy) === ROAD) { if (!gates.some(g => Math.abs(g.x - xx) + Math.abs(g.y - yy) < 8)) gates.push({ x: xx, y: yy, horiz: h === T }); continue; } if (at(xx, yy) !== OUT && at(xx, yy) !== WATER) G[yy * cols + xx] = WALL; }
    const step = 28;
    for (const [x, y] of [[B.x, B.y], [B.x + B.w, B.y], [B.x, B.y + B.h], [B.x + B.w, B.y + B.h]]) towers.push({ x, y, r: 2.6 });
    for (let x = B.x + step; x < B.x + B.w - step / 2; x += step) for (const y of [B.y + 1, B.y + B.h - 1]) if (at(x, y) === WALL) towers.push({ x, y, r: 2 });
    for (let y = B.y + step; y < B.y + B.h - step / 2; y += step) for (const x of [B.x + 1, B.x + B.w - 1]) if (at(x, y) === WALL) towers.push({ x, y, r: 2 });
    // a coast: no towers standing in the sea; one where each side of the wall comes down to the shore
    if (sea) { for (let i = towers.length; i--;) if (at(Math.floor(towers[i].x), Math.floor(towers[i].y)) === WATER) towers.splice(i, 1);
      for (const x of [B.x + 1, B.x + B.w - 1]) { let y = sea.side > 0 ? B.y + B.h - 2 : B.y + 1; while (y > B.y && y < B.y + B.h - 1 && at(x, y) !== WALL) y -= sea.side; towers.push({ x, y: y + 0.5, r: 2.4 }); } }
    // where the river goes through the wall, a tower on each bank
    if (river) for (const y of [B.y + 1, B.y + B.h - 1]) { const [a, b] = river.rows[y]; if (at(a - 2, y) === WALL) towers.push({ x: a - 1, y, r: 2.2 }); if (at(b + 1, y) === WALL) towers.push({ x: b + 1, y, r: 2.2 }); }
    wall = { ...B, t: T, towers, gates };
  }
  // where houses may go: inside the wall, or near the middle of a hamlet or village
  const inside = (x, y) => {
    if (wall) return x > wall.x + wall.t && y > wall.y + wall.t && x < wall.x + wall.w - wall.t - 1 && y < wall.y + wall.h - wall.t - 1;
    const rx = size === "hamlet" ? 30 : 46, ry = size === "hamlet" ? 22 : 36;
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  };

  // ---- the buildings ----
  const pools = new Map(); let made = 0;
  const pool = (type, rooms, floors) => {
    const k = `${type}:${rooms}:${floors}`;
    if (!pools.has(k)) pools.set(k, { list: [], n: 0 });
    const P = pools.get(k);
    while (P.list.length < 6 && P.n < 40) { const c = candidate(`${seed}:${k}:${P.n++}`, type, rooms, floors); made++; if (c) P.list.push(c); }
    return P;
  };
  const buildings = [], yards = [];
  /** Put a building on the street front at (x, y) on a street running along `ax`, its front toward `want`. Returns the width used along the street, or 0. */
  const place = (spec, fx, fy, ax, want, back, gap) => {
    const P = pool(spec.type, spec.rooms, spec.floors);
    for (let i = 0; i < P.list.length; i++) {
      const c0 = P.list[i], c = facing(c0, want); if (!c) continue;
      // the walls' corner on the street side: the front wall lies along the street front
      const bx = ax === "x" ? fx : want === "W" ? fx : fx - c.w + 1, by = ax === "y" ? fy : want === "N" ? fy : fy - c.h + 1;
      const depth = ax === "x" ? c.h : c.w; if (depth > back) continue;
      let ok = true;
      for (let y = -gap; y < c.h + gap && ok; y++) for (let x = -gap; x < c.w + gap && ok; x++) {
        const mine = x >= 0 && y >= 0 && x < c.w && y < c.h && c.cells[y * c.w + x];
        const g = at(bx + x, by + y);
        if (mine) { if (g !== FREE || !inside(bx + x, by + y)) ok = false; }
        else if (g === HOUSE) ok = false; // keep a gap to the neighbour (a terraced row shares none: gap 0)
      }
      if (!ok) continue;
      P.list.splice(i, 1);
      const b = put(spec, c, bx, by, want);
      // the yard or garden behind, as deep as the plot, as wide as the house
      const yd = Math.max(0, back - depth), yr = want === "N" ? { x: bx, y: by + c.h, w: c.w, h: yd } : want === "S" ? { x: bx, y: by - yd, w: c.w, h: yd } : want === "W" ? { x: bx + c.w, y: by, w: yd, h: c.h } : { x: bx - yd, y: by, w: yd, h: c.h };
      let n = 0; for (let y = yr.y; y < yr.y + yr.h; y++) for (let x = yr.x; x < yr.x + yr.w; x++) if (at(x, y) === FREE && inside(x, y)) { G[y * cols + x] = YARD; n++; }
      if (n) yards.push({ ...yr, of: b.id, kind: R() < 0.55 ? "garden" : "yard" });
      return ax === "x" ? c.w : c.h;
    }
    return 0;
  };
  /** Set down candidate c (already turned) with its walls' corner at (bx, by). */
  const put = (spec, c, bx, by, want) => {
    for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (c.cells[y * c.w + x]) G[(by + y) * cols + bx + x] = HOUSE;
    const roofStyle = spec.type === "temple" || spec.type === "manor" || spec.type === "keep" ? "shingle" : wall ? R.pick(["tile", "tile", "tile", "shingle", "shingle", "shake", "thatch"]) : R.pick(["thatch", "thatch", "thatch", "shake", "shake", "tile"]);
    const b = { id: buildings.length, type: spec.type, label: TOWN_TYPES[spec.type], rooms: spec.rooms, floors: spec.floors, basements: cellars(spec.type), seed: c.seed, mirror: c.mirror, roofStyle,
      x: bx, y: by, w: c.w, h: c.h, ox: bx - c.x0, oy: by - c.y0, pc: c.pc, pr: c.pr, cells: Array.from(c.cells), front: want };
    buildings.push(b);
    return b;
  };
  // which building on a plot: the market and the middle of town get shops and inns and two floors, the edges cottages and smithies
  const far = (x, y) => Math.min(1, Math.hypot((x - cx) / (cols * 0.45), (y - cy) / (rows * 0.45)));
  const counts = { inn: 0 }, maxInn = { hamlet: 0, village: 1, town: 2, city: 4 }[size];
  const specAt = (x, y, onMarket) => {
    const q = dist(x, y);
    if (q === 2) { const r = R(); return r < 0.35 ? { type: "manor", rooms: R.int(5, 7), floors: 2 } : r < 0.45 ? { type: R.pick(["alchemist", "workshop"]), rooms: R.int(4, 5), floors: 2 } : { type: "cottage", rooms: R.int(4, 5), floors: 2 }; }
    if (q === 3) return R() < 0.1 ? { type: "smithy", rooms: 3, floors: 1 } : { type: "cottage", rooms: R.int(2, 3), floors: R() < 0.6 ? 1 : 2 };
    const d = far(x, y), r = R(), two = big ? (d < 0.5 ? 2 : R() < 0.5 ? 2 : 1) : (R() < 0.25 ? 2 : 1);
    if (onMarket && r < 0.55) return { type: R.pick(["alchemist", "workshop", "smithy"]), rooms: R.int(3, 5), floors: two };
    if (d > 0.55 && r < 0.12) return { type: "smithy", rooms: 3, floors: 1 };
    if (size === "city" && d < 0.45 && r < 0.06) return { type: "manor", rooms: R.int(7, 9), floors: 2 };
    if (big && r < 0.18) return { type: R.pick(["workshop", "alchemist"]), rooms: R.int(3, 4), floors: two };
    return { type: "cottage", rooms: R.int(2, 4), floors: two };
  };
  /** Fill one side of a road with plots (a road of several stretches: each stretch in turn). side: -1 = above / left of it, 1 = below / right. */
  const frontage = (r, side, opts = {}) => {
    if (!r.segs) return frontRect(r, side, opts);
    let any = false; for (const sg of r.segs) if (sg.w >= 3 && sg.h >= 3 && frontRect(sg, side, opts)) { any = true; if (opts.once) return true; }
    return any;
  };
  const frontRect = (r, side, { onMarket = false, depthMax = depth, gapIn = null, pick = null, once = false, from = null, to = null } = {}) => {
    const ax = r.w >= r.h ? "x" : "y", want = ax === "x" ? (side < 0 ? "S" : "N") : (side < 0 ? "E" : "W");
    const f = ax === "x" ? (side < 0 ? r.y - 1 : r.y + r.h) : (side < 0 ? r.x - 1 : r.x + r.w);
    const t0 = Math.max(from ?? -1e9, ax === "x" ? r.x : r.y), t1 = Math.min(to ?? 1e9, ax === "x" ? r.x + r.w : r.y + r.h);
    for (let t = t0; t < t1;) {
      const fx = ax === "x" ? t : f, fy = ax === "x" ? f : t;
      if (at(fx, fy) !== FREE || !inside(fx, fy)) { t++; continue; }
      // how deep the plot can be: up to the next thing behind it (another plot, a lane), less a square
      let back = 0; const sx = ax === "x" ? 0 : side, sy = ax === "x" ? side : 0; // away from the road
      while (back < depthMax && at(fx + sx * back, fy + sy * back) === FREE) back++;
      back = Math.max(0, back - 1);
      const d = far(fx, fy), q = dist(fx, fy), gap = gapIn ?? (q === 2 ? R.int(2, 4) : q === 3 ? 0 : big && d < 0.55 ? (R() < 0.6 ? 0 : 1) : R.int(1, d > 0.6 ? 5 : 3));
      let used = 0;
      if (back >= 6) {
        if (pick) used = place(pick(), fx, fy, ax, want, back, gap);
        else { const sp = specAt(fx, fy, onMarket); used = place(sp, fx, fy, ax, want, back, gap) || (q === 2 && sp.rooms > 4 ? place({ type: "cottage", rooms: 4, floors: 2 }, fx, fy, ax, want, back, gap) : 0) || (sp.type !== "cottage" || sp.rooms > 2 ? place({ type: "cottage", rooms: q === 2 ? 3 : 2, floors: sp.floors }, fx, fy, ax, want, back, gap) : 0); }
      }
      if (used && once) return true;
      t += used ? used + gap : 1;
    }
  };
  // the castle's keep: at the far end of the bailey, its door toward the gatehouse
  if (castle) {
    const I = castle.inner, want = castle.front;
    outer: for (const [rooms, floors] of [[8, 3], [7, 3], [6, 3], [6, 2], [5, 2]]) {
      const P = pool("keep", rooms, floors);
      for (let i = 0; i < P.list.length; i++) {
        const c = facing(P.list[i], want); if (!c || c.w > I.w - 2 || c.h > I.h - 12) continue;
        const bx = I.x + Math.round((I.w - c.w) / 2), by = want === "S" ? I.y + 1 : I.y + I.h - 1 - c.h;
        let ok = true; for (let y = 0; y < c.h && ok; y++) for (let x = 0; x < c.w && ok; x++) if (c.cells[y * c.w + x] && at(bx + x, by + y) !== BAILEY) ok = false;
        if (!ok) continue;
        P.list.splice(i, 1); castle.keep = put({ type: "keep", rooms, floors }, c, bx, by, want).id;
        const kb = buildings[castle.keep], front = want === "S" ? kb.y + kb.h : kb.y, gate = want === "S" ? castle.gate.y : castle.gate.y + castle.gate.h;
        castle.well = { x: castle.gate.x + castle.gate.w + 3.5, y: (front + gate) / 2 };
        roads.push({ x: castle.gate.x, y: Math.min(front, gate), w: castle.gate.w, h: Math.abs(gate - front), kind: "path" }); // the way up to the keep
        break outer;
      }
    }
    // against the walls on either side of the bailey, facing into it: a chapel, a smithy, a workshop (the stores and stables)
    const g = castle.gate, wl = castle.well, clear = (x, y) => (x >= g.x - 2 && x < g.x + g.w + 2) || Math.hypot(x + 0.5 - wl.x, y + 0.5 - wl.y) < 2.5;
    for (const spec of [{ type: "temple", rooms: 3, floors: 1 }, { type: "smithy", rooms: 3, floors: 1 }, { type: "workshop", rooms: 3, floors: 1 }, { type: "workshop", rooms: 2, floors: 1 }]) {
      const P = pool(spec.type, spec.rooms, spec.floors); let done = false;
      for (const want of (R() < 0.5 ? ["E", "W"] : ["W", "E"])) {
        for (let i = 0; i < P.list.length && !done; i++) {
          const c = facing(P.list[i], want); if (!c) continue;
          const bx = want === "E" ? I.x : I.x + I.w - c.w, ys = [];
          for (let y = I.y; y + c.h <= I.y + I.h; y++) ys.push(y);
          for (const by of want === castle.front ? ys : ys.sort(() => R() - 0.5)) {
            let ok = true;
            for (let y = -1; y <= c.h && ok; y++) for (let x = -1; x <= c.w && ok; x++) {
              const mine = x >= 0 && y >= 0 && x < c.w && y < c.h && c.cells[y * c.w + x], v = at(bx + x, by + y);
              if (mine) { if (v !== BAILEY || clear(bx + x, by + y)) ok = false; } else if (v === HOUSE) ok = false;
            }
            if (!ok) continue;
            P.list.splice(i, 1); put(spec, c, bx, by, want); done = true; break;
          }
        }
        if (done) break;
      }
    }
  }
  // the temple first, facing the market or the green (or the road, in a hamlet), then the inns: on the market and along the main road
  {
    const s = squares[0], temple = { type: "temple", rooms: size === "city" ? 8 : size === "hamlet" ? 4 : 6, floors: 1 };
    const sides = s ? [[{ x: s.x, y: s.y, w: s.w, h: 1 }, -1], [{ x: s.x, y: s.y + s.h - 1, w: s.w, h: 1 }, 1], [{ x: s.x, y: s.y, w: 1, h: s.h }, -1], [{ x: s.x + s.w - 1, y: s.y, w: 1, h: s.h }, 1]] : [[main, -1], [main, 1]];
    if (size !== "hamlet" || R() < 0.7) {
      const tries = [...sides.sort(() => R() - 0.5), ...(s ? [[main, -1], [main, 1]] : [])];
      outer: for (const rooms of [temple.rooms, temple.rooms - 2]) for (const [r, side] of tries) if (frontage(r, side, { pick: () => ({ ...temple, rooms }), once: true, depthMax: 28, gapIn: 2, from: s && r !== main ? null : cx - 30, to: s && r !== main ? null : cx + 30 })) break outer;
    }
    const inn = { type: "inn", rooms: big ? 7 : 6, floors: 2 };
    for (let k = 0; k < maxInn; k++) {
      const spots = [...(s ? sides : []), [main, -1], [main, 1], ...(cross ? [[cross, -1], [cross, 1]] : [])].sort(() => R() - 0.5);
      for (const [r, side] of spots) if (frontage(r, side, { pick: () => inn, once: true, depthMax: 26, gapIn: 1, from: r === main ? cx - 40 : null, to: r === main ? cx + 40 : null })) { counts.inn++; break; }
    }
  }
  // then the plots: market and main street first (the best frontage), then the cross road, the lanes, the side streets
  for (const s of squares) for (const side of [-1, 1]) frontage({ ...s, h: s.h }, side, { onMarket: true });
  for (const side of [-1, 1]) frontage(main, side);
  if (cross) for (const side of [-1, 1]) frontage(cross, side);
  for (const l of lanes) for (const side of [-1, 1]) frontage(l, side);
  for (const r of roads.filter(r => r.kind === "street")) for (const side of [-1, 1]) frontRect(r, side, { depthMax: 14 });
  // a market square's short ends face the streets too
  for (const s of squares) for (const side of [-1, 1]) frontage({ x: s.x, y: s.y, w: 1, h: s.h }, side < 0 ? -1 : 1, { onMarket: true, depthMax: 16 });

  // ---- what is left: inside the town, orchards and paddocks (no bare ground shut in by houses); outside, fields and woods ----
  const fields = [], trees = [];
  const step = 3;
  for (let y = 1; y < rows - 1; y += step) for (let x = 1; x < cols - 1; x += step) {
    if (at(x, y) === PARK) { if (R() < 0.3) trees.push({ x: x + R() * 2, y: y + R() * 2, r: 1.2 + R() * 1.2 }); continue; }
    if (at(x, y) !== FREE) continue;
    const nearRoad = [[0, -2], [0, 2], [-2, 0], [2, 0]].some(([dx, dy]) => at(x + dx, y + dy) === ROAD);
    if (inside(x, y)) { if (!nearRoad && R() < 0.55) trees.push({ x: x + R() * 2, y: y + R() * 2, r: 0.9 + R() * 0.9, fruit: true }); }
  }
  // fields: strips of crops in blocks outside the houses, the strips running across each block
  const FB = 18;
  for (let y = 2; y + 10 < rows; y += FB) for (let x = 2; x + 12 < cols; x += FB + 4) {
    const w = R.int(14, FB + 2), h = R.int(10, FB - 2);
    let ok = true; for (let yy = y - 1; yy < y + h + 1 && ok; yy++) for (let xx = x - 1; xx < x + w + 1 && ok; xx++) { const g = at(xx, yy); if (g !== FREE || inside(xx, yy)) ok = false; }
    if (!ok) continue;
    if (wall && x < wall.x + wall.w + 4 && x + w > wall.x - 4 && y < wall.y + wall.h + 4 && y + h > wall.y - 4) continue;
    if (R() < 0.18) { for (let k = 0; k < w * h / 9; k++) trees.push({ x: x + R() * w, y: y + R() * h, r: 1.2 + R() * 1.4 }); continue; } // a wood
    fields.push({ x, y, w, h, ax: R() < 0.5 ? "x" : "y", crop: R.int(0, 3) });
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) G[yy * cols + xx] = YARD;
  }
  for (let k = 0; k < cols * rows / 260; k++) { const x = R() * cols, y = R() * rows; if (at(x | 0, y | 0) === FREE && !inside(x | 0, y | 0) && ![[0, -2], [0, 2], [-2, 0], [2, 0]].some(([dx, dy]) => at((x | 0) + dx, (y | 0) + dy) === ROAD)) trees.push({ x, y, r: 1 + R() * 1.6 }); }
  return { seed: String(seed), size, cols, rows, grid: G, roads, squares, buildings, yards, wall, castle, river, sea, fields, trees, walled, made };
}

/** The building under a square of the town, or null. */
export function buildingAt(T, fx, fy) {
  const x = Math.floor(fx), y = Math.floor(fy);
  for (const b of T.buildings) if (x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h && b.cells[(y - b.y) * b.w + x - b.x]) return b;
  return null;
}

/** A town building's ground floor (and the floors above, for the chimneys on its roof). */
export function townBuildingLayouts(b) {
  const out = [];
  for (let f = 0; f < (b.floors ?? 1); f++) { const o = { ...townBuildingOpts(b), floor: f }; out.push(buildLayout(makePlan(b.seed, o), o, b.seed)); }
  return out;
}
const hit = (b, R) => !R || (b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y);

/**
 * The walls of a part of the town, in squares (relative to the part): every building's outside walls with its doors out (closed
 * doors, so players can go in when the building is built with its rooms), and the town wall. Returns [{ x1, y1, x2, y2, door? }].
 */
export function townWalls(T, R, skip = new Set()) {
  const edges = new Map(); // "h:y" or "v:x" -> [[a, door]...] unit edges
  const add = (k, a, door) => { if (!edges.has(k)) edges.set(k, new Map()); const m = edges.get(k); if (!m.has(a) || door) m.set(a, door); };
  const inR = (x, y) => x >= R.x && y >= R.y && x < R.x + R.w && y < R.y + R.h;
  for (const b of T.buildings) {
    if (!hit(b, R) || skip.has(b.id)) continue; // (a building built in place has its own walls)
    const own = (x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h && b.cells[(y - b.y) * b.w + x - b.x];
    const doors = new Set();
    const L = townBuildingLayouts({ ...b, floors: 1 })[0];
    for (const d of L.doors ?? []) if (d.exit) {
      const x1 = d.x1 + b.ox, y1 = d.y1 + b.oy, x2 = d.x2 + b.ox, y2 = d.y2 + b.oy;
      if (y1 === y2) for (let x = Math.min(x1, x2); x < Math.max(x1, x2); x++) doors.add(`h:${y1}:${Math.floor(x)}`);
      else for (let y = Math.min(y1, y2); y < Math.max(y1, y2); y++) doors.add(`v:${x1}:${Math.floor(y)}`);
    }
    for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) {
      if (!own(x, y) || !inR(x, y)) continue;
      if (!own(x, y - 1)) add(`h:${y}`, x, doors.has(`h:${y}:${x}`));
      if (!own(x, y + 1)) add(`h:${y + 1}`, x, doors.has(`h:${y + 1}:${x}`));
      if (!own(x - 1, y)) add(`v:${x}`, y, doors.has(`v:${x}:${y}`));
      if (!own(x + 1, y)) add(`v:${x + 1}`, y, doors.has(`v:${x + 1}:${y}`));
    }
  }
  if (T.wall) {
    const G = T.grid, C = T.cols, isW = (x, y) => x >= 0 && y >= 0 && x < C && y < T.rows && G[y * C + x] === WALL;
    for (let y = R.y; y < R.y + R.h; y++) for (let x = R.x; x < R.x + R.w; x++) {
      if (!isW(x, y)) continue;
      if (!isW(x, y - 1)) add(`h:${y}`, x, false); if (!isW(x, y + 1)) add(`h:${y + 1}`, x, false);
      if (!isW(x - 1, y)) add(`v:${x}`, y, false); if (!isW(x + 1, y)) add(`v:${x + 1}`, y, false);
    }
  }
  // join the unit edges into runs (a door run is one door)
  const out = [];
  for (const [k, m] of edges) {
    const [o, v] = k.split(":"), c = Number(v), list = [...m.entries()].sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < list.length;) {
      let j = i; while (j + 1 < list.length && list[j + 1][0] === list[j][0] + 1 && list[j + 1][1] === list[i][1]) j++;
      const a0 = list[i][0], a1 = list[j][0] + 1, door = list[i][1];
      out.push(o === "h" ? { x1: a0 - R.x, y1: c - R.y, x2: a1 - R.x, y2: c - R.y, door } : { x1: c - R.x, y1: a0 - R.y, x2: c - R.x, y2: a1 - R.y, door });
      i = j + 1;
    }
  }
  return out;
}

/**
 * Paint a town (or the part R of it: { x, y, w, h } in squares) at `cellPx` pixels a square: grass, fields, gardens and yards,
 * roads, the market, trees, the town wall and its towers, and every roof. All drawn here, from no pack art. Needs a browser canvas.
 * bakeRoof: the module's roof painter (passed in, so this file can be loaded without a canvas for tests).
 */
export function bakeTown(T, { cellPx = 20, R = null, bakeRoof, roofs = true, skip = new Set() } = {}) {
  R ??= { x: 0, y: 0, w: T.cols, h: T.rows };
  const c = cellPx, W = Math.round(R.w * c), H = Math.round(R.h * c);
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), rnd = rng(`${T.seed}:paint`);
  g.translate(-R.x * c, -R.y * c);
  const rect = (r, fill) => { g.fillStyle = fill; g.fillRect(r.x * c, r.y * c, r.w * c, r.h * c); };
  const vis = r => r.x < R.x + R.w && r.x + r.w > R.x && r.y < R.y + R.h && r.y + r.h > R.y;
  const speckle = (r, cols, n, s) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const x = (r.x + rnd() * r.w) * c, y = (r.y + rnd() * r.h) * c; g.beginPath(); g.ellipse(x, y, s * c * (0.6 + rnd()), s * c * (0.4 + rnd() * 0.6), rnd() * 3, 0, 6.3); g.fill(); } };
  // grass
  rect(R, "#6d8b47");
  speckle(R, ["rgba(90,120,55,.55)", "rgba(130,160,80,.4)", "rgba(70,100,45,.45)"], Math.round(R.w * R.h * 0.9), 0.35);
  // fields: strips of crops with furrows
  const CROPS = [["#c9b260", "#b9a050"], ["#8fa652", "#7f9646"], ["#b58f5c", "#a37f4f"], ["#a9b866", "#97a85a"]];
  for (const f of T.fields) {
    if (!vis(f)) continue;
    const [a, b] = CROPS[f.crop], n = Math.max(2, Math.round((f.ax === "x" ? f.h : f.w) / 3));
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n; g.fillStyle = i % 2 ? a : b; if (f.ax === "x") g.fillRect(f.x * c, (f.y + f.h * t0) * c, f.w * c, f.h * (t1 - t0) * c); else g.fillRect((f.x + f.w * t0) * c, f.y * c, f.w * (t1 - t0) * c, f.h * c); }
    g.strokeStyle = "rgba(60,45,25,.25)"; g.lineWidth = Math.max(1, c * 0.06);
    for (let k = 0.5; k < (f.ax === "x" ? f.h : f.w); k += 0.5) { g.beginPath(); if (f.ax === "x") { g.moveTo(f.x * c, (f.y + k) * c); g.lineTo((f.x + f.w) * c, (f.y + k) * c); } else { g.moveTo((f.x + k) * c, f.y * c); g.lineTo((f.x + k) * c, (f.y + f.h) * c); } g.stroke(); }
    g.strokeStyle = "rgba(70,90,40,.8)"; g.lineWidth = Math.max(1, c * 0.12); g.strokeRect(f.x * c, f.y * c, f.w * c, f.h * c); // a hedge round it
  }
  // gardens (beds in rows) and yards (trodden earth), with a fence round each plot
  for (const y of T.yards) {
    if (!vis(y)) continue;
    if (y.kind === "garden") {
      rect(y, "#5f7d3c");
      const along = y.w >= y.h ? "y" : "x"; g.fillStyle = "#6b5236";
      for (let k = 0.6; k < (along === "y" ? y.w : y.h) - 0.4; k += 1.2) { if (along === "y") g.fillRect((y.x + k) * c, (y.y + 0.5) * c, c * 0.55, (y.h - 1) * c); else g.fillRect((y.x + 0.5) * c, (y.y + k) * c, (y.w - 1) * c, c * 0.55); }
      speckle({ x: y.x + 0.5, y: y.y + 0.5, w: y.w - 1, h: y.h - 1 }, ["rgba(110,150,70,.9)", "rgba(80,130,55,.9)"], Math.round(y.w * y.h * 1.5), 0.18);
    } else { rect(y, "#8a7656"); speckle(y, ["rgba(110,95,70,.6)", "rgba(150,130,100,.5)"], Math.round(y.w * y.h * 1.2), 0.2); }
    g.strokeStyle = "#5a4630"; g.lineWidth = Math.max(1, c * 0.07); g.strokeRect(y.x * c, y.y * c, y.w * c, y.h * c);
  }
  // parks: mown lawn
  { const G = T.grid, C = T.cols; g.fillStyle = "#7fa055";
    for (let y = Math.max(0, R.y); y < Math.min(T.rows, R.y + R.h); y++) for (let x = Math.max(0, R.x); x < Math.min(C, R.x + R.w); x++) if (G[y * C + x] === PARK) g.fillRect(x * c, y * c, c + 0.5, c + 0.5); }
  // the river: muddy banks, the water darker in the middle, ripples
  const RV = T.river;
  if (RV) {
    const hw = RV.rw / 2, path = (pad) => { g.beginPath(); RV.mid.forEach((m, y) => (y ? g.lineTo((m - hw - pad) * c, y * c) : g.moveTo((m - hw - pad) * c, 0)));
      for (let y = RV.mid.length - 1; y >= 0; y--) g.lineTo((RV.mid[y] + hw + pad) * c, y * c); g.closePath(); };
    path(0.9); g.fillStyle = "#7a6a48"; g.fill(); // the bank
    path(0.45); g.fillStyle = "#5d7f86"; g.fill(); // the shallows
    path(0); g.fillStyle = "#3d6478"; g.fill();
    path(-RV.rw * 0.28); g.fillStyle = "#335a6e"; g.fill(); // the deep channel
    g.strokeStyle = "rgba(200,225,235,.35)"; g.lineWidth = Math.max(1, c * 0.07);
    for (let k = 0; k < T.rows * 0.8; k++) { const y = rnd() * T.rows, [a, b] = RV.rows[y | 0], x = a + 1 + rnd() * Math.max(0.5, b - a - 2), l = 0.6 + rnd() * 1.2;
      if (y < R.y - 2 || y > R.y + R.h + 2) continue; g.beginPath(); g.moveTo((x - l / 2) * c, y * c); g.quadraticCurveTo(x * c, (y - 0.25) * c, (x + l / 2) * c, y * c); g.stroke(); }
  }
  // the sea: a sandy beach, the shallows by the shore, deeper water further out, waves
  const SE = T.sea;
  if (SE) {
    const far = SE.side > 0 ? T.rows : 0, poly = (off, toFar = true) => { g.beginPath(); SE.edge.forEach((e, x) => (x ? g.lineTo(x * c, (e - SE.side * off) * c) : g.moveTo(0, (e - SE.side * off) * c)));
      if (toFar) { g.lineTo(T.cols * c, far * c); g.lineTo(0, far * c); } g.closePath(); };
    poly(2.2); g.fillStyle = "#c9b27a"; g.fill(); // the beach
    poly(0); g.fillStyle = "#4f8396"; g.fill(); // the shallows
    poly(-2.5); g.fillStyle = "#3b6e86"; g.fill(); poly(-8); g.fillStyle = "#2f5f78"; g.fill(); // deeper
    g.strokeStyle = "rgba(225,240,245,.55)"; g.lineWidth = Math.max(1, c * 0.1); poly(0, false); g.stroke(); // the line of the surf
    g.strokeStyle = "rgba(200,225,235,.35)"; g.lineWidth = Math.max(1, c * 0.07);
    for (let k = 0; k < T.cols * T.rows / 40; k++) { const x = rnd() * T.cols, y = rnd() * T.rows, e = SE.edge[Math.min(T.cols, Math.round(x))];
      if ((SE.side > 0 ? y < e + 1 : y > e - 1) || x < R.x - 2 || x > R.x + R.w + 2 || y < R.y - 2 || y > R.y + R.h + 2) continue;
      const l = 0.8 + rnd() * 1.4; g.beginPath(); g.moveTo((x - l / 2) * c, y * c); g.quadraticCurveTo(x * c, (y - 0.3) * c, (x + l / 2) * c, y * c); g.stroke(); }
  }
  // a castle's bailey: trodden earth and gravel
  const K = T.castle;
  if (K && vis(K)) { rect(K, "#8f7d5e"); speckle(K, ["rgba(120,105,80,.55)", "rgba(165,150,120,.45)", "rgba(100,90,70,.4)"], Math.round(K.w * K.h * 1.3), 0.22); }
  // roads: packed earth with darker edges and wheel ruts; the market cobbled, a village green grass
  for (const r of T.roads) {
    if (!vis(r)) continue;
    if (r.kind === "quay") { // dressed stone, a kerb of big blocks along the water
      rect(r, "#9a958a"); speckle(r, ["rgba(120,115,105,.5)", "rgba(175,170,160,.5)"], Math.round(r.w * r.h * 1.4), 0.2);
      g.strokeStyle = "rgba(70,65,60,.35)"; g.lineWidth = Math.max(1, c * 0.04);
      for (let x = r.x; x < r.x + r.w; x += 1) { g.beginPath(); g.moveTo(x * c, r.y * c); g.lineTo(x * c, (r.y + r.h) * c); g.stroke(); }
      const ky = T.sea.side > 0 ? r.y + r.h - 0.6 : r.y; g.fillStyle = "#77726a"; g.fillRect(r.x * c, ky * c, r.w * c, 0.6 * c);
      for (let x = r.x; x < r.x + r.w; x += 1.5) { g.strokeStyle = "rgba(40,38,35,.5)"; g.beginPath(); g.moveTo(x * c, ky * c); g.lineTo(x * c, (ky + 0.6) * c); g.stroke(); }
      continue;
    }
    if (r.kind === "pier") { // planks across it on posts
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect((r.x + 0.2) * c, (r.y + 0.25) * c, r.w * c, r.h * c);
      rect(r, "#8a6a44"); g.strokeStyle = "rgba(50,35,20,.55)"; g.lineWidth = Math.max(1, c * 0.05);
      for (let y = r.y; y < r.y + r.h; y += 0.4) { g.beginPath(); g.moveTo(r.x * c, y * c); g.lineTo((r.x + r.w) * c, y * c); g.stroke(); }
      g.fillStyle = "#4a3520"; for (let y = r.y + 0.5; y < r.y + r.h; y += 2) for (const x of [r.x + 0.05, r.x + r.w - 0.3]) g.fillRect(x * c, y * c, 0.25 * c, 0.25 * c);
      continue;
    }
    g.save(); g.shadowColor = "rgba(0,0,0,.25)"; g.shadowBlur = c * 0.4; rect(r, "#9c8662"); g.restore();
    speckle(r, ["rgba(120,100,70,.5)", "rgba(170,150,115,.45)"], Math.round(r.w * r.h * 1.4), 0.22);
    if (r.kind === "main") { g.strokeStyle = "rgba(90,72,48,.45)"; g.lineWidth = Math.max(1, c * 0.12); const hz = r.w > r.h;
      for (const f of [0.35, 0.65]) { g.beginPath(); if (hz) { g.moveTo(r.x * c, (r.y + r.h * f) * c); g.lineTo((r.x + r.w) * c, (r.y + r.h * f) * c); } else { g.moveTo((r.x + r.w * f) * c, r.y * c); g.lineTo((r.x + r.w * f) * c, (r.y + r.h) * c); } g.stroke(); } }
  }
  // the bridge: stone, a parapet each side, cutwaters where the piers meet the stream
  for (const b of RV?.bridges ?? []) {
    if (!vis(b)) continue;
    g.fillStyle = "#8d877c"; g.fillRect(b.x * c, b.y * c, b.w * c, b.h * c);
    g.strokeStyle = "rgba(60,55,50,.35)"; g.lineWidth = Math.max(1, c * 0.05);
    for (let x = b.x + 0.5; x < b.x + b.w; x += 0.5) { g.beginPath(); g.moveTo(x * c, b.y * c); g.lineTo(x * c, (b.y + b.h) * c); g.stroke(); }
    g.fillStyle = "#6c675e"; for (const y of [b.y - 0.35, b.y + b.h]) g.fillRect((b.x - 0.3) * c, y * c, (b.w + 0.6) * c, 0.35 * c);
    g.fillStyle = "#6c675e"; for (let x = b.x + 1.5; x < b.x + b.w - 1; x += 2.5) for (const [y, d] of [[b.y - 0.35, -1], [b.y + b.h + 0.35, 1]]) { g.beginPath(); g.moveTo((x - 0.45) * c, y * c); g.lineTo(x * c, (y + d * 0.6) * c); g.lineTo((x + 0.45) * c, y * c); g.fill(); }
  }
  for (const s of T.squares) {
    if (!vis(s)) continue;
    if (s.kind === "green") { rect(s, "#7c9c50"); speckle(s, ["rgba(140,175,90,.6)"], s.w * s.h, 0.3); continue; }
    rect(s, "#8f8a80");
    const st = 0.5; // cobbles, half a square each
    for (let y = s.y; y < s.y + s.h; y += st) for (let x = s.x + ((y / st) % 2 ? st / 2 : 0) - st; x < s.x + s.w; x += st) {
      const k = 0.85 + rnd() * 0.3; g.fillStyle = `rgb(${150 * k | 0},${145 * k | 0},${135 * k | 0})`;
      g.beginPath(); g.roundRect(Math.max(s.x, x) * c + c * 0.03, y * c + c * 0.03, Math.min(st, s.x + s.w - Math.max(s.x, x)) * c - c * 0.06, st * c - c * 0.06, c * 0.08); g.fill();
    }
    // a well in the middle of the market
    const wx = (s.x + s.w / 2) * c, wy = (s.y + s.h / 2) * c; g.fillStyle = "#6f6a62"; g.beginPath(); g.arc(wx, wy, c * 0.9, 0, 6.3); g.fill(); g.fillStyle = "#2c3f52"; g.beginPath(); g.arc(wx, wy, c * 0.55, 0, 6.3); g.fill();
  }
  // trees: a shadow, the crown, a lit side
  const tree = t => { const x = t.x * c, y = t.y * c, r = t.r * c;
    g.fillStyle = "rgba(0,0,0,.28)"; g.beginPath(); g.arc(x + r * 0.25, y + r * 0.3, r, 0, 6.3); g.fill();
    g.fillStyle = t.fruit ? "#4f7a35" : "#3d6330"; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill();
    for (let k = 0; k < 5; k++) { g.fillStyle = t.fruit ? "rgba(120,165,80,.55)" : "rgba(95,140,70,.5)"; g.beginPath(); g.arc(x - r * 0.3 + rnd() * r * 0.4, y - r * 0.3 + rnd() * r * 0.4, r * (0.3 + rnd() * 0.25), 0, 6.3); g.fill(); }
    if (t.fruit && rnd() < 0.7) for (let k = 0; k < 4; k++) { g.fillStyle = "#b8452f"; g.beginPath(); g.arc(x + (rnd() - 0.5) * r * 1.2, y + (rnd() - 0.5) * r * 1.2, Math.max(1, r * 0.09), 0, 6.3); g.fill(); } };
  // boats: a hull with its planking, a mast, a thwart
  for (const b of T.sea?.boats ?? []) {
    if (b.x + b.len < R.x || b.x - b.len > R.x + R.w || b.y + b.len < R.y || b.y - b.len > R.y + R.h) continue;
    g.save(); g.translate(b.x * c, b.y * c); g.rotate(b.a); const L = b.len * c / 2, W = b.w * c / 2;
    const hull = () => { g.beginPath(); g.moveTo(-L, 0); g.quadraticCurveTo(-L * 0.6, -W, 0, -W); g.quadraticCurveTo(L * 0.7, -W, L, 0); g.quadraticCurveTo(L * 0.7, W, 0, W); g.quadraticCurveTo(-L * 0.6, W, -L, 0); g.closePath(); };
    g.translate(c * 0.15, c * 0.2); hull(); g.fillStyle = "rgba(0,0,0,.3)"; g.fill(); g.translate(-c * 0.15, -c * 0.2);
    hull(); g.fillStyle = "#7a5230"; g.fill(); g.strokeStyle = "#3e2a16"; g.lineWidth = Math.max(1, c * 0.08); g.stroke();
    g.save(); g.scale(0.8, 0.7); hull(); g.fillStyle = "#a07848"; g.fill(); g.restore();
    g.strokeStyle = "rgba(60,40,20,.6)"; g.lineWidth = Math.max(1, c * 0.06); for (const f of [-0.3, 0.25]) { g.beginPath(); g.moveTo(L * f, -W * 0.65); g.lineTo(L * f, W * 0.65); g.stroke(); }
    g.fillStyle = "#3e2a16"; g.beginPath(); g.arc(0, 0, c * 0.18, 0, 6.3); g.fill();
    g.restore();
  }
  for (const t of T.trees) if (t.x + t.r > R.x && t.x - t.r < R.x + R.w && t.y + t.r > R.y && t.y - t.r < R.y + R.h) tree(t);
  // the town wall: dressed stone with a walk along the top, round towers with conical roofs
  if (T.wall) {
    const G = T.grid, C = T.cols;
    for (let y = Math.max(0, R.y); y < Math.min(T.rows, R.y + R.h); y++) for (let x = Math.max(0, R.x); x < Math.min(C, R.x + R.w); x++) if (G[y * C + x] === WALL) {
      g.fillStyle = "#86827a"; g.fillRect(x * c, y * c, c + 0.5, c + 0.5);
      g.fillStyle = "rgba(0,0,0,.12)"; if ((x + y) % 2) g.fillRect(x * c + c * 0.1, y * c + c * 0.1, c * 0.8, c * 0.35);
    }
    // the faces of the wall (open at the gates)
    g.strokeStyle = "#4e4b46"; g.lineWidth = Math.max(1, c * 0.12); g.beginPath();
    const isW = (x, y) => x >= 0 && y >= 0 && x < C && y < T.rows && G[y * C + x] === WALL;
    for (let y = Math.max(0, R.y - 1); y < Math.min(T.rows, R.y + R.h + 1); y++) for (let x = Math.max(0, R.x - 1); x < Math.min(C, R.x + R.w + 1); x++) if (isW(x, y)) {
      if (!isW(x, y - 1)) { g.moveTo(x * c, y * c); g.lineTo((x + 1) * c, y * c); } if (!isW(x, y + 1)) { g.moveTo(x * c, (y + 1) * c); g.lineTo((x + 1) * c, (y + 1) * c); }
      if (!isW(x - 1, y)) { g.moveTo(x * c, y * c); g.lineTo(x * c, (y + 1) * c); } if (!isW(x + 1, y)) { g.moveTo((x + 1) * c, y * c); g.lineTo((x + 1) * c, (y + 1) * c); }
    }
    g.stroke();
    const w = T.wall;
    if (K) { // the castle's well
      const wx = K.well.x * c, wy = K.well.y * c; g.fillStyle = "#6f6a62"; g.beginPath(); g.arc(wx, wy, c * 0.9, 0, 6.3); g.fill(); g.fillStyle = "#2c3f52"; g.beginPath(); g.arc(wx, wy, c * 0.55, 0, 6.3); g.fill(); }
    for (const t of [...w.towers, ...(K?.towers ?? [])]) {
      if (!vis({ x: t.x - t.r, y: t.y - t.r, w: t.r * 2, h: t.r * 2 })) continue;
      const x = t.x * c, y = t.y * c, r = t.r * c;
      g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(x + r * 0.15, y + r * 0.2, r, 0, 6.3); g.fill();
      const gr = g.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r); gr.addColorStop(0, "#6a7488"); gr.addColorStop(1, "#3e4452");
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); g.strokeStyle = "#2b2f38"; g.lineWidth = Math.max(1, c * 0.08); g.stroke();
      for (let a = 0; a < 6.28; a += 0.785) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.strokeStyle = "rgba(0,0,0,.18)"; g.stroke(); }
    }
  }
  // roofs: every building's own roof, as on the building itself
  if (roofs && bakeRoof) for (const b of T.buildings) {
    if (skip.has(b.id) || !hit(b, { x: R.x - 1, y: R.y - 1, w: R.w + 2, h: R.h + 2 })) continue;
    const Ls = townBuildingLayouts(b), rc = bakeRoof(Ls[0], { cellPx: c, style: b.roofStyle, seed: Math.floor(hash01(b.seed) * 1e6) + 1, chimneys: true, more: Ls.slice(1) });
    g.drawImage(rc, b.ox * c, b.oy * c);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  return cv;
}
