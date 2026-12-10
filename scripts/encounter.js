/**
 * Overland encounter maps: one battle-map-sized piece of the country, one square 5 feet, as a town part is.
 *   road   a road winding through woods, a glade or two off it
 *   camp   a camp in a clearing beside the road: a fire, tents, bedrolls, the packs
 *   tower  a ruined watchtower on a rise, the road below it, an outbuilding fallen in
 *   ford   a road crossing a river at a ford: shallows over gravel, deep water up and down stream
 *   ambush a tree felled across the road, a wagon overturned before it, thick undergrowth both sides to hide in
 *   stones a ring of standing stones in a clearing, an altar stone in the middle
 *   chapel a ruined chapel off the road, its walls broken, and its graveyard
 *   bridge a stone bridge carrying the road over a deep river
 * Every map also gets some of: fallen logs, stumps, flowers and ferns, a fairy ring, a pond, a rocky outcrop.
 * makeEncounter() plans it (pure data, no canvas); paintEncounter() paints the ground in the browser, all from no pack art,
 * in the palette of the town builder's climates. Props on top are the module's own art (main.js places them).
 */
import { TOWN_PAL } from "./town.js";
import { noiseOf } from "./relief.js";
import { tl } from "./text.js";

export const ENC_SITES = { road: "Road through the woods", camp: "Campsite", tower: "Ruined watchtower", ford: "River ford",
  ambush: "Ambush on the road", stones: "Standing stones", chapel: "Ruined chapel", bridge: "River bridge" };
export const ENC_SIZES = { small: [30, 22], medium: [40, 30], large: [52, 40] };
export const ENC_CLIMATES = ["temperate", "snow", "swamp", "mountain", "tropical", "desert"];

function rngOf(seed) { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** a smooth wandering line from one side to the other: points every half square */
function wander(R, from, to, amp, n = 5) {
  const ctrl = []; for (let i = 0; i <= n; i++) { const t = i / n, x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, nx = -(to.y - from.y), ny = to.x - from.x, l = Math.hypot(nx, ny) || 1, o = i === 0 || i === n ? 0 : (R() - 0.5) * 2 * amp;
    ctrl.push({ x: x + nx / l * o, y: y + ny / l * o }); }
  const pts = []; // Catmull-Rom through the control points
  for (let i = 0; i < ctrl.length - 1; i++) { const p0 = ctrl[Math.max(0, i - 1)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(ctrl.length - 1, i + 2)], steps = Math.max(2, Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) * 2));
    for (let s = 0; s < steps; s++) { const t = s / steps, t2 = t * t, t3 = t2 * t;
      pts.push({ x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3) }); } }
  pts.push(ctrl.at(-1)); return pts;
}
const distTo = (pts, x, y) => { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)); d = Math.min(d, Math.hypot(a.x + dx * t - x, a.y + dy * t - y)); } return d; };
const nearest = (pts, x, y) => { let best = 0, d = Infinity; pts.forEach((p, i) => { const e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = i; } }); return best; };

/**
 * Plan an encounter map. o: { site, size, climate, night }.
 * Returns { seed, site, climate, cols, rows, road, roadW, river?, ford?, bridge?, glades, trees, bushes, rocks, tents, ruin?, circle?, chapel?, wagon?, pond?,
 *   logs, stumps, flowers, fairy?, props, walls, lights, regions, notes }
 * (squares; walls { x1, y1, x2, y2, kind: "stone" | "tent" | "trunk", door? }; props { name, x, y, w, h, rot }).
 */
export function makeEncounter(seed, o = {}) {
  const site = ENC_SITES[o.site] ? o.site : "road", [cols, rows] = ENC_SIZES[o.size] ?? ENC_SIZES.medium, climate = ENC_CLIMATES.includes(o.climate) ? o.climate : "temperate";
  const R = rngOf(`${seed}:${site}`), N = noiseOf(`${seed}:woods`);
  // the road: in on one side, out on the other (across the long way); a ford's river runs the other way
  const roadW = site === "road" ? 3 : 2.6;
  // (a site with a clearing needs room beside the road: the road keeps to one side of the map, the clearing takes the other)
  const roomy = ["camp", "tower", "stones", "chapel"].includes(site), band = roomy ? (R() < 0.5 ? 0.22 : 0.64) : 0.3, span = roomy ? 0.14 : 0.4;
  const yIn = rows * (band + R() * span), yOut = rows * (band + R() * span);
  const road = wander(R, { x: -1, y: yIn }, { x: cols + 1, y: yOut }, rows * (roomy ? 0.09 : 0.16), 5);
  let river = null, ford = null, bridge = null;
  if (site === "ford" || site === "bridge") { const xIn = cols * (0.4 + R() * 0.2), xOut = cols * (0.4 + R() * 0.2), w = 6 + R() * 3;
    river = { pts: wander(R, { x: xIn, y: -1 }, { x: xOut, y: rows + 1 }, cols * 0.08, 4), w };
    // where the road meets it
    let bi = 0, bd = Infinity; road.forEach((p, i) => { const d = distTo(river.pts, p.x, p.y); if (d < bd) { bd = d; bi = i; } });
    if (site === "ford") ford = { x: road[bi].x, y: road[bi].y, r: river.w * 0.75 + 1.5 };
    else { const a0 = road[Math.max(0, bi - 2)], a1 = road[Math.min(road.length - 1, bi + 2)]; bridge = { x: road[bi].x, y: road[bi].y, a: Math.atan2(a1.y - a0.y, a1.x - a0.x), len: river.w + 3.4, w: roadW + 0.7 }; }
  }
  // clearings: the camp's beside the road, the tower's on a rise back from it; a glade or two anywhere
  const glades = [], side = R() < 0.5 ? -1 : 1, mid = road[Math.floor(road.length * (0.35 + R() * 0.3))], ri = road.indexOf(mid), nb = road[Math.min(road.length - 1, ri + 2)];
  const tx = nb.x - mid.x, ty = nb.y - mid.y, tl0 = Math.hypot(tx, ty) || 1, nx = -ty / tl0 * side, ny = tx / tl0 * side;
  const onRoad = (x, y, pad) => distTo(road, x, y) < roadW / 2 + pad, inRiver = (x, y, pad) => river && distTo(river.pts, x, y) < river.w / 2 + pad;
  // the site's clearing: beside the road but with all of it (tents, walls, graves) clear of the road and on the map, facing the nearest bit of road
  let site0 = null, chapelSv = 1;
  const fitsAll = pts => pts.every(p => p.x > 0.4 && p.y > 0.4 && p.x < cols - 0.4 && p.y < rows - 0.4 && distTo(road, p.x, p.y) > roadW / 2 + 0.5 && !inRiver(p.x, p.y, 0.5));
  const ringPts = (x, y, r) => Array.from({ length: 20 }, (_, k) => ({ x: x + Math.cos(k * 0.314) * r, y: y + Math.sin(k * 0.314) * r }));
  const chapelGeo = (cx, cy, sv) => { const n0 = road[nearest(road, cx, cy)], ua = Math.atan2(n0.y - cy, n0.x - cx), cu = Math.cos(ua), su = Math.sin(ua); return { ua, L: (u, v) => ({ x: cx + u * cu - v * sv * su, y: cy + u * su + v * sv * cu }) }; };
  const chapelPts = G => [[-4, -5.2], [4, -5.2], [4, -0.4], [-4, -0.4], [-3.6, 6], [3.6, 6], [3.6, 0.8], [-3.6, 0.8], [0, -5.2], [0, 6], [-4, 2.8], [3.8, 2.8]].map(([u, v]) => G.L(u, v));
  const siteOk = { camp: (x, y) => fitsAll(ringPts(x, y, 6.2)), tower: (x, y) => fitsAll(ringPts(x, y, 5.2)), stones: (x, y) => fitsAll(ringPts(x, y, rows < 26 ? 4.6 : 5.3)),
    chapel: (x, y) => { for (const sv of [1, -1]) if (fitsAll(chapelPts(chapelGeo(x, y, sv)))) { chapelSv = sv; return true; } return false; } }[site];
  if (siteOk) {
    const siteR = { camp: 6.5, tower: 8.5, stones: 7, chapel: 8.6 }[site], siteD = { camp: 5.5, tower: 8, stones: 7, chapel: 8 }[site];
    const first = { x: mid.x + nx * (roadW / 2 + siteD), y: mid.y + ny * (roadW / 2 + siteD) };
    let at = siteOk(first.x, first.y) ? first : null;
    for (let k = 0; !at && k < 300; k++) { const i = Math.floor(road.length * (0.08 + R() * 0.84)), sd = R() < 0.5 ? -1 : 1, d = roadW / 2 + siteD * (0.7 + R() * 0.9), p = road[i], q = road[Math.min(road.length - 1, i + 2)], o = road[Math.max(0, i - 2)], l = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      const x = p.x - (q.y - o.y) / l * d * sd, y = p.y + (q.x - o.x) / l * d * sd; if (siteOk(x, y)) at = { x, y }; }
    site0 = { ...(at ?? first), r: siteR }; glades.push(site0);
    if (!at) { const k = site === "chapel" ? 0.95 : 0.8; site0.x = Math.max(site0.r * k, Math.min(cols - site0.r * k, site0.x)); site0.y = Math.max(site0.r * k, Math.min(rows - site0.r * k, site0.y)); } // (nothing fits: the old way, onto the map)
  }
  const near0 = site0 ? road[nearest(road, site0.x, site0.y)] : mid; // (the bit of road the site looks to)
  for (let k = 0, n = 1 + Math.floor(R() * 2); k < n; k++) glades.push({ x: R() * cols, y: R() * rows, r: 2.5 + R() * 3, small: true });
  const inGlade = (x, y, pad = 0) => glades.some(g => Math.hypot(g.x - x, g.y - y) < g.r + pad);
  const inSite = (x, y, pad = 0) => !!site0 && Math.hypot(site0.x - x, site0.y - y) < site0.r + pad;
  // a pond in the woods (not by a river), and a rocky outcrop: somewhere clear of the road and the site
  let pond = null, outcrop = null;
  const spot = (clear, tries = 30) => { for (let k = 0; k < tries; k++) { const x = 4 + R() * (cols - 8), y = 4 + R() * (rows - 8); if (!onRoad(x, y, clear + 1.5) && !inRiver(x, y, clear + 1) && !inSite(x, y, clear + 1)) return { x, y }; } return null; };
  if (!river && climate !== "desert" && climate !== "snow" && R() < (climate === "swamp" ? 0.85 : 0.4)) { const rx = 1.8 + R() * 1.4, at = spot(rx); if (at) pond = { ...at, rx, ry: rx * (0.6 + R() * 0.25), a: R() * Math.PI }; }
  const inPond = (x, y, pad = 0) => { if (!pond) return false; const dx = x - pond.x, dy = y - pond.y, c = Math.cos(pond.a), s = Math.sin(pond.a), u = dx * c + dy * s, v = -dx * s + dy * c; return (u / (pond.rx + pad)) ** 2 + (v / (pond.ry + pad)) ** 2 < 1; };
  if (R() < ({ mountain: 0.85, desert: 0.7, snow: 0.5 }[climate] ?? 0.3)) { const at = spot(2.6); if (at && !inPond(at.x, at.y, 4)) outcrop = { ...at, r: 2.4 }; }
  const inOutcrop = (x, y, pad = 0) => !!outcrop && Math.hypot(outcrop.x - x, outcrop.y - y) < outcrop.r + pad;
  // the woods: thick where the noise says so, thinner by the road; sparse in the desert and up a mountain
  const thick = { temperate: 0.42, snow: 0.45, swamp: 0.48, mountain: 0.52, tropical: 0.38, desert: 0.56 }[climate];
  const kindOf = () => ({ snow: "pine", mountain: R() < 0.7 ? "pine" : "broad", swamp: R() < 0.5 ? "willow" : "broad", tropical: R() < 0.45 ? "palm" : "broad", desert: R() < 0.6 ? "palm" : "scrub" }[climate] ?? (R() < 0.18 ? "pine" : "broad"));
  const trees = [], bushes = [], rocks = [];
  for (let y = -1; y < rows + 1; y += 1.9) for (let x = -1 + ((y / 1.9) % 2) * 0.95; x < cols + 1; x += 1.9) {
    const px = x + (R() - 0.5) * 1.3, py = y + (R() - 0.5) * 1.3, v = N.fbm(px / 9, py / 9);
    if (v < thick || onRoad(px, py, 1.2) || inRiver(px, py, 1.0) || inGlade(px, py, 0.5) || inPond(px, py, 0.8) || inOutcrop(px, py, 0.2)) { if (v > thick - 0.1 && R() < 0.35 && !onRoad(px, py, 0.6) && !inRiver(px, py, 0.3) && !inGlade(px, py, -0.5) && !inPond(px, py, 0.2) && !inOutcrop(px, py)) bushes.push({ x: px, y: py, r: 0.35 + R() * 0.35 }); continue; }
    const kind = kindOf(), r = kind === "scrub" ? 0.6 + R() * 0.4 : 1.0 + R() * 1.1 + (v - thick) * 1.5;
    trees.push({ x: px, y: py, r: Math.min(2.3, r), kind, trunk: kind !== "scrub" && kind !== "palm" && r > 1.95 });
  }
  for (let k = 0, n = Math.round(cols * rows / (climate === "mountain" || climate === "desert" ? 90 : 220)); k < n; k++) { const x = R() * cols, y = R() * rows; if (onRoad(x, y, 0.8) || inRiver(x, y, 0.2) || inGlade(x, y, -1) || inPond(x, y, 0.3) || inSite(x, y)) continue; rocks.push({ x, y, r: 0.4 + R() * 0.7 }); }
  const props = [], walls = [], lights = [], regions = [], tents = [], notes = [], logs = [], stumps = [], flowers = [];
  const clearTrees = test => { for (let k = trees.length - 1; k >= 0; k--) if (test(trees[k])) trees.splice(k, 1); };
  const box = (cx, cy, w, h, a, kind) => { const ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => ({ x: cx + u * ca - v * sa, y: cy + u * sa + v * ca }), c = [P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)];
    for (let k = 0; k < 4; k++) walls.push({ ...seg(c[k], c[(k + 1) % 4]), kind }); };
  // the outcrop: a knot of boulders, the big ones blocking sight
  if (outcrop) for (let k = 0, n = 4 + Math.floor(R() * 3); k < n; k++) { const a = R() * 6.28, d = k ? 0.8 + R() * 1.4 : 0, r = k ? 0.55 + R() * 0.6 : 1.1 + R() * 0.3, x = outcrop.x + Math.cos(a) * d, y = outcrop.y + Math.sin(a) * d;
    rocks.push({ x, y, r, big: true }); if (r > 0.95) { const m = 8; for (let i = 0; i < m; i++) { const a1 = i * 6.283 / m, a2 = (i + 1) * 6.283 / m, q = r * 0.75; walls.push({ x1: x + Math.cos(a1) * q, y1: y + Math.sin(a1) * q * 0.8, x2: x + Math.cos(a2) * q, y2: y + Math.sin(a2) * q * 0.8, kind: "rock" }); } } }
  if (pond) regions.push({ name: tl("Enc.Pond", "Pond (difficult terrain)"), kind: "difficult", ellipse: { x: pond.x, y: pond.y, rx: pond.rx, ry: pond.ry, a: pond.a } });
  let ruin = null;
  if (site === "camp") {
    const { x: fx, y: fy } = site0; props.push({ name: "Campfire", x: fx, y: fy, w: 1.1, h: 1.1 }, { name: "Cooking pot", x: fx + 0.9, y: fy - 0.5, w: 0.7, h: 0.5 });
    lights.push({ x: fx, y: fy, dim: 30, bright: 15, color: "#ff8a2a", flicker: true });
    const nb = 3 + Math.floor(R() * 3), a0 = R() * 6.28;
    for (let k = 0; k < nb; k++) { const a = a0 + k * 6.283 / nb + (R() - 0.5) * 0.3, d = 2.4; props.push({ name: "Sleeping roll", x: fx + Math.cos(a) * d, y: fy + Math.sin(a) * d, w: 0.6, h: 1.4, rot: a * 180 / Math.PI + 90 }); }
    // two tents round the far side, their doors to the fire
    for (const da of [-0.9, 0.9]) { const a = Math.atan2(near0.y - fy, near0.x - fx) + Math.PI + da, d = 4.6, cx = fx + Math.cos(a) * d, cy = fy + Math.sin(a) * d, rot = a + Math.PI; // (door faces the fire)
      tents.push({ x: cx, y: cy, w: 2.2, h: 2.8, a: rot }); const ca = Math.cos(rot), sa = Math.sin(rot), P = (u, v) => ({ x: cx + u * ca - v * sa, y: cy + u * sa + v * ca });
      const c = [P(-1.4, -1.1), P(1.4, -1.1), P(1.4, 1.1), P(-1.4, 1.1)]; // u along the tent; the door end at u = +1.4
      walls.push({ ...seg(c[0], c[1]), kind: "tent" }, { ...seg(c[2], c[3]), kind: "tent" }, { ...seg(c[3], c[0]), kind: "tent" }, { ...seg(c[1], c[2]), kind: "tent", door: true }); }
    for (const [n, w, h] of [["Crate", 0.8, 0.8], ["Sack", 0.55, 0.55], ["Barrel", 0.7, 0.7], ["Sack", 0.55, 0.55]]) { const a = R() * 6.28, d = 3.2 + R() * 1.2; props.push({ name: n, x: fx + Math.cos(a) * d, y: fy + Math.sin(a) * d, w, h, rot: R() * 360 }); }
    notes.push({ title: tl("Enc.CampTitle", "The camp"), x: fx, y: fy, html: tl("Enc.CampNote", "<p>A camp in a clearing off the road: a fire still burning, two tents with their flaps to it, bedrolls round it, packs and stores.</p><p><b>Who is here?</b> Travellers, bandits watching the road, a patrol, or no one at all: the fire is warm but the camp is empty.</p><p>The tents block sight; their door flaps open. The fire gives light (darken the scene for a camp at night).</p>") });
  }
  if (site === "tower") {
    const { x: cx, y: cy } = site0, Ro = 3.6, th = 0.8, gap0 = R() * 6.28, gapW = 1.2 + R() * 0.6, door = Math.atan2(near0.y - cy, near0.x - cx); // (the door looks down to the road)
    ruin = { x: cx, y: cy, ro: Ro, ri: Ro - th, gap0, gapW, door, rise: 9 };
    const n = 24, inGap = a => { const d = Math.abs(((a - gap0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d < gapW / 2; }, isDoor = a => Math.abs(((a - door + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.22;
    for (const rr of [Ro, Ro - th]) for (let k = 0; k < n; k++) { const a1 = k * 6.283 / n, a2 = (k + 1) * 6.283 / n, am = (a1 + a2) / 2; if (inGap(am) || isDoor(am)) continue;
      walls.push({ x1: cx + Math.cos(a1) * rr, y1: cy + Math.sin(a1) * rr, x2: cx + Math.cos(a2) * rr, y2: cy + Math.sin(a2) * rr, kind: "stone" }); }
    ruin.rubble = []; for (let k = 0; k < 7; k++) { const a = gap0 + (R() - 0.5) * gapW * 1.4, d = Ro + 0.6 + R() * 2.5; ruin.rubble.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: 0.3 + R() * 0.45 }); }
    for (let k = 0; k < 3; k++) { const a = gap0 + (R() - 0.5) * gapW, d = Ro + 1 + R() * 1.8; props.push({ name: "Rubble", x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, w: 1.1, h: 1, rot: R() * 360 }); }
    const sa = door + Math.PI; props.push({ name: "Stairs spiral", x: cx + Math.cos(sa) * (Ro - th - 1.05), y: cy + Math.sin(sa) * (Ro - th - 1.05), w: 2, h: 2, rot: sa * 180 / Math.PI });
    props.push({ name: "Bones", x: cx + Math.cos(door + 1.8) * 1.2, y: cy + Math.sin(door + 1.8) * 1.2, w: 0.9, h: 0.55, rot: R() * 360 });
    // an outbuilding, fallen in: two walls of an L, rubble where the rest stood
    const s1 = R() < 0.5 ? 1 : -1, ow = 4, oh = 3, outAt = sg => { const oa = door + sg * 1.3; return { ox: cx + Math.cos(oa) * 6.2, oy: cy + Math.sin(oa) * 6.2 }; };
    const og = [s1, -s1].map(outAt).find(({ ox, oy }) => fitsAll([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: ox + a * ow / 2, y: oy + b * oh / 2 })))); // (on whichever side is clear of the road; none if neither is)
    if (og) { const { ox, oy } = og; ruin.out = { x: ox - ow / 2, y: oy - oh / 2, w: ow, h: oh };
      walls.push({ x1: ox - ow / 2, y1: oy - oh / 2, x2: ox + ow / 2, y2: oy - oh / 2, kind: "stone" }, { x1: ox - ow / 2, y1: oy - oh / 2, x2: ox - ow / 2, y2: oy + oh / 2, kind: "stone" });
      props.push({ name: "Rubble", x: ox + ow / 2 - 0.6, y: oy + oh / 2 - 0.6, w: 1.2, h: 1.1, rot: R() * 360 }); }
    notes.push({ title: tl("Enc.TowerTitle", "The watchtower"), x: cx, y: cy, html: tl("Enc.TowerNote", "<p>A ruined watchtower on a rise above the road: a round shell of stone, its roof and floors long gone, one side fallen in. A spiral stair still climbs the inside of the wall to a broken top, 30 feet up, with a view down the road both ways.</p><p>The fallen side is a slope of rubble (difficult terrain); the doorway faces the road. Beside it, two walls of an outbuilding still stand.</p><p><b>Who is here?</b> Bandits using it as a lookout, a beast's den, or an old guard who never left.</p>") });
    regions.push({ name: tl("Enc.Rubble", "Rubble (difficult terrain)"), kind: "difficult", circle: { x: cx + Math.cos(gap0) * (Ro + 1.6), y: cy + Math.sin(gap0) * (Ro + 1.6), r: 2.2 } });
  }
  let wagon = null, circle = null, chapel = null;
  if (site === "ambush") {
    const p = road[ri], q = road[Math.min(road.length - 1, ri + 2)], ra = Math.atan2(q.y - p.y, q.x - p.x);
    // a tree felled across the road: its root plate up in the woods on one side (that blocks sight), the trunk over the road (difficult terrain)
    const la = ra + Math.PI / 2 + (R() - 0.5) * 0.5, s0 = side, reach = roadW / 2 + 3 + R() * 1.5, back = roadW / 2 + 1.5 + R();
    const A = { x: p.x + Math.cos(la) * reach * s0, y: p.y + Math.sin(la) * reach * s0 }, B = { x: p.x - Math.cos(la) * back * s0, y: p.y - Math.sin(la) * back * s0 };
    logs.push({ x1: A.x, y1: A.y, x2: B.x, y2: B.y, r: 0.6, roots: true, crown: true });
    box(A.x, A.y, 1.2, 1.9, la, "trunk");
    regions.push({ name: tl("Enc.Log", "Fallen tree (difficult terrain)"), kind: "difficult", line: [A, B], w: 1.6 });
    // a wagon, overturned on the road short of it, its load spilled
    const j = Math.max(2, ri - 10 - Math.floor(R() * 5)), wp = road[j], wq = road[j + 1], wa = Math.atan2(wq.y - wp.y, wq.x - wp.x), ws = R() < 0.5 ? -1 : 1;
    wagon = { x: wp.x - Math.sin(wa) * ws * (roadW / 2 - 0.2), y: wp.y + Math.cos(wa) * ws * (roadW / 2 - 0.2), a: wa + ws * (0.3 + R() * 0.3), len: 3.8, wid: 2 };
    box(wagon.x, wagon.y, wagon.len, wagon.wid, wagon.a, "wagon");
    for (const [n, w, h] of [["Crate", 0.8, 0.8], ["Crate", 0.8, 0.8], ["Barrel", 0.7, 0.7], ["Sack", 0.55, 0.55], ["Sack", 0.55, 0.55], ["Chest", 0.9, 0.6]]) {
      for (let t = 0; t < 8; t++) { const a = R() * 6.28, d = 2 + R() * 1.6, x = wagon.x + Math.cos(a) * d, y = wagon.y + Math.sin(a) * d; if (!onRoad(x, y, 0.6) || props.some(o => Math.hypot(o.x - x, o.y - y) < 0.9)) continue; props.push({ name: n, x, y, w, h, rot: R() * 360 }); break; } }
    // thick cover both sides where the attackers wait
    for (let k = 0; k < 18; k++) { const i = Math.max(0, Math.min(road.length - 1, ri + Math.round((R() - 0.5) * 30))), sd = R() < 0.5 ? -1 : 1, n0 = road[Math.min(road.length - 1, i + 1)], n1 = road[Math.max(0, i - 1)], l = Math.hypot(n0.x - n1.x, n0.y - n1.y) || 1;
      const d = roadW / 2 + 1.4 + R() * 2.2, x = road[i].x - (n0.y - n1.y) / l * d * sd, y = road[i].y + (n0.x - n1.x) / l * d * sd; if (inRiver(x, y, 0.3)) continue; bushes.push({ x, y, r: 0.5 + R() * 0.35 }); }
    const Bx = { x: B.x - Math.cos(la) * 1.2 * s0, y: B.y - Math.sin(la) * 1.2 * s0 }; // (its crown, beyond the far end)
    clearTrees(t => distTo([A, B], t.x, t.y) < t.r * 0.8 + 0.8 || Math.hypot(t.x - A.x, t.y - A.y) < t.r + 1.2 || Math.hypot(t.x - Bx.x, t.y - Bx.y) < t.r + 1.6 || Math.hypot(t.x - wagon.x, t.y - wagon.y) < 3.2);
    notes.push({ title: tl("Enc.AmbushTitle", "The ambush"), x: p.x, y: p.y, html: tl("Enc.AmbushNote", "<p>A tree lies across the road, fresh-cut: the axe marks are plain to anyone who looks. Short of it a wagon lies on its side, its load spilled over the road, a wheel still turning.</p><p>The trunk is difficult terrain and half cover; its root plate and the wagon block sight. The undergrowth either side of the road is thick: a good place to wait with a bow.</p><p><b>Who is here?</b> Bandits on both sides of the road, waiting for whoever stops to clear it. Or the ambush has already happened, and the wagon's people are gone.</p>") });
  }
  if (site === "stones") {
    const { x: cx, y: cy } = site0, small = rows < 26, n = (small ? 8 : 9) + Math.floor(R() * 4), rr = small ? 3.6 : 4.3; circle = { x: cx, y: cy, r: rr, stones: [] };
    for (let k = 0; k < n; k++) { const a = k * 6.283 / n + (R() - 0.5) * 0.15, fallen = R() < 0.2, x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      const st = { x: fallen ? x + Math.cos(a) * 0.6 : x, y: fallen ? y + Math.sin(a) * 0.6 : y, w: fallen ? 1.9 : 1.05, h: fallen ? 0.8 : 0.62, a: fallen ? a + (R() - 0.5) * 0.8 : a + Math.PI / 2 + (R() - 0.5) * 0.3, fallen };
      circle.stones.push(st); if (!fallen) box(st.x, st.y, st.w * 0.85, st.h * 0.8, st.a, "stone"); }
    props.push({ name: "Altar", x: cx, y: cy, w: 1.7, h: 1.15, rot: (R() - 0.5) * 40 + Math.atan2(near0.y - cy, near0.x - cx) * 180 / Math.PI + 90 });
    for (let k = 0; k < 3; k++) { const st = circle.stones[Math.floor(R() * n)]; props.push({ name: "Moss", x: st.x + (R() - 0.5) * 1.6, y: st.y + (R() - 0.5) * 1.6, w: 1.1, h: 1.1, rot: R() * 360 }); }
    if (R() < 0.5) props.push({ name: "Bones", x: cx + 1.4, y: cy + 0.9, w: 0.9, h: 0.55, rot: R() * 360 });
    lights.push({ x: cx, y: cy, dim: 22, bright: 4, color: "#8fb4ff", flicker: false });
    notes.push({ title: tl("Enc.StonesTitle", "The standing stones"), x: cx, y: cy, html: tl("Enc.StonesNote", "<p>A ring of standing stones in a clearing off the road, each twice the height of a man, grey with lichen. One or two have fallen. In the middle lies a flat altar stone, stained dark.</p><p>The standing stones block sight. A faint blue light hangs over the altar (darken the scene to see it).</p><p><b>Who is here?</b> Cultists at a rite, a druid keeping the old ways, or a spirit bound to the circle that wakes when someone steps inside.</p>") });
  }
  if (site === "chapel") {
    const { x: cx, y: cy } = site0, { ua, L } = chapelGeo(cx, cy, chapelSv);
    // the chapel: its door toward the road (u = +U), on one side of the clearing; the graveyard on the other
    const U = 4, V0 = -5.2, V1 = -0.4, vm = (V0 + V1) / 2, pieces = [];
    const sideOf = (a, b, gaps) => { // a wall from a to b (in u,v), with gaps [t0, t1] along it, as solid pieces
      const len = Math.hypot(b.u - a.u, b.v - a.v), cuts = [...gaps].sort((p, q) => p[0] - q[0]); let t = 0;
      for (const [g0, g1] of [...cuts, [len, len]]) { if (g0 > t + 0.05) pieces.push({ a: { u: a.u + (b.u - a.u) * t / len, v: a.v + (b.v - a.v) * t / len }, b: { u: a.u + (b.u - a.u) * g0 / len, v: a.v + (b.v - a.v) * g0 / len } }); t = g1; } };
    const breach = () => { const t0 = 1.5 + R() * 4, w = 1.2 + R() * 0.8; return [t0, t0 + w]; }, b1 = breach(), dw = V1 - V0;
    sideOf({ u: -U, v: V0 }, { u: U, v: V0 }, [b1]);                                 // the far long wall, broken through
    sideOf({ u: U, v: V0 }, { u: U, v: V1 }, [[dw / 2 - 0.7, dw / 2 + 0.7]]);         // the door end
    sideOf({ u: U, v: V1 }, { u: -U, v: V1 }, R() < 0.6 ? [breach()] : []);           // the near long wall
    sideOf({ u: -U, v: V1 }, { u: -U, v: V0 }, []);                                   // the altar end
    for (const pc of pieces) walls.push({ ...seg(L(pc.a.u, pc.a.v), L(pc.b.u, pc.b.v)), kind: "stone" });
    chapel = { x: cx, y: cy, ua, sv: chapelSv, U, V0, V1, pieces: pieces.map(pc => [L(pc.a.u, pc.a.v), L(pc.b.u, pc.b.v)]), corners: [L(-U, V0), L(U, V0), L(U, V1), L(-U, V1)], graves: [], yard: [L(-3.6, 0.8), L(3.6, 0.8), L(3.6, 6), L(-3.6, 6)], gate: [L(3.6, 2.8), L(3.6, 4)] };
    const deg = a => a * 180 / Math.PI, at = (u, v) => L(u, v);
    { const p = at(-U + 1, vm); props.push({ name: "Altar", x: p.x, y: p.y, w: 1.6, h: 1.1, rot: deg(ua) + 90 }); }
    for (const u of [-1.4, 0.2, 1.8]) for (const dv of [-1.2, 1.2]) { if (R() < 0.25) continue; const p = at(u + (R() - 0.5) * 0.3, vm + dv); props.push({ name: "Bench", x: p.x, y: p.y, w: 1.7, h: 0.5, rot: deg(ua) + 90 + (R() < 0.3 ? (R() - 0.5) * 70 : 0) }); }
    { const t = (b1[0] + b1[1]) / 2, p = at(-U + t, V0 - 1); props.push({ name: "Rubble", x: p.x, y: p.y, w: 1.3, h: 1.1, rot: R() * 360 }); const p2 = at(-U + t + 0.3, V0 + 0.8); props.push({ name: "Rubble", x: p2.x, y: p2.y, w: 1, h: 0.9, rot: R() * 360 }); }
    if (R() < 0.6) { const p = at(-U + 1.2, V0 + 0.9); props.push({ name: "Statue", x: p.x, y: p.y, w: 0.9, h: 0.9, rot: deg(ua) + 180 }); }
    // the graves, in rows, their stones at the head (away from the road)
    for (const u of [-2.6, -0.9, 0.8, 2.5]) for (const v of [1.9, 3.4, 4.9]) { if (R() < 0.2) continue; chapel.graves.push({ ...at(u, v), a: ua, tilt: (R() - 0.5) * 0.4, open: R() < 0.07 }); }
    notes.push({ title: tl("Enc.ChapelTitle", "The ruined chapel"), x: cx, y: cy, html: tl("Enc.ChapelNote", "<p>A small stone chapel in a clearing off the road, long abandoned: its roof is gone, a wall has fallen in, the pews are overturned. The altar still stands at the far end. Beside it lies the graveyard, inside a low stone wall, its stones leaning; one grave is open.</p><p>The chapel walls block sight; the graveyard wall is low (half cover).</p><p><b>Who is here?</b> The dead, not resting; grave robbers at work; or a hermit priest who never left.</p>") });
  }
  if (site === "bridge") {
    const { x, y, a, len, w } = bridge, ca = Math.cos(a), sa = Math.sin(a), P = (u, v) => ({ x: x + u * ca - v * sa, y: y + u * sa + v * ca });
    for (const v of [-w / 2, w / 2]) walls.push({ ...seg(P(-len / 2, v), P(len / 2, v)), kind: "parapet" });
    regions.push({ name: tl("Enc.Deep", "Deep water (swim)"), kind: "deep", line: river.pts, w: river.w, minusPoly: [P(-len / 2, -w / 2 - 0.2), P(len / 2, -w / 2 - 0.2), P(len / 2, w / 2 + 0.2), P(-len / 2, w / 2 + 0.2)] });
    notes.push({ title: tl("Enc.BridgeTitle", "The bridge"), x, y, html: tl("Enc.BridgeNote", "<p>The road crosses a deep, fast river on an old stone bridge of a single arch, wide enough for a cart, with a waist-high parapet each side.</p><p>The parapet gives half cover and stops a creature being pushed off (unless it is lifted over). The water is deep: a creature in it swims (Strength (Athletics) DC 12 each turn or be swept 10 feet downstream).</p><p><b>Who is here?</b> A toll-keeper and his bullies, something living under the arch, or riders meeting on the bridge from both ends.</p>") });
  }
  if (site === "ford") {
    regions.push({ name: tl("Enc.Ford", "The ford (difficult terrain)"), kind: "difficult", circle: { x: ford.x, y: ford.y, r: ford.r * 0.8 } });
    regions.push({ name: tl("Enc.Deep", "Deep water (swim)"), kind: "deep", line: river.pts, w: river.w, minus: { x: ford.x, y: ford.y, r: ford.r * 0.8 } });
    notes.push({ title: tl("Enc.FordTitle", "The ford"), x: ford.x, y: ford.y, html: tl("Enc.FordNote", "<p>The road crosses the river at a ford: knee-deep water over gravel, fast but steady, stepping stones for those on foot. Up and down stream the river runs deep and quick.</p><p>The ford is difficult terrain. Off it, the water is deep: a creature swims (Strength (Athletics) DC 12 each turn or be swept 10 feet downstream).</p><p><b>Who is here?</b> A toll-keeper's men, an ambush from the far bank, or something under the water.</p>") });
    for (let k = 0; k < 6; k++) { const p = river.pts[nearest(river.pts, ford.x, ford.y) + Math.round((R() - 0.5) * 6)] ?? ford; rocks.push({ x: p.x + (R() - 0.5) * river.w * 0.6, y: p.y + (R() - 0.5) * 2, r: 0.3 + R() * 0.25, wet: true }); }
  }
  // fallen logs and stumps in the woods; flowers in the clearings; ferns at the edges of the trees; a fairy ring
  const free = (x, y, pad) => x > 1 && y > 1 && x < cols - 1 && y < rows - 1 && !onRoad(x, y, pad + 0.6) && !inRiver(x, y, pad + 0.5) && !inSite(x, y, pad) && !inPond(x, y, pad) && !inOutcrop(x, y, pad) && !(wagon && Math.hypot(wagon.x - x, wagon.y - y) < 3.5);
  for (let k = 0, n = Math.round(cols * rows / 500 + R() * 2); k < n; k++) for (let t = 0; t < 10; t++) { const x = R() * cols, y = R() * rows, a = R() * Math.PI, l = 2.4 + R() * 1.8, x1 = x - Math.cos(a) * l / 2, y1 = y - Math.sin(a) * l / 2, x2 = x + Math.cos(a) * l / 2, y2 = y + Math.sin(a) * l / 2;
    if (!free(x1, y1, 0.6) || !free(x2, y2, 0.6) || !free(x, y, 0.6)) continue; logs.push({ x1, y1, x2, y2, r: 0.3 + R() * 0.15 }); clearTrees(tr => tr.trunk && distTo([{ x: x1, y: y1 }, { x: x2, y: y2 }], tr.x, tr.y) < 0.8); break; }
  for (let k = 0, n = Math.round(cols * rows / 140); k < n; k++) { const x = R() * cols, y = R() * rows; if (!free(x, y, 0.3) || trees.some(tr => Math.hypot(tr.x - x, tr.y - y) < tr.r * 0.6)) continue; stumps.push({ x, y, r: 0.3 + R() * 0.2 }); }
  const bloom = { temperate: ["#e8d44a", "#f2f2f0", "#c96ad0", "#e0704a"], swamp: ["#f2f2f0", "#d8d070"], mountain: ["#8fa8e8", "#f2f2f0", "#e8d44a"], tropical: ["#f05a7a", "#f2a23a", "#f2f2f0"] }[climate];
  if (bloom) for (const gl of glades) for (let k = 0, n = Math.round(gl.r * gl.r * 1.6); k < n; k++) { const a = R() * 6.28, d = Math.sqrt(R()) * gl.r * 0.95, x = gl.x + Math.cos(a) * d, y = gl.y + Math.sin(a) * d; if (onRoad(x, y, 0.2) || inRiver(x, y, 0.2) || inPond(x, y, 0.1)) continue; if (site0 && gl === site0 && Math.hypot(x - gl.x, y - gl.y) < gl.r * 0.55) continue; flowers.push({ x, y, col: bloom[k % bloom.length] }); }
  const open = (x, y, r) => !trees.some(tr => Math.hypot(tr.x - x, tr.y - y) < tr.r + r) && !props.some(o => Math.hypot(o.x - x, o.y - y) < 0.9);
  if (bloom) for (const gl of glades.filter(g => g.small)) { const x = gl.x + (R() - 0.5) * gl.r, y = gl.y + (R() - 0.5) * gl.r; if (free(x, y, 0.4) && open(x, y, 0.4)) props.push({ name: "Plant flowers", x, y, w: 0.9, h: 0.9, rot: R() * 360 }); }
  if (["temperate", "swamp", "tropical", "mountain"].includes(climate)) for (let k = 0, n = Math.round(cols * rows / 110); k < n && trees.length; k++) { const tr = trees[Math.floor(R() * trees.length)], a = R() * 6.28, x = tr.x + Math.cos(a) * (tr.r + 0.4), y = tr.y + Math.sin(a) * (tr.r + 0.4);
    if (free(x, y, 0.3) && open(x, y, 0.35)) props.push({ name: "Plant fern", x, y, w: 0.9, h: 0.9, rot: R() * 360 }); }
  for (const lg of logs) if (!lg.roots && R() < 0.5) { const t = 0.2 + R() * 0.6, x = lg.x1 + (lg.x2 - lg.x1) * t + (R() - 0.5) * 0.4, y = lg.y1 + (lg.y2 - lg.y1) * t + 0.75; if (free(x, y, 0) && open(x, y, 0.3)) props.push({ name: "Plant mushrooms", x, y, w: 0.6, h: 0.6, rot: R() * 360 }); }
  let fairy = null;
  if ((climate === "temperate" || climate === "swamp") && R() < 0.5) { const gl = glades.find(g => g.small && free(g.x, g.y, 1.4)); if (gl) fairy = { x: gl.x, y: gl.y, r: 1.1 + R() * 0.4 }; }
  for (let k = props.length - 1; k >= 0; k--) { const q = props[k]; if (q.x < 0.3 || q.y < 0.3 || q.x > cols - 0.3 || q.y > rows - 0.3) props.splice(k, 1); } // (rubble thrown off the edge of the map)
  // tree trunks: a big tree hides what is behind it
  for (const t of trees) if (t.trunk) { const s = 0.28; walls.push(...[[-s, 0, 0, -s], [0, -s, s, 0], [s, 0, 0, s], [0, s, -s, 0]].map(([a, b, c, d]) => ({ x1: t.x + a, y1: t.y + b, x2: t.x + c, y2: t.y + d, kind: "trunk" }))); }
  if (site === "road") notes.push({ title: tl("Enc.RoadTitle", "The road"), x: mid.x, y: mid.y, html: tl("Enc.RoadNote", "<p>A road through thick woods: wheel ruts, roots across it, the trees close on both sides. Big trunks give cover (they block sight); the undergrowth off the road is difficult terrain.</p><p><b>Who is here?</b> An ambush from both sides, a broken-down cart, a lone rider coming the other way.</p>") });
  return { seed: String(seed), site, climate, cols, rows, night: !!o.night, road, roadW, river, ford, bridge, glades, trees, bushes, rocks, tents, ruin, circle, chapel, wagon, pond, logs, stumps, flowers, fairy, props, walls, lights, regions, notes };
}
const seg = (a, b) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });

/** Paint the ground of an encounter map at `c` pixels a square: the ground, the road, the river, the camp, the ruin, rocks, bushes and trees. */
export function paintEncounter(E, c) {
  const W = Math.round(E.cols * c), H = Math.round(E.rows * c), cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const g = cv.getContext("2d"), P = TOWN_PAL[E.climate] ?? TOWN_PAL.temperate, R = rngOf(`${E.seed}:paint`), N = noiseOf(`${E.seed}:ground`);
  const blob = (x, y, rx, ry, col, a = 0) => { g.fillStyle = col; g.beginPath(); g.ellipse(x * c, y * c, rx * c, ry * c, a, 0, 6.3); g.fill(); };
  // the ground, mottled; darker under the woods (leaf litter, moss)
  g.fillStyle = P.ground; g.fillRect(0, 0, W, H);
  { const k = 3, mw = E.cols * k, mh = E.rows * k, m = document.createElement("canvas"); m.width = mw; m.height = mh; const mg = m.getContext("2d"), im = mg.createImageData(mw, mh); // (a small picture, scaled up smooth)
    for (let j = 0; j < mh; j++) for (let i = 0; i < mw; i++) { const v = N.fbm(i / k / 6, j / k / 6) - 0.5, o = (j * mw + i) * 4;
      if (v > 0) { im.data[o] = 255; im.data[o + 1] = 250; im.data[o + 2] = 220; im.data[o + 3] = Math.min(0.12, v * 0.35) * 255; } else { im.data[o] = 20; im.data[o + 1] = 25; im.data[o + 2] = 10; im.data[o + 3] = Math.min(0.16, -v * 0.45) * 255; } }
    mg.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(m, 0, 0, W, H); }
  g.fillStyle = P.snow ? "rgba(150,165,175,.18)" : E.climate === "desert" ? "rgba(0,0,0,0)" : "rgba(45,40,20,.22)"; for (const t of E.trees) { g.beginPath(); g.arc(t.x * c, t.y * c, (t.r + 0.9) * c, 0, 6.3); g.fill(); }
  for (let k = 0; k < E.cols * E.rows * 0.9; k++) { const x = R() * E.cols, y = R() * E.rows; blob(x, y, 0.15 + R() * 0.2, 0.1 + R() * 0.15, P.speck[k % P.speck.length], R() * 3); }
  for (const gl of E.glades) { const gr = g.createRadialGradient(gl.x * c, gl.y * c, 0, gl.x * c, gl.y * c, gl.r * c); gr.addColorStop(0, P.snow ? "rgba(255,255,255,.25)" : "rgba(170,190,110,.28)"); gr.addColorStop(1, "rgba(170,190,110,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // flowers in the clearings, and a fairy ring of pale mushrooms
  for (const f of E.flowers ?? []) { blob(f.x, f.y, 0.07, 0.07, f.col); blob(f.x + 0.05, f.y - 0.04, 0.035, 0.035, "rgba(255,240,150,.9)"); }
  if (E.fairy) { const f = E.fairy, gr = g.createRadialGradient(f.x * c, f.y * c, (f.r - 0.35) * c, f.x * c, f.y * c, (f.r + 0.35) * c); gr.addColorStop(0, "rgba(60,90,40,0)"); gr.addColorStop(0.5, "rgba(60,90,40,.35)"); gr.addColorStop(1, "rgba(60,90,40,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    for (let k = 0; k < 22; k++) { const a = k * 6.283 / 22 + (R() - 0.5) * 0.2, x = f.x + Math.cos(a) * f.r, y = f.y + Math.sin(a) * f.r; blob(x + 0.03, y + 0.04, 0.09, 0.09, "rgba(0,0,0,.3)"); blob(x, y, 0.09, 0.09, "#e8dcc0"); blob(x - 0.02, y - 0.02, 0.04, 0.04, "#fff8e6"); } }
  // a pond: a muddy bank, still water darker in the middle, lily pads, reeds at the edge
  if (E.pond) { const { x, y, rx, ry, a } = E.pond; blob(x, y, rx + 0.45, ry + 0.45, "#6e6040", a); blob(x, y, rx + 0.15, ry + 0.15, "#4f6a52", a); blob(x, y, rx, ry, P.snow ? "#a9c4d2" : "#3f6670", a); blob(x, y, rx * 0.6, ry * 0.6, P.snow ? "#9ab8c8" : "#335866", a);
    for (let k = 0; k < 7; k++) { const t = R() * 6.28, d = 0.35 + R() * 0.45, px = x + Math.cos(t) * rx * d, py = y + Math.sin(t) * ry * d, r = 0.18 + R() * 0.12, s0 = R() * 6; g.fillStyle = "#5f8a3e"; g.beginPath(); g.moveTo(px * c, py * c); g.arc(px * c, py * c, r * c, s0, s0 + 5.6); g.closePath(); g.fill(); }
    g.strokeStyle = "#6f7f3a"; g.lineWidth = Math.max(1, c * 0.04); for (let k = 0; k < 60; k++) { const t = R() * 6.28, px = x + Math.cos(t) * rx * (0.95 + R() * 0.15), py = y + Math.sin(t) * ry * (0.95 + R() * 0.15); g.beginPath(); g.moveTo(px * c, py * c); g.lineTo((px + (R() - 0.5) * 0.25) * c, (py - 0.1 - R() * 0.15) * c); g.stroke(); } }
  // trodden ground in the stone circle and round the chapel
  if (E.circle) { const { x, y, r } = E.circle, gr = g.createRadialGradient(x * c, y * c, 0, x * c, y * c, (r + 1.5) * c); gr.addColorStop(0, "rgba(140,125,95,.45)"); gr.addColorStop(0.75, "rgba(140,125,95,.3)"); gr.addColorStop(1, "rgba(140,125,95,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // the tower's rise: lit on the top, a shadow below
  if (E.ruin) { const { x, y, rise } = E.ruin, gr = g.createRadialGradient((x - 1.5) * c, (y - 1.5) * c, 0, x * c, y * c, rise * c); gr.addColorStop(0, "rgba(255,245,210,.22)"); gr.addColorStop(0.7, "rgba(255,245,210,.06)"); gr.addColorStop(1, "rgba(0,0,0,.12)"); g.fillStyle = gr; g.beginPath(); g.arc(x * c, y * c, rise * c, 0, 6.3); g.fill(); }
  const line = (pts, off = { x: 0, y: 0 }) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo((p.x + off.x) * c, (p.y + off.y) * c) : g.moveTo((p.x + off.x) * c, (p.y + off.y) * c))); };
  g.lineJoin = g.lineCap = "round";
  // the river: banks, shallows, the deep channel, ripples
  if (E.river) { const RV = E.river;
    line(RV.pts); g.strokeStyle = "#7a6a48"; g.lineWidth = (RV.w + 2.2) * c; g.stroke();
    line(RV.pts); g.strokeStyle = P.snow ? "#a9c4d2" : "#5d7f86"; g.lineWidth = (RV.w + 0.6) * c; g.stroke();
    line(RV.pts); g.strokeStyle = P.snow ? "#c9dbe4" : "#3d6478"; g.lineWidth = RV.w * c; g.stroke();
    line(RV.pts); g.strokeStyle = "#335a6e"; g.lineWidth = RV.w * 0.45 * c; g.stroke();
    if (E.ford) { const f = E.ford; g.save(); const gr = g.createRadialGradient(f.x * c, f.y * c, f.r * 0.5 * c, f.x * c, f.y * c, f.r * c); gr.addColorStop(0, "#000"); gr.addColorStop(1, "rgba(0,0,0,0)");
      // the shallows over the gravel bar, inside the banks, fading into the deep water up and down stream
      const fc = document.createElement("canvas"); fc.width = W; fc.height = H; const fg = fc.getContext("2d"); fg.lineJoin = fg.lineCap = "round";
      fg.beginPath(); RV.pts.forEach((p, i) => (i ? fg.lineTo(p.x * c, p.y * c) : fg.moveTo(p.x * c, p.y * c))); fg.strokeStyle = P.snow ? "#c9dbe4" : "#6f9690"; fg.lineWidth = (RV.w + 0.4) * c; fg.stroke();
      for (let k = 0; k < 220; k++) { const a = R() * 6.28, d = R() * f.r; fg.fillStyle = R() < 0.5 ? "rgba(150,140,110,.45)" : "rgba(110,120,105,.4)"; fg.beginPath(); fg.ellipse((f.x + Math.cos(a) * d) * c, (f.y + Math.sin(a) * d) * c, c * (0.12 + R() * 0.15), c * (0.1 + R() * 0.1), R() * 3, 0, 6.3); fg.fill(); }
      fg.globalCompositeOperation = "destination-in"; fg.fillStyle = gr; fg.fillRect(0, 0, W, H); g.drawImage(fc, 0, 0); g.restore(); }
    g.strokeStyle = "rgba(200,225,235,.35)"; g.lineWidth = Math.max(1, c * 0.07);
    for (let k = 0; k < RV.pts.length * 1.5; k++) { const p = RV.pts[(R() * RV.pts.length) | 0], x = p.x + (R() - 0.5) * RV.w * 0.8, y = p.y + (R() - 0.5), l = 0.6 + R() * 1.2;
      g.beginPath(); g.moveTo((x - l / 2) * c, y * c); g.quadraticCurveTo(x * c, (y - 0.25) * c, (x + l / 2) * c, y * c); g.stroke(); } }
  // the road: a soft edge, packed earth, two wheel ruts; through the ford it is gravel under the water
  line(E.road); g.strokeStyle = "rgba(60,45,25,.25)"; g.lineWidth = (E.roadW + 0.8) * c; g.stroke();
  line(E.road); g.strokeStyle = P.road; g.lineWidth = E.roadW * c; g.stroke();
  for (let k = 0; k < E.road.length * 3; k++) { const p = E.road[(R() * E.road.length) | 0]; blob(p.x + (R() - 0.5) * E.roadW * 0.9, p.y + (R() - 0.5) * E.roadW * 0.9, 0.12 + R() * 0.15, 0.08 + R() * 0.1, R() < 0.5 ? "rgba(120,100,70,.45)" : "rgba(175,155,120,.4)", R() * 3); }
  const nrm = (i) => { const a = E.road[Math.max(0, i - 1)], b = E.road[Math.min(E.road.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; };
  for (const f of [-0.22, 0.22]) { g.beginPath(); E.road.forEach((p, i) => { const n = nrm(i), x = (p.x + n.x * f * E.roadW) * c, y = (p.y + n.y * f * E.roadW) * c; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.strokeStyle = "rgba(85,68,45,.45)"; g.lineWidth = Math.max(1, c * 0.12); g.stroke(); }
  if (E.ford && E.river) { const f = E.ford, RV = E.river; g.save(); g.beginPath(); g.arc(f.x * c, f.y * c, f.r * 1.2 * c, 0, 6.3); g.clip(); // where the road runs into the water, the water runs over it
    const wc = document.createElement("canvas"); wc.width = W; wc.height = H; const wg = wc.getContext("2d"); wg.lineJoin = wg.lineCap = "round";
    wg.beginPath(); RV.pts.forEach((p, i) => (i ? wg.lineTo(p.x * c, p.y * c) : wg.moveTo(p.x * c, p.y * c))); wg.strokeStyle = P.snow ? "rgba(200,218,228,.6)" : "rgba(80,118,122,.6)"; wg.lineWidth = (RV.w + 0.3) * c; wg.stroke();
    wg.globalCompositeOperation = "destination-in"; wg.beginPath(); E.road.forEach((p, i) => (i ? wg.lineTo(p.x * c, p.y * c) : wg.moveTo(p.x * c, p.y * c))); wg.strokeStyle = "#000"; wg.lineWidth = (E.roadW + 0.8) * c; wg.stroke();
    g.drawImage(wc, 0, 0); g.strokeStyle = "rgba(200,225,235,.35)"; g.lineWidth = Math.max(1, c * 0.06);
    for (let k = 0; k < 14; k++) { const a = R() * 6.28, d = R() * f.r * 0.7, x = f.x + Math.cos(a) * d, y = f.y + Math.sin(a) * d; if (distTo(RV.pts, x, y) > RV.w / 2) continue; g.beginPath(); g.moveTo((x - 0.4) * c, y * c); g.quadraticCurveTo(x * c, (y - 0.2) * c, (x + 0.4) * c, y * c); g.stroke(); }
    g.restore(); }
  // the bridge: its shadow on the water, a stone deck, the parapets
  if (E.bridge) { const { x, y, a, len, w } = E.bridge; g.save(); g.translate(x * c, y * c); g.rotate(a);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect((-len / 2 + 0.25) * c, (-w / 2 + 0.35) * c, len * c, w * c);
    g.fillStyle = "#8d877b"; g.fillRect(-len / 2 * c, -w / 2 * c, len * c, w * c);
    for (let i = 0; i < len * 2; i++) for (let j = 0; j < w * 2; j++) { const sh = 0.86 + R() * 0.2; g.fillStyle = `rgb(${141 * sh | 0},${135 * sh | 0},${123 * sh | 0})`; g.fillRect((-len / 2 + i / 2 + (j % 2) * 0.25) * c + 1, (-w / 2 + j / 2) * c + 1, c / 2 - 2, c / 2 - 2); }
    g.fillStyle = "rgba(110,95,70,.35)"; g.fillRect(-len / 2 * c, -E.roadW / 2 * c, len * c, E.roadW * c); // (the road's dirt carried over it)
    for (const v of [-w / 2, w / 2 - 0.3]) { g.fillStyle = "#6f6a60"; g.fillRect(-len / 2 * c, v * c, len * c, 0.3 * c); g.strokeStyle = "rgba(40,36,30,.6)"; g.lineWidth = Math.max(1, c * 0.03); for (let i = 0; i <= len * 2; i++) { g.beginPath(); g.moveTo((-len / 2 + i / 2) * c, v * c); g.lineTo((-len / 2 + i / 2) * c, (v + 0.3) * c); g.stroke(); } g.strokeRect(-len / 2 * c, v * c, len * c, 0.3 * c); }
    g.restore(); }
  // the overturned wagon: on its side, the bed's underside toward the sky, axles and wheels up
  if (E.wagon) { const { x, y, a, len, wid } = E.wagon; g.save(); g.translate(x * c, y * c); g.rotate(a);
    g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect((-len / 2 + 0.2) * c, (-wid / 2 + 0.3) * c, len * c, wid * c);
    for (let k = 0; k < 5; k++) { const sh = 0.85 + R() * 0.25; g.fillStyle = `rgb(${120 * sh | 0},${84 * sh | 0},${50 * sh | 0})`; g.fillRect(-len / 2 * c, (-wid / 2 + k * wid / 5) * c, len * c, wid / 5 * c - 1); }
    g.strokeStyle = "#3e2a16"; g.lineWidth = Math.max(1, c * 0.05); g.strokeRect(-len / 2 * c, -wid / 2 * c, len * c, wid * c);
    for (const u of [-len / 2 + 0.7, len / 2 - 0.7]) { g.fillStyle = "#4a3420"; g.fillRect((u - 0.12) * c, (-wid / 2 - 0.2) * c, 0.24 * c, (wid + 0.4) * c);
      for (const v of [-wid / 2 - 0.15, wid / 2 + 0.15]) { g.save(); g.translate(u * c, v * c); g.fillStyle = "#5a4028"; g.fillRect(-0.55 * c, -0.13 * c, 1.1 * c, 0.26 * c); g.strokeStyle = "#2e2014"; g.strokeRect(-0.55 * c, -0.13 * c, 1.1 * c, 0.26 * c); g.fillStyle = "#6b6b70"; g.fillRect(-0.55 * c, -0.13 * c, 0.1 * c, 0.26 * c); g.fillRect(0.45 * c, -0.13 * c, 0.1 * c, 0.26 * c); g.restore(); } } // (a wheel seen edge-on from above: its rim and tyre)
    g.fillStyle = "#4a3420"; g.fillRect((len / 2) * c, -0.08 * c, 1.4 * c, 0.16 * c); // the tongue
    g.restore(); }
  // the camp: trodden earth round the fire, the tents (canvas, a ridge, guy ropes)
  for (const gl of E.glades) if (!gl.small && E.site === "camp") { const gr = g.createRadialGradient(gl.x * c, gl.y * c, 0, gl.x * c, gl.y * c, 3.6 * c); gr.addColorStop(0, "rgba(120,95,65,.55)"); gr.addColorStop(1, "rgba(120,95,65,0)"); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  for (const t of E.tents) { g.save(); g.translate(t.x * c, t.y * c); g.rotate(t.a); const L = 2.8 * c / 2, Wd = 2.2 * c / 2;
    g.strokeStyle = "rgba(60,45,30,.7)"; g.lineWidth = Math.max(1, c * 0.03); for (const [x, y] of [[-L, -Wd], [L, -Wd], [-L, Wd], [L, Wd]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x * 1.25, y * 1.35); g.stroke(); }
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(-L + c * 0.15, -Wd + c * 0.2, L * 2, Wd * 2);
    g.fillStyle = "#c8b48a"; g.fillRect(-L, -Wd, L * 2, Wd); g.fillStyle = "#a8936a"; g.fillRect(-L, 0, L * 2, Wd); // (lit side, shaded side)
    g.strokeStyle = "#6e5a3a"; g.lineWidth = Math.max(1, c * 0.06); g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); g.strokeRect(-L, -Wd, L * 2, Wd * 2);
    g.fillStyle = "#3a2e1e"; g.beginPath(); g.moveTo(L, -Wd * 0.45); g.lineTo(L - c * 0.5, 0); g.lineTo(L, Wd * 0.45); g.closePath(); g.fill(); // the open flap
    g.restore(); }
  // the ruin: the floor inside, the wall's stones, the fallen side
  if (E.ruin) { const { x, y, ro, ri, gap0, gapW, door } = E.ruin;
    blob(x, y, ri, ri, "#8a8273"); for (let k = 0; k < 60; k++) { const a = R() * 6.28, d = R() * ri; blob(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.25 + R() * 0.2, 0.2 + R() * 0.15, R() < 0.5 ? "rgba(110,104,92,.6)" : "rgba(160,152,138,.5)", R() * 3); }
    const inGap = a => Math.abs(((a - gap0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < gapW / 2, isDoor = a => Math.abs(((a - door + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.22;
    for (let a = 0; a < 6.283; a += 0.02) { if (inGap(a) || isDoor(a)) continue; const shade = 0.85 + N.fbm(a * 3, 1) * 0.3;
      g.strokeStyle = `rgb(${130 * shade | 0},${124 * shade | 0},${112 * shade | 0})`; g.lineWidth = (ro - ri) * c; g.lineCap = "butt"; g.beginPath(); g.arc(x * c, y * c, (ro + ri) / 2 * c, a, a + 0.025); g.stroke(); }
    g.strokeStyle = "rgba(50,45,40,.55)"; g.lineWidth = Math.max(1, c * 0.05); for (let a = 0; a < 6.283; a += 0.26) { if (inGap(a) || isDoor(a)) continue; g.beginPath(); g.moveTo((x + Math.cos(a) * ri) * c, (y + Math.sin(a) * ri) * c); g.lineTo((x + Math.cos(a) * ro) * c, (y + Math.sin(a) * ro) * c); g.stroke(); }
    for (const rr of [ro, ri]) { g.strokeStyle = "#4e4a44"; g.lineWidth = Math.max(1, c * 0.07); let open = false; g.beginPath(); for (let a = 0; a <= 6.29; a += 0.02) { const skip = inGap(a) || isDoor(a); if (skip) { open = false; continue; } const px = (x + Math.cos(a) * rr) * c, py = (y + Math.sin(a) * rr) * c; open ? g.lineTo(px, py) : g.moveTo(px, py); open = true; } g.stroke(); }
    g.lineCap = "round";
    for (const k of E.ruin.rubble) { blob(k.x + 0.08, k.y + 0.1, k.r, k.r * 0.8, "rgba(0,0,0,.25)"); blob(k.x, k.y, k.r, k.r * 0.8, "#8f897e", R() * 3); }
    const o = E.ruin.out; if (o) { g.fillStyle = "rgba(120,112,98,.45)"; g.fillRect(o.x * c, o.y * c, o.w * c, o.h * c); g.strokeStyle = "#7c766b"; g.lineWidth = 0.45 * c; g.lineCap = "butt"; g.beginPath(); g.moveTo((o.x + o.w) * c, o.y * c); g.lineTo(o.x * c, o.y * c); g.lineTo(o.x * c, (o.y + o.h) * c); g.stroke(); g.lineCap = "round";
      g.strokeStyle = "rgba(124,118,107,.5)"; g.setLineDash([c * 0.4, c * 0.5]); g.beginPath(); g.moveTo((o.x + o.w) * c, o.y * c); g.lineTo((o.x + o.w) * c, (o.y + o.h) * c); g.lineTo(o.x * c, (o.y + o.h) * c); g.stroke(); g.setLineDash([]); } }
  // the chapel: a flagstone floor, thick walls with broken ends; the graveyard inside its low wall
  if (E.chapel) { const C = E.chapel, poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * c, p.y * c) : g.moveTo(p.x * c, p.y * c))); g.closePath(); g.fill(); };
    poly(C.yard, "rgba(95,120,60,.25)");
    poly(C.corners, "#8c8579"); g.save(); g.beginPath(); C.corners.forEach((p, i) => (i ? g.lineTo(p.x * c, p.y * c) : g.moveTo(p.x * c, p.y * c))); g.closePath(); g.clip();
    for (let k = 0; k < 120; k++) { const p = C.corners[0], q = C.corners[2], x = p.x + (q.x - p.x) * R(), y = p.y + (q.y - p.y) * R(); blob(x, y, 0.3 + R() * 0.2, 0.22 + R() * 0.12, R() < 0.5 ? "rgba(110,104,92,.55)" : "rgba(165,158,144,.45)", C.ua); }
    for (let k = 0; k < 18; k++) { const p = C.corners[0], q = C.corners[2], x = p.x + (q.x - p.x) * R(), y = p.y + (q.y - p.y) * R(); blob(x, y, 0.25, 0.18, "rgba(80,110,50,.45)", R() * 3); } // grass between the flags
    g.restore();
    g.lineCap = "butt"; for (const [a, b] of C.pieces) { g.strokeStyle = "#7b756a"; g.lineWidth = 0.55 * c; g.beginPath(); g.moveTo(a.x * c, a.y * c); g.lineTo(b.x * c, b.y * c); g.stroke(); g.strokeStyle = "#4e4a44"; g.lineWidth = Math.max(1, c * 0.05); g.stroke(); }
    for (const [a, b] of C.pieces) for (let t = 0.25; t < Math.hypot(b.x - a.x, b.y - a.y); t += 0.5) { const l = Math.hypot(b.x - a.x, b.y - a.y), x = a.x + (b.x - a.x) * t / l, y = a.y + (b.y - a.y) * t / l; blob(x, y, 0.16, 0.1, "rgba(60,56,50,.35)", Math.atan2(b.y - a.y, b.x - a.x)); }
    g.lineCap = "round";
    // the yard wall: a low dry-stone wall, open at the gate
    const yw = [...C.yard, C.yard[0]], gate = C.gate; g.strokeStyle = "#8a8478"; g.lineWidth = 0.3 * c;
    for (let i = 0; i < 4; i++) { const a = yw[i], b = yw[i + 1]; if (i === 1) { g.beginPath(); g.moveTo(a.x * c, a.y * c); g.lineTo(gate[0].x * c, gate[0].y * c); g.moveTo(gate[1].x * c, gate[1].y * c); g.lineTo(b.x * c, b.y * c); g.stroke(); } else { g.beginPath(); g.moveTo(a.x * c, a.y * c); g.lineTo(b.x * c, b.y * c); g.stroke(); } }
    for (const gr of C.graves) { g.save(); g.translate(gr.x * c, gr.y * c); g.rotate(gr.a);
      if (gr.open) { g.fillStyle = "#5a4a32"; g.fillRect(-0.95 * c, -0.55 * c, 1.9 * c, 1.1 * c); g.fillStyle = "#1c150e"; g.fillRect(-0.7 * c, -0.32 * c, 1.4 * c, 0.64 * c); }
      else { g.fillStyle = "rgba(90,72,48,.75)"; g.beginPath(); g.ellipse(0, 0, 0.7 * c, 0.32 * c, 0, 0, 6.3); g.fill(); }
      g.save(); g.translate(-0.95 * c, 0); g.rotate(gr.tilt); g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(-0.06 * c, -0.26 * c, 0.24 * c, 0.56 * c); g.fillStyle = "#a7a196"; g.fillRect(-0.12 * c, -0.3 * c, 0.24 * c, 0.6 * c); g.strokeStyle = "#5e594f"; g.lineWidth = Math.max(1, c * 0.03); g.strokeRect(-0.12 * c, -0.3 * c, 0.24 * c, 0.6 * c); g.restore();
      g.restore(); } }
  // the standing stones: grey slabs, lichen, a long shadow; the fallen ones lie flat and longer
  if (E.circle) for (const st of E.circle.stones) { g.save(); g.translate(st.x * c, st.y * c); g.rotate(st.a);
    g.fillStyle = "rgba(0,0,0,.32)"; g.beginPath(); g.ellipse(0.25 * c, 0.3 * c, st.w / 2 * c, st.h / 2 * c, 0, 0, 6.3); g.fill();
    g.fillStyle = st.fallen ? "#857f74" : "#99938a"; g.beginPath(); g.ellipse(0, 0, st.w / 2 * c, st.h / 2 * c, 0, 0, 6.3); g.fill(); g.strokeStyle = "#57534c"; g.lineWidth = Math.max(1, c * 0.04); g.stroke();
    g.fillStyle = "rgba(255,255,255,.18)"; g.beginPath(); g.ellipse(-st.w * 0.12 * c, -st.h * 0.12 * c, st.w * 0.28 * c, st.h * 0.22 * c, 0, 0, 6.3); g.fill();
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? "rgba(150,160,90,.55)" : "rgba(190,190,140,.5)"; g.beginPath(); g.arc((R() - 0.5) * st.w * 0.6 * c, (R() - 0.5) * st.h * 0.5 * c, (0.05 + R() * 0.07) * c, 0, 6.3); g.fill(); }
    g.restore(); }
  // fallen logs (bark, the cut or broken ends with their rings) and stumps
  for (const lg of E.logs ?? []) { const a = Math.atan2(lg.y2 - lg.y1, lg.x2 - lg.x1), l = Math.hypot(lg.x2 - lg.x1, lg.y2 - lg.y1); g.save(); g.translate(lg.x1 * c, lg.y1 * c); g.rotate(a);
    g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0.1 * c, (-lg.r + 0.18) * c, l * c, lg.r * 2 * c);
    if (lg.crown) { for (let k = 0; k < 9; k++) { const u = l - 0.4 + R() * 1.6, v = (R() - 0.5) * 3; g.strokeStyle = "#5a4226"; g.lineWidth = Math.max(1, c * 0.08); g.beginPath(); g.moveTo((l - 0.6) * c, (v * 0.2) * c); g.lineTo(u * c, v * c); g.stroke(); }
      for (let k = 0; k < 10; k++) { g.fillStyle = k % 2 ? "rgba(70,100,45,.85)" : "rgba(90,125,55,.8)"; g.beginPath(); g.arc((l + (R() - 0.3) * 1.6) * c, (R() - 0.5) * 2.8 * c, (0.4 + R() * 0.3) * c, 0, 6.3); g.fill(); } }
    g.fillStyle = "#6a4a2c"; g.fillRect(0, -lg.r * c, l * c, lg.r * 2 * c);
    g.strokeStyle = "rgba(40,26,14,.55)"; g.lineWidth = Math.max(1, c * 0.03); for (let k = 0; k < l * 4; k++) { const u = R() * l, v = (R() - 0.5) * lg.r * 1.6; g.beginPath(); g.moveTo(u * c, v * c); g.lineTo((u + 0.3 + R() * 0.4) * c, v * c); g.stroke(); }
    g.fillStyle = "rgba(255,230,190,.15)"; g.fillRect(0, -lg.r * c, l * c, lg.r * 0.5 * c);
    if (lg.roots) { g.fillStyle = "#5c4a34"; g.beginPath(); g.ellipse(0, 0, 0.45 * c, 1.0 * c, 0, 0, 6.3); g.fill(); g.strokeStyle = "#3c2c1c"; g.lineWidth = Math.max(1, c * 0.07); for (let k = 0; k < 9; k++) { const t = (k / 8 - 0.5) * 2.4; g.beginPath(); g.moveTo(0, t * 0.6 * c); g.lineTo((-0.5 - R() * 0.5) * c, (t * 0.9 + (R() - 0.5) * 0.3) * c); g.stroke(); } }
    else { g.fillStyle = "#b8925e"; g.beginPath(); g.ellipse(0, 0, lg.r * 0.35 * c, lg.r * c, 0, 0, 6.3); g.fill(); g.strokeStyle = "rgba(90,60,30,.6)"; g.beginPath(); g.ellipse(0, 0, lg.r * 0.2 * c, lg.r * 0.55 * c, 0, 0, 6.3); g.stroke(); }
    if (lg.crown) { g.fillStyle = "#c9a571"; g.beginPath(); g.ellipse(l * c, 0, lg.r * 0.3 * c, lg.r * c, 0, 0, 6.3); g.fill(); }
    g.restore(); }
  for (const st of E.stumps ?? []) { blob(st.x + 0.08, st.y + 0.1, st.r, st.r, "rgba(0,0,0,.3)"); blob(st.x, st.y, st.r, st.r, "#6a4a2c"); blob(st.x, st.y, st.r * 0.8, st.r * 0.8, "#b8925e"); g.strokeStyle = "rgba(110,75,40,.6)"; g.lineWidth = Math.max(1, c * 0.02); for (const f of [0.55, 0.3]) { g.beginPath(); g.arc(st.x * c, st.y * c, st.r * f * c, 0, 6.3); g.stroke(); } }
  // rocks and boulders
  for (const k of E.rocks) { blob(k.x + k.r * 0.25, k.y + k.r * 0.3, k.r, k.r * 0.8, "rgba(0,0,0,.25)"); blob(k.x, k.y, k.r, k.r * 0.8, k.wet ? "#6e7470" : P.snow ? "#9aa0a4" : "#8a867c", R() * 3); blob(k.x - k.r * 0.2, k.y - k.r * 0.25, k.r * 0.55, k.r * 0.4, P.snow ? "rgba(255,255,255,.8)" : "rgba(255,255,255,.18)"); }
  // undergrowth
  for (const b of E.bushes) { blob(b.x + 0.1, b.y + 0.12, b.r, b.r, "rgba(0,0,0,.22)"); for (let k = 0; k < 4; k++) blob(b.x + (R() - 0.5) * b.r, b.y + (R() - 0.5) * b.r, b.r * 0.6, b.r * 0.6, k % 2 ? "#4c6b33" : "#3f5c2b"); }
  // trees: shadows first, then the crowns (so no crown sits under another's shadow)
  for (const t of E.trees) blob(t.x + t.r * 0.3, t.y + t.r * 0.35, t.r, t.r, "rgba(0,0,0,.28)");
  for (const t of [...E.trees].sort((a, b) => a.r - b.r)) tree(g, t, c, R, E.climate);
  return cv;
}

function tree(g, t, c, R, climate) {
  const x = t.x * c, y = t.y * c, r = t.r * c, disc = (dx, dy, rr, col) => { g.fillStyle = col; g.beginPath(); g.arc(x + dx, y + dy, rr, 0, 6.3); g.fill(); };
  if (t.kind === "palm") { const n = 7, a0 = R() * 6.28; g.lineCap = "round"; for (let k = 0; k < n; k++) { const a = a0 + k * 6.283 / n; g.strokeStyle = k % 2 ? "#4f7f34" : "#5f9440"; g.lineWidth = Math.max(1, r * 0.3); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.3) * r * 0.6, y + Math.sin(a + 0.3) * r * 0.6, x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke(); } disc(0, 0, r * 0.16, "#6b5232"); return; }
  if (t.kind === "pine") { for (const [k, col] of [[1, "#2f4a2c"], [0.68, "#3b5a34"], [0.36, "#4a6b3e"]]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * 6.283 / 16, d = (i % 2 ? 0.55 : 1) * r * k; g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill(); }
    if (climate === "snow") for (let i = 0; i < 4; i++) disc((R() - 0.6) * r * 0.9, (R() - 0.6) * r * 0.9, r * (0.18 + R() * 0.15), "rgba(245,248,250,.75)"); return; }
  if (t.kind === "willow") { g.fillStyle = "#56703a"; g.beginPath(); for (let i = 0; i < 20; i++) { const a = i * 6.283 / 20, d = r * (0.8 + R() * 0.25); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); g.fill();
    g.strokeStyle = "rgba(140,160,90,.6)"; g.lineWidth = Math.max(1, r * 0.06); for (let i = 0; i < 10; i++) { const a = R() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9); g.stroke(); } return; }
  if (t.kind === "scrub") { for (let k = 0; k < 5; k++) disc((R() - 0.5) * r, (R() - 0.5) * r, r * 0.45, k % 2 ? "#7a7a45" : "#6a6b3c"); return; }
  // a broadleaf: a lumpy crown of several discs, lit from the top left
  const base = climate === "tropical" ? "#2f6a2a" : "#3d6330", lit = climate === "tropical" ? "rgba(95,160,70,.5)" : "rgba(95,140,70,.5)";
  for (let k = 0; k < 7; k++) { const a = k * 0.9 + R(), d = r * 0.45; disc(Math.cos(a) * d, Math.sin(a) * d, r * (0.5 + R() * 0.15), base); }
  disc(0, 0, r * 0.7, base);
  for (let k = 0; k < 5; k++) disc(-r * 0.3 + R() * r * 0.4, -r * 0.3 + R() * r * 0.4, r * (0.25 + R() * 0.2), lit);
  g.strokeStyle = "rgba(20,35,15,.35)"; g.lineWidth = Math.max(1, r * 0.04); g.beginPath(); g.arc(x, y, r * 0.95, 0, 6.3); g.stroke();
}
