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
export const TOWN_TYPES = { cottage: "House", inn: "Inn", smithy: "Smithy", alchemist: "Apothecary", workshop: "Workshop", temple: "Temple", manor: "Manor", keep: "Keep",
  townhall: "Town hall", office: "Mayor's house", storehouse: "Storehouse", guardhouse: "Guardhouse", stables: "Stables" };
/**
 * The important buildings a town can be asked to have, every time: how big each is and where it goes. near: "square" (on the market
 * or green, as the temple, the town hall and the mayor's house were), "main" (the main street), "gate" (just inside a gate, as the
 * guardhouses, stables and the inns for travellers were), "edge" (toward the edge, by a gate, the quay or the river: storehouses,
 * smithies), "any". rooms: tried in turn until one fits.
 */
export const TOWN_MUST = {
  temple: { name: "Temple / church", near: "square", rooms: [8, 6, 4], floors: 1 },
  inn: { name: "Inn / tavern", near: "main", rooms: [7, 6, 5], floors: 2 },
  townhall: { name: "Town hall", near: "square", rooms: [7, 6, 5], floors: 2 },
  office: { name: "Mayor's house", near: "square", rooms: [6, 5], floors: 2 },
  storehouse: { name: "Storehouse", near: "edge", rooms: [5, 4], floors: 2 },
  guardhouse: { name: "Guardhouse", near: "gate", rooms: [5, 4], floors: 2 },
  stables: { name: "Stables", near: "gate", rooms: [5, 4], floors: 1 },
  smithy: { name: "Smithy", near: "edge", rooms: [3], floors: 1 },
  alchemist: { name: "Apothecary", near: "main", rooms: [4, 3], floors: 2 },
  workshop: { name: "Workshop", near: "any", rooms: [4, 3], floors: 2 },
  manor: { name: "Manor", near: "any", rooms: [7, 6, 5], floors: 2 },
  keep: { name: "Keep / fort", near: "edge", rooms: [7, 6, 5], floors: 3 },
  tower: { name: "Wizard tower", near: "any", rooms: [5, 4], floors: 3 },
  cottage: { name: "House", near: "any", rooms: [4, 3], floors: 2 }
};
/** Your own kinds of building (made by hand, or from an AI design) can be asked for too: { id: name }. */
export const townMustOf = (type, name) => TOWN_MUST[type] ?? { name: name ?? type, near: "any", rooms: [6, 5, 4], floors: 2 };
/** The shapes a town can take, after the forms real ones grew into or were laid out in. */
export const TOWN_SHAPES = {
  auto: ["As fits", "chosen for the size"],
  crossroads: ["Crossroads", "grew where two roads meet; an oval wall"],
  street: ["Long street", "houses along one long street"],
  green: ["Round a green", "houses round a big village green"],
  grid: ["Planned grid", "ruled streets, a square in the middle"],
  ring: ["Ring town", "rings of streets round a market; a round wall"],
  hill: ["Hilltop", "a castle on the hill, streets round it"]
};
function pickShape(size, R, o) {
  if (o.shape && o.shape !== "auto" && TOWN_SHAPES[o.shape]) return o.shape;
  return R.pick({ hamlet: ["street", "street", "crossroads", "green"], village: ["green", "crossroads", "street", "green"], town: ["crossroads", "grid", "ring", "street", "hill"], city: ["crossroads", "ring", "grid", "hill"] }[size]);
}
/** What a town has when nobody says: a temple (a hamlet usually), inns by size, a town hall in a town or city, a guardhouse at the gates of a walled one. */
export function townDefaults(size, walled) {
  const big = size === "town" || size === "city";
  return { temple: size === "city" ? 2 : 1, inn: { hamlet: 0, village: 1, town: 2, city: 4 }[size] ?? 1, townhall: big ? 1 : 0, office: size === "city" ? 1 : 0,
    storehouse: big ? 1 : 0, guardhouse: walled ? (size === "city" ? 4 : 2) : 0, stables: big ? 1 : 0 };
}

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
  // the square just outside each door out, from the box's corner (-1 or w, h: beyond its edge), to see that one opens on a street
  const own = (x, y) => x >= 0 && y >= 0 && x < w && y < h && cells[y * w + x], outs = [];
  for (const d of L.doors ?? []) { if (!d.exit || d.dir === "d") continue;
    const hz = d.y1 === d.y2, a = Math.floor(Math.min(hz ? d.x1 : d.y1, hz ? d.x2 : d.y2)) , e = Math.ceil(Math.max(hz ? d.x1 : d.y1, hz ? d.x2 : d.y2));
    for (let t = a; t < e; t++) for (const [x, y] of hz ? [[t - x0, d.y1 - y0], [t - x0, d.y1 - 1 - y0]] : [[d.x1 - x0, t - y0], [d.x1 - 1 - x0, t - y0]]) if (!own(x, y)) outs.push({ x, y }); }
  return { seed, type, rooms, floors, w, h, x0, y0, pc: L.cols, pr: L.rows, cells, front: plan.exits?.[0]?.dir, sides, outs };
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
  const outs = c.outs.map(p => ({ x: m.includes("x") ? w - 1 - p.x : p.x, y: m.includes("y") ? h - 1 - p.y : p.y }));
  return { ...c, mirror: m || undefined, cells, x0, y0, outs };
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
  const shape = pickShape(size, R, o);
  // ---- the outline: the line of the town wall, or the edge of the houses of a town without one. Not a box: an oval that bulges
  // and dips (a town grew out along its roads), rounder for a ring or hilltop town, long and narrow along a one-street village,
  // a rounded square for a planned town. poly: [[x, y]...]; D[i]: how far a square's middle is inside it (less than 0: outside).
  const poly = [];
  {
    let rx = { hamlet: 30, village: 46, town: cols * 0.45, city: cols * 0.45 }[size], ry = { hamlet: 22, village: 36, town: rows * 0.45, city: rows * 0.45 }[size];
    let p = 2, amp = 0.1;
    if (shape === "street") { rx = Math.min(cols * 0.44, rx * 1.2); ry *= 0.55; amp = 0.07; }
    else if (shape === "green") { ry *= 0.85; amp = 0.08; }
    else if (shape === "grid") { p = 4; amp = 0.03; }
    else if (shape === "ring" || shape === "hill") { const r = Math.min(rx, ry * 1.15); rx = r; ry = Math.min(r, rows * 0.45); amp = 0.05; }
    const H = [2, 3, 4, 5, 6].map(k => ({ k, a: (R() * amp) / (0.5 + k * 0.35), ph: R() * 6.283 }));
    for (let i = 0; i < 96; i++) {
      const t = (i / 96) * 6.283, c = Math.cos(t), s = Math.sin(t), f = 1 + H.reduce((a, h) => a + h.a * Math.cos(h.k * t + h.ph), 0);
      const ex = Math.sign(c) * Math.abs(c) ** (2 / p), ey = Math.sign(s) * Math.abs(s) ** (2 / p);
      poly.push([Math.max(5, Math.min(cols - 5, cx + rx * ex * f)), Math.max(5, Math.min(rows - 5, cy + ry * ey * f))]);
    }
  }
  const D = new Float32Array(cols * rows);
  {
    const n = poly.length;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const px = x + 0.5, py = y + 0.5; let best = 1e9, inn = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [ax, ay] = poly[j], [bx, by] = poly[i];
        if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inn = !inn;
        const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
      }
      D[y * cols + x] = inn ? best : -best;
    }
  }
  const dIn = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? -99 : D[(y | 0) * cols + (x | 0)]);
  const WT = 2, edgeIn = walled ? WT + 1 : 0; // how far inside the outline a street or a house must be
  let yMin = rows, yMax = 0, xMin = cols, xMax = 0; for (const [x, y] of poly) { yMin = Math.min(yMin, y); yMax = Math.max(yMax, y); xMin = Math.min(xMin, x); xMax = Math.max(xMax, x); }
  /**
   * A street that is not ruled straight: short stretches of 10 to 20 squares, each nudged up to half its width from the last (so the
   * way stays open at every jog), and a joint over each jog so the corner is not a sharp step. `zero`: stretches kept on the line
   * (where it meets the market or a crossroads). dev(t): how far it may stray at t. Returns { segs, kind, x, y, w, h } (the line it follows).
   */
  const wavy = (ax, base, a0, a1, w, kind, dev, zero = []) => {
    const segs = [], obj = { segs, kind }, ms = Math.max(1, w >> 1), inZero = t => zero.some(([p, q]) => t >= p && t < q);
    let off = 0, t = a0;
    while (t < a1) {
      let len = R.int(10, 20);
      const next = zero.map(([p]) => p).filter(p => p > t); if (next.length) len = Math.min(len, Math.min(...next) - t);
      if (inZero(t)) { const z = zero.find(([p, q]) => t >= p && t < q); len = z[1] - t; }
      len = Math.max(1, Math.min(len, a1 - t));
      const Dv = dev(t);
      let nxt = inZero(t) ? 0 : Math.max(-Dv, Math.min(Dv, off + R.int(-ms, ms)));
      if (Math.abs(nxt - off) > ms) { nxt = off + Math.sign(nxt - off) * ms; if (inZero(t)) len = Math.min(len, 3); } // ease back onto the line
      if (segs.length && nxt !== off) { const lo = Math.min(off, nxt), hi = Math.max(off, nxt); // the joint over the jog
        const jr = ax === "x" ? { x: t - 1, y: base + lo, w: 2, h: w + hi - lo } : { x: base + lo, y: t - 1, w: w + hi - lo, h: 2 }; roads.push({ ...jr, kind: "joint", base, of: obj }); }
      off = nxt;
      const r = ax === "x" ? { x: t, y: base + off, w: len, h: w, kind, base, of: obj } : { x: base + off, y: t, w, h: len, kind, base, of: obj };
      roads.push(r); segs.push(r); t += len;
    }
    return Object.assign(obj, ax === "x" ? { x: a0, y: base, w: a1 - a0, h: w } : { x: base, y: a0, w, h: a1 - a0 });
  };
  /** A straight piece of road (a ring's side, a corner step). */
  const piece = (r, kind, of) => { const q = { ...r, kind, of }; roads.push(q); of?.segs.push(q); return q; };
  // ---- the streets, by the shape of the town ----
  const ringy = shape === "ring" || shape === "hill";
  const mw = big ? 4 : 3, cw = mw - 1;
  const crossX = size === "hamlet" && shape !== "crossroads" ? null : shape === "street" && !big ? null : big && shape === "crossroads" ? cx + Math.round((R() - 0.5) * 16) : cx;
  const half = size === "city" ? 8 : 6, depth = ringy ? 16 : size === "city" ? 21 : 22;
  let mx0 = cx, mx1 = cx; // the market along the main street (a town or city that grew at a crossing, or along one street)
  const streetMarket = big && (shape === "crossroads" || shape === "street");
  if (streetMarket) { const len = size === "city" ? 56 : 40, side = R() < 0.5 ? -1 : 1, at0 = crossX ?? cx; mx0 = side < 0 ? at0 - 1 - len : at0 - 1 + cw; mx1 = mx0 + len; }
  const outside = (x, y) => dIn(x, y) < 0;
  // a river: across the main road, away from the market and the crossroads, as towns grew at a bridge or a ford. It bends gently;
  // one bridge carries the main road over it. rows[y] = [x0, x1): the water in that row.
  let river = null;
  if (o.water === "river") {
    const away = streetMarket ? (mx0 < (crossX ?? cx) ? 1 : -1) : R() < 0.5 ? -1 : 1, from = crossX ?? cx;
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
    const sd = R() < 0.5 ? 1 : -1, off = Math.max(size === "hamlet" ? 16 : 20, Math.round((sd > 0 ? yMax - cy : cy - yMin) * 0.6));
    const base = cy + sd * off + (sd < 0 ? -3 : 0);
    const qy = sd > 0 ? base : base - 1, row = sd > 0 ? qy + 1 : qy + 2, need = walled ? WT + 2 : 0;
    let qx0 = crossX ?? cx, qx1 = qx0; while (qx0 > 2 && dIn(qx0 - 1, row) > need) qx0--; while (qx1 < cols - 2 && dIn(qx1 + 1, row) > need) qx1++;
    if (qx1 - qx0 < 16) { qx0 = Math.max(2, (crossX ?? cx) - 12); qx1 = Math.min(cols - 2, (crossX ?? cx) + 12); }
    const line = sd > 0 ? qy + 4 : qy, P = R.int(40, 70), ph = R() * 6.28;
    const edge = x => { const d = x < qx0 ? qx0 - x : x > qx1 ? x - qx1 : 0, k = Math.min(1, d / 10); return line + sd * k * (2.5 + 3.5 * Math.sin(x * 6.283 / P + ph)); };
    const pts = []; for (let x = 0; x <= cols; x++) pts.push(edge(x));
    sea = { side: sd, quay: { x: qx0, y: qy, w: qx1 - qx0, h: 4, kind: "quay" }, line, edge: pts, cell: x => edge(x + 0.5), piers: [], boats: [] };
  }
  const lanes = [], rings = [];
  let green = null;
  // the main road runs right through, east to west (round the green, in a village round a green)
  const mainZero = [...(crossX != null ? [[crossX - 10, crossX + cw + 10]] : []), ...(streetMarket ? [[mx0 - 4, mx1 + 4]] : []), ...(river ? [[river.x - 6, river.x + river.w + 6]] : [])];
  const mainDev = t => (outside(t, cy) ? 5 : shape === "grid" ? 0 : size === "hamlet" || size === "village" || shape === "street" ? 2 : 1);
  if (shape === "green") { // the green: long, with a lane all round it; the houses face it across the lane
    const gw = { hamlet: 22, village: 34, town: 44, city: 54 }[size], gh = { hamlet: 10, village: 14, town: 16, city: 18 }[size];
    green = { x: cx - (gw >> 1), y: cy - (gh >> 1), w: gw, h: gh, kind: "green" };
    squares.push(green);
  }
  const main = wavy("x", cy - (mw >> 1), 0, cols, mw, "main", mainDev, [...mainZero, ...(green ? [[green.x - 6, green.x + green.w + 6]] : [])]);
  let cross = null;
  if (crossX != null) {
    const outY = t => outside(crossX, t);
    cross = wavy("y", crossX - 1, sea && sea.side < 0 ? sea.quay.y + 4 : 0, sea && sea.side > 0 ? sea.quay.y : rows, cw, "main", t => (outY(t) ? 4 : shape === "grid" ? 0 : 1), [[cy - half - 6, cy + half + 6], ...(green ? [[green.y - 6, green.y + green.h + 6]] : [])]);
  }
  if (green) { const L = { segs: [], kind: "lane" }; // the lane round the green
    for (const r of [{ x: green.x - 3, y: green.y - 3, w: green.w + 6, h: 3 }, { x: green.x - 3, y: green.y + green.h, w: green.w + 6, h: 3 }, { x: green.x - 3, y: green.y, w: 3, h: green.h }, { x: green.x + green.w, y: green.y, w: 3, h: green.h }]) piece(r, "lane", L);
    lanes.push(L);
  }
  // the market: the main street widened beside the crossing (a town or city that grew there, or along one street), a square block in
  // the middle of a planned town, a square at the heart of a ring town; a village at a crossroads has a green
  if (streetMarket) squares.push({ x: mx0, y: cy - half, w: mx1 - mx0, h: half * 2, kind: "market" });
  else if (shape === "grid" || shape === "ring") { const w = { hamlet: 12, village: 16, town: 22, city: 28 }[size], h = { hamlet: 10, village: 12, town: 16, city: 20 }[size];
    squares.push({ x: cx - (w >> 1), y: cy - (h >> 1), w, h, kind: "market" }); }
  else if (shape === "crossroads" && size === "village") squares.push({ x: crossX - 9, y: cy - 7, w: 16 + cw, h: 14, kind: "green" });
  // back lanes along the ends of the plots, parallel to the main street, as far out as the outline goes (a town or city, or a long street)
  if (!ringy && shape !== "green" && (big || shape === "grid")) {
    const step = depth * 2 + 3, ys = [];
    for (const sd of [-1, 1]) for (let y = sd < 0 ? cy - half - depth - 3 : cy + half + depth; sd < 0 ? y > yMin + 8 : y < yMax - 8; y += sd * step) ys.push(y);
    for (const y of ys) lanes.push(wavy("x", y, Math.floor(xMin), Math.ceil(xMax), 3, "lane", () => (shape === "grid" ? 0 : 2), cross ? [[crossX - 6, crossX + cw + 6]] : []));
    // side streets across them, from the outline to the outline: every 30 to 44 squares (a planned town: every 34, ruled straight)
    if (shape !== "street" || size === "city") for (let x = Math.floor(xMin) + R.int(20, 30); x < xMax - 16; x += shape === "grid" ? 32 : R.int(26, 36)) {
      if (crossX != null && Math.abs(x - crossX) < 16) continue; // not beside the cross street
      if (streetMarket && x > mx0 - 4 && x < mx1 + 4) continue; // nor into the market
      if (river && x + 3 > river.x - 6 && x < river.x + river.w + 6) continue; // nor along the river
      wavy("y", x, Math.floor(yMin), Math.ceil(yMax), 3, "street", () => (shape === "grid" ? 0 : 1), [[cy - half - 3, cy + half + 3]]);
    }
  }
  // a ring town: rings of streets round the market (or round the castle on its hill), each a long box with its corners cut
  // in steps, the main road and the cross road running out through them to the gates
  if (ringy) {
    const s0 = shape === "ring" ? squares[0] : null, cw0 = s0 ? s0.w / 2 : size === "city" ? 22 : 18, ch0 = s0 ? s0.h / 2 : size === "city" ? 18 : 15;
    for (let k = 0; ; k++) {
      const hw = Math.round(cw0 + depth + 1 + k * (depth * 2 + 3)), hh = Math.round(ch0 + depth + 1 + k * (depth * 2 + 3));
      if (hw > (xMax - xMin) / 2 + 2 && hh > (yMax - yMin) / 2 + 2) break; // (the wall cuts off what is past it)
      const c = Math.round(Math.min(hw, hh) * 0.4), L = { segs: [], kind: "lane", ring: k };
      piece({ x: cx - hw + c, y: cy - hh, w: 2 * (hw - c) + 3, h: 3 }, "lane", L); piece({ x: cx - hw + c, y: cy + hh, w: 2 * (hw - c) + 3, h: 3 }, "lane", L);
      piece({ x: cx - hw, y: cy - hh + c, w: 3, h: 2 * (hh - c) + 3 }, "lane", L); piece({ x: cx + hw, y: cy - hh + c, w: 3, h: 2 * (hh - c) + 3 }, "lane", L);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let i = 0; i <= c; i += 2) // the cut corners, in steps
        roads.push({ x: cx + sx * (hw - c + i) + (sx > 0 ? 0 : 0), y: cy + sy * (hh - i), w: 3, h: 3, kind: "joint" });
      lanes.push(L); rings.push({ hw, hh, c });
    }
    // streets running out from the first ring to the wall between the main roads, two on each side, as the spokes of a wheel
    const r0 = rings[0];
    if (r0) for (const k of [-1, 1]) {
      const x = cx + k * Math.round(r0.hw * 0.5), y = cy + k * Math.round(r0.hh * 0.5);
      wavy("y", x, Math.floor(yMin), cy - r0.hh, 3, "street", () => 1); wavy("y", x, cy + r0.hh + 3, Math.ceil(yMax), 3, "street", () => 1);
      wavy("x", y, Math.floor(xMin), cx - r0.hw, 3, "street", () => 1); wavy("x", y, cx + r0.hw + 3, Math.ceil(xMax), 3, "street", () => 1);
    }
  }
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
  // ---- the streets cut to the outline: a lane or side street stops a square inside the wall (or at the edge of the houses) ----
  {
    const keep = (x, y) => dIn(x, y) >= edgeIn + 1;
    for (let i = roads.length; i--;) {
      const r = roads[i]; if (r.kind === "main" || r.kind === "quay" || r.kind === "pier") continue;
      const hz = r.w >= r.h, len = hz ? r.w : r.h, runs = []; let a = null;
      for (let t = 0; t <= len; t++) {
        let ok = t < len;
        if (ok) for (let u = 0; u < (hz ? r.h : r.w); u++) if (!keep(hz ? r.x + t : r.x + u, hz ? r.y + u : r.y + t)) { ok = false; break; }
        if (ok && a == null) a = t; if (!ok && a != null) { runs.push([a, t]); a = null; }
      }
      const minLen = r.kind === "joint" ? 1 : 4, parts = runs.filter(([p, q]) => q - p >= minLen).map(([p, q]) => (hz ? { ...r, x: r.x + p, w: q - p } : { ...r, y: r.y + p, h: q - p }));
      roads.splice(i, 1, ...parts);
    }
    for (const l of [...lanes]) l.segs = roads.filter(r => r.of === l && r.kind !== "joint");
    for (let i = lanes.length; i--;) if (!lanes[i].segs.length) lanes.splice(i, 1);
  }
  // a lane or street ends at the river on either side (the one bridge is the main road's); one along the river goes
  if (river) {
    for (let i = roads.length; i--;) {
      const r = roads[i]; if (r.kind === "main" || r.kind === "quay" || r.kind === "pier") continue;
      const wx = wet(r.y - 1, r.y + r.h + 1); if (!wx || r.x >= wx[1] || r.x + r.w <= wx[0]) continue;
      if (r.w < r.h || r.kind === "joint") { roads.splice(i, 1); continue; } // running along the river, or a joint in it
      const parts = [{ ...r, w: wx[0] - r.x }, { ...r, x: wx[1], w: r.x + r.w - wx[1] }].filter(q => q.w >= 3); roads.splice(i, 1, ...parts);
    }
    for (const l of lanes) l.segs = roads.filter(r => r.of === l && r.kind !== "joint");
  }
  // the coast: nothing but the main road and the cross street down to the quay goes past the quay toward the water
  if (sea) {
    const q = sea.quay, land = r => (sea.side > 0 ? r.y + r.h <= q.y : r.y >= q.y + q.h);
    for (let i = roads.length; i--;) { const r = roads[i]; if (r.kind === "main" || r.kind === "quay" || r.kind === "pier" || land(r)) continue;
      if (r.w >= r.h) { roads.splice(i, 1); continue; }
      const e = r.y + r.h; if (sea.side > 0) r.h = q.y - r.y; else { r.y = q.y + q.h; r.h = e - r.y; } if (r.h < 3) roads.splice(i, 1); }
    for (const l of lanes) l.segs = roads.filter(r => r.of === l && r.kind !== "joint");
    roads.push(sea.quay); lanes.push({ segs: [sea.quay], kind: "quay" });
    if (!cross) wavy("y", cx - 1, sea.side > 0 ? cy + 2 : sea.quay.y + 4, sea.side > 0 ? sea.quay.y : cy - 1, 3, "street", () => 1, []); // a way down to the water
  }
  // ---- a castle: a city's stands at the edge of the town, half out through its wall, as the castles of walled towns did (Conwy,
  // Caernarfon, the Norman borough castles); a hilltop town's crowns the hill in the middle. Its own curtain wall all round, a
  // gatehouse facing into town, the keep at the far end of its bailey. ----
  let castle = null;
  if ((size === "city" && walled && (o.castle ?? true)) || (shape === "hill" && size !== "hamlet" && (o.castle ?? true))) {
    const hillK = shape === "hill", kw = size === "city" ? (hillK ? 46 : 40) : size === "town" ? (hillK ? 42 : 34) : 36, kh = size === "city" ? (hillK ? 38 : 32) : hillK ? 36 : 28;
    let K, front;
    if (shape === "hill") { K = { x: cx - (kw >> 1), y: cy - (kh >> 1), w: kw, h: kh }; front = "S"; }
    else { // at the top or bottom of the outline (away from the sea), off to one side of the middle
      const top = sea ? sea.side > 0 : R() < 0.5, xc = Math.round(cx + (R() < 0.5 ? -1 : 1) * (xMax - xMin) * R.int(15, 28) / 100);
      let ye = top ? 0 : rows - 1; while (ye >= 0 && ye <= rows - 1 && dIn(xc, ye) < 0) ye += top ? 1 : -1; // where the outline is
      const y0 = top ? Math.max(1, ye - Math.round(kh * 0.3)) : Math.min(rows - 1 - kh, ye - kh + Math.round(kh * 0.3));
      K = { x: Math.max(1, Math.min(cols - 1 - kw, xc - (kw >> 1))), y: y0, w: kw, h: kh }; front = top ? "S" : "N";
      if (river && K.x < river.x + river.w + 4 && K.x + K.w > river.x - 4) K.x = K.x + K.w / 2 < river.x ? river.x - 4 - K.w : river.x + river.w + 4;
    }
    // the streets that ran there go (a road through it is cut at its walls)
    for (let i = roads.length; i--;) { const r = roads[i];
      if (!(r.x < K.x + K.w + 1 && r.x + r.w > K.x - 1 && r.y < K.y + K.h + 1 && r.y + r.h > K.y - 1)) continue;
      const hz = r.w >= r.h, parts = hz ? [{ ...r, w: K.x - 1 - r.x }, { ...r, x: K.x + K.w + 1, w: r.x + r.w - K.x - K.w - 1 }] : [{ ...r, h: K.y - 1 - r.y }, { ...r, y: K.y + K.h + 1, h: r.y + r.h - K.y - K.h - 1 }];
      roads.splice(i, 1, ...parts.filter(q => q.w > 0 && q.h > 0)); }
    for (const l of [...lanes, main, ...(cross ? [cross] : [])]) l.segs = roads.filter(r => r.of === l && r.kind !== "joint");
    for (const s of squares) if (s.x < K.x + K.w + 2 && s.x + s.w > K.x - 2 && s.y < K.y + K.h + 2 && s.y + s.h > K.y - 2) s.w = 0;
    for (let i = squares.length; i--;) if (squares[i].w <= 0) squares.splice(i, 1);
    for (let y = K.y; y < K.y + K.h; y++) for (let x = K.x; x < K.x + K.w; x++) G[y * cols + x] = (x < K.x + 2 || x >= K.x + K.w - 2 || y < K.y + 2 || y >= K.y + K.h - 2) ? WALL : BAILEY;
    const gw = 3, gx = K.x + Math.round(K.w / 2) - 1, gy = front === "S" ? K.y + K.h - 2 : K.y;
    for (let y = gy; y < gy + 2; y++) for (let x = gx; x < gx + gw; x++) G[y * cols + x] = BAILEY;
    const I = { x: K.x + 2, y: K.y + 2, w: K.w - 4, h: K.h - 4 };
    const towers = [[K.x + 1, K.y + 1, 2.8], [K.x + K.w - 1, K.y + 1, 2.8], [K.x + 1, K.y + K.h - 1, 2.8], [K.x + K.w - 1, K.y + K.h - 1, 2.8], [gx - 0.6, gy + 1, 1.7], [gx + gw + 0.6, gy + 1, 1.7]].map(([x, y, r]) => ({ x, y, r }));
    castle = { ...K, front, inner: I, gate: { x: gx, y: gy, w: gw, h: 2 }, towers, keep: null, well: { x: gx + 1.5, y: front === "S" ? I.y + I.h - 6 : I.y + 6 }, hill: shape === "hill" };
  }
  if (shape === "hill" && castle) { const w = big ? 22 : 16, h = big ? 12 : 10; squares.unshift({ x: cx - (w >> 1), y: castle.y + castle.h + 5, w, h, kind: "market" }); }
  for (let i = roads.length; i--;) if (roads[i].w <= 0 || roads[i].h <= 0) roads.splice(i, 1);
  for (const r of roads) fillR(r, ROAD);
  if (castle) { // a way out of the castle gate to the nearest street
    const g = castle.gate, dn = castle.front === "S" ? 1 : -1; let y = dn > 0 ? g.y + 2 : g.y - 1, n = 0;
    while (n < 30 && y > 0 && y < rows - 1 && at(g.x + 1, y) !== ROAD) { y += dn; n++; }
    if (n < 30) { const w = dn > 0 ? { x: g.x, y: g.y + 2, w: g.w, h: y - g.y - 2 } : { x: g.x, y: y + 1, w: g.w, h: g.y - y - 1 }; if (w.h > 0) { const q = { ...w, kind: "street" }; roads.push(q); fillR(q, ROAD); } }
  }
  // a market painted by hand stays inside the wall, off the castle, on one side of the river
  for (let i = squares.length; i--;) { const q = squares[i]; if (!q.painted) continue;
    const wx = wet(q.y, q.y + q.h); if (wx && q.x < wx[1] && q.x + q.w > wx[0]) { const lw = wx[0] - q.x, rw2 = q.x + q.w - wx[1]; if (lw >= rw2) q.w = lw; else { q.w = rw2; q.x = wx[1]; } }
    if (sea) { if (sea.side > 0) q.h = Math.min(q.y + q.h, sea.quay.y) - q.y; else { const e = q.y + q.h; q.y = Math.max(q.y, sea.quay.y + 4); q.h = e - q.y; } }
    if (q.w < 6 || q.h < 6) squares.splice(i, 1); }
  for (const s of squares) for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) if (at(x, y) !== OUT && at(x, y) !== WALL && at(x, y) !== BAILEY && (!s.painted || dIn(x, y) >= edgeIn + 1)) G[y * cols + x] = SQUARE;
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
  // jetties out from the quay, a boat or two tied up at each, more lying off
  if (sea) {
    const q = sea.quay;
    for (let x = q.x + R.int(6, 12); x < q.x + q.w - 6; x += R.int(18, 28)) {
      if (cross && Math.abs(x - crossX) < 4) continue;
      const L = R.int(7, 12), p = { x, y: sea.side > 0 ? q.y + q.h : q.y - L, w: 2, h: L, kind: "pier" };
      roads.push(p); sea.piers.push(p); fillR(p, ROAD);
      for (const dx of [-2.4, 3.4]) if (R() < 0.7) sea.boats.push({ x: x + dx, y: p.y + L * (0.35 + R() * 0.3), len: R.int(4, 6), w: 1.6, a: Math.PI / 2 });
    }
    for (let k = 0; k < cols / 30; k++) { const x = 4 + R() * (cols - 8), e = sea.cell(x | 0), y = e + sea.side * R.int(14, 30); if (y > 3 && y < rows - 3) sea.boats.push({ x, y, len: R.int(5, 8), w: 2, a: R() * 6.28 }); }
    // the sea over everything past the shore but the jetties; a beach along the shore outside the quay
    for (let x = 0; x < cols; x++) {
      const e = Math.round(sea.cell(x)), onQuay = x >= q.x && x < q.x + q.w;
      for (let y = 0; y < rows; y++) {
        const past = sea.side > 0 ? y >= e : y < e, beach = !onQuay && (sea.side > 0 ? y >= e - 2 && y < e : y >= e && y < e + 2);
        if (past && at(x, y) !== ROAD) G[y * cols + x] = WATER;
        else if (past) { if (!sea.piers.some(p => x >= p.x && x < p.x + p.w)) G[y * cols + x] = WATER; } // a road running on into the sea stops at the shore
        else if (beach && at(x, y) === FREE) G[y * cols + x] = BANK;
      }
    }
  }
  // ---- the town wall along the outline: two squares thick, a round tower every 26 squares or so and where it turns, a gate with a
  // gatehouse (two towers either side of a roofed passage) where a road goes through, a tower each side where it meets the water ----
  let wall = null;
  if (walled) {
    const inK = (x, y) => castle && x >= castle.x && x < castle.x + castle.w && y >= castle.y && y < castle.y + castle.h;
    const band = i => D[i] > 0 && D[i] <= WT;
    const passage = new Uint8Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; if (!band(i) || inK(x, y)) continue;
      if (G[i] === ROAD) { passage[i] = 1; continue; } if (G[i] !== WATER) G[i] = WALL; }
    // the gates: each patch of road through the wall
    const gates = [], seen = new Uint8Array(cols * rows);
    for (let i = 0; i < cols * rows; i++) { if (!passage[i] || seen[i]) continue;
      const st = [i], cells = []; seen[i] = 1;
      while (st.length) { const j = st.pop(); cells.push(j); const x = j % cols; for (const k of [j - 1, j + 1, j - cols, j + cols]) if (k >= 0 && k < cols * rows && Math.abs((k % cols) - x) <= 1 && passage[k] && !seen[k]) { seen[k] = 1; st.push(k); } }
      let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (const j of cells) { const x = j % cols, y = (j / cols) | 0; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const gx = (x0 + x1 + 1) / 2, gy = (y0 + y1 + 1) / 2, r = roads.find(q => gx >= q.x && gx <= q.x + q.w && gy >= q.y && gy <= q.y + q.h);
      const horiz = r ? r.h > r.w : x1 - x0 >= y1 - y0; // the wall runs east-west here (the road through it north-south)
      const ang = Math.atan2(gy - cy, gx - cx), dir = Math.abs(Math.cos(ang)) > Math.abs(Math.sin(ang)) ? (Math.cos(ang) > 0 ? "East" : "West") : (Math.sin(ang) > 0 ? "South" : "North");
      // the way into town from it, a few squares inside
      const sx = horiz ? 0 : gx < cx ? 1 : -1, sy = horiz ? (gy < cy ? 1 : -1) : 0;
      gates.push({ x: Math.floor(x0), y: Math.floor(y0), w: x1 - x0 + 1, h: y1 - y0 + 1, cx: gx, cy: gy, horiz, dir, inX: gx + sx * 7, inY: gy + sy * 7 });
    }
    // the gatehouse: a tower each side of the passage, thickening the wall into town; the passage roofed over
    for (const g of gates) {
      g.towers = g.horiz ? [{ x: g.x - 1.3, y: g.cy, r: 2.1 }, { x: g.x + g.w + 1.3, y: g.cy, r: 2.1 }] : [{ x: g.cx, y: g.y - 1.3, r: 2.1 }, { x: g.cx, y: g.y + g.h + 1.3, r: 2.1 }];
      g.roof = g.horiz ? { x: g.x - 0.3, y: g.cy - 1.6, w: g.w + 0.6, h: 3.2 } : { x: g.cx - 1.6, y: g.y - 0.3, w: 3.2, h: g.h + 0.6 };
      for (const t of g.towers) for (let y = Math.floor(t.y - 2); y <= Math.ceil(t.y + 1); y++) for (let x = Math.floor(t.x - 2); x <= Math.ceil(t.x + 1); x++)
        if (Math.hypot(x + 0.5 - t.x, y + 0.5 - t.y) < t.r && at(x, y) !== ROAD && at(x, y) !== WATER && at(x, y) !== OUT && !inK(x, y)) G[y * cols + x] = WALL;
    }
    // towers along the wall: every 26 squares of its length, and where it turns
    const towers = [], n = poly.length, onWall = (x, y) => at(x | 0, y | 0) === WALL;
    const ok = (x, y) => onWall(x, y) && !inK(x, y) && !gates.some(g => Math.hypot(g.cx - x, g.cy - y) < 6) && !towers.some(t => Math.hypot(t.x - x, t.y - y) < 9);
    let run = 0;
    for (let i = 0; i < n; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % n], [px, py] = poly[(i + n - 1) % n], L = Math.hypot(bx - ax, by - ay);
      const turn = Math.abs(Math.atan2(by - ay, bx - ax) - Math.atan2(ay - py, ax - px)), bend = Math.min(turn, 6.283 - turn) > 0.35;
      // a point on the middle of the wall: in from the line by a square, toward the middle of town
      const mid = (x, y) => { const d = Math.hypot(cx - x, cy - y) || 1; return [x + (cx - x) / d, y + (cy - y) / d]; };
      if (bend) { const [x, y] = mid(ax, ay); if (ok(x, y)) towers.push({ x, y, r: 2.3 }); run = 0; }
      for (let t = 0; t < L; t++) { run++; if (run >= 26) { const [x, y] = mid(ax + (bx - ax) * t / L, ay + (by - ay) * t / L); if (ok(x, y)) { towers.push({ x, y, r: 2 }); run = 0; } } }
    }
    // where the wall meets the water (the sea, a river): a tower on its end
    const ends = [];
    for (let y = 1; y < rows - 1; y++) for (let x = 1; x < cols - 1; x++) if (at(x, y) === WALL && !inK(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => at(x + dx, y + dy) === WATER)) ends.push([x + 0.5, y + 0.5]);
    for (const [x, y] of ends) if (!towers.some(t => Math.hypot(t.x - x, t.y - y) < 5)) towers.push({ x, y, r: 2.3 });
    wall = { x: Math.floor(xMin), y: Math.floor(yMin), w: Math.ceil(xMax - xMin), h: Math.ceil(yMax - yMin), t: WT, poly, towers, gates };
  }
  // where houses may go: inside the wall (a square clear of it), or inside the edge of a town without one
  const inside = (x, y) => dIn(x, y) >= (walled ? WT + 1.5 : 0.5);
  const T_shape = shape;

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
      if (!c.outs.some(p => { const v = at(bx + p.x, by + p.y); return v === ROAD || v === SQUARE; })) continue; // no door of it on the street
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
    const b = { id: buildings.length, type: spec.type, label: TOWN_TYPES[spec.type] ?? o.names?.[spec.type] ?? spec.type, rooms: spec.rooms, floors: spec.floors, basements: cellars(spec.type), seed: c.seed, mirror: c.mirror, roofStyle,
      x: bx, y: by, w: c.w, h: c.h, ox: bx - c.x0, oy: by - c.y0, pc: c.pc, pr: c.pr, cells: Array.from(c.cells), front: want };
    buildings.push(b);
    return b;
  };
  // which building on a plot: the market and the middle of town get shops and inns and two floors, the edges cottages and smithies
  const far = (x, y) => Math.min(1, Math.hypot((x - cx) / (cols * 0.45), (y - cy) / (rows * 0.45)));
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
    outer: for (const [rooms, floors] of [[8, 3], [7, 3], [6, 3], [6, 2], [5, 2], [4, 2]]) {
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
  // the important buildings first, each where it belongs: the temple, the town hall and the mayor's house on the market (or the green,
  // or the road in a hamlet), inns on the market and the main road and by the gates, a guardhouse just inside each gate, storehouses
  // by the quay, the river or a gate. o.must: { type: count } (else the defaults for the size); what could not be fitted is in T.missing.
  const missing = [];
  {
    const must = o.must ?? townDefaults(size, walled), s0 = squares[0];
    const sideOf = s => [[{ x: s.x, y: s.y, w: s.w, h: 1 }, -1], [{ x: s.x, y: s.y + s.h - 1, w: s.w, h: 1 }, 1], [{ x: s.x, y: s.y, w: 1, h: s.h }, -1], [{ x: s.x + s.w - 1, y: s.y, w: 1, h: s.h }, 1]];
    const streets = () => roads.filter(r => r.kind === "street" && r.w > 0 && r.h > 0);
    const fronts = () => [...squares.flatMap(sideOf), [main, -1], [main, 1], ...(cross ? [[cross, -1], [cross, 1]] : []), ...lanes.flatMap(l => [[l, -1], [l, 1]]), ...streets().flatMap(r => [[r, -1], [r, 1]])];
    const rd = (r, P) => Math.min(...(r.segs ?? [r]).map(q => Math.hypot(Math.max(q.x - P.x, 0, P.x - q.x - q.w), Math.max(q.y - P.y, 0, P.y - q.y - q.h))));
    const gatesIn = (wall?.gates ?? []).map(g => ({ x: g.inX, y: g.inY })); // a spot just inside each gate
    const edgeSpots = [...(sea ? [{ x: sea.quay.x + sea.quay.w / 2, y: sea.quay.y }] : []), ...(river?.bridges ?? []).map(b => ({ x: b.x, y: b.y })), ...gatesIn];
    const used = new Map(); // how many of a kind went to each spot, to spread them over the gates
    /** Put one building of kind `type` as near P as it fits (within rad along the street first, then anywhere along the nearest streets). */
    const tryAt = (type, P, list, rad) => {
      const M = townMustOf(type, o.names?.[type]), order = list.map(f => [f, rd(f[0], P)]).sort((p, q) => p[1] - q[1]).map(p => p[0]);
      for (const rooms of M.rooms) for (const wide of [rad, rad * 3]) for (const [r, side] of order.slice(0, 10)) {
        const hz = (r.segs ? r.w : r.w) >= (r.segs ? r.h : r.h), c0 = hz ? P.x : P.y;
        if (frontage(r, side, { pick: () => ({ type, rooms, floors: M.floors }), once: true, depthMax: 28, gapIn: type === "temple" || type === "townhall" ? 2 : 1, from: c0 - wide, to: c0 + wide })) return true;
      }
      return false;
    };
    const center = s0 ? { x: s0.x + s0.w / 2, y: s0.y + s0.h / 2 } : { x: crossX ?? cx, y: cy };
    const ORDER = ["temple", "townhall", "office", "keep", "guardhouse", "inn", "storehouse", "stables", "manor", "tower", "alchemist", "smithy", "workshop", "cottage"];
    for (const type of [...ORDER, ...Object.keys(must).filter(k => !ORDER.includes(k))]) {
      const n = Math.max(0, Math.min(8, must[type] | 0)), M = townMustOf(type, o.names?.[type]); if (!n) continue;
      for (let k = 0; k < n; k++) {
        let spots;
        if (M.near === "square") spots = [[center, s0 ? sideOf(s0) : [[main, -1], [main, 1]], 30]];
        else if (M.near === "gate") spots = gatesIn.length ? [...gatesIn].sort((p, q) => (used.get(type + p.x + "," + p.y) ?? 0) - (used.get(type + q.x + "," + q.y) ?? 0) || R() - 0.5).map(P => [P, fronts(), 10]) : [[{ x: R() < 0.5 ? Math.max(4, center.x - 40) : Math.min(cols - 4, center.x + 40), y: cy }, fronts(), 14]];
        else if (M.near === "edge") spots = (edgeSpots.length ? [...edgeSpots].sort(() => R() - 0.5) : [{ x: center.x + (R() < 0.5 ? -36 : 36), y: cy }]).map(P => [P, fronts(), 14]);
        else if (M.near === "main") spots = [[k === 0 ? center : (gatesIn[k % Math.max(1, gatesIn.length)] ?? center), fronts(), k === 0 ? 40 : 16]];
        else spots = [[{ x: center.x + (R() - 0.5) * 60, y: center.y + (R() - 0.5) * 40 }, fronts(), 30]];
        spots.push([center, fronts(), 80]); // anywhere, in the end
        let done = false;
        for (const [P, list, rad] of spots) if (tryAt(type, P, list, rad)) { used.set(type + P.x + "," + P.y, (used.get(type + P.x + "," + P.y) ?? 0) + 1); done = true; break; }
        if (!done) missing.push(type);
      }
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
  return { seed: String(seed), size, cols, rows, grid: G, roads, squares, buildings, yards, wall, castle, river, sea, fields, trees, walled, made, missing, shape: T_shape, hill: castle?.hill ? { x: castle.x + castle.w / 2, y: castle.y + castle.h / 2, r: Math.max(castle.w, castle.h) * 1.6 } : null, places: townPlaces({ squares, castle, wall, river, sea, buildings }) };
}

/**
 * The places worth a name on the map: every building that is not a plain house (by its kind: "Inn", "Town hall"…), the market or
 * green, the castle, each gate, the bridge and the quay. Generic names, for the GM to change. [{ x, y, text, kind, id? }]
 */
function townPlaces({ squares, castle, wall, river, sea, buildings }) {
  const out = [];
  for (const b of buildings) if (b.type !== "cottage") out.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, text: b.label, kind: "building", id: b.id, type: b.type });
  for (const q of squares) out.push({ x: q.x + q.w / 2, y: q.y + q.h / 2, text: q.kind === "green" ? "Village green" : "Market", kind: q.kind });
  if (castle) out.push({ x: castle.x + castle.w / 2, y: castle.y + (castle.front === "S" ? castle.h * 0.8 : castle.h * 0.2), text: "Castle", kind: "castle" });
  if (wall) for (const g of wall.gates) out.push({ x: g.cx, y: g.cy, text: `${g.dir} gate`, kind: "gate" });
  for (const b of river?.bridges ?? []) out.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, text: "Bridge", kind: "bridge" });
  if (sea) out.push({ x: sea.quay.x + sea.quay.w / 2, y: sea.quay.y + sea.quay.h / 2, text: "Quay", kind: "quay" });
  // the same name twice gets a number ("Inn 1", "Inn 2"), so each can be told apart and renamed
  const n = {}, k = {}; for (const p of out) n[p.text] = (n[p.text] ?? 0) + 1;
  for (const p of out) if (n[p.text] > 1) { k[p.text] = (k[p.text] ?? 0) + 1; p.text = `${p.text} ${k[p.text]}`; }
  return out;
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
    const L = townBuildingLayouts(b)[0]; // (the ground floor as the building has it: with its stairs, its doors are where they really are)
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
  if (T.hill) { const h = T.hill, x = h.x * c, y = h.y * c, r = h.r * c, gr = g.createRadialGradient(x - r * 0.25, y - r * 0.25, 0, x, y, r); // the hill, lit from the top left
    gr.addColorStop(0, "rgba(255,240,190,.2)"); gr.addColorStop(0.7, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.16)"); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.3); g.fill(); }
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
    for (const gt of w.gates ?? []) { // the gatehouse: a slate roof over the passage, with a ridge along it
      const r = gt.roof; if (!r || !vis(r)) continue;
      g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect((r.x + 0.2) * c, (r.y + 0.3) * c, r.w * c, r.h * c);
      g.fillStyle = "#4f5462"; g.fillRect(r.x * c, r.y * c, r.w * c, r.h * c);
      g.strokeStyle = "#2b2f38"; g.lineWidth = Math.max(1, c * 0.08); g.strokeRect(r.x * c, r.y * c, r.w * c, r.h * c);
      g.strokeStyle = "rgba(255,255,255,.18)"; g.beginPath();
      if (gt.horiz) { g.moveTo(r.x * c, (r.y + r.h / 2) * c); g.lineTo((r.x + r.w) * c, (r.y + r.h / 2) * c); } else { g.moveTo((r.x + r.w / 2) * c, r.y * c); g.lineTo((r.x + r.w / 2) * c, (r.y + r.h) * c); }
      g.stroke();
    }
    for (const t of [...w.towers, ...(w.gates ?? []).flatMap(gt => gt.towers ?? []), ...(K?.towers ?? [])]) {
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
