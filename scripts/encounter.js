/**
 * Overland encounter maps: one battle-map-sized piece of the country, one square 5 feet, as a town part is.
 *   road   a road winding through woods, a glade or two off it
 *   camp   a camp in a clearing beside the road: a fire, tents, bedrolls, the packs
 *   tower  a ruined watchtower on a rise, the road below it, an outbuilding fallen in
 *   ford   a road crossing a river at a ford: shallows over gravel, deep water up and down stream
 * makeEncounter() plans it (pure data, no canvas); paintEncounter() paints the ground in the browser, all from no pack art,
 * in the palette of the town builder's climates. Props on top are the module's own art (main.js places them).
 */
import { TOWN_PAL } from "./town.js";
import { noiseOf } from "./relief.js";
import { tl } from "./text.js";

export const ENC_SITES = { road: "Road through the woods", camp: "Campsite", tower: "Ruined watchtower", ford: "River ford" };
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
 * Returns { seed, site, climate, cols, rows, road, roadW, river?, ford?, glades, trees, bushes, rocks, tents, ruin?, props, walls, lights, regions, notes }
 * (squares; walls { x1, y1, x2, y2, kind: "stone" | "tent" | "trunk", door? }; props { name, x, y, w, h, rot }).
 */
export function makeEncounter(seed, o = {}) {
  const site = ENC_SITES[o.site] ? o.site : "road", [cols, rows] = ENC_SIZES[o.size] ?? ENC_SIZES.medium, climate = ENC_CLIMATES.includes(o.climate) ? o.climate : "temperate";
  const R = rngOf(`${seed}:${site}`), N = noiseOf(`${seed}:woods`);
  // the road: in on one side, out on the other (across the long way); a ford's river runs the other way
  const roadW = site === "road" ? 3 : 2.6;
  const yIn = rows * (0.3 + R() * 0.4), yOut = rows * (0.3 + R() * 0.4);
  const road = wander(R, { x: -1, y: yIn }, { x: cols + 1, y: yOut }, rows * 0.16, 5);
  let river = null, ford = null;
  if (site === "ford") { const xIn = cols * (0.4 + R() * 0.2), xOut = cols * (0.4 + R() * 0.2), w = 6 + R() * 3;
    river = { pts: wander(R, { x: xIn, y: -1 }, { x: xOut, y: rows + 1 }, cols * 0.08, 4), w };
    // where the road meets it
    let bi = 0, bd = Infinity; road.forEach((p, i) => { const d = distTo(river.pts, p.x, p.y); if (d < bd) { bd = d; bi = i; } });
    ford = { x: road[bi].x, y: road[bi].y, r: river.w * 0.75 + 1.5 };
  }
  // clearings: the camp's beside the road, the tower's on a rise back from it; a glade or two anywhere
  const glades = [], side = R() < 0.5 ? -1 : 1, mid = road[Math.floor(road.length * (0.35 + R() * 0.3))], ri = road.indexOf(mid), nb = road[Math.min(road.length - 1, ri + 2)];
  const tx = nb.x - mid.x, ty = nb.y - mid.y, tl0 = Math.hypot(tx, ty) || 1, nx = -ty / tl0 * side, ny = tx / tl0 * side;
  let site0 = null;
  if (site === "camp") { const d = roadW / 2 + 5.5; site0 = { x: mid.x + nx * d, y: mid.y + ny * d, r: 6.5 }; glades.push(site0); }
  if (site === "tower") { const d = roadW / 2 + 8; site0 = { x: mid.x + nx * d, y: mid.y + ny * d, r: 8.5 }; glades.push(site0); }
  if (site0) { site0.x = Math.max(site0.r * 0.8, Math.min(cols - site0.r * 0.8, site0.x)); site0.y = Math.max(site0.r * 0.8, Math.min(rows - site0.r * 0.8, site0.y)); }
  for (let k = 0, n = 1 + Math.floor(R() * 2); k < n; k++) glades.push({ x: R() * cols, y: R() * rows, r: 2.5 + R() * 3, small: true });
  const inGlade = (x, y, pad = 0) => glades.some(g => Math.hypot(g.x - x, g.y - y) < g.r + pad);
  const onRoad = (x, y, pad) => distTo(road, x, y) < roadW / 2 + pad, inRiver = (x, y, pad) => river && distTo(river.pts, x, y) < river.w / 2 + pad;
  // the woods: thick where the noise says so, thinner by the road; sparse in the desert and up a mountain
  const thick = { temperate: 0.42, snow: 0.45, swamp: 0.48, mountain: 0.52, tropical: 0.38, desert: 0.56 }[climate];
  const kindOf = () => ({ snow: "pine", mountain: R() < 0.7 ? "pine" : "broad", swamp: R() < 0.5 ? "willow" : "broad", tropical: R() < 0.45 ? "palm" : "broad", desert: R() < 0.6 ? "palm" : "scrub" }[climate] ?? (R() < 0.18 ? "pine" : "broad"));
  const trees = [], bushes = [], rocks = [];
  for (let y = -1; y < rows + 1; y += 1.9) for (let x = -1 + ((y / 1.9) % 2) * 0.95; x < cols + 1; x += 1.9) {
    const px = x + (R() - 0.5) * 1.3, py = y + (R() - 0.5) * 1.3, v = N.fbm(px / 9, py / 9);
    if (v < thick || onRoad(px, py, 1.2) || inRiver(px, py, 1.0) || inGlade(px, py, 0.5)) { if (v > thick - 0.1 && R() < 0.35 && !onRoad(px, py, 0.6) && !inRiver(px, py, 0.3) && !inGlade(px, py, -0.5)) bushes.push({ x: px, y: py, r: 0.35 + R() * 0.35 }); continue; }
    const kind = kindOf(), r = kind === "scrub" ? 0.6 + R() * 0.4 : 1.0 + R() * 1.1 + (v - thick) * 1.5;
    trees.push({ x: px, y: py, r: Math.min(2.3, r), kind, trunk: kind !== "scrub" && kind !== "palm" && r > 1.95 });
  }
  for (let k = 0, n = Math.round(cols * rows / (climate === "mountain" || climate === "desert" ? 90 : 220)); k < n; k++) { const x = R() * cols, y = R() * rows; if (onRoad(x, y, 0.8) || inRiver(x, y, 0.2) || inGlade(x, y, -1)) continue; rocks.push({ x, y, r: 0.4 + R() * 0.7 }); }
  const props = [], walls = [], lights = [], regions = [], tents = [], notes = [];
  // tree trunks: a big tree hides what is behind it
  for (const t of trees) if (t.trunk) { const s = 0.28; walls.push(...[[-s, 0, 0, -s], [0, -s, s, 0], [s, 0, 0, s], [0, s, -s, 0]].map(([a, b, c, d]) => ({ x1: t.x + a, y1: t.y + b, x2: t.x + c, y2: t.y + d, kind: "trunk" }))); }
  let ruin = null;
  if (site === "camp") {
    const { x: fx, y: fy } = site0; props.push({ name: "Campfire", x: fx, y: fy, w: 1.1, h: 1.1 }, { name: "Cooking pot", x: fx + 0.9, y: fy - 0.5, w: 0.7, h: 0.5 });
    lights.push({ x: fx, y: fy, dim: 30, bright: 15, color: "#ff8a2a", flicker: true });
    const nb = 3 + Math.floor(R() * 3), a0 = R() * 6.28;
    for (let k = 0; k < nb; k++) { const a = a0 + k * 6.283 / nb + (R() - 0.5) * 0.3, d = 2.4; props.push({ name: "Sleeping roll", x: fx + Math.cos(a) * d, y: fy + Math.sin(a) * d, w: 0.6, h: 1.4, rot: a * 180 / Math.PI + 90 }); }
    // two tents round the far side, their doors to the fire
    for (const da of [-0.9, 0.9]) { const a = Math.atan2(-ny, -nx) + Math.PI + da, d = 4.6, cx = fx + Math.cos(a) * d, cy = fy + Math.sin(a) * d, rot = a + Math.PI; // (door faces the fire)
      tents.push({ x: cx, y: cy, w: 2.2, h: 2.8, a: rot }); const ca = Math.cos(rot), sa = Math.sin(rot), P = (u, v) => ({ x: cx + u * ca - v * sa, y: cy + u * sa + v * ca });
      const c = [P(-1.4, -1.1), P(1.4, -1.1), P(1.4, 1.1), P(-1.4, 1.1)]; // u along the tent; the door end at u = +1.4
      walls.push({ ...seg(c[0], c[1]), kind: "tent" }, { ...seg(c[2], c[3]), kind: "tent" }, { ...seg(c[3], c[0]), kind: "tent" }, { ...seg(c[1], c[2]), kind: "tent", door: true }); }
    for (const [n, w, h] of [["Crate", 0.8, 0.8], ["Sack", 0.55, 0.55], ["Barrel", 0.7, 0.7], ["Sack", 0.55, 0.55]]) { const a = R() * 6.28, d = 3.2 + R() * 1.2; props.push({ name: n, x: fx + Math.cos(a) * d, y: fy + Math.sin(a) * d, w, h, rot: R() * 360 }); }
    notes.push({ title: tl("Enc.CampTitle", "The camp"), x: fx, y: fy, html: tl("Enc.CampNote", "<p>A camp in a clearing off the road: a fire still burning, two tents with their flaps to it, bedrolls round it, packs and stores.</p><p><b>Who is here?</b> Travellers, bandits watching the road, a patrol, or no one at all: the fire is warm but the camp is empty.</p><p>The tents block sight; their door flaps open. The fire gives light (darken the scene for a camp at night).</p>") });
  }
  if (site === "tower") {
    const { x: cx, y: cy } = site0, Ro = 3.6, th = 0.8, gap0 = R() * 6.28, gapW = 1.2 + R() * 0.6, door = Math.atan2(mid.y - cy, mid.x - cx); // (the door looks down to the road)
    ruin = { x: cx, y: cy, ro: Ro, ri: Ro - th, gap0, gapW, door, rise: 9 };
    const n = 24, inGap = a => { const d = Math.abs(((a - gap0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI); return d < gapW / 2; }, isDoor = a => Math.abs(((a - door + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.22;
    for (const rr of [Ro, Ro - th]) for (let k = 0; k < n; k++) { const a1 = k * 6.283 / n, a2 = (k + 1) * 6.283 / n, am = (a1 + a2) / 2; if (inGap(am) || isDoor(am)) continue;
      walls.push({ x1: cx + Math.cos(a1) * rr, y1: cy + Math.sin(a1) * rr, x2: cx + Math.cos(a2) * rr, y2: cy + Math.sin(a2) * rr, kind: "stone" }); }
    ruin.rubble = []; for (let k = 0; k < 7; k++) { const a = gap0 + (R() - 0.5) * gapW * 1.4, d = Ro + 0.6 + R() * 2.5; ruin.rubble.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, r: 0.3 + R() * 0.45 }); }
    for (let k = 0; k < 3; k++) { const a = gap0 + (R() - 0.5) * gapW, d = Ro + 1 + R() * 1.8; props.push({ name: "Rubble", x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, w: 1.1, h: 1, rot: R() * 360 }); }
    const sa = door + Math.PI; props.push({ name: "Stairs spiral", x: cx + Math.cos(sa) * (Ro - th - 1.05), y: cy + Math.sin(sa) * (Ro - th - 1.05), w: 2, h: 2, rot: sa * 180 / Math.PI });
    props.push({ name: "Bones", x: cx + Math.cos(door + 1.8) * 1.2, y: cy + Math.sin(door + 1.8) * 1.2, w: 0.9, h: 0.55, rot: R() * 360 });
    // an outbuilding, fallen in: two walls of an L, rubble where the rest stood
    const oa = door + (R() < 0.5 ? 1.3 : -1.3), ox = cx + Math.cos(oa) * 6.2, oy = cy + Math.sin(oa) * 6.2, ow = 4, oh = 3;
    ruin.out = { x: ox - ow / 2, y: oy - oh / 2, w: ow, h: oh };
    walls.push({ x1: ox - ow / 2, y1: oy - oh / 2, x2: ox + ow / 2, y2: oy - oh / 2, kind: "stone" }, { x1: ox - ow / 2, y1: oy - oh / 2, x2: ox - ow / 2, y2: oy + oh / 2, kind: "stone" });
    props.push({ name: "Rubble", x: ox + ow / 2 - 0.6, y: oy + oh / 2 - 0.6, w: 1.2, h: 1.1, rot: R() * 360 });
    notes.push({ title: tl("Enc.TowerTitle", "The watchtower"), x: cx, y: cy, html: tl("Enc.TowerNote", "<p>A ruined watchtower on a rise above the road: a round shell of stone, its roof and floors long gone, one side fallen in. A spiral stair still climbs the inside of the wall to a broken top, 30 feet up, with a view down the road both ways.</p><p>The fallen side is a slope of rubble (difficult terrain); the doorway faces the road. Beside it, two walls of an outbuilding still stand.</p><p><b>Who is here?</b> Bandits using it as a lookout, a beast's den, or an old guard who never left.</p>") });
    regions.push({ name: tl("Enc.Rubble", "Rubble (difficult terrain)"), kind: "difficult", circle: { x: cx + Math.cos(gap0) * (Ro + 1.6), y: cy + Math.sin(gap0) * (Ro + 1.6), r: 2.2 } });
  }
  if (site === "ford") {
    regions.push({ name: tl("Enc.Ford", "The ford (difficult terrain)"), kind: "difficult", circle: { x: ford.x, y: ford.y, r: ford.r * 0.8 } });
    regions.push({ name: tl("Enc.Deep", "Deep water (swim)"), kind: "deep", line: river.pts, w: river.w, minus: { x: ford.x, y: ford.y, r: ford.r * 0.8 } });
    notes.push({ title: tl("Enc.FordTitle", "The ford"), x: ford.x, y: ford.y, html: tl("Enc.FordNote", "<p>The road crosses the river at a ford: knee-deep water over gravel, fast but steady, stepping stones for those on foot. Up and down stream the river runs deep and quick.</p><p>The ford is difficult terrain. Off it, the water is deep: a creature swims (Strength (Athletics) DC 12 each turn or be swept 10 feet downstream).</p><p><b>Who is here?</b> A toll-keeper's men, an ambush from the far bank, or something under the water.</p>") });
    for (let k = 0; k < 6; k++) { const p = river.pts[nearest(river.pts, ford.x, ford.y) + Math.round((R() - 0.5) * 6)] ?? ford; rocks.push({ x: p.x + (R() - 0.5) * river.w * 0.6, y: p.y + (R() - 0.5) * 2, r: 0.3 + R() * 0.25, wet: true }); }
  }
  if (site === "road") notes.push({ title: tl("Enc.RoadTitle", "The road"), x: mid.x, y: mid.y, html: tl("Enc.RoadNote", "<p>A road through thick woods: wheel ruts, roots across it, the trees close on both sides. Big trunks give cover (they block sight); the undergrowth off the road is difficult terrain.</p><p><b>Who is here?</b> An ambush from both sides, a broken-down cart, a lone rider coming the other way.</p>") });
  return { seed: String(seed), site, climate, cols, rows, night: !!o.night, road, roadW, river, ford, glades, trees, bushes, rocks, tents, ruin, props, walls, lights, regions, notes };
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
