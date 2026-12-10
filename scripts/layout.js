/**
 * Seeded dungeon layout generator. Pure logic, no Foundry or DOM, so it can be tested anywhere.
 *
 * Cells: 0 = void, 1 = room floor, 2 = corridor floor.
 * Edges: an edge is the border between two cells. "h" edge (x,y) is the top border of cell (x,y),
 *        "v" edge (x,y) is the left border of cell (x,y).
 */
export function rng(seed) {
  let h = 1779033703 ^ String(seed).length;
  for (const ch of String(seed)) { h = Math.imul(h ^ ch.charCodeAt(0), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = (h = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0;
  const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  next.pick = arr => arr[Math.floor(next() * arr.length)];
  return next;
}

import { tl } from "./text.js";
import { furnishRoom, roomFits, autoPurpose, PURPOSES, PURPOSE_SETS, ROLES, CUSTOM, cleanRoom, registerRooms, stairTypeFor } from "./rooms.js";
import { STAIRS, stairGeometry } from "./stairs.js";
import { pointInPoly, distToPoly, rayHit, nearestOnPoly, centroid, cellTouched, shapePoly, segDist, r2 } from "./geom.js";
import { makeShipPlan } from "./ship.js";

export const DEFAULTS = { cols: 40, rows: 30, rooms: 8, minRoom: 4, maxRoom: 9, corridor: 1, loops: 0.2, stairs: 2, shapes: "mixed", hall: "mixed", purposeSet: "mixed", layout: "dungeon", footprint: "auto", floors: 1, floor: 0, basements: 0, basementType: "dungeon", buildingType: "auto" };

export const ROOM_SHAPES = { rect: "Square / rectangle", round: "Round", octagon: "Cut corners", cross: "Cross", L: "L shape", cave: "Cave" };
export const FOOTPRINTS = { auto: "Any shape", rect: "Rectangle", row: "One row of rooms", Lc: "Small L", L: "L shape", T: "T shape", U: "U shape", round: "Round tower" };
export const BUILDING_TYPES = { auto: "Chosen by the theme", inn: "Inn / tavern", manor: "Manor / house", keep: "Keep / fort", temple: "Temple / abbey", workshop: "Workshop / guild", cottage: "Cottage / home", smithy: "Smithy", alchemist: "Alchemist's shop", tower: "Wizard tower", townhall: "Town hall", office: "Mayor's house / office", storehouse: "Storehouse / granary", guardhouse: "Guardhouse", stables: "Stables / livery" };
export const CUSTOM_SHAPE = "custom";
export const CUSTOM_HALL = "custom";
export const HALL_STYLES = { bend: "One bend", z: "Two bends (Z)", steps: "Diagonal steps", cave: "Winding cave passage" };

/**
 * The list in a random order from R (a new list; the list given is not changed). Use this, never sort(() => R() - 0.5):
 * how often and in what order a sort asks its comparer is up to the browser, and can change once the browser has made the code
 * faster, which would take a different number of dice from R and so change everything made after it (a redraw of the same seed
 * would not match). This takes the same dice every time.
 */
export function shuffled(list, R) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** A stable number in 0..1 from a string (used so edits never reshuffle unrelated things). */
export function hash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/**
 * The editable part of a layout: rooms and the corridors between them.
 * plan = { cols, rows, rooms: [{id,x,y,w,h}], links: [{a, b, h: horizontalFirst, p:{x,y}, q:{x,y}}] }
 */
/**
 * A building: one block of rooms that share walls, cut up like a floor plan. Doors go in the shared walls, there are no hallways.
 * Every split gives two rooms that share a whole wall, so every room can be reached.
 */
function makeBuildingPlan(seed, o, R) {
  const { cols, rows } = o, minS = Math.max(4, o.minRoom), avg = (Math.max(minS, o.minRoom) + Math.max(minS, o.maxRoom)) / 2;
  const cutsPlan = o.footprint === "rect" ? 0 : o.rooms >= 6 ? R.pick([1, 1, 2]) : o.rooms >= 4 ? R.pick([0, 1, 1]) : 0, want = o.rooms + cutsPlan;
  const area = want * avg * avg * 0.95;
  const aspect = (cols / rows) * (o.footprint === "rect" ? 1 : 0.6 + 0.9 * R());
  let W = Math.round(Math.sqrt(area * aspect)), H = Math.round(area / Math.max(1, W));
  W = Math.max(minS * 2, Math.min(cols - 2, W)); H = Math.max(minS * 2, Math.min(rows - 2, H));
  const leaves = [{ x: Math.floor((cols - W) / 2), y: Math.floor((rows - H) / 2), w: W, h: H }];
  while (leaves.length < want) {
    const can = leaves.filter(l => l.w >= minS * 2 || l.h >= minS * 2).sort((a, b) => b.w * b.h - a.w * a.h);
    if (!can.length) break;
    const l = can[Math.min(can.length - 1, Math.floor(R() * R() * can.length))];
    const vert = l.w >= minS * 2 && (l.h < minS * 2 || l.w > l.h * 1.15 || (l.w >= l.h * 0.85 && R() < 0.5));
    const size = vert ? l.w : l.h, cut = minS + Math.round((size - 2 * minS) * (0.3 + 0.4 * R()));
    leaves.splice(leaves.indexOf(l), 1, vert ? { x: l.x, y: l.y, w: cut, h: l.h } : { x: l.x, y: l.y, w: l.w, h: cut }, vert ? { x: l.x + cut, y: l.y, w: l.w - cut, h: l.h } : { x: l.x, y: l.y + cut, w: l.w, h: l.h - cut });
  }
  // not always a box: take a corner room away (an L), or two opposite corners (a Z or step), as long as everything stays joined
  const joined = ls => { const ovl = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0), seen = new Set([0]); for (let ch = true; ch;) { ch = false; ls.forEach((A, i) => { if (seen.has(i)) return; if (ls.some((B, j) => seen.has(j) && (((A.x + A.w === B.x || B.x + B.w === A.x) && ovl(A.y, A.y + A.h, B.y, B.y + B.h) >= 3) || ((A.y + A.h === B.y || B.y + B.h === A.y) && ovl(A.x, A.x + A.w, B.x, B.x + B.w) >= 3)))) { seen.add(i); ch = true; } }); } return seen.size === ls.length; };
  for (let c = 0; c < cutsPlan; c++) {
    const bx0 = Math.min(...leaves.map(l => l.x)), by0 = Math.min(...leaves.map(l => l.y)), bx1 = Math.max(...leaves.map(l => l.x + l.w)), by1 = Math.max(...leaves.map(l => l.y + l.h));
    const corners = leaves.filter(l => (l.x === bx0 || l.x + l.w === bx1) && (l.y === by0 || l.y + l.h === by1)).map(l => [l, R()]).sort((u, v) => u[1] - v[1]).map(u => u[0]); // one draw per corner: a sort that draws while comparing gives different orders on different runs
    for (const k of corners) { const rest = leaves.filter(l => l !== k); if (rest.length >= 3 && joined(rest)) { leaves.splice(leaves.indexOf(k), 1); break; } }
  }
  leaves.sort((a, b) => a.y - b.y || a.x - b.x);
  const rooms = leaves.map((l, id) => ({ id, ...l, shape: "rect", sd: 0 }));
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  const edges = [];
  for (const A of rooms) for (const B of rooms) {
    if (B.id <= A.id) continue;
    if ((A.x + A.w === B.x || B.x + B.w === A.x) && ov(A.y, A.y + A.h, B.y, B.y + B.h) >= 3) edges.push([A.id, B.id]);
    else if ((A.y + A.h === B.y || B.y + B.h === A.y) && ov(A.x, A.x + A.w, B.x, B.x + B.w) >= 3) edges.push([A.id, B.id]);
  }
  for (let i = edges.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [edges[i], edges[j]] = [edges[j], edges[i]]; }
  const root = rooms.map((_, i) => i), find = i => (root[i] === i ? i : (root[i] = find(root[i])));
  const tree = [], rest = [];
  for (const e of edges) { const a = find(e[0]), b = find(e[1]); if (a !== b) { root[a] = b; tree.push(e); } else rest.push(e); }
  const extra = rest.slice(0, Math.round(rest.length * Math.min(1, o.loops * 2)));
  const links = [...tree, ...extra].map(([a, b]) => ({ a, b, h: true, p: { x: rooms[a].x + 1, y: rooms[a].y + 1 }, q: { x: rooms[b].x + 1, y: rooms[b].y + 1 }, style: "direct" }));
  // crop the map to the building plus a small margin, so the preview and the scene are not mostly empty grid
  const M = 2, x0 = Math.min(...rooms.map(r => r.x)) - M, y0 = Math.min(...rooms.map(r => r.y)) - M;
  for (const r of rooms) { r.x -= x0; r.y -= y0; }
  for (const l of links) { l.p.x -= x0; l.p.y -= y0; l.q.x -= x0; l.q.y -= y0; }
  return { cols: Math.max(...rooms.map(r => r.x + r.w)) + M, rows: Math.max(...rooms.map(r => r.y + r.h)) + M, rooms, links };
}


/** Which rooms a kind of building has, in order of importance. where: front = near the entrance, back = far from it, near:X = next to room X, any. */
const PROGRAMS = {
  inn: [["tavern", "front", 1], ["kitchen", "near:tavern"], ["pantry", "near:kitchen"], ["storage", "near:kitchen"], ["study", "front"], ["dorm", "back"], ["dorm", "back"], ["bedroom", "back"], ["bathroom", "back"], ["bedroom", "back"], ["parlor", "front"]],
  manor: [["parlor", "front"], ["dininghall", "front", 1], ["kitchen", "near:dininghall"], ["pantry", "near:kitchen"], ["study", "any"], ["library", "any"], ["bedroom", "back"], ["bedroom", "back"], ["bathroom", "back"], ["dorm", "back"], ["treasure", "back"], ["storage", "any"]],
  keep: [["guardpost", "front"], ["barracks", "any", 1], ["armory", "near:guardpost"], ["warroom", "back"], ["dininghall", "any", 1], ["kitchen", "near:dininghall"], ["storage", "near:kitchen"], ["prison", "back"], ["training", "any"], ["treasure", "back"], ["bedroom", "back"]],
  temple: [["shrine", "front", 1], ["library", "any"], ["dorm", "back"], ["dorm", "back"], ["kitchen", "any"], ["pantry", "near:kitchen"], ["study", "any"], ["ritual", "back"], ["bathroom", "back"], ["storage", "any"]],
  workshop: [["smithy", "front", 1], ["storage", "near:smithy"], ["weaver", "any"], ["alchemist", "back"], ["study", "front"], ["kitchen", "any"], ["dorm", "back"], ["bedroom", "back"], ["pantry", "near:kitchen"]],
  cottage: [["parlor", "front"], ["kitchen", "near:parlor"], ["bedroom", "back"], ["pantry", "near:kitchen"], ["bedroom", "back"], ["bathroom", "back"], ["storage", "any"]],
  smithy: [["smithy", "front", 1], ["storage", "near:smithy"], ["parlor", "any"], ["kitchen", "any"], ["bedroom", "back"], ["pantry", "near:kitchen"], ["bedroom", "back"]],
  alchemist: [["alchemist", "front", 1], ["storage", "near:alchemist"], ["library", "any"], ["study", "front"], ["kitchen", "any"], ["bedroom", "back"], ["pantry", "near:kitchen"]],
  tower: [["study", "front"], ["library", "any"], ["storage", "near:study"], ["kitchen", "any"]],
  // a town's own buildings: the hall where the council meets (often with the town's lock-up and its chest of charters), the mayor's
  // house and office, a storehouse (granary or warehouse), a guardhouse at a gate, a livery stable
  townhall: [["throne", "front", 1], ["study", "any"], ["library", "any"], ["treasure", "back"], ["prison", "back"], ["storage", "any"], ["kitchen", "any"], ["pantry", "near:kitchen"]],
  office: [["study", "front", 1], ["parlor", "front"], ["library", "any"], ["dininghall", "any"], ["kitchen", "near:dininghall"], ["pantry", "near:kitchen"], ["bedroom", "back"], ["bedroom", "back"]],
  storehouse: [["storage", "front", 1], ["storage", "any", 1], ["pantry", "any"], ["storage", "any"], ["study", "front"]],
  guardhouse: [["guardpost", "front"], ["barracks", "any", 1], ["armory", "near:guardpost"], ["prison", "back"], ["kitchen", "any"], ["storage", "any"]],
  stables: [["stable", "front", 1], ["stable", "any", 1], ["storage", "any"], ["bedroom", "back"], ["kitchen", "any"]]
};
const FILLERS = { inn: ["bedroom", "dorm", "storage", "parlor", "pantry"], manor: ["bedroom", "study", "parlor", "storage"], keep: ["barracks", "storage", "armory", "guardpost"], temple: ["dorm", "library", "storage", "study"], workshop: ["storage", "weaver", "study", "dorm"], cottage: ["bedroom", "storage", "pantry", "parlor"], smithy: ["storage", "bedroom", "parlor"], alchemist: ["storage", "study", "library", "bedroom"], tower: ["study", "storage", "library"], townhall: ["study", "storage", "library"], office: ["bedroom", "study", "parlor"], storehouse: ["storage", "pantry"], guardhouse: ["barracks", "storage", "armory"], stables: ["stable", "storage"] };
const UPPER = {
  inn: [["bedroom", "back"], ["bedroom", "back"], ["bedroom", "any"], ["dorm", "back", 1], ["bathroom", "any"], ["storage", "any"], ["study", "front"]],
  manor: [["bedroom", "back", 1], ["bedroom", "any"], ["bedroom", "any"], ["bathroom", "near:bedroom"], ["study", "front"], ["library", "any"], ["parlor", "front"]],
  keep: [["barracks", "any", 1], ["barracks", "any"], ["warroom", "front"], ["armory", "any"], ["bedroom", "back"], ["storage", "any"]],
  temple: [["dorm", "any", 1], ["dorm", "back"], ["library", "front", 1], ["study", "any"], ["bathroom", "back"], ["shrine", "back"]],
  workshop: [["weaver", "front", 1], ["storage", "any"], ["alchemist", "any"], ["dorm", "back"], ["bedroom", "back"], ["study", "any"]],
  cottage: [["bedroom", "back", 1], ["bedroom", "any"], ["storage", "any"], ["bathroom", "any"]],
  smithy: [["bedroom", "back", 1], ["bedroom", "any"], ["storage", "any"], ["study", "any"]],
  alchemist: [["alchemist", "back", 1], ["library", "any"], ["bedroom", "back"], ["study", "any"], ["storage", "any"]],
  tower: [["library", "any", 1], ["alchemist", "any"], ["bedroom", "back"], ["study", "any"], ["ritual", "any"], ["storage", "any"]],
  townhall: [["warroom", "front", 1], ["study", "any"], ["library", "any"], ["storage", "any"], ["bedroom", "back"]],
  office: [["bedroom", "back", 1], ["bedroom", "any"], ["study", "front"], ["bathroom", "any"], ["storage", "any"]],
  storehouse: [["storage", "any", 1], ["storage", "any"], ["storage", "any"]],
  guardhouse: [["barracks", "any", 1], ["armory", "any"], ["bedroom", "back"], ["storage", "any"]],
  stables: [["storage", "any", 1], ["bedroom", "back"], ["dorm", "any"]]
};
const BELOW = [["storage", "any", 1], ["pantry", "any"], ["storage", "any"], ["armory", "any"], ["prison", "back"], ["alchemist", "any"], ["treasure", "back"]];
const BELOWFILL = ["storage", "pantry", "armory"];
const UPFILL = { inn: ["bedroom", "dorm", "storage"], manor: ["bedroom", "study", "parlor"], keep: ["barracks", "storage", "bedroom"], temple: ["dorm", "study", "library"], workshop: ["storage", "weaver", "dorm"], cottage: ["bedroom", "storage"], smithy: ["bedroom", "storage"], alchemist: ["library", "study", "storage"], tower: ["library", "study", "bedroom", "storage"], townhall: ["study", "storage"], office: ["bedroom", "study"], storehouse: ["storage"], guardhouse: ["barracks", "storage"], stables: ["storage", "bedroom"] };
const KITS = new Set();
const TYPE_OF_SET = { tavern: "inn", library: "manor", barracks: "keep", dungeon: "keep", temple: "temple", crypt: "temple", storage: "workshop" };

/**
 * A "kit" is a new kind of building made from data: its own furniture roles, its own room types and which rooms it has on each floor.
 *   { id, name, roles: { key: { name, words } }, rooms: { id: { name, min, story, ops } },
 *     building: { ground: [[room, "front|back|any|near:x", big?]...], upper: [...], fillers: [room...], upfill: [room...] } }
 * Returns { kit, problems } (the cleaned kit is what gets saved), or kit = null when nothing usable is left.
 */
export function cleanKit(raw) {
  const problems = [], id = String(raw?.id ?? "").replace(/[^a-zA-Z0-9]/g, "").slice(0, 20);
  if (!id) return { kit: null, problems: [tl("Ai.KitNoId", "The kit has no id.")] };
  const rooms = {}, roles = {};
  for (const [k, d] of Object.entries(raw.roles ?? {})) if (/^[a-z][a-zA-Z0-9]{1,19}$/.test(k) && d) roles[k] = { name: String(d.name ?? k).slice(0, 40), words: Array.isArray(d.words) ? d.words.map(String).slice(0, 6) : [k], ...(d.clear ? { clear: Number(d.clear) || 0.8 } : {}) };
  for (const [rid, d] of Object.entries(raw.rooms ?? {})) { const r = cleanRoom(rid, d); problems.push(...r.problems); if (r.room) rooms[rid] = r.room; }
  const known = n => !!rooms[n] || (PURPOSES[n] && !CUSTOM.rooms.has(n)) || CUSTOM.rooms.has(n);
  const noStairwell = list => (Array.isArray(list) ? list : []).filter(e => (Array.isArray(e) ? e[0] : e) !== "stairwell"); // the module places the stairwell itself
  const prog = list => (Array.isArray(list) ? list : []).slice(0, 20).map(e => Array.isArray(e) ? e : [e]).filter(([n, w]) => { const ok = known(n) && (w === undefined || /^(front|back|any|near:[a-zA-Z0-9]+)$/.test(w)); if (!ok) problems.push(tl("Ai.NoSuchRoom", "The building plan names a room that does not exist: \"{room}\".", { room: n })); return ok; }).map(([n, w, big]) => big ? [n, w ?? "any", 1] : [n, w ?? "any"]);
  const bd = raw.building ?? {}, ground = prog(noStairwell(bd.ground)), upper = prog(noStairwell(bd.upper));
  const fill = list => noStairwell(list).filter(known).slice(0, 12);
  // a kit made by hand may use only the room types there are already, as long as it says which rooms the building has
  if (!Object.keys(rooms).length && !ground.length) return { kit: null, problems: [...problems, tl("Ai.NoRoomTypesUsable", "None of the new room types were usable.")] };
  const own = Object.keys(rooms).length ? Object.keys(rooms) : [...new Set(ground.map(e => e[0]))];
  const kit = { id, name: String(raw.name ?? id).slice(0, 40), roles, rooms, building: { ground: ground.length ? ground : own.map(n => [n, "any"]), upper, fillers: fill(bd.fillers).length ? fill(bd.fillers) : own, upfill: fill(bd.upfill) }, ...(raw.hand ? { hand: true } : {}) };
  return { kit, problems };
}
/** Make a kit available: its roles and rooms, and a building type of the same id. Safe to call again. */
export function registerKit(kit) {
  if (!kit?.id) return;
  registerRooms(kit.roles, kit.rooms);
  for (const [k, v] of Object.entries(kit.roles ?? {})) { SLOT_KINDS[k] = v.name; if (!ROLE_KINDS.includes(k)) ROLE_KINDS.push(k); }
  BUILDING_TYPES[kit.id] = kit.name;
  const b = kit.building; PROGRAMS[kit.id] = b.ground; UPPER[kit.id] = b.upper.length ? b.upper : b.ground; FILLERS[kit.id] = b.fillers; UPFILL[kit.id] = b.upfill.length ? b.upfill : b.fillers;
  TYPE_OF_SET[kit.id] = kit.id; KITS.add(kit.id);
  const own = Object.keys(kit.rooms ?? {}); PURPOSE_SETS[kit.id] = Object.fromEntries((own.length ? own : [...b.ground, ...b.upper].map(e => e[0]).concat(b.fillers)).map(n => [n, 1]));
}

/**
 * A house: rooms along a hallway (or several, for L, T and U shapes), one door from the hall into every room, an entrance from outside,
 * and the rooms chosen to make sense together (kitchen beside the dining room, bedrooms at the back).
 */
function makeHousePlan(seed, o, R) {
  if (o.footprint === "round") return makeTowerPlan(seed, o, R);
  const n = Math.max(2, o.rooms | 0), minS = Math.max(3, Math.min(o.minRoom, n <= 5 ? 4 : 99)), maxS = Math.max(minS + 1, n <= 5 ? Math.min(o.maxRoom, 6) : o.maxRoom), Dh = Math.max(minS, Math.min(n <= 3 ? 5 : 6, maxS)), D = Dh, tw = Math.max(minS, Math.min(7, Math.round((minS + maxS) / 2)));
  const fp = FOOTPRINTS[o.footprint] && o.footprint !== "auto" ? o.footprint : n <= 3 ? R.pick(["row", "row", "Lc"]) : n <= 5 ? R.pick(["Lc", "Lc", "row", "rect"]) : n <= 7 ? R.pick(["Lc", "rect", "L", "T"]) : n <= 9 ? R.pick(["rect", "L", "L", "T"]) : R.pick(["L", "T", "U", "T"]);
  const halls = [], strips = []; let exits = [];
  const wingE = tw * (n > 9 ? 2 : 1);
  if (fp === "row") { // a cottage: one row of rooms with a passage along the front
    const Lm = Math.max(2 * minS, n * tw - (n > 2 ? 1 : 0));
    halls.push({ x: 0, y: D, w: Lm, h: 2 });
    strips.push({ x: 0, y: 0, w: Lm, h: D, hall: 0, ax: "x" });
    exits = [{ x: 0, y: D, dir: "W" }, { x: 0, y: D + 1, dir: "W" }];
  } else if (fp === "Lc") { // a small L: a row of rooms and a short wing
    const top = Math.max(2, Math.ceil(n / 2)), wn = Math.max(1, n - top), Lm = Math.max(top * tw, D + 2 + minS), hl = Math.max(minS, wn * tw);
    halls.push({ x: 0, y: D, w: Lm, h: 2 }, { x: 0, y: D + 2, w: 2, h: hl });
    strips.push({ x: 0, y: 0, w: Lm, h: D, hall: 0, ax: "x" }, { x: 2, y: D + 2, w: D, h: hl, hall: 1, ax: "y" });
    exits = [{ x: 0, y: D + 1 + hl, dir: "S" }, { x: 1, y: D + 1 + hl, dir: "S" }];
  } else if (fp === "rect") {
    const Lm = Math.max(2 * minS + 2, Math.ceil(n / 2) * tw);
    halls.push({ x: 0, y: D, w: Lm, h: 2 });
    strips.push({ x: 0, y: 0, w: Lm, h: D, hall: 0, ax: "x" }, { x: 0, y: D + 2, w: Lm, h: D, hall: 0, ax: "x" });
    exits = [{ x: 0, y: D, dir: "W" }, { x: 0, y: D + 1, dir: "W" }];
  } else if (fp === "L" || fp === "T") {
    const Lm = Math.max(2 * D + 2 + minS, Math.ceil((n - 2) / 2) * tw + (fp === "T" ? 2 : 0)), wx = fp === "T" ? Math.round((Lm - 2) / 2) : R() < 0.5 ? Lm - D - 2 : D;
    const hl = D + wingE;
    halls.push({ x: 0, y: D, w: Lm, h: 2 }, { x: wx, y: D + 2, w: 2, h: hl });
    strips.push({ x: 0, y: 0, w: Lm, h: D, hall: 0, ax: "x" }, { x: 0, y: D + 2, w: Lm, h: D, hall: 0, ax: "x" }, { x: wx - D, y: D + 2, w: D, h: hl, hall: 1, ax: "y" }, { x: wx + 2, y: D + 2, w: D, h: hl, hall: 1, ax: "y" });
    const yEnd = D + 2 + hl - 1; exits = [{ x: wx, y: yEnd, dir: "S" }, { x: wx + 1, y: yEnd, dir: "S" }];
  } else { // U: a single-loaded main hall across the top, a wing down each end and a courtyard between them
    const D = Math.min(Dh, 5), Lm = 4 * D + 6 + Math.max(0, Math.ceil((n - 12) / 2) * tw), hl = D + 5;
    halls.push({ x: 0, y: D, w: Lm, h: 2 }, { x: D, y: D + 2, w: 2, h: hl }, { x: Lm - D - 2, y: D + 2, w: 2, h: hl });
    strips.push({ x: 0, y: 0, w: Lm, h: D, hall: 0, ax: "x" }, { x: 0, y: D + 2, w: D, h: hl, hall: 1, ax: "y" }, { x: D + 2, y: D + 2, w: D, h: hl, hall: 1, ax: "y" }, { x: Lm - 2 * D - 2, y: D + 2, w: D, h: hl, hall: 2, ax: "y" }, { x: Lm - D, y: D + 2, w: D, h: hl, hall: 2, ax: "y" });
    const cx = Math.floor(Lm / 2) - 1; exits = [{ x: cx, y: D + 1, dir: "S" }, { x: cx + 1, y: D + 1, dir: "S" }];
  }
  // a great hall: in a bigger house the main room (the common room, the hall, the nave) is open the whole depth of the building at one end,
  // with no passage through it, as in a medieval hall house; the passage to the other rooms starts at its side
  let great = null;
  const innish = o.buildingType === "inn" || o.buildingType === "temple"; // (an inn's common room or a temple's nave is the biggest room it has)
  if ((fp === "rect" || fp === "L" || fp === "T") && n >= (innish ? 5 : 6) && (R() < 0.6 || innish)) {
    const main = halls[0], wing = halls[1], gw = Math.max(5, Math.min(8, tw + 1));
    const clearOf = gx => !wing || wing.x + wing.w + 1 < gx || wing.x > gx + gw;
    const gx = clearOf(0) ? 0 : clearOf(main.w - gw) ? main.w - gw : null;
    if (gx !== null && main.w - gw >= 2 * minS + 2) {
      great = { x: gx, y: 0, w: gw, h: 2 * D + 2 };
      if (gx === 0) main.x = gw; main.w -= gw;
    }
  }
  // cells go to the first thing that claims them: halls, then strips in order
  const own = new Map(), key = (x, y) => `${x},${y}`;
  const claim = (rc, tag) => { const got = []; for (let y = rc.y; y < rc.y + rc.h; y++) for (let x = rc.x; x < rc.x + rc.w; x++) if (!own.has(key(x, y))) { own.set(key(x, y), tag); got.push([x, y]); } return got; };
  halls.forEach((h, i) => claim(h, "H" + i));
  if (great) claim(great, "G");
  const rooms = halls.map(h => ({ x: h.x, y: h.y, w: h.w, h: h.h, shape: "rect", sd: 0, hall: true }));
  if (great) rooms.push({ ...great, shape: "rect", sd: 0, great: true });
  // what is inside the building's rectangles: a bay may only push out where nothing else of the house is
  const inPlan = (x, y) => [...halls, ...strips, ...(great ? [great] : [])].some(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
  strips.forEach((st, si) => {
    const cells = claim(st, "S" + si), left = new Set(cells.map(([x, y]) => key(x, y)));
    for (const [x0, y0] of cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])) { // cut what is left of the strip into rectangles
      if (!left.has(key(x0, y0))) continue;
      let w = 1; while (left.has(key(x0 + w, y0))) w++;
      let h = 1; while ([...Array(w).keys()].every(i => left.has(key(x0 + i, y0 + h)))) h++;
      for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) left.delete(key(x, y));
      const len = st.ax === "x" ? w : h; if (len < 3) continue;
      const widths = []; let rem = len; // rooms of different widths, so a house is not a row of identical boxes
      while (rem > 0) { const hi = Math.min(maxS, rem - minS); const w = rem <= maxS || hi < minS ? rem : R.int(minS, hi); widths.push(w); rem -= w; }
      let at = 0, odd = 0;
      // the outside wall is not one straight line: now and then a room is a square shallower (a notch) or pushes out a square (a bay),
      // as real houses were built and added to room by room. The side facing the hall stays in line.
      const hall = halls[st.hall], outerLow = st.ax === "x" ? hall.y >= st.y + st.h : hall.x >= st.x + st.w; // the outside is the top (or left) side
      for (const l of widths) {
        const rm = st.ax === "x" ? { x: x0 + at, y: y0, w: l, h, shape: "rect", sd: 0 } : { x: x0, y: y0 + at, w, h: l, shape: "rect", sd: 0 };
        const depth = st.ax === "x" ? rm.h : rm.w, v = R();
        const dd = odd >= 2 || l < 3 ? 0 : v < 0.2 && depth - 1 >= Math.max(minS, 4) ? -1 : v < 0.34 ? 1 : 0;
        let ok = dd !== 0;
        if (dd === 1) { // a bay: the row of squares just outside must be free of everything else in the house
          for (let i = 0; i < l && ok; i++) { const x = st.ax === "x" ? rm.x + i : outerLow ? rm.x - 1 : rm.x + rm.w, y = st.ax === "x" ? (outerLow ? rm.y - 1 : rm.y + rm.h) : rm.y + i; if (inPlan(x, y) || own.has(key(x, y))) ok = false; }
        }
        if (ok) {
          if (st.ax === "x") { rm.h += dd; if (outerLow) rm.y -= dd; } else { rm.w += dd; if (outerLow) rm.x -= dd; }
          if (dd === 1) for (let y = rm.y; y < rm.y + rm.h; y++) for (let x = rm.x; x < rm.x + rm.w; x++) own.set(key(x, y), "S" + si);
          odd++;
        }
        rooms.push(rm);
        at += l;
      }
    }
  });
  // no empty pockets inside the house: a piece of a strip too short to be a room of its own, shut in by other rooms, is cut into
  // rectangles, and each goes to a room beside it whose whole side it runs along (a room first, then a passage), so that room grows;
  // what is still left over joins the room beside it as a corner of that room (below, once the house is turned)
  {
    const has = (x, y) => rooms.some(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    const bx0 = Math.min(...rooms.map(r => r.x)) - 1, by0 = Math.min(...rooms.map(r => r.y)) - 1, bx1 = Math.max(...rooms.map(r => r.x + r.w)), by1 = Math.max(...rooms.map(r => r.y + r.h));
    const out = new Set(), st = [[bx0, by0]];
    while (st.length) { const [x, y] = st.pop(), k = key(x, y); if (x < bx0 || y < by0 || x > bx1 || y > by1 || out.has(k) || has(x, y)) continue; out.add(k); st.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
    const pocket = new Set(); for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) if (!out.has(key(x, y)) && !has(x, y)) pocket.add(key(x, y));
    const rects = () => { const left = new Set(pocket), got = []; // the pockets as rectangles, as the strips are cut
      for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) { if (!left.has(key(x, y))) continue;
        let w = 1; while (left.has(key(x + w, y))) w++; let h = 1; while ([...Array(w).keys()].every(i => left.has(key(x + i, y + h)))) h++;
        for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) left.delete(key(xx, yy)); got.push({ x, y, w, h }); } return got; };
    for (let pass = 0; pass < 8 && pocket.size; pass++) {
      let changed = false;
      for (const P of rects()) {
        // a room beside it whose side lies within the piece's side: it takes the part of the piece in front of it
        const cand = rooms.filter(q => !q.great && !q.outshut && (((q.x + q.w === P.x || P.x + P.w === q.x) && q.y >= P.y && q.y + q.h <= P.y + P.h) || ((q.y + q.h === P.y || P.y + P.h === q.y) && q.x >= P.x && q.x + q.w <= P.x + P.w)))
          .sort((u, v) => !!u.hall - !!v.hall || u.w * u.h - v.w * v.h || u.y - v.y || u.x - v.x);
        const q = cand[0]; if (!q) continue;
        const side = q.x + q.w === P.x || P.x + P.w === q.x, part = side ? { x: P.x, y: q.y, w: P.w, h: q.h } : { x: q.x, y: P.y, w: q.w, h: P.h };
        const nx = Math.min(q.x, part.x), ny = Math.min(q.y, part.y); q.w = Math.max(q.x + q.w, part.x + part.w) - nx; q.h = Math.max(q.y + q.h, part.y + part.h) - ny; q.x = nx; q.y = ny;
        for (let y = part.y; y < part.y + part.h; y++) for (let x = part.x; x < part.x + part.w; x++) pocket.delete(key(x, y));
        changed = true; break; // (the pocket changed: cut it again)
      }
      if (!changed) break;
    }
    for (const P of rects()) rooms.push({ ...P, shape: "rect", sd: 0, pocket: true });
  }
  // a lean-to (an outshut): a small one-storey room built against an outside wall later, for a store, a woodshed or a workshop.
  // Only on the ground floor; the dice are rolled on every floor alike, so the rest of the house stays the same everywhere.
  if (n >= 5 && R() < 0.55) {
    const taken = (x, y) => inPlan(x, y) || rooms.some(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h), opts2 = [];
    for (const q of rooms) if (!q.hall && !q.great) for (const sd of ["N", "S", "W", "E"]) {
      const horiz = sd === "N" || sd === "S", len = horiz ? q.w : q.h; if (len < 3) continue;
      const lw = Math.min(len, 4), off = Math.floor((len - lw) / 2);
      const box = horiz ? { x: q.x + off, y: sd === "N" ? q.y - 3 : q.y + q.h, w: lw, h: 3 } : { x: sd === "W" ? q.x - 3 : q.x + q.w, y: q.y + off, w: 3, h: lw };
      let free = true; for (let y = box.y; y < box.y + box.h && free; y++) for (let x = box.x; x < box.x + box.w && free; x++) if (taken(x, y)) free = false;
      // keep the lean-to clear of the doors in: not in front of the hall ends
      if (free && !exits.some(e => e.x >= box.x - 2 && e.x < box.x + box.w + 2 && e.y >= box.y - 2 && e.y < box.y + box.h + 2)) opts2.push(box);
    }
    const pick = opts2.length ? opts2[Math.floor(R() * opts2.length)] : null;
    if (pick) rooms.push({ ...pick, shape: "rect", sd: 0, outshut: true }); // (kept through the turning below on every floor, so all floors line up; taken out above the ground floor after)
  }
  { const mx = Math.min(...rooms.map(r => r.x)), my = Math.min(...rooms.map(r => r.y)); // a bay on the top or left side may stick out past 0
    if (mx < 0 || my < 0) { for (const r of rooms) { r.x -= Math.min(mx, 0); r.y -= Math.min(my, 0); } for (const e of exits) { e.x -= Math.min(mx, 0); e.y -= Math.min(my, 0); } } }
  // turn the whole house round or over, so they do not all face the same way
  let W = Math.max(...rooms.map(r => r.x + r.w)), H = Math.max(...rooms.map(r => r.y + r.h));
  const fx = R() < 0.5, fy = R() < 0.5, tr = R() < 0.5, opp = { W: "E", E: "W", N: "S", S: "N" }, swap = { W: "N", N: "W", E: "S", S: "E" };
  for (const r of rooms) { if (fx) r.x = W - r.x - r.w; if (fy) r.y = H - r.y - r.h; if (tr) [r.x, r.y, r.w, r.h] = [r.y, r.x, r.h, r.w]; }
  for (const e of exits) { if (fx) { e.x = W - 1 - e.x; e.dir = e.dir === "W" || e.dir === "E" ? opp[e.dir] : e.dir; } if (fy) { e.y = H - 1 - e.y; e.dir = e.dir === "N" || e.dir === "S" ? opp[e.dir] : e.dir; } if (tr) { [e.x, e.y] = [e.y, e.x]; e.dir = swap[e.dir]; } }
  if (tr) [W, H] = [H, W];
  const M = 2;
  for (const r of rooms) { r.x += M; r.y += M; } for (const e of exits) { e.x += M; e.y += M; }
  // a pocket left over above becomes a corner of the room it shares the most wall with (a room before a passage), as an L-shaped room's
  for (const P of rooms.filter(q => q.pocket)) {
    const edge = q => { const ov = (a0, a1, b0, b1) => Math.max(0, Math.min(a1, b1) - Math.max(a0, b0)); return (q.x + q.w === P.x || P.x + P.w === q.x) ? ov(q.y, q.y + q.h, P.y, P.y + P.h) : (q.y + q.h === P.y || P.y + P.h === q.y) ? ov(q.x, q.x + q.w, P.x, P.x + P.w) : 0; };
    const q = rooms.filter(q => !q.pocket && !q.outshut && edge(q) > 0).sort((u, v) => !!u.hall - !!v.hall || edge(v) - edge(u) || u.w * u.h - v.w * v.h || u.y - v.y || u.x - v.x)[0];
    if (!q) { delete P.pocket; continue; } // (cannot happen: a pocket is shut in by rooms)
    (q.add ??= []).push({ x: P.x - q.x, y: P.y - q.y, w: P.w, h: P.h, pocket: true });
    rooms.splice(rooms.indexOf(P), 1);
  }
  // L-shaped rooms: now and then a room reaches round the corner of the room beside it, along the outside wall, as rooms grow round
  // a closet, a chimney or a neighbour's corner in a real house. The block changes hands on every floor alike (its own dice, after the
  // turning, before the lean-to is taken away upstairs), and never on the passage side, so both rooms keep their doors.
  if (n >= 5 && fp !== "round") {
    const E = rng(`${seed}:ell`), opts3 = [];
    const at = (x, y) => rooms.find(q => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
    const plain = q => q && !q.hall && !q.great && !q.outshut && !q.add && !q.cut;
    for (const A of rooms) for (const B of rooms) {
      if (A === B || !plain(A) || !plain(B)) continue;
      const side = A.x + A.w === B.x && A.y === B.y && A.h === B.h ? "E" : B.x + B.w === A.x && A.y === B.y && A.h === B.h ? "W" : A.y + A.h === B.y && A.x === B.x && A.w === B.w ? "S" : B.y + B.h === A.y && A.x === B.x && A.w === B.w ? "N" : null;
      if (!side) continue;
      const across = side === "E" || side === "W", len = across ? B.w : B.h, dep = across ? B.h : B.w; // len: B's size away from A; dep: the shared side
      const dd = Math.floor(dep / 2); if (dd < 2 || dep - dd < 3) continue;
      for (const k of [2, 3]) {
        if (len - k < 3 || (len - k < 4 && dep - dd < 4)) continue; // what is left of B keeps a part at least 4 squares across, so a room still fits it
        for (const end of [0, 1]) { // which end of the shared side: the block sits in that corner of B
          const bx = across ? (side === "E" ? B.x : B.x + B.w - k) : (end ? B.x + B.w - dd : B.x), by = across ? (end ? B.y + B.h - dd : B.y) : (side === "S" ? B.y : B.y + B.h - k);
          const blk = across ? { x: bx, y: by, w: k, h: dd } : { x: bx, y: by, w: dd, h: k };
          // the block's far side (across the shared wall's line) must be the outside of the house, with no lean-to there
          const out = []; if (across) for (let x = blk.x; x < blk.x + blk.w; x++) out.push([x, end ? blk.y + blk.h : blk.y - 1]); else for (let y = blk.y; y < blk.y + blk.h; y++) out.push([end ? blk.x + blk.w : blk.x - 1, y]);
          if (out.some(([x, y]) => at(x, y))) continue;
          const lean = rooms.some(q => q.outshut && q.x < blk.x + blk.w + 1 && q.x + q.w > blk.x - 1 && q.y < blk.y + blk.h + 1 && q.y + q.h > blk.y - 1);
          if (!lean) opts3.push({ A, B, blk });
        }
      }
    }
    const want = n >= 9 ? 2 : 1;
    for (let t = 0; t < want && opts3.length && E() < 0.6; t++) {
      const live = opts3.filter(c => plain(c.A) && plain(c.B)); if (!live.length) break;
      const { A, B, blk } = live[Math.floor(E() * live.length)];
      A.add = [{ x: blk.x - A.x, y: blk.y - A.y, w: blk.w, h: blk.h }]; // (kept relative to the room, so moving it in the editor moves its corner too)
      B.cut = [{ x: blk.x - B.x, y: blk.y - B.y, w: blk.w, h: blk.h }];
    }
  }
  if ((o.floor | 0) !== 0) for (let i = rooms.length - 1; i >= 0; i--) if (rooms[i].outshut) rooms.splice(i, 1);
  const order = rooms.map((r, i) => i).sort((a, b) => rooms[a].y - rooms[b].y || rooms[a].x - rooms[b].x);
  const list = order.map((i, id) => ({ id, ...rooms[i] }));
  // every floor has the same walls and halls; what the rooms are used for is decided afresh for each floor
  const floors = Math.max(1, o.floors | 0 || 1), fl = Math.min(Math.max(-(o.basements | 0), o.floor | 0), floors - 1);
  if (fl) R = rng(`${seed}:floor${fl}`);
  // who touches whom
  const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
  const shared = (A, B) => ((A.x + A.w === B.x || B.x + B.w === A.x) ? Math.max(0, ov(A.y, A.y + A.h, B.y, B.y + B.h)) : (A.y + A.h === B.y || B.y + B.h === A.y) ? Math.max(0, ov(A.x, A.x + A.w, B.x, B.x + B.w)) : 0);
  const links = [], has = (a, b) => links.some(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
  const link = (a, b, extra = {}) => { if (a === b || has(a, b)) return; links.push({ a, b, h: true, p: { x: list[a].x + 1, y: list[a].y + 1 }, q: { x: list[b].x + 1, y: list[b].y + 1 }, style: "direct", ...extra }); };
  for (const A of list) for (const B of list) if (A.hall && B.hall && B.id > A.id && shared(A, B) >= 2) link(A.id, B.id, { wide: true });
  for (const G of list) if (G.great) { const hb = list.filter(B => B.hall && shared(G, B) >= 2)[0]; if (hb) link(G.id, hb.id, { wide: true }); } // the great hall opens onto the passage
  for (const A of list) if (!A.hall) { const best = list.filter(B => B.hall && shared(A, B) >= 3).sort((u, v) => shared(A, v) - shared(A, u))[0]; if (best) link(A.id, best.id); }
  const reach = () => { const seen = new Set([0]); for (let ch = true; ch;) { ch = false; for (const l of links) if (seen.has(l.a) !== seen.has(l.b)) { seen.add(l.a); seen.add(l.b); ch = true; } } return seen; };
  for (let guard = 0; guard < 20; guard++) { // a room that touches no hall gets a door to a neighbour that is already connected
    const seen = reach(), lost = list.filter(r => !seen.has(r.id)); if (!lost.length) break;
    let done = false;
    for (const A of lost) { const nb = list.filter(B => seen.has(B.id) && shared(A, B) >= 3).sort((u, v) => shared(A, v) - shared(A, u))[0]; if (nb) { link(A.id, nb.id); done = true; break; } }
    if (!done) break;
  }
  // which rooms for what: breadth first from the entrance hall
  const enter = exits[0], hallIn = list.find(r => r.hall && enter.x >= r.x && enter.x < r.x + r.w && enter.y >= r.y && enter.y < r.y + r.h) ?? list.find(r => r.hall);
  const dist = new Map([[hallIn.id, 0]]); for (let ch = true; ch;) { ch = false; for (const l of links) { const da = dist.get(l.a), db = dist.get(l.b); if (da !== undefined && db === undefined) { dist.set(l.b, da + 1); ch = true; } else if (db !== undefined && da === undefined) { dist.set(l.a, db + 1); ch = true; } } }
  const type = BUILDING_TYPES[o.buildingType] && o.buildingType !== "auto" ? o.buildingType : TYPE_OF_SET[o.purposeSet] ?? R.pick(["inn", "manor", "keep", "temple", "workshop"]);
  const ptype = BUILDING_TYPES[o.levelType] && o.levelType !== "auto" ? o.levelType : type;
  const fits = (r, p) => { const m = mainRect(r); return roomFits(m.w, m.h, p); }; // (an L-shaped room is furnished in its main part)
  const free = () => list.filter(r => !r.hall && !r.hint);
  const dOf = r => dist.get(r.id) ?? 9;
  const made = new Map();
  const give = (r, p) => { r.hint = p; made.set(p, (made.get(p) ?? 0) + 1); };
  if (floors > 1 || (o.basements | 0) > 0) { // one room is the stairwell, in the same place on every floor, so the stairs line up
    const both = floors > 2 || (o.basements | 0) > 1 || (floors > 1 && (o.basements | 0) > 0); // a floor with flights both up and down needs a roomier stairwell
    let cand = list.filter(r => !r.hall && !r.add && !r.cut && ((r.w >= 3 && r.h >= 4) || (r.w >= 4 && r.h >= 3)) && list.some(h => h.hall && shared(r, h) >= 3));
    if (both && cand.some(r => (r.w >= 4 && r.h >= 5) || (r.w >= 5 && r.h >= 4))) cand = cand.filter(r => (r.w >= 4 && r.h >= 5) || (r.w >= 5 && r.h >= 4));
    // an L, a U or a grand stair, with its landings, needs a stairwell of at least 5 x 4 (6 x 5 when it also holds a second flight)
    const types = new Set(); for (let fl2 = -(o.basements | 0); fl2 < floors - 1; fl2++) types.add(stairTypeFor(o, fl2));
    const big = ["lshape", "ushape", "grand"].some(t => types.has(t)), need = both ? [6, 5] : [5, 4];
    const roomyEnough = r => Math.max(r.w, r.h) >= need[0] && Math.min(r.w, r.h) >= need[1];
    if (big && cand.some(roomyEnough)) cand = cand.filter(roomyEnough);
    const aim = big ? need[0] * need[1] : 20;
    // as in real houses: the main stair opens off the entrance hall, close to the front door (a stair hall beside the entry), so
    // guests and visitors go up without passing through the private rooms. Nearness to the door counts most, then the right size.
    const gap = r => Math.max(r.x - enter.x, 0, enter.x - (r.x + r.w - 1)) + Math.max(r.y - enter.y, 0, enter.y - (r.y + r.h - 1));
    const offEntry = r => shared(r, hallIn) >= 3 ? 0 : 1;
    const cost = r => dOf(r) * 6 + offEntry(r) * 4 + gap(r) + Math.abs(r.w * r.h - aim) / 8;
    cand.sort((u, v) => cost(u) - cost(v) || u.id - v.id);
    if (cand.length) give(cand[0], "stairwell");
  }
  // water: a washroom goes where the pipes and drains already are. Upstairs that is over the kitchen or the washroom of the floor below
  // (so the waste runs straight down), on the ground floor it is beside the kitchen (one wet wall, one hearth to heat the water).
  const WET = new Set(["kitchen", "bathroom"]), wetBelow = new Set();
  if (fl > 0) { const below = makePlan(seed, { ...o, floor: fl - 1, wallMoves: undefined }); /* (as made, before walls moved by hand: this floor is compared before them too) */ for (const r of below.rooms) if (WET.has(r.hint)) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) wetBelow.add(`${x},${y}`); }
  const wetCells = r => { let n = 0; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (wetBelow.has(`${x},${y}`)) n++; return n; };
  let program = (fl < 0 ? BELOW : fl ? UPPER[ptype] : PROGRAMS[ptype]) ?? PROGRAMS.inn;
  if (fl >= 0 && program.some(e => e[0] === "bathroom")) { // the washroom picks its room early, before the bedrooms take the one over the kitchen
    const bath = program.filter(e => e[0] === "bathroom"), rest = program.filter(e => e[0] !== "bathroom"), k = rest.findIndex(e => e[0] === "kitchen");
    program = fl > 0 ? [...bath, ...rest] : k >= 0 ? [...rest.slice(0, k + 1), ...bath.map(e => ["bathroom", "near:kitchen", e[2]]), ...rest.slice(k + 1)] : program;
  }
  // straighten an L-shaped room and its partner again on this floor (the corner goes back; the wall between them is only on this floor)
  const unL = r => { const blk = [...(r.add ?? []), ...(r.cut ?? [])].find(b => !b.pocket); if (!blk) return; const ax = r.x + blk.x, ay = r.y + blk.y; // (a pocket's corner stays)
    for (const q of list) for (const k of ["add", "cut"]) if (q[k]?.some(b => q.x + b.x === ax && q.y + b.y === ay && b.w === blk.w && b.h === blk.h)) { q[k] = q[k].filter(b => !(q.x + b.x === ax && q.y + b.y === ay && b.w === blk.w && b.h === blk.h)); if (!q[k].length) delete q[k]; } };
  for (const [p, where, big] of program) {
    if (big && fl >= 0) { const G = list.find(r => r.great && !r.hint && fits(r, p)); if (G) { give(G, p); continue; } } // the great hall is the main room
    if (p === "stairwell") continue; // the stairwell is chosen above, once, so it lines up on every floor; a second one would have stairs to nowhere
    const saveGreat = !big && program.some(e => e[2] && list.some(r => r.great && !r.hint && fits(r, e[0]))); // keep the great hall for the main room still to come
    const cand = free().filter(r => fits(r, p) && (!big || r.w * r.h >= 30) && !(saveGreat && r.great)); if (!cand.length) continue;
    const near = where.startsWith("near:") ? list.filter(r => r.hint === where.slice(5)) : [];
    const score = p === "bathroom" && fl > 0 ? r => Math.min(wetCells(r), 12) * 5 - r.w * r.h * 0.3 + R() * 3 // over the pipes first, then the smaller room
      : r => (where === "front" ? -dOf(r) * 6 : where === "back" ? dOf(r) * 6 : 0) + r.w * r.h * (big ? 0.4 : 0.05) + (near.some(q => shared(q, r) >= 3) ? 30 : 0) + R() * 3;
    const sc = new Map(cand.map(r => [r, score(r)])); // score each room once: drawing inside the comparator made the pick depend on how the sort ran
    const pick = cand.sort((u, v) => sc.get(v) - sc.get(u) || u.id - v.id)[0];
    if (p === "bathroom") unL(pick); // a washroom is a plain room, cut down to size below
    give(pick, p);
  }
  for (const r of free()) { // nothing may be left empty: fill what is left with rooms that suit the building
    const opts = ((fl < 0 ? BELOWFILL : fl ? UPFILL[ptype] : FILLERS[ptype]) ?? FILLERS.inn).filter(p => p !== "stairwell" && fits(r, p)).concat(KITS.has(ptype) ? [] : (fl > 0 ? ["storage"] : ["storage", "pantry"]).filter(p => fits(r, p))); if (!opts.length) continue; // (a larder belongs by the kitchen, not upstairs)
    give(r, opts.map(p => [p, 1 / (1 + (made.get(p) ?? 0) ** 1.5) + R() * 0.2]).sort((u, v) => v[1] - u[1])[0][0]);
  }
  // a washroom is a small room: a big room given to one is cut in two, the washroom at the end over the pipes (or beside the kitchen),
  // the rest a room of its own. The new wall is only on this floor.
  for (const r of [...list]) {
    if (r.hint !== "bathroom" || r.hall || r.add || r.cut || r.w * r.h <= 16) continue;
    const alongX = r.w >= r.h, len = alongX ? r.w : r.h, cut = 3;
    if (len - cut < 3) continue;
    const ends = [0, len - cut].map(at => alongX ? { x: r.x + at, y: r.y, w: cut, h: r.h } : { x: r.x, y: r.y + at, w: r.w, h: cut });
    const kit = list.filter(q => q.hint === "kitchen"), hallBy = e => list.some(h => h.hall && shared(e, h) >= 3);
    const val = e => wetCells(e) * 4 + (kit.some(q => shared(q, e) >= 1) ? 20 : 0) + (hallBy(e) ? 6 : 0);
    const restOf = e => { const at = e === ends[0] ? cut : 0; return alongX ? { x: r.x + at, y: r.y, w: len - cut, h: r.h } : { x: r.x, y: r.y + at, w: r.w, h: len - cut }; };
    // the other half must have a door of its own (to a hall, or else to a room beside it), not one through the washroom
    const ownWay = e => list.some(B => B.hall && shared(restOf(e), B) >= 3) ? 0 : list.some(B => B !== r && !B.hall && B.hint !== "bathroom" && shared(restOf(e), B) >= 3) ? -30 : -100;
    const [vb, va] = ends.map(e => val(e) + ownWay(e)), bath = va > vb ? ends[1] : ends[0], rest = restOf(bath);
    const fillers = ((fl ? UPFILL[ptype] : FILLERS[ptype]) ?? FILLERS.inn).filter(q => q !== "stairwell" && q !== "bathroom" && roomFits(rest.w, rest.h, q)).concat(["storage"]);
    const whole = `${r.x},${r.y},${r.w},${r.h}`; // (both halves remember the room they came from: a wall moved by hand moves along both, as on the floors where it is one room)
    Object.assign(r, bath, { split: whole });
    const n = { id: list.length, ...rest, shape: "rect", sd: 0, split: whole }; list.push(n); give(n, fillers[0]);
    for (let i = links.length - 1; i >= 0; i--) if (links[i].a === r.id || links[i].b === r.id) links.splice(i, 1);
    for (const A of [r, n]) { const best = list.filter(B => B.hall && shared(A, B) >= 3).sort((u, v) => shared(A, v) - shared(A, u))[0]; if (best) link(A.id, best.id); }
    if (!list.some(B => B.hall && shared(r, B) >= 3)) link(r.id, n.id); // no hall beside it: the washroom opens off the room it was cut from
  }
  for (let guard = 0; guard < 20; guard++) { // anything the cuts left without a way in gets a door to a neighbour
    const seen = reach(), lost = list.filter(q => !seen.has(q.id)); if (!lost.length) break;
    let done = false;
    for (const A of lost) { const nb = list.filter(B => seen.has(B.id) && shared(A, B) >= 3).sort((u, v) => (u.hint === "bathroom") - (v.hint === "bathroom") || shared(A, v) - shared(A, u))[0]; if (nb) { link(A.id, nb.id); done = true; break; } } // not through a washroom when there is another way
    if (!done) break;
  }
  for (const l of links) if (list[l.a].hint === "bathroom" || list[l.b].hint === "bathroom") l.nearEnd = true;
  for (const r of list) if (r.hall) r.hint = r.id === hallIn.id && !fl ? "foyer" : "hall";
  // doors between rooms that belong together (the kitchen and the room it feeds)
  for (const A of list) for (const B of list) if (B.id > A.id && !A.hall && !B.hall && shared(A, B) >= 3) {
    const pair = [A.hint, B.hint].sort().join("+");
    if (["kitchen+tavern", "dininghall+kitchen", "kitchen+pantry", "kitchen+storage", "bathroom+bedroom", "bedroom+study", "guardpost+armory", "pantry+storage", "parlor+dininghall", "library+study"].includes(pair) || R() < Math.min(0.5, o.loops * 1.2)) {
      const shut = Q => Q.hint === "bathroom" && links.some(l => l.a === Q.id || l.b === Q.id); // a washroom has one door: no walking through it to the next room
      if (!shut(A) && !shut(B)) link(A.id, B.id);
    }
  }
  // the front door opens into the room where the business is done, as the person who keeps it must see who comes in: an inn's
  // common room with the bar, a keep's guard post, a temple's shrine (at the end opposite the altar), a shop or workshop, a cottage's
  // living room. A manor or a tower keeps its entrance hall. The door goes in that room's outside wall, on the street side where it can;
  // the old way in at the end of the passage stays as a side door unless it is close by.
  const FRONT = { inn: "tavern", keep: "guardpost", temple: "shrine", workshop: "smithy", smithy: "smithy", alchemist: "alchemist", cottage: "parlor", townhall: "throne", office: "study", storehouse: "storage", guardhouse: "guardpost", stables: "stable" };
  // a kit's own building: the first room of its plan, when that is a "front" room
  const kitFront = KITS.has(ptype) && PROGRAMS[ptype]?.[0]?.[1] === "front" && !["hall", "stairwell"].includes(PROGRAMS[ptype][0][0]) ? PROGRAMS[ptype][0][0] : null;
  const frontHint = FRONT[ptype] ?? kitFront;
  let FR = !fl && frontHint ? list.find(r => !r.hall && r.hint === frontHint) : null;
  const inAny = (x, y) => list.some(q => holds(q, x, y));
  const runsOf = FR => { const runs = [];
    for (const [dir, dx, dy] of [["N", 0, -1], ["S", 0, 1], ["W", -1, 0], ["E", 1, 0]]) {
      const horiz = dir === "N" || dir === "S", cells = [];
      for (let t = 0; t < (horiz ? FR.w : FR.h); t++) {
        const x = horiz ? FR.x + t : dir === "W" ? FR.x : FR.x + FR.w - 1, y = horiz ? (dir === "N" ? FR.y : FR.y + FR.h - 1) : FR.y + t;
        cells.push(holds(FR, x, y) && !inAny(x + dx, y + dy) ? { x, y } : null);
      }
      let run = [];
      for (const c of [...cells, null]) { if (c) run.push(c); else { if (run.length >= 3) runs.push({ dir, cells: run }); run = []; } }
    }
    return runs; };
  // shut in by other rooms, it trades places with a room on the outside that it suits; an inn's common room, the biggest room in a real
  // inn, also trades with a much bigger one on the outside (one by the kitchen, if it was by the kitchen)
  const touch = (a, b) => { for (let y = a.y - 1; y <= a.y + a.h; y++) for (let x = a.x - 1; x <= a.x + a.w; x++) if (holds(b, x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => holds(a, x + dx, y + dy))) return true; return false; };
  if (FR && exits.length && (!runsOf(FR).length || ptype === "inn")) {
    const street = exits[0].dir, fixed = new Set(["stairwell", "bathroom", "kitchen"]), shut = !runsOf(FR).length, kit = list.find(q => q.hint === "kitchen"), byKit = kit && touch(FR, kit);
    const swap = list.filter(q => q !== FR && !q.hall && !q.add && !q.cut && !fixed.has(q.hint) && fits(q, FR.hint) && (!q.hint || fits(FR, q.hint)) && runsOf(q).length
        && (shut || (q.w * q.h >= FR.w * FR.h * 1.3 && (!byKit || touch(q, kit)))))
      .sort((u, v) => (runsOf(v).some(w => w.dir === street) - runsOf(u).some(w => w.dir === street)) || v.w * v.h - u.w * u.h || u.y - v.y || u.x - v.x)[0];
    if (swap) { [swap.hint, FR.hint] = [FR.hint, swap.hint]; FR = swap; }
  }
  if (FR && exits.length) {
    const street = exits[0].dir, runs = runsOf(FR), longX = FR.w >= FR.h;
    const endWall = d => (d === "W" || d === "E") === longX; // a short end of the room
    const score = u => (u.dir === street ? 10 : 0) + (ptype === "temple" && endWall(u.dir) ? 12 : 0) + Math.min(u.cells.length, 8) * 0.5;
    const best = runs.sort((u, v) => score(v) - score(u) || u.cells[0].y - v.cells[0].y || u.cells[0].x - v.cells[0].x)[0];
    if (best) {
      const c = best.cells, two = c.length >= 4 && FR.w >= 5 && FR.h >= 5, m = Math.floor((c.length - (two ? 2 : 1)) / 2), door = c.slice(m, m + (two ? 2 : 1)).map(q => ({ x: q.x, y: q.y, dir: best.dir }));
      const near = e => door.some(d => Math.abs(d.x - e.x) + Math.abs(d.y - e.y) < 6);
      exits = [...door, ...exits.filter(e => !near(e))];
    }
  }
  // a back door out of the kitchen
  const kit = fl ? null : list.find(r => r.hint === "kitchen");
  if (kit) {
    const inRoom = (x, y) => list.some(r => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h), cands = [];
    for (let y = kit.y; y < kit.y + kit.h; y++) for (let x = kit.x; x < kit.x + kit.w; x++) if (holds(kit, x, y)) for (const [dx, dy, dir] of [[-1, 0, "W"], [1, 0, "E"], [0, -1, "N"], [0, 1, "S"]]) if (!inRoom(x + dx, y + dy) && !exits.some(e => Math.hypot(e.x - x, e.y - y) < 4)) cands.push({ x, y, dir, d: Math.abs(x - (kit.x + kit.w / 2)) + Math.abs(y - (kit.y + kit.h / 2)) });
    if (cands.length) { const c = cands.sort((u, v) => u.d - v.d)[Math.floor(cands.length / 2)]; exits.push({ x: c.x, y: c.y, dir: c.dir }); }
  }
  return { cols: W + 2 * M, rows: H + 2 * M, rooms: list, links, exits: fl ? [] : exits, house: type, floor: fl, floors };
}

/**
 * A round tower: every floor is one round room inside the same round wall, with the stairs against the wall, the way wizard towers
 * and lighthouses are drawn. Each floor has its own use, the ground floor first in the building's list and the top floor, when the
 * building has one, its ritual room (a summoning circle under the roof, as in most wizard towers).
 */
function makeTowerPlan(seed, o, R) {
  const D = Math.max(11, Math.min(15, 9 + Math.max(2, o.rooms | 0))), M = 2;
  const floors = Math.max(1, o.floors | 0 || 1), fl = Math.min(Math.max(-(o.basements | 0), o.floor | 0), floors - 1);
  const side = R.pick(["S", "S", "E", "W", "N"]); // the front door, chosen once for the whole tower
  if (fl) R = rng(`${seed}:floor${fl}`);
  const type = BUILDING_TYPES[o.buildingType] && o.buildingType !== "auto" ? o.buildingType : KITS.has(o.buildingType) ? o.buildingType : "tower";
  const ptype = (BUILDING_TYPES[o.levelType] || KITS.has(o.levelType)) && o.levelType !== "auto" ? o.levelType : type;
  const room = { id: 0, x: M, y: M, w: D, h: D, shape: "round", sd: 0 };
  const fits = p => PURPOSES[p] && D - 4 >= PURPOSES[p].min[0] && D - 4 >= PURPOSES[p].min[1];
  const ground = (PROGRAMS[ptype] ?? PROGRAMS.tower).map(e => e[0]).filter(p => p !== "stairwell" && fits(p));
  const upper = (UPPER[ptype] ?? UPPER.tower).map(e => e[0]).filter(p => p !== "stairwell" && fits(p));
  // the top floor is the tower's showpiece: a ritual room, or else the grandest room the ground floor had no space for (a summoning hall...)
  const crown = floors > 2 ? (upper.includes("ritual") ? "ritual" : (PROGRAMS[ptype] ?? []).filter(e => e[2] && e[0] !== ground[0] && fits(e[0])).map(e => e[0])[0]) : null;
  if (fl === 0) room.hint = ground[0] ?? "study";
  else if (fl > 0 && fl === floors - 1 && crown) room.hint = crown;
  else if (fl > 0) { const list = upper.filter(p => p !== crown); room.hint = list.length ? list[(fl - 1) % list.length] : "study"; }
  const c = M + (D - 1) / 2, mid = Math.floor(c);
  const at = { S: { x: mid, y: M + D - 1 }, N: { x: mid, y: M }, E: { x: M + D - 1, y: mid }, W: { x: M, y: mid } }[side];
  // the stairs stand against the round wall, a quarter of the way further round on every floor (so a flight never stands over
  // the one below it), starting opposite the front door; the flight down to the cellar goes against the wall to the left of the door
  const SIDES = ["N", "E", "S", "W"], i0 = (SIDES.indexOf(side) + 2) % 4, up = k => SIDES[(((i0 + k) % 4) + 4) % 4];
  const order = (first, avoid) => [first, ...SIDES.filter(q => q !== first && !avoid.includes(q))];
  const towerSides = { up: order(up(fl), [up(fl - 1), ...(fl ? [] : [side])]), down: order(up(fl - 1), [up(fl), ...(fl ? [] : [side])]) };
  return { cols: D + 2 * M, rows: D + 2 * M, rooms: [room], links: [], exits: fl ? [] : [{ ...at, dir: side }], house: type, floor: fl, floors, round: true, towerSides };
}

/** What one level is built from. The ground floor uses the options as they are. Every other level may have its own layout and its own type
 *  (opts.levels[floor] = { layout: "same" | "house" | "building" | "dungeon" | "cave", type }); by default the levels above copy the building and the levels below are dungeons. */
export const LEVEL_LAYOUTS = [["same", "Same as the building"], ["house", "House (hallways and rooms)"], ["building", "Block building"], ["dungeon", "Dungeon"], ["cave", "Cave"]];
/** which ways the stairs on this level lead, when the building is a stack of levels */
function stackDirs(o) {
  const f = o.floor | 0, top = Math.max(1, o.floors | 0) - 1, bottom = -(o.basements | 0);
  if (top === 0 && bottom === 0) return [];
  return [f < top && "up", f > bottom && "down"].filter(Boolean);
}

export function levelOpts(opts) {
  const o = { ...DEFAULTS, ...opts }, f = o.floor | 0;
  if (o.layout === "ship") return { ...o, _own: false, stairs: 0 }; // every deck of a ship is part of the ship (its ladders are placed by its rooms)
  if (f === 0) return o;
  const c = o.levels?.[f] ?? {};
  let kind = c.layout ?? (f < 0 ? (o.basementType === "cave" ? "cave" : "dungeon") : "same");
  if (kind === "same") kind = o.layout;
  const out = { ...o, layout: kind === "cave" ? "dungeon" : kind };
  if (kind === "cave") out.shapes = "cave"; else if (out.shapes === "cave") out.shapes = "mixed";
  if (kind === "house" || kind === "building") { if (c.type && c.type !== "auto") out.buildingType = c.type; }
  else if (c.type) out.purposeSet = c.type; else out.purposeSet = "dungeon";
  out._own = !((kind === "house" && o.layout === "house") || (kind === "building" && o.layout === "building" && f > 0)); // a house level above a house, or a floor above a block building, shares its walls (so the stairs meet); anything else is planned on its own
  if (!out._own) out.levelType = c.type && c.type !== "auto" ? c.type : undefined;
  if (!out._own) { out.buildingType = o.buildingType; out.levelType = c.type && c.type !== "auto" ? c.type : o.buildingType; }
  return out;
}


/** What a level is based on: which level, and what it copies from it (its outline, its rooms and walls, the place of its stairs). null = nothing. */
export function baseOf(opts, f) {
  const c = opts.levels?.[f]?.base ?? {};
  if (c.from === "none") return null;
  const from = c.from ?? f - Math.sign(f);
  const srcLay = levelOpts({ ...opts, floor: from }).layout;
  return { from, outline: c.outline ?? (f < 0 && (srcLay === "house" || srcLay === "building")), walls: !!c.walls, stairs: c.stairs !== false };
}

const ROT_N = { 0: [0, 1], 180: [0, -1], 270: [1, 0], 90: [-1, 0] };
const ANCHOR_CACHE = new Map();
/** Where the stairs on a level must stand so they meet the stairs of the level next to it (toward the ground floor): the same spot, facing the same way. */
export function stairAnchors(seed, opts = {}) {
  opts = opts._raw ?? opts;
  const o = levelOpts(opts), f = o.floor | 0;
  if (f === 0 || o.layout === "ship") return []; // (a ship's ladders are placed in the same spot on both decks they join)
  const b = baseOf(opts, f); if (b && !b.stairs) return [];
  const nf = b ? b.from : f - Math.sign(f); if (Math.abs(f - nf) !== 1) return [];
  const key = JSON.stringify([seed, { ...opts, floor: nf }, f]);
  let hit = ANCHOR_CACHE.get(key);
  if (hit === undefined) {
    const po = { ...opts, floor: nf }, plan = makePlan(seed, po), Ln = buildLayout(plan, po, seed);
    hit = Ln.slots.filter(sl => sl.kind === "stairs" && sl.dir === (f > nf ? "up" : "down")).map(sl => {
      const n = sl.nx || sl.ny ? [sl.nx, sl.ny] : ROT_N[((Math.round(sl.rot) % 360) + 360) % 360] ?? [0, 1];
      return { sl, n };
    })[0] ?? null;
    if (ANCHOR_CACHE.size > 60) ANCHOR_CACHE.clear();
    ANCHOR_CACHE.set(key, hit);
  }
  if (!hit) return [];
  const { sl, n } = hit, c = sl.mode === "free" ? { x: sl.ax, y: sl.ay } : { x: sl.ax + n[0] * 1.1, y: sl.ay + n[1] * 1.1 };
  return [{ dir: f > nf ? "down" : "up", slot: { mode: sl.mode, ax: sl.ax, ay: sl.ay, nx: sl.nx, ny: sl.ny, rot: sl.rot, fit: sl.fit, ...(sl.along ? { along: true } : {}), ...(sl.stairType ? { stairType: sl.stairType } : {}) }, n, c }];
}

/** Put a room of the given size into a plan, clearing out whatever it would run into and joining it to the rest. */
function forceRoom(plan, rect) {
  const x = Math.max(1, Math.min(plan.cols - rect.w - 1, rect.x)), y = Math.max(1, Math.min(plan.rows - rect.h - 1, rect.y)), G = 3;
  const hit = r => x < r.x + r.w + G && x + rect.w + G > r.x && y < r.y + r.h + G && y + rect.h + G > r.y;
  const keep = plan.rooms.filter(r => !hit(r)), map = new Map(keep.map((r, i) => [r.id, i]));
  const rooms = keep.map((r, i) => ({ ...r, id: i }));
  let links = plan.links.filter(l => map.has(l.a) && map.has(l.b)).map(l => ({ ...l, a: map.get(l.a), b: map.get(l.b) }));
  const nr = { id: rooms.length, x, y, w: rect.w, h: rect.h, shape: "rect", sd: 0, stair: true };
  rooms.push(nr);
  // join the new room to every group of rooms it is not yet connected to
  const comp = rooms.map((_, i) => i); const find = i => (comp[i] === i ? i : (comp[i] = find(comp[i])));
  for (const l of links) comp[find(l.a)] = find(l.b);
  const cen = r => ({ x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) });
  const groups = new Map(); rooms.forEach((r, i) => { if (i !== nr.id) { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); } });
  for (const [, members] of groups) {
    const near = members.sort((p, q) => Math.hypot(cen(p).x - cen(nr).x, cen(p).y - cen(nr).y) - Math.hypot(cen(q).x - cen(nr).x, cen(q).y - cen(nr).y))[0];
    links.push({ a: near.id, b: nr.id, h: true, p: cen(near), q: cen(nr), style: "bend" });
  }
  return { ...plan, rooms, links };
}

export function makePlan(seed, opts = {}) {
  // a building turned to face a street on its other side: made as usual, then flipped left to right (every floor alike, so they stay lined up)
  // (a level of its own, such as a cellar, is not flipped: it is made from the flipped level next to it, with its stairs where those are)
  const o = levelOpts(opts), f = o.floor | 0;
  if (opts.mirror && !(f !== 0 && o._own)) return mirrorPlan(makePlan(seed, { ...opts, mirror: undefined }), opts.mirror);
  if (f !== 0 && o._own) { // a level of its own: based on the level next to it (or the ground floor) so the two fit together
    const b = baseOf(opts, f), src = makePlan(seed, { ...opts, floor: b ? b.from : 0 });
    let plan;
    const rectFor = a => { const [nx, ny] = a.n, c = a.c, alongX = ny !== 0; return { x: alongX ? Math.round(c.x - 3.5) : Math.round(nx > 0 ? c.x - 1.2 : c.x - 5.2), y: alongX ? Math.round(ny > 0 ? c.y - 1.2 : c.y - 5.2) : Math.round(c.y - 3.5), w: alongX ? 7 : 6, h: alongX ? 6 : 7 }; };
    const anchors = stairAnchors(seed, opts);
    if (b?.walls) { // same rooms and walls as the source level; only what is inside them differs
      plan = { cols: src.cols, rows: src.rows, rooms: src.rooms.map(r => { const n = { ...r }; delete n.stair; delete n.hint; delete n.locked; delete n.shuffle; delete n.repick; return n; }), links: src.links.map(l => ({ ...l })), exits: [], floor: f, floors: src.floors };
    } else {
      plan = makePlanRaw(`${seed}:L${f}${opts.levelSalt?.[f] ? ":r" + opts.levelSalt[f] : ""}`, { ...o, cols: Math.min(90, Math.max(26, src.cols)), rows: Math.min(90, Math.max(22, src.rows)), rooms: b?.outline ? Math.max(4, opts.rooms ?? 8) : Math.max(5, Math.round((opts.rooms ?? 8) * 0.8)), minRoom: b?.outline ? Math.min(o.minRoom, 4) : o.minRoom, maxRoom: b?.outline ? Math.min(o.maxRoom, 7) : o.maxRoom, _bounds: b?.outline ? src.rooms : null, _pre: anchors.map(rectFor) });
    }
    for (const a of anchors) { // a room for the stairs to stand in, exactly where the stairs of the next level are
      const c = a.c;
      if (plan.rooms.some(r => c.x >= r.x && c.x <= r.x + r.w && c.y >= r.y && c.y <= r.y + r.h)) continue; // already held by a room
      plan = forceRoom(plan, rectFor(a));
    }
    return plan;
  }
  const plan = makePlanRaw(seed, o);
  // walls moved by hand in the room view: the same moves on every floor that shares the building's walls, so the floors stay lined up
  if ((o.layout === "house" || o.layout === "building") && !plan.round && opts.wallMoves?.list?.length && opts.wallMoves.key === wallKey(seed, opts)) {
    let q = plan;
    for (const mv of opts.wallMoves.list) { const n = moveWall(q, mv); if (n) q = n; else q = { ...q, wallMiss: (q.wallMiss | 0) + 1 }; }
    return q;
  }
  return plan;
}

/** A plan flipped left to right ("x", or true), top to bottom ("y") or both ("xy"): rooms, their L blocks, the halves of a split washroom,
 *  the corridor links and the doors out. */
export function mirrorPlan(p, ax = "x") {
  ax = ax === true ? "x" : String(ax);
  let q = p;
  for (const a of ["x", "y"]) {
    if (!ax.includes(a)) continue;
    const X = a, W = a === "x" ? "w" : "h", N = a === "x" ? q.cols : q.rows, f = v => N - 1 - v, FL = a === "x" ? { E: "W", W: "E" } : { N: "S", S: "N" };
    const rooms = q.rooms.map(r => { const n = { ...r, [X]: N - r[X] - r[W] };
      for (const k of ["add", "cut"]) if (r[k]) n[k] = r[k].map(b => ({ ...b, [X]: r[W] - b[X] - b[W] }));
      if (r.split) { const v = r.split.split(",").map(Number), i = a === "x" ? 0 : 1; v[i] = N - v[i] - v[i + 2]; n.split = v.join(","); }
      return n; });
    const pt = c => c && { ...c, [X]: f(c[X]) };
    q = { ...q, rooms, links: (q.links ?? []).map(l => ({ ...l, p: pt(l.p), q: pt(l.q) })), exits: q.exits?.map(e => ({ ...e, [X]: f(e[X]), dir: FL[e.dir] ?? e.dir })) };
  }
  return { ...q, mirrored: ax };
}

/** What the walls moved by hand belong to: the seed and the settings that shape the building. Moves made for one building are not used on
 *  another (a new seed, more rooms, another footprint...). */
export function wallKey(seed, o) {
  return JSON.stringify([String(seed), o.layout, o.buildingType, o.footprint, o.rooms, o.minRoom, o.maxRoom, o.cols, o.rows, o.floors, o.basements, o.levels ?? null, o.basementType ?? null]);
}

/** Move a wall of a building by hand. In a building the rooms share their walls, so the whole wall moves: every room along it on one side
 *  grows and every room on the other side shrinks (an outside wall moves the edge of the building, and a door to the outside in it moves
 *  along). `mv` says which wall: the line it is on (`vert`: an x line; `c`), the stretch of it the room it was dragged from runs along
 *  (`lo`..`hi`), which side that room is on (`end`: the line is its right or bottom side) and how far (`d` squares). Returns the new plan,
 *  or null when a room would get too small, two rooms would overlap or a space shut in between rooms would open up. */
export function moveWall(plan, mv) {
  const { vert, c, lo, hi, end, d } = mv;
  const rooms = plan.rooms.map(q => JSON.parse(JSON.stringify(q)));
  const endAt = q => (vert ? q.x + q.w : q.y + q.h), startAt = q => (vert ? q.x : q.y), a0 = q => (vert ? q.y : q.x), a1 = q => (vert ? q.y + q.h : q.x + q.w);
  const over = (p, q) => a0(p) < a1(q) && a0(q) < a1(p);
  const onSpan = q => a0(q) < hi && lo < a1(q);
  // (a lean-to, on the ground floor only, never decides which rooms move: it would make this floor's wall differ from the others')
  let id = rooms.findIndex(q => !q.outshut && (end ? endAt(q) : startAt(q)) === c && onSpan(q)), mine = end;
  if (id < 0) { id = rooms.findIndex(q => !q.outshut && (end ? startAt(q) : endAt(q)) === c && onSpan(q)); mine = !end; } // (on this floor only the room across the wall is there)
  if (id < 0) return null;
  const before = new Set(), after = new Set(); (mine ? before : after).add(id);
  for (let ch = true; ch;) { ch = false; rooms.forEach((q, i) => {
    if (before.has(i) || after.has(i) || q.outshut) return;
    const twin = set => q.split && [...set].some(j => rooms[j].split === q.split); // the other half of a room split on this floor only
    if (endAt(q) === c && twin(before)) { before.add(i); ch = true; return; }
    if (startAt(q) === c && twin(after)) { after.add(i); ch = true; return; }
    if (endAt(q) === c && [...after].some(j => over(q, rooms[j]))) { before.add(i); ch = true; }
    else if (startAt(q) === c && [...before].some(j => over(q, rooms[j]))) { after.add(i); ch = true; } }); }
  // the corner an L-shaped room reaches round (and the room that gave it) stays as it is: a wall along it does not move
  for (const i of [...before, ...after]) { const q = rooms[i]; for (const k of ["add", "cut"]) for (const bk of q[k] ?? []) { if (bk.pocket) continue; const b0 = vert ? q.x + bk.x : q.y + bk.y, b1 = b0 + (vert ? bk.w : bk.h); if (b0 === c || b1 === c) return null; } }
  for (const i of before) { const q = rooms[i]; if (vert) q.w += d; else q.h += d; }
  for (const i of after) { const q = rooms[i]; if (vert) { q.x += d; q.w -= d; } else { q.y += d; q.h -= d; } for (const k of ["add", "cut"]) for (const b of q[k] ?? []) { if (vert) b.x -= d; else b.y -= d; } }
  // a lean-to against an outside wall that moved goes with it
  for (const q of rooms) if (q.outshut) {
    const against = (set, at) => at === c && [...set].some(i => over(q, plan.rooms[i]));
    if (against(before, startAt(q)) || against(after, endAt(q))) { if (vert) q.x += d; else q.y += d; }
  }
  let cols = plan.cols, rows = plan.rows;
  for (const i of [...before, ...after]) { const q = rooms[i], m = q.hall ? 2 : 3; if (q.w < m || q.h < m || q.x < 1 || q.y < 1) return null; cols = Math.max(cols, q.x + q.w + 2); rows = Math.max(rows, q.y + q.h + 2); } // (a building may grow to the right or down)
  if (cols > 120 || rows > 120) return null;
  // every square belongs to one room at most, and no new pocket is shut in
  const own = q => { const cells = []; for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (!(q.cut ?? []).some(b => x >= q.x + b.x && x < q.x + b.x + b.w && y >= q.y + b.y && y < q.y + b.y + b.h)) cells.push(x + y * cols);
    for (const b of q.add ?? []) for (let y = q.y + b.y; y < q.y + b.y + b.h; y++) for (let x = q.x + b.x; x < q.x + b.x + b.w; x++) cells.push(x + y * cols); return cells; };
  const grid = rs => { const g = new Uint8Array(cols * rows); for (const q of rs) for (const k of own(q)) { if (k < 0 || k >= g.length || g[k]) return null; g[k] = 1; } return g; };
  const pockets = g => { const seen = new Uint8Array(cols * rows), st = [0]; while (st.length) { const k = st.pop(); if (seen[k] || g[k]) continue; seen[k] = 1; const x = k % cols, y = (k / cols) | 0; if (x > 0) st.push(k - 1); if (x < cols - 1) st.push(k + 1); if (y > 0) st.push(k - cols); if (y < rows - 1) st.push(k + cols); }
    let n = 0; for (let k = 0; k < g.length; k++) if (!g[k] && !seen[k]) n++; return n; };
  const g1 = grid(rooms), g0 = grid(plan.rooms); if (!g1) return null;
  if (g0 && pockets(g1) > pockets(g0)) return null;
  const inAny = (set, e) => [...set].some(i => { const q = rooms[i]; return vert ? e.y >= q.y && e.y < q.y + q.h : e.x >= q.x && e.x < q.x + q.w; });
  const exits = (plan.exits ?? []).map(e => ({ ...e }));
  for (const e of exits) {
    if (vert && e.dir === "E" && e.x === c - 1 && inAny(before, e)) e.x += d; else if (vert && e.dir === "W" && e.x === c && inAny(after, e)) e.x += d;
    else if (!vert && e.dir === "S" && e.y === c - 1 && inAny(before, e)) e.y += d; else if (!vert && e.dir === "N" && e.y === c && inAny(after, e)) e.y += d;
  }
  return { ...plan, cols, rows, rooms, exits };
}

function makePlanRaw(seed, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const R = rng(seed);
  const { cols, rows } = o;
  if (o.layout === "building") return makeBuildingPlan(seed, o, R);
  if (o.layout === "house") return makeHousePlan(seed, o, R);
  if (o.layout === "ship") return makeShipPlan(seed, o); // a ship: every deck is planned from the hull, so they line up

  // 1. rooms: random rectangles that keep a 3 cell gap from each other
  const rooms = [];
  for (const r of o._pre ?? []) { const x = Math.max(1, Math.min(cols - r.w - 1, r.x)), y = Math.max(1, Math.min(rows - r.h - 1, r.y)); rooms.push({ id: rooms.length, x, y, w: r.w, h: r.h, shape: "rect", sd: 0, stair: true }); }
  const inB = o._bounds?.length ? (() => { const set = new Set(); for (const r of o._bounds) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) set.add(y * 1000 + x); return (x, y, w, h) => { for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) if (!set.has(yy * 1000 + xx)) return false; return true; }; })() : null;
  for (let tries = 0; tries < o.rooms * (inB ? 240 : 60) && rooms.length < o.rooms; tries++) {
    const lo = o.shapes === "cave" ? Math.max(o.minRoom, 6) : o.minRoom, hi = Math.max(o.maxRoom, lo), w = R.int(lo, hi), h = R.int(lo, hi); // cave rooms need room to be roomy
    if (w > cols - 2 || h > rows - 2) continue;
    const x = R.int(1, cols - w - 1), y = R.int(1, rows - h - 1);
    if (inB && !inB(x, y, w, h)) continue;
    const gap = inB ? 2 : 3;
    if (rooms.some(r => x < r.x + r.w + gap && x + w + gap > r.x && y < r.y + r.h + gap && y + h + gap > r.y)) continue;
    rooms.push({ id: rooms.length, x, y, w, h });
  }
  const centre = r => ({ x: r.x + Math.floor(r.w / 2), y: r.y + Math.floor(r.h / 2) });

  // 2. connections: minimum spanning tree plus a few extra loops
  const pairs = [];
  if (rooms.length > 1) {
    const inTree = new Set([0]);
    const dist = (a, b) => { const p = centre(a), q = centre(b); return Math.abs(p.x - q.x) + Math.abs(p.y - q.y); };
    while (inTree.size < rooms.length) {
      let best = null;
      for (const a of inTree) for (const b of rooms) if (!inTree.has(b.id)) { const d = dist(rooms[a], b); if (!best || d < best.d) best = { a, b: b.id, d }; }
      pairs.push([best.a, best.b]); inTree.add(best.b);
    }
    const have = new Set(pairs.map(([a, b]) => `${Math.min(a, b)}-${Math.max(a, b)}`));
    const extra = [];
    for (const a of rooms) for (const b of rooms) if (a.id < b.id && !have.has(`${a.id}-${b.id}`)) extra.push({ a: a.id, b: b.id, d: dist(a, b) });
    extra.sort((p, q) => p.d - q.d);
    const nExtra = Math.round(extra.length * o.loops * 0.5);
    for (const e of extra.slice(0, nExtra)) pairs.push([e.a, e.b]);
  }
  const inner = (r, lo, hi) => R.int(lo + 1, hi - 2 < lo + 1 ? lo + 1 : hi - 2);
  const links = pairs.map(([a, b]) => {
    const A = rooms[a], B = rooms[b];
    const p = { x: inner(A, A.x, A.x + A.w), y: inner(A, A.y, A.y + A.h) };
    const q = { x: inner(B, B.x, B.x + B.w), y: inner(B, B.y, B.y + B.h) };
    return { a, b, h: R() < 0.5, p, q };
  });
  const SH = rng(`${seed}:shapes`);
  for (const r of rooms) {
    const big = Math.min(r.w, r.h);
    const ok = Object.keys(ROOM_SHAPES).filter(k => k === "rect" || (k === "cave" ? big >= 6 : big >= 5));
    const pickShape = o.shapes === "mixed" ? (SH() < 0.4 ? "rect" : SH.pick(ok)) : o.shapes;
    r.shape = ok.includes(pickShape) && !r.stair ? pickShape : "rect";
    if (r.shape === "round") r.w = r.h = Math.min(r.w, r.h);
    r.sd = SH.int(0, 3);
  }
  const HS = rng(`${seed}:halls`);
  /** "match" = passages to or from a cave room are cave passages, everything else is mixed */
  for (const l of links) { const mix = HS.pick(["bend", "z", "steps"]); l.style = o.hall === "match" ? (rooms[l.a]?.shape === "cave" || rooms[l.b]?.shape === "cave" ? "cave" : mix) : o.hall === "mixed" ? mix : (HALL_STYLES[o.hall] ? o.hall : "bend"); }
  // rooms that sit side by side can share a wall and a door instead of needing a hallway
  const free = (r, x, y) => x >= 1 && y >= 1 && x + r.w <= cols - 1 && y + r.h <= rows - 1 && !rooms.some(q => q !== r && !(q.id === r.linkedTo) && x < q.x + q.w + 3 && x + r.w + 3 > q.x && y < q.y + q.h + 3 && y + r.h + 3 > q.y);
  const DR = rng(`${seed}:direct`);
  for (const l of links) {
    const A = rooms[l.a], B = rooms[l.b];
    if (!A || !B || A.shape !== "rect" || B.shape !== "rect" || DR() > 0.55) continue;
    const ov = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);
    let nx = null, ny = null;
    if (ov(A.y, A.y + A.h, B.y, B.y + B.h) >= 4) nx = B.x >= A.x + A.w ? A.x + A.w : A.x - B.w;
    else if (ov(A.x, A.x + A.w, B.x, B.x + B.w) >= 4) ny = B.y >= A.y + A.h ? A.y + A.h : A.y - B.h;
    if (nx === null && ny === null) continue;
    const tx = nx ?? B.x, ty = ny ?? B.y;
    if (Math.abs(tx - B.x) + Math.abs(ty - B.y) > 6) continue; // only a short move
    const keep = B.linkedTo; B.linkedTo = A.id;
    if (!free(B, tx, ty)) { B.linkedTo = keep; continue; }
    B.x = tx; B.y = ty; l.style = "direct";
  }
  for (const r of rooms) delete r.linkedTo;
  return { cols, rows, rooms, links };
}

/** Keep a corridor end inside its room (rooms can be moved and resized after the plan was made). */
const clampIn = (r, p) => {
  const lox = r.x + 1, hix = Math.max(lox, r.x + r.w - 2), loy = r.y + 1, hiy = Math.max(loy, r.y + r.h - 2);
  return { x: Math.min(hix, Math.max(lox, p.x)), y: Math.min(hiy, Math.max(loy, p.y)) };
};

export function generate(seed, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  return buildLayout(makePlan(seed, o), o, seed);
}

/** Walls that run through the middle of one and the same floor (a leftover of a passage meeting a shaped room badly). */
export function strayWalls(L) {
  const inLoops = (loops, x, y) => { let c = 0; for (const lp of loops) if (pointInPoly(lp, x, y)) c++; return c % 2 === 1; };
  const spaceAt = (x, y) => {
    if (L.union) return inLoops(L.floorExt[0].loops, x, y) ? "u" : null; // a cave level: the floor is exactly what its outline holds
    const cx = Math.floor(x), cy = Math.floor(y);
    if (cx >= 0 && cy >= 0 && cx < L.cols && cy < L.rows) {
      const i = cy * L.cols + cx, t = L.type[i];
      if (t === 1 && !L.rooms[L.roomAt[i]]?.poly) return "r" + L.roomAt[i];
      if (t === 2 && !L.caveCell[i]) return "c" + L.corrAt[i];
    }
    for (const r of L.rooms) if (r.poly && pointInPoly(r.poly, x, y)) return "r" + r.id;
    for (const e of L.floorExt) if (e.loops ? inLoops(e.loops, x, y) : pointInPoly(e.pts, x, y)) return e.owner;
    return null;
  };
  const bad = [];
  for (const w of L.walls) {
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (len < 0.15) continue;
    const nx = -(w.y2 - w.y1) / len, ny = (w.x2 - w.x1) / len; let same = 0;
    for (const f of [0.25, 0.5, 0.75]) { const mx = w.x1 + (w.x2 - w.x1) * f, my = w.y1 + (w.y2 - w.y1) * f, a = spaceAt(mx + nx * 0.12, my + ny * 0.12), b = spaceAt(mx - nx * 0.12, my - ny * 0.12); if (a && a === b) same++; }
    if (same >= 2) bad.push(w);
  }
  return bad;
}

/** Flood the map from room 0 through the walls: does it leak to the edge, and which rooms can't be reached? (checked only when cave passages are in use) */
export function floodProblems(L) {
  const F = 6, { cols, rows, rooms, walls } = L, W = cols * F, H = rows * F, blocked = new Uint8Array(W * H);
  const mark = (x, y) => { for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = Math.floor(x * F) + dx, j = Math.floor(y * F) + dy; if (i >= 0 && j >= 0 && i < W && j < H && (dx === 0 || dy === 0)) blocked[j * W + i] = 1; } };
  for (const w of walls) { const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), n = Math.max(2, Math.ceil(len * F * 3)); for (let k = 0; k <= n; k++) mark(w.x1 + ((w.x2 - w.x1) * k) / n, w.y1 + ((w.y2 - w.y1) * k) / n); }
  const spot = r => (r.lab ?? { x: r.x + r.w / 2, y: r.y + r.h / 2 });
  const s = spot(rooms[0]), seen = new Uint8Array(W * H), q = [[Math.floor(s.x * F), Math.floor(s.y * F)]];
  seen[q[0][1] * W + q[0][0]] = 1; let leak = false;
  while (q.length) {
    const [i, j] = q.pop();
    if (i === 0 || j === 0 || i === W - 1 || j === H - 1) { leak = true; break; }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= W || b >= H || seen[b * W + a] || blocked[b * W + a]) continue; seen[b * W + a] = 1; q.push([a, b]); }
  }
  const lost = leak ? [] : rooms.filter(r => { const p = spot(r); return !seen[Math.floor(p.y * F) * W + Math.floor(p.x * F)]; }).map(r => r.id);
  return { leak, lost };
}

/** Turn a plan into cells, walls, doors and prop spots. A cave passage that makes trouble (a stray wall, a sealed room, a leak) is first re-rolled, and if that does not help drawn as a plain bend. */
export function buildLayout(plan, opts = {}, seed = "x") {
  opts = { ...levelOpts(opts), _raw: opts._raw ?? opts };
  const caves = plan.links.map((l, i) => (l.style === "cave" ? i : -1)).filter(i => i >= 0);
  const choice = new Map(); // link -> re-roll number, or "plain"
  const fix = (l, v) => (v === "plain" ? { ...l, style: "bend", wp: undefined } : typeof v === "object" ? { ...l, ...v } : { ...l, cv: v });
  const build = ch => buildLayoutRaw(ch.size ? { ...plan, links: plan.links.map((l, i) => (ch.has(i) ? fix(l, ch.get(i)) : l)) } : plan, opts, seed);
  const score = L => { const f = floodProblems(L); return strayWalls(L).length + (f.leak ? 50 : 0) + f.lost.length * 20; };
  let L = build(choice);
  if (caves.length && !L.union) {
    let sc = score(L);
    for (let pass = 0; pass < caves.length * 3 && sc > 0; pass++) {
      const f = floodProblems(L), blame = new Set(strayWalls(L).map(w => w.owner).filter(o => o?.[0] === "c").map(o => Number(o.slice(1))));
      for (const i of caves) if (f.leak || f.lost.includes(plan.links[i].a) || f.lost.includes(plan.links[i].b)) blame.add(i);
      let best = null;
      for (const i of caves) {
        if (!blame.has(i) || choice.get(i) === "plain") continue;
        const cur = choice.get(i) ?? 0;
        for (const next of cur < 2 ? [cur + 1, "plain"] : ["plain"]) {
          const ch = new Map(choice).set(i, next), L2 = build(ch), s2 = score(L2);
          if (s2 < sc && (!best || s2 < best.sc)) best = { ch, L: L2, sc: s2 };
        }
      }
      if (!best) break;
      for (const [k, v] of best.ch) choice.set(k, v);
      L = best.L; sc = best.sc;
    }
  }
  // a hallway that seals a room off, lets the floor leak out or leaves a wall across a floor (mostly two halls meeting a round
  // room at the same spot, or a cave level's passage pinched shut where it leaves a cave): try it the other way round, with one bend, or leaving or reaching its rooms a little further along
  const halls = plan.links.map((l, i) => (l.style === "cave" || l.style === "direct" || l.style === CUSTOM_HALL ? -1 : i)).filter(i => i >= 0);
  if (halls.length) {
    let sc = score(L);
    const tries = l => { const out = [{ h: !l.h }, { style: "bend" }, { style: "bend", h: !l.h }];
      for (const d of [-2, -1, 1, 2]) for (const e of ["p", "q"]) if (l[e]) out.push({ [e]: { x: l[e].x + (l.h ? 0 : d), y: l[e].y + (l.h ? d : 0) } });
      return out; };
    for (let pass = 0; pass < 4 && sc > 0; pass++) {
      const f = floodProblems(L), blame = new Set(strayWalls(L).map(w => w.owner).filter(o => o?.[0] === "c").map(o => Number(o.slice(1))));
      for (const i of halls) { const l = plan.links[i]; if (f.lost.includes(l.a) || f.lost.includes(l.b) || (f.leak && (L.rooms[l.a]?.poly || L.rooms[l.b]?.poly))) blame.add(i); }
      let best = null;
      for (const i of halls) {
        if (!blame.has(i) || choice.has(i)) continue;
        for (const v of tries(plan.links[i])) {
          const ch = new Map(choice).set(i, v), L2 = build(ch), s2 = score(L2);
          if (s2 < sc && (!best || s2 < best.sc)) best = { ch, L: L2, sc: s2 };
          if (best?.sc === 0) break;
        }
        if (best?.sc === 0) break;
      }
      if (!best) break;
      for (const [k, v] of best.ch) choice.set(k, v);
      L = best.L; sc = best.sc;
    }
  }
  L.plainLinks = [...choice].filter(([, v]) => v === "plain").map(([k]) => k);
  if (plan.house === "ship") shipWalls(L);
  return L;
}

/**
 * A ship's bulkheads: where a cabin at the curve of the hull meets the room beside it, the cabin's outline runs straight across the
 * bulkhead and over its door. Cut every wall where a door is, and keep only one of two walls on the same line (each room has its own).
 */
function shipWalls(L) {
  const seg = w => w.x1 === w.x2 ? { v: true, at: w.x1, a: Math.min(w.y1, w.y2), b: Math.max(w.y1, w.y2) } : w.y1 === w.y2 ? { v: false, at: w.y1, a: Math.min(w.x1, w.x2), b: Math.max(w.x1, w.x2) } : null;
  const gaps = (L.doors ?? []).filter(d => !d.exit && !d.rooms?.includes(-1)).map(seg).filter(Boolean), out = [], seen = []; // (the way aboard keeps its wall, as a house's front door does)
  for (const w of L.walls) {
    const s = seg(w); if (!s) { out.push(w); continue; }
    let parts = [[s.a, s.b]];
    for (const g of gaps) if (g.v === s.v && Math.abs(g.at - s.at) < 1e-6) parts = parts.flatMap(([a, b]) => (g.b <= a + 1e-6 || g.a >= b - 1e-6 ? [[a, b]] : [[a, g.a], [g.b, b]].filter(([p, q]) => q - p > 1e-6)));
    for (const [a, b] of parts) { // (a stretch another room's wall already covers is left out)
      const pieces = [[a, b]].flatMap(([p, q]) => { let left = [[p, q]]; for (const o of seen) if (o.v === s.v && Math.abs(o.at - s.at) < 1e-6) left = left.flatMap(([u, v]) => (o.b <= u + 1e-6 || o.a >= v - 1e-6 ? [[u, v]] : [[u, o.a], [o.b, v]].filter(([m, n]) => n - m > 1e-6))); return left; });
      for (const [p, q] of pieces) { out.push(s.v ? { ...w, x1: s.at, x2: s.at, y1: p, y2: q } : { ...w, y1: s.at, y2: s.at, x1: p, x2: q }); seen.push({ v: s.v, at: s.at, a: p, b: q }); }
    }
  }
  L.walls = out;
}

function buildLayoutRaw(plan, opts = {}, seed = "x") {
  const o = { ...DEFAULTS, ...opts };
  const { cols, rows } = plan;
  const rooms = plan.rooms.map((r, i) => ({ ...r, id: i }));
  const links = plan.links.map(l => [l.a, l.b]);
  const type = new Uint8Array(cols * rows);
  const roomAt = new Int16Array(cols * rows).fill(-1);
  const idx = (x, y) => y * cols + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows;
  // rooms with an outline (anything that is not a plain rectangle) get their real shape; their cells are the ones the outline touches
  const polys = rooms.map(r => ((r.shape || "rect") !== "rect" ? shapePoly(r) : null));
  for (const r of rooms) {
    r.poly = polys[r.id];
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
      if (inRects(r.cut, r, xx, yy)) continue; // the corner the room beside it reaches into
      if (inside(xx, yy) && (!r.poly || cellTouched(r.poly, xx, yy))) { type[idx(xx, yy)] = 1; roomAt[idx(xx, yy)] = r.id; }
    }
  }
  for (const r of rooms) for (const a of r.add ?? []) for (let yy = r.y + a.y; yy < r.y + a.y + a.h; yy++) for (let xx = r.x + a.x; xx < r.x + a.x + a.w; xx++) if (inside(xx, yy)) { type[idx(xx, yy)] = 1; roomAt[idx(xx, yy)] = r.id; } // an L-shaped room's corner
  // floor cells well inside a shaped room, nearest first (corridor ends start there)
  const deepCells = r => {
    if (!r.poly) return null;
    const out = [];
    for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) if (pointInPoly(r.poly, xx + 0.5, yy + 0.5) && distToPoly(r.poly, xx + 0.5, yy + 0.5) >= 0.3) out.push({ x: xx, y: yy });
    return out.length ? out : [{ x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) }];
  };
  const deep = rooms.map(deepCells);
  const nearestDeep = (r, p, k = 0) => (r.poly ? deep[r.id].map(c => ({ c, d: Math.abs(c.x - p.x) + Math.abs(c.y - p.y) })).sort((u, v) => u.d - v.d)[k]?.c ?? null : p);
  const cw = Math.max(1, Math.min(2, o.corridor | 0));
  // where the two sides of a corridor strip meet a room's outline (null when the corridor would hit a corner badly)
  const stripOf = (pd) => {
    const poly = polys[pd.room];
    const dx = pd.b.x - pd.a.x, dy = pd.b.y - pd.a.y, horiz = dx !== 0;
    const ex = horiz ? (dx > 0 ? pd.b.x : pd.b.x + 1) : null, ey = horiz ? null : (dy > 0 ? pd.b.y : pd.b.y + 1);
    // only the lanes of the corridor that really face this room are opened
    const lanes = [];
    const lw = Math.max(1, Math.min(4, plan.links[pd.link]?.cw ?? cw));
    for (let k = 0; k < lw; k++) {
      const bk = horiz ? { x: pd.b.x, y: pd.b.y + k } : { x: pd.b.x + k, y: pd.b.y };
      const ak = { x: bk.x - dx, y: bk.y - dy };
      if (inside(bk.x, bk.y) && type[idx(bk.x, bk.y)] === 2 && inside(ak.x, ak.y) && roomAt[idx(ak.x, ak.y)] === pd.room) lanes.push({ k, key: between(ak.x, ak.y, bk.x, bk.y) });
    }
    if (!lanes.length) return { S: [], hits: [null, null], dx, dy, horiz, valid: false, lanes };
    const lo = lanes[0].k, hi = lanes[lanes.length - 1].k + 1;
    const S = [lo, hi].map(k => (horiz ? { x: ex, y: pd.b.y + k } : { x: pd.b.x + k, y: ey }));
    const hits = S.map(p => {
      const h = rayHit(poly, p.x, p.y, -dx, -dy, 3);
      if (h) return h;
      const n = nearestOnPoly(poly, p.x, p.y); // the side line only grazes the outline: use the closest point
      return n.d < 2.5 ? { x: n.x, y: n.y, t: n.d < 0.02 ? 0 : 1, i: n.i } : null;
    });
    const width = hi - lo, chord = hits[0] && hits[1] ? Math.hypot(hits[0].x - hits[1].x, hits[0].y - hits[1].y) : 0;
    const valid = !!(hits[0] && hits[1]) && Math.abs(hits[0].t) <= 1.6 && Math.abs(hits[1].t) <= 1.6 && chord >= width * 0.85 && chord <= width * 1.7;
    return { S, hits, dx, dy, horiz, valid, lanes };
  };
  // the places a path walks out of (or into) a shaped room from a corridor
  const exitsOf = (path, link) => {
    const out = [];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], ra = roomAt[idx(a.x, a.y)], rb = roomAt[idx(b.x, b.y)];
      if (ra === rb) continue;
      if (ra >= 0 && rb < 0 && polys[ra]) out.push({ room: ra, a, b, link, i });
      else if (rb >= 0 && ra < 0 && polys[rb]) out.push({ room: rb, a: b, b: a, link, i });
    }
    return out;
  };

  // 3. corridors. We remember where a path leaves a room: that becomes a door.
  const caveKeys = new Set(), isCave = pi => plan.links[pi]?.style === "cave";
  const doorEdges = new Set(), polyOpen = new Set(), polyDoors = [], exitKeys = new Set();
  for (const e of plan.exits ?? []) exitKeys.add(e.dir === "W" ? `v${e.x},${e.y}` : e.dir === "E" ? `v${e.x + 1},${e.y}` : e.dir === "N" ? `h${e.x},${e.y}` : `h${e.x},${e.y + 1}`);
  const edgeKey = (dir, x, y) => `${dir}${x},${y}`;
  const between = (ax, ay, bx, by) => (ax !== bx ? edgeKey("v", Math.max(ax, bx), ay) : edgeKey("h", ax, Math.max(ay, by)));
  const corrAt = new Int16Array(cols * rows).fill(-1);
  let curLink = 0;
  const carve = (x, y) => { if (inside(x, y) && type[idx(x, y)] === 0) { type[idx(x, y)] = 2; corrAt[idx(x, y)] = curLink; } };
  const pending = [];
  const buildPath = (l, p, q) => {
    const path = [{ ...p }];
    let c = { ...p };
    const step = (axis, tgt) => { while (c[axis] !== tgt) { c = { ...c, [axis]: c[axis] + Math.sign(tgt - c[axis]) }; path.push(c); } };
    const first = l.h ? "x" : "y", second = l.h ? "y" : "x";
    const style = l.style ?? "bend";
    if (style === "z" && Math.abs(q[first] - p[first]) >= 4 && Math.abs(q[second] - p[second]) >= 2) {
      step(first, Math.round((p[first] + q[first]) / 2)); step(second, q[second]); step(first, q[first]);
    } else if (style === "steps" && Math.abs(q.x - p.x) >= 2 && Math.abs(q.y - p.y) >= 2) {
      let alt = l.h;
      while (c.x !== q.x || c.y !== q.y) {
        const ax = alt ? "x" : "y";
        if (c[ax] !== q[ax]) step(ax, c[ax] + Math.sign(q[ax] - c[ax])); else step(alt ? "y" : "x", q[alt ? "y" : "x"]);
        alt = !alt;
      }
    } else if (style === CUSTOM_HALL && Array.isArray(l.wp)) { // drawn by hand: through each waypoint in turn, along x then y
      for (const w of l.wp) { step("x", w.x); step("y", w.y); }
      step("x", q.x); step("y", q.y);
    } else if (style === "cave") {
      // a wandering walk that leans towards the target, so the passage twists like a cave
      const W = rng(`${seed}:cave:${p.x},${p.y}:${q.x},${q.y}:${l.cv ?? 0}`);
      let guard = 0;
      while ((c.x !== q.x || c.y !== q.y) && guard++ < 600) {
        const rx = q.x - c.x, ry = q.y - c.y;
        let ax;
        const near = Math.abs(rx) + Math.abs(ry) <= 3 || Math.abs(c.x - p.x) + Math.abs(c.y - p.y) <= 2;
        if (!near && W() < 0.3) ax = W() < 0.5 ? "x" : "y"; else ax = Math.abs(rx) >= Math.abs(ry) ? "x" : "y";
        let dir = ax === "x" ? Math.sign(rx) : Math.sign(ry);
        if (dir === 0 || (!near && W() < 0.18 && Math.abs(ax === "x" ? rx : ry) > 2)) dir = W() < 0.5 ? -1 : 1; // sometimes sidestep or back off
        const nx = c.x + (ax === "x" ? dir : 0), ny = c.y + (ax === "y" ? dir : 0);
        if (nx < 1 || ny < 1 || nx > cols - 2 || ny > rows - 2) continue;
        c = { x: nx, y: ny };
        if (!path.some(pt => pt.x === c.x && pt.y === c.y)) path.push(c); else { const i = path.findIndex(pt => pt.x === c.x && pt.y === c.y); path.length = i + 1; }
      }
      if (c.x !== q.x || c.y !== q.y) { step("x", q.x); step("y", q.y); }
    } else { step(first, q[first]); step(second, q[second]); }
    return path;
  };
  // a path is good when it leaves each shaped end room once, cleanly, and does not graze any other shaped room
  const okPath = (path, A, B) => {
    const ex = exitsOf(path, 0);
    const wanted = (A.poly ? 1 : 0) + (B.poly ? 1 : 0);
    return ex.length === wanted && ex.every(pd => (pd.room === A.id || pd.room === B.id) && stripOf(pd).valid);
  };
  plan.links.forEach((l, li) => {
    const A = rooms[l.a], B = rooms[l.b], pReq = clampIn(A, l.p), qReq = clampIn(B, l.q);
    const variants = [l, { ...l, h: !l.h }, { ...l, style: "bend" }, { ...l, style: "bend", h: !l.h }];
    if (l.style === "direct" && l.wide) { // two halls meeting: an opening as wide as they overlap (up to two cells)
      const ds = wideCells(A, B);
      if (ds) { pending.push(ds[0]); for (const d of ds.slice(1)) doorEdges.add(between(d[0].x, d[0].y, d[1].x, d[1].y)); return; }
    }
    if (l.style === "direct") { const d = directCells(A, B, !!l.nearEnd); if (d) { pending.push(d); return; } l = { ...l, style: "bend" }; }
    let path = buildPath(l, nearestDeep(A, pReq), nearestDeep(B, qReq));
    if (l.style !== CUSTOM_HALL && !okPath(path, A, B)) {
      let found = null;
      const tryIt = (v, p, q) => { if (found || !p || !q) return; const t = buildPath(v, p, q); if (okPath(t, A, B)) found = t; };
      for (const v of variants) tryIt(v, nearestDeep(A, pReq), nearestDeep(B, qReq));
      for (let k = 1; k < 30 && !found; k++) for (const v of variants) tryIt(v, nearestDeep(A, pReq, k), nearestDeep(B, qReq));
      for (let k = 1; k < 30 && !found; k++) for (const v of variants) tryIt(v, nearestDeep(A, pReq), nearestDeep(B, qReq, k));
      for (let k = 1; k < 10 && !found; k++) for (let m = 1; m < 10 && !found; m++) for (const v of variants) tryIt(v, nearestDeep(A, pReq, k), nearestDeep(B, qReq, m));
      if (found) path = found;
    }
    pending.push(path);
  });
  const widen = (cell, prev, k = 1) => { // an extra cell for wide corridors, beside the path (k cells over)
    const dx = cell.x - prev.x;
    return dx !== 0 ? { x: cell.x, y: cell.y + k } : { x: cell.x + k, y: cell.y };
  };
  const linkW = pi => Math.max(1, Math.min(4, plan.links[pi]?.cw ?? cw));
  for (let pi = 0; pi < pending.length; pi++) {
    const path = pending[pi]; curLink = pi;
    const caveLink = plan.links[pi].style === "cave", CR = rng(`${seed}:bulge:${pi}:${plan.links[pi].cv ?? 0}`);
    for (let i = 0; i < path.length; i++) {
      const cur = path[i], prev = path[Math.max(0, i - 1)] ?? cur, nxt = path[Math.min(path.length - 1, i + 1)];
      carve(cur.x, cur.y);
      if (caveLink && i > 2 && i < path.length - 3 && CR() < 0.4) { const [bx, by] = CR.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]); if (inside(cur.x + bx, cur.y + by) && roomAt[idx(cur.x + bx, cur.y + by)] < 0 && ![-1, 0, 1].some(ox => [-1, 0, 1].some(oy => inside(cur.x + bx + ox, cur.y + by + oy) && polys[roomAt[idx(cur.x + bx + ox, cur.y + by + oy)]])) && cur.x + bx > 0 && cur.y + by > 0 && cur.x + bx < cols - 1 && cur.y + by < rows - 1) carve(cur.x + bx, cur.y + by); }
      for (let k = 1; k < linkW(pi); k++) { const w2 = widen(cur, i === 0 ? nxt : prev, k); if (!(i === 0 && path.length === 1)) carve(w2.x, w2.y); }
    }
  }
  for (let pi = 0; pi < pending.length; pi++) {
    const path = pending[pi];
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const ra = roomAt[idx(a.x, a.y)], rb = roomAt[idx(b.x, b.y)];
      if (ra === rb) continue;
      if ((ra >= 0 && rb < 0 && polys[ra]) || (rb >= 0 && ra < 0 && polys[rb])) { // a shaped room: the door sits on its outline
        const roomSide = ra >= 0 && rb < 0 && polys[ra];
        polyDoors.push({ room: roomSide ? ra : rb, a: roomSide ? a : b, b: roomSide ? b : a, link: pi, w2: i === 1 ? b : path[i - 2] ?? b });
        continue;
      }
      doorEdges.add(between(a.x, a.y, b.x, b.y));
      if (isCave(pi)) caveKeys.add(between(a.x, a.y, b.x, b.y));
      for (let k = 1; k < linkW(pi); k++) {
        const a2 = widen(a, i === 1 ? b : path[i - 2] ?? b, k), b2 = { x: b.x + (a2.x - a.x), y: b.y + (a2.y - a.y) };
        if (inside(a2.x, a2.y) && inside(b2.x, b2.y) && type[idx(a2.x, a2.y)] && type[idx(b2.x, b2.y)] && roomAt[idx(a2.x, a2.y)] !== roomAt[idx(b2.x, b2.y)]) doorEdges.add(between(a2.x, a2.y, b2.x, b2.y));
      }
    }
  }

  // doors in shaped rooms: find where the two sides of the corridor meet the outline
  const solid = new Set(); // room cells that need their own walls (a door that could not be put on the outline)
  const chordDoors = [], extraWalls = [], floorExt = [], gaps = new Map();
  const strips = new Map(polyDoors.map(q => [q, stripOf(q)]));
  for (const pd of polyDoors) {
    const { S, hits, lanes } = strips.get(pd);
    if (!lanes.length || !hits[0] || !hits[1] || Math.hypot(hits[0].x - hits[1].x, hits[0].y - hits[1].y) < 0.2) { // could not find the outline: plain door on the cell edge
      doorEdges.add(between(pd.a.x, pd.a.y, pd.b.x, pd.b.y));
      solid.add(`${pd.a.x},${pd.a.y}`);
      const nx = 2 * pd.a.x - pd.b.x, ny = 2 * pd.a.y - pd.b.y; // and the cell behind it, so the nub reaches well into the room
      if (inside(nx, ny) && roomAt[idx(nx, ny)] === pd.room) solid.add(`${nx},${ny}`);
      continue;
    }
    for (const l of lanes) polyOpen.add(l.key);
    // a corridor that meets a round room off its middle cuts only a sliver of the outline: open it out along the curve to a full square
    // (the corridor's side walls run on to the new edges), or the room behind it looks sealed and a token can hardly get through
    const rm = rooms[pd.room];
    if (rm?.shape === "round" && Math.hypot(hits[0].x - hits[1].x, hits[0].y - hits[1].y) < 0.95) {
      const poly = polys[pd.room], cx = rm.x + rm.w / 2, cy = rm.y + rm.h / 2;
      const out = th => { let best = null; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], ex = b.x - a.x, ey = b.y - a.y, dx = Math.cos(th), dy = Math.sin(th), den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) return; const t = ((a.x - cx) * ey - (a.y - cy) * ex) / den, u = ((a.x - cx) * dy - (a.y - cy) * dx) / den; if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t < best.t)) best = { x: cx + t * dx, y: cy + t * dy, t: 1, i }; }); return best; };
      const ang = h => Math.atan2(h.y - cy, h.x - cx), dAng = (p, q) => Math.abs(((p - q + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      let a0 = ang(hits[0]), a1 = ang(hits[1]);
      if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; else if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
      const sgn = a1 >= a0 ? 1 : -1, mid = (a0 + a1) / 2;
      // the other doorways into this room: the widening stops short of them
      const others = polyDoors.filter(q => q !== pd && q.room === pd.room).map(q => strips.get(q)).filter(st => st?.hits?.[0] && st.hits[1]).map(st => [ang(st.hits[0]), ang(st.hits[1])]);
      const nearOther = th => others.some(([p, q]) => { const span = dAng(p, q), m = Math.atan2(Math.sin(p) + Math.sin(q), Math.cos(p) + Math.cos(q)); return dAng(th, m) < span / 2 + 0.08; });
      // nor where its side wall would cross a corridor's floor (the corridor runs on past the room)
      const onHall = (k, h) => [0.25, 0.5, 0.75].some(f => { const x = Math.floor(S[k].x + (h.x - S[k].x) * f), y = Math.floor(S[k].y + (h.y - S[k].y) * f); return inside(x, y) && type[idx(x, y)] === 2 && !(Math.abs(S[k].x + (h.x - S[k].x) * f - S[k].x) < 0.02 && Math.abs(S[k].y + (h.y - S[k].y) * f - S[k].y) < 0.02); });
      const A = [a0, a1], stop = [false, false];
      for (let step = 0; step < 80 && !(stop[0] && stop[1]); step++) {
        if (Math.hypot(hits[0].x - hits[1].x, hits[0].y - hits[1].y) >= 1) break;
        for (const k of [0, 1]) {
          if (stop[k]) continue;
          const th = A[k] + (k ? sgn : -sgn) * 0.02, h = out(th);
          if (!h || nearOther(th) || dAng(th, mid) > 1.2 || onHall(k, h)) { stop[k] = true; continue; }
          A[k] = th; hits[k] = h;
        }
      }
    }
    const owner = "c" + pd.link;
    chordDoors.push({ dir: "d", x1: r2(hits[0].x), y1: r2(hits[0].y), x2: r2(hits[1].x), y2: r2(hits[1].y), rooms: [pd.room, -1], cave: isCave(pd.link) || rooms[pd.room]?.shape === "cave" });
    for (let k = 0; k < 2; k++) if (hits[k].t > 0.02) extraWalls.push({ dir: "d", x1: S[k].x, y1: S[k].y, x2: r2(hits[k].x), y2: r2(hits[k].y), owner });
    if (hits[0].t > 0.02 || hits[1].t > 0.02) floorExt.push({ owner, pts: [S[0], S[1], { x: hits[1].x, y: hits[1].y }, { x: hits[0].x, y: hits[0].y }] });
    if (!gaps.has(pd.room)) gaps.set(pd.room, []);
    gaps.get(pd.room).push([hits[0], hits[1]]);
  }

  // a front door in a shaped room's outline (a round tower): the doorway is the stretch of outline between the two edges of the exit cell
  for (const e of plan.exits ?? []) {
    if (!inside(e.x, e.y)) continue;
    const rid = roomAt[idx(e.x, e.y)], poly = rid >= 0 ? polys[rid] : null; if (!poly) continue;
    const across = e.dir === "N" || e.dir === "S", far = e.dir === "S" || e.dir === "E" ? 1 : -1, hits = [];
    for (const v of across ? [e.x, e.x + 1] : [e.y, e.y + 1]) {
      let best = null;
      poly.forEach((p, i) => {
        const q = poly[(i + 1) % poly.length], a0 = across ? p.x : p.y, a1 = across ? q.x : q.y;
        if ((a0 - v) * (a1 - v) > 0 || a0 === a1) return;
        const t = (v - a0) / (a1 - a0), pt = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, d = (across ? pt.y : pt.x) * far;
        if (!best || d > best.d) best = { ...pt, d };
      });
      if (best) hits.push({ x: best.x, y: best.y });
    }
    if (hits.length !== 2) continue;
    chordDoors.push({ dir: "d", x1: r2(hits[0].x), y1: r2(hits[0].y), x2: r2(hits[1].x), y2: r2(hits[1].y), rooms: [rid, -1], exit: true });
    if (!gaps.has(rid)) gaps.set(rid, []);
    gaps.get(rid).push(hits);
  }
  // outlines with the door openings cut out
  const insertOn = (ring, pt) => {
    for (const v of ring) if (Math.hypot(v.x - pt.x, v.y - pt.y) < 1e-3) return v;
    let best = 0, bd = Infinity;
    ring.forEach((v, i) => { const w = ring[(i + 1) % ring.length], d = segDist(pt.x, pt.y, v.x, v.y, w.x, w.y); if (d < bd) { bd = d; best = i; } });
    const v = { x: pt.x, y: pt.y, gap: ring[best].gap };
    ring.splice(best + 1, 0, v);
    return v;
  };
  const rings = new Map();
  for (const r of rooms) {
    if (!r.poly) continue;
    const ring = r.poly.map(p => ({ x: p.x, y: p.y, gap: false }));
    for (const [h1, h2] of gaps.get(r.id) ?? []) {
      const A = insertOn(ring, h1), B = insertOn(ring, h2);
      const ia = ring.indexOf(A), ib = ring.indexOf(B), n = ring.length;
      const arc = (from, to) => { const out = []; let len = 0; for (let k = from; k !== to; k = (k + 1) % n) { out.push(k); const w = ring[(k + 1) % n]; len += Math.hypot(w.x - ring[k].x, w.y - ring[k].y); } return { out, len }; };
      const f = arc(ia, ib), b = arc(ib, ia);
      for (const k of (f.len <= b.len ? f : b).out) ring[k].gap = true;
    }
    rings.set(r.id, ring);
  }
  // a door that could not be put on the outline opens into its cell, which becomes a square nub of the room: the nub gets a floor,
  // the outline is cut where it runs through the nub, and the nub's sides toward the rest of the room are walled where they lie outside the outline
  for (const key of solid) {
    const [cx, cy] = key.split(",").map(Number), rid = roomAt[idx(cx, cy)], poly = polys[rid];
    let ring = rings.get(rid);
    if (!ring) continue;
    floorExt.push({ owner: "r" + rid, pts: [{ x: cx, y: cy }, { x: cx + 1, y: cy }, { x: cx + 1, y: cy + 1 }, { x: cx, y: cy + 1 }] });
    for (const [x1, y1, x2, y2, nx, ny] of [[cx, cy, cx + 1, cy, cx, cy - 1], [cx + 1, cy, cx + 1, cy + 1, cx + 1, cy], [cx, cy + 1, cx + 1, cy + 1, cx, cy + 1], [cx, cy, cx, cy + 1, cx - 1, cy]]) {
      const ts = [], out = [];
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], ex = b.x - a.x, ey = b.y - a.y, sx = x2 - x1, sy = y2 - y1, den = sx * ey - sy * ex;
        out.push(a);
        if (Math.abs(den) < 1e-9) return;
        const t = ((a.x - x1) * ey - (a.y - y1) * ex) / den, s = ((a.x - x1) * sy - (a.y - y1) * sx) / den;
        if (t < -1e-9 || t > 1 + 1e-9 || s < -1e-9 || s > 1 + 1e-9) return;
        ts.push(Math.min(1, Math.max(0, t)));
        if (s > 1e-6 && s < 1 - 1e-6) out.push({ x: a.x + s * ex, y: a.y + s * ey, gap: a.gap });
      });
      ring = out;
      if (!(inside(nx, ny) && roomAt[idx(nx, ny)] === rid && !solid.has(`${nx},${ny}`))) continue;
      const exts = floorExt.filter(e => e.owner[0] === "c" && e.pts).map(e => e.pts); // the floor a corridor adds where it meets the outline
      for (const pts of exts) pts.forEach((a, i) => { const h = rayHit([a, pts[(i + 1) % pts.length]], x1, y1, x2 - x1, y2 - y1, 1); if (h && h.t >= 0) ts.push(h.t); });
      const cuts = [0, ...ts.sort((p, q) => p - q), 1];
      for (let k = 0; k + 1 < cuts.length; k++) {
        const t0 = cuts[k], t1 = cuts[k + 1], mx = x1 + (x2 - x1) * (t0 + t1) / 2, my = y1 + (y2 - y1) * (t0 + t1) / 2;
        if (t1 - t0 > 1e-3 && !pointInPoly(poly, mx, my) && !exts.some(pts => pointInPoly(pts, mx, my))) extraWalls.push({ dir: "d", x1: r2(x1 + (x2 - x1) * t0), y1: r2(y1 + (y2 - y1) * t0), x2: r2(x1 + (x2 - x1) * t1), y2: r2(y1 + (y2 - y1) * t1), owner: "r" + rid });
      }
    }
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (mx > cx + 1e-6 && mx < cx + 1 - 1e-6 && my > cy + 1e-6 && my < cy + 1 - 1e-6) a.gap = true; });
    rings.set(rid, ring);
  }

  for (const k of plan.extraDoors ?? []) doorEdges.add(k); // doors the user added in the preview
  // 4. edges: wall wherever a floor cell touches void, or a room touches something that is not itself, except doors
  let wallEdges = [];
  const doorList = [];
  const space = (x, y) => (inside(x, y) && type[idx(x, y)] ? (roomAt[idx(x, y)] >= 0 ? roomAt[idx(x, y)] : -2) : null);
  for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) {
    for (const dir of ["h", "v"]) {
      const a = dir === "h" ? space(x, y - 1) : space(x - 1, y), b = space(x, y);
      if (a === null && b === null) continue;
      if (a === b) continue; // same room or both corridor cells
      const key = edgeKey(dir, x, y);
      if (polyOpen.has(key)) continue;
      const ca = dir === "h" ? `${x},${y - 1}` : `${x - 1},${y}`, cb = `${x},${y}`;
      if ((a !== null && a >= 0 && polys[a] && b === null && !solid.has(ca)) || (b !== null && b >= 0 && polys[b] && a === null && !solid.has(cb))) continue; // the outline does this wall
      if (exitKeys.has(key) && (a === null) !== (b === null)) { doorList.push({ dir, x, y, exit: true }); continue; }
      if (doorEdges.has(key) && a !== null && b !== null) doorList.push({ dir, x, y });
      else {
        const ra = dir === "h" ? roomAt[idx(x, y - 1)] : roomAt[idx(x - 1, y)], rb = roomAt[idx(x, y)];
        const okA = a !== null && inside(dir === "h" ? x : x - 1, dir === "h" ? y - 1 : y), okB = b !== null;
        let owner;
        if (okA && ra >= 0) owner = "r" + ra; else if (okB && rb >= 0) owner = "r" + rb;
        else owner = "c" + (okA ? corrAt[idx(dir === "h" ? x : x - 1, dir === "h" ? y - 1 : y)] : corrAt[idx(x, y)]);
        wallEdges.push({ dir, x, y, owner });
      }
    }
  }
  // 4b. winding cave passages: the outline of every cave corridor gets rough, wobbly walls, and its floor is painted to the same outline
  const caveCell = new Uint8Array(cols * rows), caveWalls = [];
  {
    const caveOf = new Map();
    for (let i = 0; i < cols * rows; i++) if (type[i] === 2 && corrAt[i] >= 0 && isCave(corrAt[i])) { if (!caveOf.has(corrAt[i])) caveOf.set(corrAt[i], new Set()); caveOf.get(corrAt[i]).add(i); caveCell[i] = 1; }
    const J = 0.27;
    for (const [pi, cells] of caveOf) {
      const edges = [];
      const add = (ax, ay, bx, by, nx, ny) => edges.push({ a: `${ax},${ay}`, b: `${bx},${by}`, ax, ay, bx, by, fixed: inside(nx, ny) && type[idx(nx, ny)] !== 0 });
      for (const i of cells) {
        const cx = i % cols, cy = (i / cols) | 0, nb = (x, y) => inside(x, y) && cells.has(idx(x, y));
        if (!nb(cx, cy - 1)) add(cx, cy, cx + 1, cy, cx, cy - 1);
        if (!nb(cx + 1, cy)) add(cx + 1, cy, cx + 1, cy + 1, cx + 1, cy);
        if (!nb(cx, cy + 1)) add(cx + 1, cy + 1, cx, cy + 1, cx, cy + 1);
        if (!nb(cx - 1, cy)) add(cx, cy + 1, cx, cy, cx - 1, cy);
      }
      const out = new Map(), fixedV = new Set();
      for (const e of edges) { if (!out.has(e.a)) out.set(e.a, []); out.get(e.a).push(e); if (e.fixed) { fixedV.add(e.a); fixedV.add(e.b); } }
      for (const [v, list] of out) if (list.length > 1) fixedV.add(v);
      const used = new Set(), loops = [];
      for (const e0 of edges) {
        if (used.has(e0)) continue;
        const loop = []; let e = e0;
        while (e && !used.has(e)) { used.add(e); loop.push(e); e = (out.get(e.b) ?? []).find(o => !used.has(o)); }
        loops.push(loop);
      }
      const jit = (key, k) => (hash01(`${seed}:cv:${key}:${k}`) - 0.5) * 2 * J;
      const floorLoops = [];
      for (const loop of loops) {
        const lists = loop.map(e => {
          const pts = [e.fixed || fixedV.has(e.a) ? { x: e.ax, y: e.ay } : { x: e.ax + jit(e.a, "x"), y: e.ay + jit(e.a, "y") }];
          if (!e.fixed) {
            const n = Math.max(1, Math.round(Math.hypot(e.bx - e.ax, e.by - e.ay) / 0.5)), tx = e.bx - e.ax, ty = e.by - e.ay;
            for (let k = 1; k < n; k++) { const f = k / n, pn = jit(`${e.a}>${e.b}:${k}`, "n") * 1.15, pt = jit(`${e.a}>${e.b}:${k}`, "t") * 0.5; pts.push({ x: e.ax + tx * f + ty * pn + tx * pt, y: e.ay + ty * f - tx * pn + ty * pt }); }
          }
          return pts;
        });
        // round the crooked outline off (Chaikin corner cutting) so it reads as rock, not as a zigzag; the ends next to rooms stay put
        const ring = lists.flat(), vflag = lists.flatMap((pts, i) => pts.map(() => !loop[i].fixed)), n = ring.length;
        const smooth = (pts, closed) => {
          for (let it = 0; it < 2; it++) {
            const o2 = [], m = pts.length; if (!closed) o2.push(pts[0]);
            for (let i = 0; i < (closed ? m : m - 1); i++) { const p = pts[i], q = pts[(i + 1) % m]; o2.push({ x: p.x * 0.75 + q.x * 0.25, y: p.y * 0.75 + q.y * 0.25 }, { x: p.x * 0.25 + q.x * 0.75, y: p.y * 0.25 + q.y * 0.75 }); }
            if (!closed) o2.push(pts[m - 1]);
            pts = o2;
          }
          return pts;
        };
        const wall = pts => { for (let k = 0; k + 1 < pts.length; k++) if (Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y) > 0.02) caveWalls.push({ dir: "d", x1: r2(pts[k].x), y1: r2(pts[k].y), x2: r2(pts[k + 1].x), y2: r2(pts[k + 1].y), owner: "c" + pi }); };
        let poly = [];
        if (vflag.every(Boolean)) { poly = smooth(ring, true); wall([...poly, poly[0]]); }
        else {
          const s0 = ring.findIndex((_, i) => !vflag[(i - 1 + n) % n]);
          for (let k = 0; k < n;) {
            const i = (s0 + k) % n;
            if (!vflag[i]) { poly.push(ring[i]); k++; continue; }
            const run = [ring[i]]; let c = 0;
            while (c < n && vflag[(i + c) % n]) { run.push(ring[(i + c + 1) % n]); c++; }
            const sm = smooth(run, false); wall(sm); poly.push(...sm.slice(0, -1)); k += c;
          }
        }
        floorLoops.push(poly.map(q => ({ x: r2(q.x), y: r2(q.y) })));
      }
      floorExt.push({ owner: "c" + pi, loops: floorLoops });
      wallEdges = wallEdges.filter(e => e.owner !== "c" + pi);
    }
  }
  const runs = list => {
    const out = [];
    for (const dir of ["h", "v"]) {
      const own = new Map(list.filter(e => e.dir === dir).map(e => [`${e.x},${e.y}`, e.owner]));
      const set = new Set(own.keys());
      const seen = new Set();
      for (const e of list.filter(e => e.dir === dir)) {
        const k = `${e.x},${e.y}`;
        if (seen.has(k)) continue;
        const step = dir === "h" ? [1, 0] : [0, 1];
        let sx = e.x, sy = e.y;
        const ow = e.owner, same = (a, b) => set.has(`${a},${b}`) && own.get(`${a},${b}`) === ow;
        while (same(sx - step[0], sy - step[1])) { sx -= step[0]; sy -= step[1]; }
        let ex = sx, ey = sy;
        while (same(ex, ey)) { seen.add(`${ex},${ey}`); ex += step[0]; ey += step[1]; }
        if (dir === "h") out.push({ dir, x1: sx, y1: sy, x2: ex, y2: sy, owner: ow });
        else out.push({ dir, x1: sx, y1: sy, x2: sx, y2: ey, owner: ow });
      }
    }
    return out;
  };
  const walls = runs(wallEdges);
  // the outline walls of shaped rooms (straight stretches joined into one wall)
  for (const r of rooms) {
    const ring = rings.get(r.id); if (!ring) continue;
    const n = ring.length, segs = [];
    for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; if (!a.gap && Math.hypot(b.x - a.x, b.y - a.y) > 1e-3) segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }); }
    const joined = [];
    for (const s of segs) {
      const last = joined[joined.length - 1];
      if (last && Math.hypot(last.x2 - s.x1, last.y2 - s.y1) < 1e-3 && Math.abs((last.x2 - last.x1) * (s.y2 - s.y1) - (last.y2 - last.y1) * (s.x2 - s.x1)) < 1e-6 * Math.hypot(last.x2 - last.x1, last.y2 - last.y1) * Math.hypot(s.x2 - s.x1, s.y2 - s.y1) + 1e-9 && ((last.x2 - last.x1) * (s.x2 - s.x1) + (last.y2 - last.y1) * (s.y2 - s.y1)) > 0) last.x2 = s.x2, last.y2 = s.y2;
      else joined.push({ ...s });
    }
    if (joined.length > 1 && Math.hypot(joined[0].x1 - joined[joined.length - 1].x2, joined[0].y1 - joined[joined.length - 1].y2) < 1e-3 && !ring.some(v => v.gap)) {
      const f = joined[0], l = joined[joined.length - 1];
      if (Math.abs((l.x2 - l.x1) * (f.y2 - f.y1) - (l.y2 - l.y1) * (f.x2 - f.x1)) < 1e-6) { l.x2 = f.x2; l.y2 = f.y2; joined.shift(); }
    }
    for (const s of joined) walls.push({ dir: "d", x1: r2(s.x1), y1: r2(s.y1), x2: r2(s.x2), y2: r2(s.y2), owner: "r" + r.id });
  }
  // two corridors that reach the same stretch of a round room have overlapping mouths: the side wall of one must not run across the other's floor
  const mouths = floorExt.filter(e => e.pts && e.owner?.[0] === "c");
  for (const w of extraWalls) {
    const others = mouths.filter(e => e.owner !== w.owner); if (!others.length || w.owner?.[0] !== "c") { walls.push(w); continue; }
    const at = t => ({ x: w.x1 + (w.x2 - w.x1) * t, y: w.y1 + (w.y2 - w.y1) * t }), inOther = t => { const q = at(t); return others.some(e => pointInPoly(e.pts, q.x, q.y)); };
    const N = 20; let t0 = null;
    for (let k = 0; k <= N; k++) {
      const t = (k + 0.5) / N, open = k < N && !inOther(t);
      if (open && t0 === null) t0 = k / N;
      if (!open && t0 !== null) { const t1 = k / N, a = at(t0), b = at(t1); if (Math.hypot(b.x - a.x, b.y - a.y) > 0.05) walls.push({ ...w, x1: r2(a.x), y1: r2(a.y), x2: r2(b.x), y2: r2(b.y) }); t0 = null; }
    }
  }
  for (const w of caveWalls) walls.push(w);
  const doors = [
    ...doorList.map(d => {
      const cells = d.dir === "h" ? [roomAt[idx(d.x, d.y - 1)], roomAt[idx(d.x, d.y)]] : [roomAt[idx(d.x - 1, d.y)], roomAt[idx(d.x, d.y)]];
      const cave = caveKeys.has(`${d.dir}${d.x},${d.y}`) || cells.some(c => rooms[c]?.shape === "cave");
      const fl = { ...(d.exit ? { exit: true } : {}), ...(cells.some(c => rooms[c]?.hall) ? { hall: true } : {}), ...(cells.length === 2 && cells.every(c => rooms[c]?.hall) ? { open: true } : {}) };
      return d.dir === "h" ? { dir: "h", x1: d.x, y1: d.y, x2: d.x + 1, y2: d.y, rooms: cells, cave, ...fl } : { dir: "v", x1: d.x, y1: d.y, x2: d.x, y2: d.y + 1, rooms: cells, cave, ...fl };
    }),
    ...chordDoors
  ];

  // two doors in the same wall between the same two rooms, a few cells apart, look odd: keep the first, wall the other up
  for (let i = 0; i < doors.length; i++) for (let j = doors.length - 1; j > i; j--) {
    const a = doors[i], b = doors[j];
    if (a.dir === "d" || b.dir === "d" || a.dir !== b.dir || !a.rooms || !b.rooms || a.rooms.some(r => r < 0) || b.rooms.some(r => r < 0) || [...a.rooms].sort().join() !== [...b.rooms].sort().join()) continue;
    const same = a.dir === "h" ? a.y1 === b.y1 : a.x1 === b.x1;
    if (same && Math.hypot((a.x1 + a.x2) / 2 - (b.x1 + b.x2) / 2, (a.y1 + a.y2) / 2 - (b.y1 + b.y2) / 2) < 3.6) {
      walls.push({ dir: b.dir, x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2, owner: "r" + (b.rooms.find(r => r >= 0) ?? 0) });
      doors.splice(j, 1);
    }
  }

  // doors that touch (the mouth of a two wide hallway) become one wide double door
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < doors.length && !merged; i++) for (let j = i + 1; j < doors.length && !merged; j++) {
      const a = doors[i], b = doors[j];
      if (a.dir === "d" || b.dir !== a.dir || !a.rooms || !b.rooms || [...a.rooms].sort().join() !== [...b.rooms].sort().join()) continue;
      if (a.dir === "h" && a.y1 === b.y1 && (a.x2 === b.x1 || b.x2 === a.x1)) { a.x1 = Math.min(a.x1, b.x1); a.x2 = Math.max(a.x2, b.x2); }
      else if (a.dir === "v" && a.x1 === b.x1 && (a.y2 === b.y1 || b.y2 === a.y1)) { a.y1 = Math.min(a.y1, b.y1); a.y2 = Math.max(a.y2, b.y2); }
      else continue;
      doors.splice(j, 1); merged = true;
    }
  }

  // on a level whose stairs are lined up with the level next to it, the stairs' place is fixed before this level's doors are made:
  // a door that opens onto those stairs or their landing slides along its wall to the nearest place that joins the same two spaces
  keepDoorsOffStairs({ doors, walls, anchors: stairAnchors(seed, opts), cols, rows, type, roomAt, corrAt });

  // label spots and prop spots
  for (const r of rooms) {
    if (r.poly) {
      const c = centroid(r.poly);
      const ok = pointInPoly(r.poly, c.x, c.y);
      const s = ok ? c : snap(r, { x: Math.floor(r.x + r.w / 2), y: Math.floor(r.y + r.h / 2) });
      r.lab = ok ? { x: c.x, y: c.y } : { x: s.x + 0.5, y: s.y + 0.5 };
    } else if (r.cut || r.add) { const m = mainRect(r); r.lab = { x: m.x + m.w / 2, y: m.y + m.h / 2 }; } // an L-shaped room: the middle of its main part
  }
  const slots = makeSlots({ towerSides: plan.towerSides, rooms, rings, type, roomAt, cols, rows, doors, seed: String(seed), stairs: stackDirs(o).length || (o.layout === "house" ? 0 : o.stairs | 0), dirs: stackDirs(o), anchors: stairAnchors(seed, opts), walls, purposeSet: KITS.has(o.buildingType) && (!o.purposeSet || o.purposeSet === "mixed") ? o.buildingType : o.purposeSet, floor: o.floor | 0, floors: o.floors | 0, basements: o.basements | 0, stairOf: fl => stairTypeFor(o, fl) });
  const res = { opts: o, seed: String(seed), cols, rows, type, roomAt, corrAt, rooms, links, walls, doors, slots, floorExt, caveCell, paths: pending };
  res.windows = WINDOW_GAP[o.windows] && (o.floor | 0) >= 0 && (o.layout === "house" || o.layout === "building") ? placeWindows(res, o.windows) : [];
  // a cave level is one rough outline round all of it; a plain room on it (the one the stairs from above come down into) is roughened with the rest
  if (rooms.length && rooms.every(r => (r.shape === "cave" && r.poly) || (o.shapes === "cave" && !r.poly && !r.hall)) && rooms.some(r => r.shape === "cave")) caveUnion(res, seed, rings, o);
  return res;
}

/** How many cells of outside wall per window. */
// Few: one window a room. Some: one a wall, another every 4 squares. Many: about every other square.
export const WINDOW_GAP = { few: 4, some: 4, many: 2 };
export const WINDOW_LEVELS = { none: "None", few: "Few", some: "Some", many: "Many" };
// furniture that stands tall against a wall (a window is not put behind it); low things (beds, tables, chests) may stand under one
const TALL = new Set(["shelf", "wardrobe", "rack", "winerack", "hearth", "stove", "oven", "armorstand", "statue", "loom", "herbs", "cage", "dummy", "light", "brazier", "candelabra", "pillar", "seatOfPower"]);
/**
 * Windows in the outside walls of a house or block building, as in real buildings: spaced evenly along each room's outside wall,
 * never at a corner or beside a door, never where the stairs or their landings are, and never behind a torch or tall furniture.
 * Each window is cut out of its wall (like a door) and listed in L.windows: { dir, x1, y1, x2, y2, room }.
 */
// runs: neighbouring outside-wall units with the same room on the same side
function runsOf(units, sameSide) {
  const runs = [];
  for (const u of units) { const r = runs.at(-1), p = r?.at(-1); if (p && p.a === u.a - 1 && p.room === u.room && sameSide(p, u)) r.push(u); else runs.push([u]); }
  return runs;
}

function placeWindows(L, level) {
  const gap = WINDOW_GAP[level];
  const { cols, rows, type, roomAt, walls, doors, slots } = L;
  const inside = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && type[y * cols + x] > 0;
  const blocked = [];
  for (const q of slots) {
    if (q.skip) continue;
    if (q.kind === "stairs") { const g = stairGeoOf(q); if (g) blocked.push(...g.shapes, g.landLow, g.landHigh); else blocked.push([q.ax - 1.5, q.ay - 1.5, q.ax + 1.5, q.ay + 1.5]); continue; }
    if (!TALL.has(q.kind)) continue;
    const turned = Math.round(((q.rot || 0) % 180 + 180) % 180) === 90, w = (turned ? q.fit?.h : q.fit?.w) ?? 1, h = (turned ? q.fit?.w : q.fit?.h) ?? 1;
    blocked.push([q.ax - w / 2 - 0.15, q.ay - h / 2 - 0.15, q.ax + w / 2 + 0.15, q.ay + h / 2 + 0.15]);
  }
  const hits = (x, y) => blocked.some(([x0, y0, x1, y1]) => x + 1 > x0 && x < x1 && y + 1 > y0 && y < y1);
  const nearDoor = (dir, line, a) => doors.some(d => d.dir === dir && (dir === "h" ? d.y1 === line && d.x2 > a - 1 && d.x1 < a + 2 : d.x1 === line && d.y2 > a - 1 && d.y1 < a + 2));
  const out = [], allRuns = [];
  for (const dir of ["h", "v"]) {
    const lines = new Map(); // line -> unit positions of outside wall, with the room inside
    for (const w of walls) {
      if (w.dir !== dir) continue;
      const line = dir === "h" ? w.y1 : w.x1, a0 = dir === "h" ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2), a1 = dir === "h" ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2);
      if (line !== Math.round(line)) continue;
      for (let a = Math.ceil(a0); a + 1 <= a1 + 1e-9; a++) {
        const [cx1, cy1, cx2, cy2] = dir === "h" ? [a, line - 1, a, line] : [line - 1, a, line, a];
        const in1 = inside(cx1, cy1), in2 = inside(cx2, cy2); if (in1 === in2) continue;
        const [ix, iy] = in1 ? [cx1, cy1] : [cx2, cy2];
        if (!lines.has(line)) lines.set(line, []);
        lines.get(line).push({ a, ix, iy, room: roomAt[iy * cols + ix] });
      }
    }
    for (const [line, units] of lines) {
      units.sort((p, q) => p.a - q.a);
      const sameSide = (p, u) => (dir === "h" ? p.iy === u.iy : p.ix === u.ix);
      for (const run of runsOf(units, sameSide)) allRuns.push({ dir, line, run });
    }
  }
  // longest walls first, so with "few" each room's window is on its longest outside wall
  allRuns.sort((p, q) => q.run.length - p.run.length || (p.dir < q.dir ? -1 : p.dir > q.dir ? 1 : 0) || p.line - q.line || p.run[0].a - q.run[0].a);
  const lit = new Set();
  for (const { dir, line, run } of allRuns) {
        const usable = run.slice(1, -1); // not at a corner
        if (usable.length < 2) continue;
        if (level === "few" && lit.has(run[0].room)) continue;
        const k = level === "few" ? 1 : level === "many" ? Math.max(1, Math.ceil(usable.length / gap)) : Math.max(1, Math.floor(usable.length / gap));
        const taken = new Set();
        for (let i = 0; i < k; i++) {
          const want = Math.round(((i + 0.5) * usable.length) / k - 0.5);
          for (const d of [0, 1, -1, 2, -2]) {
            const u = usable[want + d]; if (!u || taken.has(u.a) || taken.has(u.a - 1) || taken.has(u.a + 1)) continue;
            if (nearDoor(dir, line, u.a) || hits(u.ix, u.iy)) continue;
            taken.add(u.a); lit.add(u.room);
            out.push(dir === "h" ? { dir, x1: u.a, y1: line, x2: u.a + 1, y2: line, room: u.room } : { dir, x1: line, y1: u.a, x2: line, y2: u.a + 1, room: u.room });
            break;
          }
        }
  }
  // round walls (a round tower): windows spread evenly round the wall, each one a stretch of the outline, not in a doorway,
  // on the stairs or behind tall furniture. Few, some and many: aim for one every 7, 4.5 or 2.6 squares of wall (some spots are always taken).
  const ROUND_GAP = { few: 7, some: 4.5, many: 2.6 }[level] ?? 4.5, isIn = (x, y) => inside(Math.floor(x), Math.floor(y));
  const ringOf = new Map();
  for (const w of walls) {
    if (w.dir !== "d") continue;
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (len < 0.6 || len > 2.5) continue;
    const mx = (w.x1 + w.x2) / 2, my = (w.y1 + w.y2) / 2, nx = -(w.y2 - w.y1) / len, ny = (w.x2 - w.x1) / len;
    const a = isIn(mx + nx * 0.35, my + ny * 0.35), b = isIn(mx - nx * 0.35, my - ny * 0.35); if (a === b) continue;
    const ix = a ? mx + nx * 0.35 : mx - nx * 0.35, iy = a ? my + ny * 0.35 : my - ny * 0.35, room = roomAt[Math.floor(iy) * cols + Math.floor(ix)];
    const rm = L.rooms?.find(q => q.id === room); if (!rm || rm.shape !== "round") continue;
    if (!ringOf.has(room)) ringOf.set(room, []);
    ringOf.get(room).push({ w, len, mx, my, ix, iy, ang: Math.atan2(my - (rm.y + rm.h / 2), mx - (rm.x + rm.w / 2)) });
  }
  const doorMid = doors.map(d => ({ x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 }));
  for (const [room, segs] of ringOf) {
    segs.sort((p, q) => p.ang - q.ang);
    const total = segs.reduce((t, q) => t + q.len, 0), k = Math.max(2, Math.round(total / ROUND_GAP)), step = total / k;
    let acc = 0; const at = segs.map(q => { const c = acc + q.len / 2; acc += q.len; return c; });
    const used = new Set();
    for (let i = 0; i < k; i++) {
      const want = (i + 0.5) * step, order = segs.map((q, j) => j).sort((p, q) => Math.abs(at[p] - want) - Math.abs(at[q] - want));
      for (const j of order.slice(0, 6)) {
        const q = segs[j]; if (used.has(j) || used.has(j - 1) || used.has(j + 1)) continue;
        if (doorMid.some(d => Math.hypot(d.x - q.mx, d.y - q.my) < 1.6) || hits(Math.floor(q.ix), Math.floor(q.iy))) continue;
        used.add(j); out.push({ dir: "d", x1: q.w.x1, y1: q.w.y1, x2: q.w.x2, y2: q.w.y2, room, ring: q.w }); break;
      }
    }
  }
  for (const win of out) if (win.ring) { const i = walls.indexOf(win.ring); if (i >= 0) walls.splice(i, 1); else win.skip = true; delete win.ring; win.done = true; }
  // cut each window out of its wall
  for (const win of out) {
    if (win.done) { delete win.done; continue; }
    const line = win.dir === "h" ? win.y1 : win.x1, a = win.dir === "h" ? win.x1 : win.y1;
    const i = walls.findIndex(w => w.dir === win.dir && (win.dir === "h" ? w.y1 === line && Math.min(w.x1, w.x2) <= a && Math.max(w.x1, w.x2) >= a + 1 : w.x1 === line && Math.min(w.y1, w.y2) <= a && Math.max(w.y1, w.y2) >= a + 1));
    if (i < 0) { win.skip = true; continue; }
    const w = walls[i], lo = win.dir === "h" ? Math.min(w.x1, w.x2) : Math.min(w.y1, w.y2), hi = win.dir === "h" ? Math.max(w.x1, w.x2) : Math.max(w.y1, w.y2);
    const piece = (p, q) => (win.dir === "h" ? { ...w, x1: p, x2: q } : { ...w, y1: p, y2: q });
    walls.splice(i, 1, ...[[lo, a], [a + 1, hi]].filter(([p, q]) => q - p > 1e-6).map(([p, q]) => piece(p, q)));
  }
  return out.filter(w => !w.skip);
}

/** A cave dungeon (every room a cave): instead of joining passages to rooms piece by piece, the floor of the whole map is one blob and the wall is its single outline. No stray walls, no gaps, no doors. */
function caveUnion(L, seed, rings, o) {
  const F = 8, { cols, rows, rooms, type } = L, W = cols * F + 1, H = rows * F + 1;
  let m = new Float32Array(W * H);
  const mark = (x, y, v = 1) => { const i = Math.round(x * F), j = Math.round(y * F); if (i >= 0 && j >= 0 && i < W && j < H) m[j * W + i] = v; };
  const polyOf = r => r.poly ?? [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];
  for (const r of rooms) { const pg = polyOf(r); for (let y = Math.floor(r.y * F); y <= (r.y + r.h) * F; y++) for (let x = Math.floor(r.x * F); x <= (r.x + r.w) * F; x++) if (pointInPoly(pg, x / F, y / F)) m[y * W + x] = 1; }
  // the stairs and both their landings are cut out of the rock (half a square more all round, so the rough wall stays clear of them),
  // so a token can always step on at the bottom going up and at the top going down
  for (const st of L.slots.filter(q => q.kind === "stairs" && q.along)) {
    const g = stairGeoOf(st); if (!g) continue;
    for (const [x0, y0, x1, y1] of [...g.shapes, g.landLow, g.landHigh]) {
      for (let y = Math.max(0, Math.floor((y0 - 0.5) * F)); y <= Math.min(H - 1, Math.ceil((y1 + 0.5) * F)); y++) for (let x = Math.max(0, Math.floor((x0 - 0.5) * F)); x <= Math.min(W - 1, Math.ceil((x1 + 0.5) * F)); x++) m[y * W + x] = 1;
      for (let y = Math.max(0, Math.floor(y0 + 0.05)); y <= Math.min(rows - 1, Math.floor(y1 - 0.05)); y++) for (let x = Math.max(0, Math.floor(x0 + 0.05)); x <= Math.min(cols - 1, Math.floor(x1 - 0.05)); x++) if (!type[y * cols + x]) type[y * cols + x] = 2;
    }
  }
  const roomAtPt = (x, y) => rooms.find(r => pointInPoly(polyOf(r), x, y));
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    if (type[cy * cols + cx] !== 2) continue;
    for (let y = cy * F; y <= (cy + 1) * F; y++) for (let x = cx * F; x <= (cx + 1) * F; x++) m[y * W + x] = 1;
    // a passage that ends at a room's square: run a mouth in to the round outline
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || type[ny * cols + nx] !== 1) continue;
      const r = rooms[L.roomAt[ny * cols + nx]]; if (!r?.poly) continue;
      const tx = (r.lab ?? { x: r.x + r.w / 2, y: r.y + r.h / 2 }), px = cx + 0.5, py = cy + 0.5, len = Math.hypot(tx.x - px, tx.y - py) || 1;
      for (let t = 0; t < len; t += 0.05) {
        const x = px + ((tx.x - px) * t) / len, y = py + ((tx.y - py) * t) / len;
        for (let q = -0.5; q <= 0.5; q += 0.0625) mark(dx ? x : x + q, dx ? y + q : y);
        if (pointInPoly(r.poly, x, y)) break;
      }
    }
  }
  // soften the blob, then roughen it with smooth noise
  const R = Math.round(F * 0.4), box = (src, horiz) => {
    const out = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let sum = 0, n = 0; for (let k = -R; k <= R; k++) { const a = horiz ? i + k : i, b = horiz ? j : j + k; if (a >= 0 && b >= 0 && a < W && b < H) sum += src[b * W + a]; n++; } out[j * W + i] = sum / n; }
    return out;
  };
  m = box(box(m, true), false);
  const lat = (gx, gy, sc) => hash01(`${seed}:cu:${sc}:${gx}:${gy}`);
  const noise = (x, y, sc) => { const u = x / sc, v = y / sc, gx = Math.floor(u), gy = Math.floor(v), fx = u - gx, fy = v - gy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy); const a = lat(gx, gy, sc), b = lat(gx + 1, gy, sc), c = lat(gx, gy + 1, sc), d = lat(gx + 1, gy + 1, sc); return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
  const nz = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) nz[j * W + i] = m[j * W + i] - 0.5 + ((noise(i / F, j / F, 1.1) * 0.65 + noise(i / F, j / F, 0.5) * 0.35) - 0.5) * 0.7;
  // the rough edge must never pinch a passage shut: keep a clear core (two thirds of a square wide) from each passage square to the next
  // and on into the rooms it joins
  const core = (x1, y1, x2, y2, rad = 0.34) => {
    const i0 = Math.max(0, Math.floor((Math.min(x1, x2) - rad) * F)), i1 = Math.min(W - 1, Math.ceil((Math.max(x1, x2) + rad) * F));
    const j0 = Math.max(0, Math.floor((Math.min(y1, y2) - rad) * F)), j1 = Math.min(H - 1, Math.ceil((Math.max(y1, y2) + rad) * F));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (segDist(i / F, j / F, x1, y1, x2, y2) <= rad && nz[j * W + i] < 0.12) nz[j * W + i] = 0.12;
  };
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    if (type[cy * cols + cx] !== 2) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy; if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const t = type[ny * cols + nx];
      if (t === 2 && (dx > 0 || dy > 0)) core(cx + 0.5, cy + 0.5, nx + 0.5, ny + 0.5);
      else if (t === 1) { const r = rooms[L.roomAt[ny * cols + nx]], tx = r?.lab ?? (r ? { x: r.x + r.w / 2, y: r.y + r.h / 2 } : null); if (tx) { const len = Math.hypot(tx.x - cx - 0.5, tx.y - cy - 0.5) || 1, k = Math.min(1, 2.5 / len); core(cx + 0.5, cy + 0.5, cx + 0.5 + (tx.x - cx - 0.5) * k, cy + 0.5 + (tx.y - cy - 0.5) * k); } }
    }
  }
  // marching squares on the field nz (inside where > 0)
  const segs = [], P = (i, j, i2, j2) => { const a = nz[j * W + i], b = nz[j2 * W + i2], t = a / (a - b); return { x: (i + (i2 - i) * t) / F, y: (j + (j2 - j) * t) / F }; };
  for (let j = 0; j < H - 1; j++) for (let i = 0; i < W - 1; i++) {
    const v0 = nz[j * W + i] > 0, v1 = nz[j * W + i + 1] > 0, v2 = nz[(j + 1) * W + i + 1] > 0, v3 = nz[(j + 1) * W + i] > 0, c = (v0 ? 1 : 0) | (v1 ? 2 : 0) | (v2 ? 4 : 0) | (v3 ? 8 : 0);
    if (c === 0 || c === 15) continue;
    const T = () => P(i, j, i + 1, j), Rr = () => P(i + 1, j, i + 1, j + 1), B = () => P(i, j + 1, i + 1, j + 1), Lf = () => P(i, j, i, j + 1);
    const add = (a, b) => segs.push([a, b]);
    switch (c) { case 1: case 14: add(Lf(), T()); break; case 2: case 13: add(T(), Rr()); break; case 3: case 12: add(Lf(), Rr()); break; case 4: case 11: add(Rr(), B()); break; case 6: case 9: add(T(), B()); break; case 7: case 8: add(Lf(), B()); break;
      case 5: add(Lf(), T()); add(Rr(), B()); break; case 10: add(T(), Rr()); add(Lf(), B()); break; }
  }
  // join the segments into loops
  const key = p => `${Math.round(p.x * 1000)},${Math.round(p.y * 1000)}`, ends = new Map();
  segs.forEach((sg, k) => { for (const e of sg) { const kk = key(e); if (!ends.has(kk)) ends.set(kk, []); ends.get(kk).push(k); } });
  const used = new Uint8Array(segs.length), loops = [];
  for (let k = 0; k < segs.length; k++) {
    if (used[k]) continue; used[k] = 1;
    const pts = [segs[k][0], segs[k][1]]; let cur = segs[k][1];
    for (;;) { const nxt = (ends.get(key(cur)) ?? []).find(q => !used[q]); if (nxt === undefined) break; used[nxt] = 1; const sg = segs[nxt]; cur = key(sg[0]) === key(cur) ? sg[1] : sg[0]; pts.push(cur); }
    pts.pop(); if (pts.length >= 6) loops.push(pts);
  }
  const area = p => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
  const simplify = (pts, tol) => { // Douglas-Peucker on a closed ring (split at the two farthest apart points)
    const dp = (a, b, out) => { let bi = -1, bd = tol; for (let i = a + 1; i < b; i++) { const d = segDist(pts[i].x, pts[i].y, pts[a].x, pts[a].y, pts[b % pts.length].x, pts[b % pts.length].y); if (d > bd) { bd = d; bi = i; } } if (bi < 0) return; dp(a, bi, out); out.push(bi); dp(bi, b, out); };
    const n = pts.length, h = Math.floor(n / 2), keep = [0]; dp(0, h, keep); keep.push(h); dp(h, n, keep);
    return keep.map(i => pts[i]);
  };
  const floorLoops = [], walls = [];
  for (let lp of loops) {
    if (area(lp) < 0.6) continue;
    lp = simplify(lp, 0.03);
    for (let i = 0; i < lp.length; i++) { const a = lp[i], b = lp[(i + 1) % lp.length]; if (Math.hypot(b.x - a.x, b.y - a.y) > 0.01) walls.push({ dir: "d", x1: r2(a.x), y1: r2(a.y), x2: r2(b.x), y2: r2(b.y), owner: "c0" }); }
    floorLoops.push(lp.map(q => ({ x: r2(q.x), y: r2(q.y) })));
  }
  const caveCell = new Uint8Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) if (type[i] === 2) caveCell[i] = 1;
  L.walls = walls; L.doors = [];
  // prop spots again, against the real outline: wall spots are moved onto the nearest wall, corners (there are none in a cave) dropped
  const sl = makeSlots({ rooms, rings, type, roomAt: L.roomAt, cols, rows, doors: [], seed: String(seed), stairs: stackDirs(o).length || (o.layout === "house" ? 0 : o.stairs | 0), dirs: stackDirs(o), anchors: o.layout === "house" ? [] : stairAnchors(seed, o), walls, purposeSet: KITS.has(o.buildingType) && (!o.purposeSet || o.purposeSet === "mixed") ? o.buildingType : o.purposeSet, floor: o.floor | 0, floors: o.floors | 0, basements: o.basements | 0, stairOf: fl => stairTypeFor(o, fl) });
  // the stairs stay exactly where they were when the rock was cut away round them (placed again, they could land in uncut rock)
  const keptStairs = L.slots.filter(q => q.kind === "stairs" && q.along);
  L.slots = [];
  // a spot moved onto the wall must not end up on the stairs or a landing
  const stairParts = keptStairs.flatMap(q => { const g = stairGeoOf(q); return g ? [...g.shapes, g.landLow, g.landHigh] : []; });
  for (const s0 of [...keptStairs, ...sl.filter(q => !(q.kind === "stairs" && q.along))]) {
    if (s0.kind === "corner") continue;
    // stairs keep the spot the grid gave them: their Change Level area, railings and landings are square to the grid, so the picture must be too
    if (s0.mode === "wall" && !(s0.kind === "stairs" && s0.along)) {
      const w = nearestWall(walls, s0.ax, s0.ay, 0.9, [s0.nx, s0.ny]); if (!w) continue; Object.assign(s0, { ax: w.ax, ay: w.ay, nx: w.nx, ny: w.ny, rot: w.rot }); s0.key = `${s0.mode}:${r2(s0.ax)},${r2(s0.ay)}`;
      if (s0.kind !== "light" && stairParts.some(([x0, y0, x1, y1]) => s0.ax > x0 - 0.3 && s0.ax < x1 + 0.3 && s0.ay > y0 - 0.3 && s0.ay < y1 + 0.3)) continue;
    }
    s0.id = L.slots.length; L.slots.push(s0);
  }
  L.floorExt = [{ owner: "c" + Math.max(0, L.corrAt.find(v => v >= 0) ?? 0), loops: floorLoops }]; L.caveCell = caveCell; L.union = true;
}

/** The biggest axis-aligned rectangle of whole squares that fits inside a shaped room. */
// the points of a square that must be inside a shaped room; a ship's hull runs exactly along the edge of its outer squares, so there they are taken a hair inside
const CELL_PTS = [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0.5]], CELL_PTS_IN = [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98], [0.5, 0.5]];
function inscribedRect(r) {
  const P = r.ship ? CELL_PTS_IN : CELL_PTS, inside = (x, y) => P.every(([a, b]) => pointInPoly(r.poly, x + a, y + b));
  const g = []; for (let y = 0; y < r.h; y++) { g.push([]); for (let x = 0; x < r.w; x++) g[y].push(inside(r.x + x, r.y + y)); }
  let best = null;
  for (let y0 = 0; y0 < r.h; y0++) for (let x0 = 0; x0 < r.w; x0++) for (let y1 = y0; y1 < r.h; y1++) for (let x1 = x0; x1 < r.w; x1++) {
    let ok = true;
    for (let y = y0; y <= y1 && ok; y++) for (let x = x0; x <= x1; x++) if (!g[y][x]) { ok = false; break; }
    if (!ok) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, sc = w * h - Math.abs(w - h) * 0.1;
    if (!best || sc > best.sc) best = { x: r.x + x0, y: r.y + y0, w, h, sc };
  }
  return best;
}

const deg = (nx, ny) => ((Math.round((Math.atan2(-nx, ny) * 180) / Math.PI) % 360) + 360) % 360;

/** Where props can go. Each slot has an anchor point (in cells) and how to push the prop away from the wall. */
/** The wall nearest to a point (within a cell), as a spot a wall light can be fixed to: where it touches the wall and which way is into the room. */
function nearestWall(walls, x, y, maxD = 1.0, hint = null) {
  let best = null;
  for (const w of walls ?? []) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1, l2 = dx * dx + dy * dy; if (l2 < 1e-6) continue;
    const t = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / l2)), px = w.x1 + dx * t, py = w.y1 + dy * t, d = Math.hypot(px - x, py - y);
    if (d < maxD && (!best || d < best.d)) { const l = Math.sqrt(l2); let nx = -dy / l, ny = dx / l; const side = hint ? nx * hint[0] + ny * hint[1] : nx * (x - px) + ny * (y - py); if (side < 0) { nx = -nx; ny = -ny; } best = { d, ax: r2(px), ay: r2(py), nx, ny, rot: deg(nx, ny) }; }
  }
  return best ? { ax: best.ax, ay: best.ay, nx: best.nx, ny: best.ny, rot: best.rot } : null;
}

/** where a stairs spot's stairs and landings are (null for older, non-along stairs) */
const stairGeoOf = q => {
  if (!q?.along || !q.fit) return null;
  const n = [q.nx || 0, q.ny || 0], cx = q.mode === "free" ? q.ax : q.ax + n[0] * q.fit.h / 2, cy = q.mode === "free" ? q.ay : q.ay + n[1] * q.fit.h / 2;
  return stairGeometry(q.stairType ?? "straight", q.fit.w, q.fit.h, cx, cy, q.rot);
};
const boxesMeet = (a, b) => a[0] < b[2] - 0.05 && a[2] > b[0] + 0.05 && a[1] < b[3] - 0.05 && a[3] > b[1] + 0.05;

/** Move doors off the stairs (and their landing) that this level must have where the level next to it put them. Changes doors and walls. */
function keepDoorsOffStairs({ doors, walls, anchors, cols, rows, type, roomAt, corrAt }) {
  const keepOff = [];
  for (const a of anchors) {
    const sl = a.slot; if (!sl?.along || !sl.fit) continue;
    const n = [sl.nx || 0, sl.ny || 0], cx = sl.mode === "free" ? sl.ax : sl.ax + n[0] * sl.fit.h / 2, cy = sl.mode === "free" ? sl.ay : sl.ay + n[1] * sl.fit.h / 2;
    const g = stairGeometry(sl.stairType ?? "straight", sl.fit.w, sl.fit.h, cx, cy, sl.rot);
    keepOff.push(...g.shapes, a.dir === "down" ? g.landHigh : g.landLow); // on this level: the stairs, and the landing people step off onto
  }
  if (!keepOff.length) return;
  const area = (x, y) => { if (x < 0 || y < 0 || x >= cols || y >= rows) return null; const i = y * cols + x; return type[i] === 2 ? "c" + corrAt[i] : type[i] ? "r" + roomAt[i] : null; };
  const cellsOf = (d, k = 0) => { const out = []; if (d.dir === "h") for (let x = d.x1 + k; x < d.x2 + k; x++) out.push([x, d.y1 - 1], [x, d.y1]); else for (let y = d.y1 + k; y < d.y2 + k; y++) out.push([d.x1 - 1, y], [d.x1, y]); return out; };
  const onStairs = cells => cells.some(([x, y]) => keepOff.some(([x0, y0, x1, y1]) => x + 1 > x0 + 0.05 && x < x1 - 0.05 && y + 1 > y0 + 0.05 && y < y1 - 0.05));
  for (const d of doors) {
    if ((d.dir !== "h" && d.dir !== "v") || !onStairs(cellsOf(d))) continue;
    const wasOpen = d.open; d.open = true; d.byStairs = true; // if it cannot move (a narrow passage that runs straight to the stairs), it stays a plain opening: nothing swings over the stairs
    const len = d.dir === "h" ? d.x2 - d.x1 : d.y2 - d.y1, at = d.dir === "h" ? d.x1 : d.y1, line = d.dir === "h" ? d.y1 : d.x1;
    const sides = [area(...cellsOf(d)[0]), area(...cellsOf(d)[1])];
    for (const k of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) {
      const cells = cellsOf(d, k);
      // the same two spaces on either side, all along the new opening
      if (cells.some(([x, y], i) => area(x, y) !== sides[i % 2]) || onStairs(cells)) continue;
      // it must be a wall now, in one run, and not right next to another door
      const w = walls.find(w => w.dir === d.dir && (d.dir === "h" ? w.y1 === line && w.x1 <= at + k && w.x2 >= at + k + len : w.x1 === line && w.y1 <= at + k && w.y2 >= at + k + len));
      if (!w || doors.some(o => o !== d && o.dir === d.dir && (d.dir === "h" ? o.y1 === line && o.x2 >= at + k - 1 && o.x1 <= at + k + len + 1 : o.x1 === line && o.y2 >= at + k - 1 && o.y1 <= at + k + len + 1))) continue;
      // open the wall where the door goes, close it where the door was
      const i = walls.indexOf(w), lo = d.dir === "h" ? w.x1 : w.y1, hi = d.dir === "h" ? w.x2 : w.y2, part = (a, b) => d.dir === "h" ? { ...w, x1: a, x2: b } : { ...w, y1: a, y2: b };
      walls.splice(i, 1, ...[part(lo, at + k), part(at + k + len, hi)].filter(p => (d.dir === "h" ? p.x2 - p.x1 : p.y2 - p.y1) > 0));
      walls.push(d.dir === "h" ? { dir: "h", x1: at, y1: line, x2: at + len, y2: line, owner: w.owner } : { dir: "v", x1: line, y1: at, x2: line, y2: at + len, owner: w.owner });
      if (d.dir === "h") { d.x1 += k; d.x2 += k; } else { d.y1 += k; d.y2 += k; }
      d.open = wasOpen; delete d.byStairs; break;
    }
  }
}

function makeSlots({ towerSides = null, rooms, rings, type, roomAt, cols, rows, doors, seed, stairs = 0, walls = [], purposeSet = "mixed", floor = 0, floors = 1, basements = 0, dirs = [], anchors = [], stairOf = () => "straight" }) {
  const SR = rng(`${seed}:slots`);
  const keep = new Set(); // cells next to a door must stay free
  const doorCell = new Set(); // the squares on either side of a doorway: no stair landing may be one of them
  const doorAt = (x, y) => doorCell.has(`${x},${y}`);
  const doorMid = [];
  for (const d of doors) {
    const mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
    doorMid.push([mx, my]);
    const cells = d.dir === "h" ? [[d.x1, d.y1 - 1], [d.x1, d.y1]] : d.dir === "v" ? [[d.x1 - 1, d.y1], [d.x1, d.y1]] : [[Math.floor(mx), Math.floor(my)]];
    // (only on the door's own side of the wall: a door in the next room leaves this room's wall free)
    const own = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows ? roomAt[y * cols + x] : -2;
    for (const [cx, cy] of cells) { doorCell.add(`${cx},${cy}`); for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (own(cx + dx, cy + dy) === own(cx, cy)) keep.add(`${cx + dx},${cy + dy}`); }
  }
  const nearDoor = (x, y, d = 1.4) => doorMid.some(([mx, my]) => Math.hypot(mx - x, my - y) < d);
  const slots = [], pool = new Map(), made = new Map(); // made: how many rooms already got each purpose // pool: a purposed room's wall spots, used only to place stairs
  const add = s => slots.push({ id: slots.length, key: `${s.mode}:${r2(s.ax)},${r2(s.ay)}`, ...s });
  /**
   * A round room is furnished in the biggest square inside it; this spreads that square out to fill the circle (the same arrangement,
   * further apart toward the wall) and stands whatever was against the square's sides flat against the round wall, facing the
   * middle, as furniture stands in a round tower. Then a few torches go on the wall. Nothing ends up in front of a door.
   */
  const roundOut = (r, box, from) => {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, Rw = Math.min(r.w, r.h) / 2 - 0.12, half = Math.min(box.w, box.h) / 2, bx = box.x + box.w / 2, by = box.y + box.h / 2;
    const rho = Rw - 0.25, SIDE = { 0: "N", 90: "E", 180: "S", 270: "W" };
    const doorMid = (doors ?? []).filter(d => d.dir === "d" || d.exit).map(d => ({ x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2 }));
    const put = [];
    for (let i = slots.length - 1; i >= from; i--) {
      const q = slots[i]; if (q.room !== r.id && q.room !== undefined) continue;
      const rot = (((Math.round(q.rot || 0) % 360) + 360) % 360), side = SIDE[rot], dep = q.fit?.h ?? 0.8, wid = q.fit?.w ?? 0.8;
      const back = side === "N" ? q.ay - dep / 2 - box.y : side === "S" ? box.y + box.h - (q.ay + dep / 2) : side === "W" ? q.ax - dep / 2 - box.x : side === "E" ? box.x + box.w - (q.ax + dep / 2) : 9;
      const u = Math.max(-1, Math.min(1, (q.ax - bx) / half)), v = Math.max(-1, Math.min(1, (q.ay - by) / half));
      let x = cx + rho * u * Math.sqrt(1 - (v * v) / 2), y = cy + rho * v * Math.sqrt(1 - (u * u) / 2);
      if (q.mode === "free" && back < 0.45 && q.kind !== "stairs") { // against the wall: flat to the curve, its back corners just inside it
        const th = Math.atan2(y - cy, x - cx), d = Math.sqrt(Math.max(0, Rw * Rw - (wid / 2) ** 2)) - dep / 2 - 0.05;
        x = cx + d * Math.cos(th); y = cy + d * Math.sin(th);
        q.rot = Math.round((th * 180 / Math.PI + 90) * 10) / 10; q.radial = true;
      }
      if (doorMid.some(m => Math.hypot(m.x - x, m.y - y) < 1.8)) { slots.splice(i, 1); continue; }
      q.ax = r2(x); q.ay = r2(y); q.key = `${q.mode}:${q.ax},${q.ay}`;
      put.push(q);
    }
    // two things the spreading pushed onto each other: the later one goes
    for (let i = slots.length - 1; i >= from; i--) {
      const q = slots[i]; if (!q.fit || q.kind === "tabletop") continue;
      if (slots.some((o, j) => j >= from && j < i && o.fit && o.kind !== "tabletop" && Math.hypot(o.ax - q.ax, o.ay - q.ay) < Math.min(Math.max(o.fit.w, o.fit.h), Math.max(q.fit.w, q.fit.h)) * 0.55)) slots.splice(i, 1);
    }
    // a round room with nothing in the middle (most rooms are furnished along their walls) gets a rug there, so the floor is not bare
    if (!slots.slice(from).some(q => q.mode === "free" && q.kind !== "light" && Math.hypot(q.ax - cx, q.ay - cy) < Math.max(2, Rw * 0.4))) {
      const R2 = rng(`${seed}:centre:${r.id}:${floor}`), w = Math.min(4, Math.round(Rw * 0.7 * 2) / 2), h = Math.max(2, Math.round(w * 0.7 * 2) / 2);
      add({ room: r.id, kind: "rug", mode: "free", ax: r2(cx), ay: r2(cy), nx: 0, ny: 0, rot: R2() < 0.5 ? 0 : 90, fit: { w, h } });
    }
    // torches round the wall, clear of the door
    const n = Math.max(4, Math.round(Rw * 2 * Math.PI / 7));
    for (let k = 0; k < n; k++) {
      const th = (k + 0.5) * 2 * Math.PI / n, ax = cx + (Rw + 0.12) * Math.cos(th), ay = cy + (Rw + 0.12) * Math.sin(th);
      if (doorMid.some(m => Math.hypot(m.x - ax, m.y - ay) < 1.6)) continue;
      add({ room: r.id, kind: "light", mode: "wall", ax: r2(ax), ay: r2(ay), nx: r2(-Math.cos(th)), ny: r2(-Math.sin(th)), rot: Math.round(th * 180 / Math.PI + 90), fit: { w: 0.4, h: 0.5 } });
    }
    // the wall between them: the theme's wall things (crates, barrels, chests...) every couple of squares where nothing else stands
    const taken = slots.slice(from).filter(q => q.mode === "free" && q.kind !== "tabletop" && q.kind !== "light"), spots = Math.round(Rw * 2 * Math.PI / 2.3);
    for (let k = 0; k < spots; k++) {
      const th = (k + 0.25) * 2 * Math.PI / spots, x = cx + (Rw - 0.55) * Math.cos(th), y = cy + (Rw - 0.55) * Math.sin(th);
      if (doorMid.some(m => Math.hypot(m.x - x, m.y - y) < 2)) continue;
      if (taken.some(q => Math.hypot(q.ax - x, q.ay - y) < 0.7 + Math.max(q.fit?.w ?? 0.6, q.fit?.h ?? 0.6) / 2)) continue;
      add({ room: r.id, kind: "wall", mode: "wall", ax: r2(cx + Rw * Math.cos(th)), ay: r2(cy + Rw * Math.sin(th)), nx: r2(-Math.cos(th)), ny: r2(-Math.sin(th)), rot: Math.round(th * 180 / Math.PI + 90), ring: true });
    }
    slots.forEach((q, i) => (q.id = i));
  };
  for (const r of rooms) {
    const R = rng(`${seed}:scatter:${r.id}`);
    const free = (x, y) => !keep.has(`${x},${y}`);
    // a rectangular room with a purpose gets the layout for that purpose; its ordinary wall spots are kept only to place stairs
    r.purposeUsed = "general"; const startIdx = slots.length;
    {
      // a shaped room is furnished inside the biggest plain rectangle that fits in it
      const box = !r.poly ? ownBox(r) : r.shape === "cave" ? null : inscribedRect(r);
      const cellIn = (x, y) => !r.poly || (r.ship ? CELL_PTS_IN : CELL_PTS).every(([a, b]) => pointInPoly(r.poly, x + a, y + b));
      // the side of the room its outside door is on (the front door of a shop, an inn's common room...), if it has one
      const entryOf = R => { for (const d of doors) if (d.exit && d.rooms && (d.dir === "h" || d.dir === "v")) { const k = d.rooms.indexOf(R.id); if (k >= 0) return d.dir === "h" ? (k ? "N" : "S") : (k ? "W" : "E"); } return null; };
      const ownsFoot = q => { if (!q.fit || q.kind === "light") return true; const t = Math.round(((q.rot || 0) % 180 + 180) % 180) === 90, w = t ? q.fit.h : q.fit.w, h = t ? q.fit.w : q.fit.h;
        for (let y = Math.floor(q.ay - h / 2 + 0.1); y <= Math.floor(q.ay + h / 2 - 0.1); y++) for (let x = Math.floor(q.ax - w / 2 + 0.1); x <= Math.floor(q.ax + w / 2 - 0.1); x++) if (!(x >= 0 && y >= 0 && x < cols && y < rows && roomAt[y * cols + x] === r.id)) return false;
        return true; };
      const fitBox = r.cut ? mainRect(r) : box; // (an L-shaped room must suit the purpose in its main part)
      let pu = !box ? "general" : r.purpose && r.purpose !== "auto" ? r.purpose : r.hint && PURPOSES[r.hint] ? r.hint : autoPurpose(fitBox, purposeSet, rng(`${seed}:purpose:${r.id}${r.repick ? ":" + r.repick : ""}`), made);
      if (box && pu !== "general" && roomFits(fitBox.w, fitBox.h, pu)) {
        r.purposeUsed = pu; made.set(pu, (made.get(pu) ?? 0) + 1);
        const pr = { id: r.id, x: box.x, y: box.y, w: box.w, h: box.h };
        for (const s0 of furnishRoom(pu, pr, (x, y) => !free(x, y) || !(x >= 0 && y >= 0 && x < cols && y < rows && roomAt[y * cols + x] === r.id) || !cellIn(x, y), rng(`${seed}:furnish:${r.id}:${r.shuffle ?? 0}${floor ? `:f${floor}` : ""}`), { lights: !r.poly, floor, floors: Math.max(1, floors), basements, stairOf, doorAt, entry: entryOf(r), ship: r.ship, shipRoom: r.ship ? { x: r.x, y: r.y, w: r.w, h: r.h } : null })) if (!(r.add || r.cut) || ownsFoot(s0)) add(s0); // (in an L-shaped room nothing may lie across the corner's wall)
        if (r.shape === "round") roundOut(r, box, startIdx);
      }
    }
    const oldStart = slots.length;
    const mine = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && roomAt[y * cols + x] === r.id;
    if (!r.poly) {
      // along the walls, every other cell (a cell counts when its side faces outside the room)
      const sides = [
        { name: "N", rot: 0, n: [0, 1], d: [0, -1], t: [1, 0], anchor: c => [c[0] + 0.5, c[1]] },
        { name: "S", rot: 180, n: [0, -1], d: [0, 1], t: [1, 0], anchor: c => [c[0] + 0.5, c[1] + 1] },
        { name: "W", rot: 270, n: [1, 0], d: [-1, 0], t: [0, 1], anchor: c => [c[0], c[1] + 0.5] },
        { name: "E", rot: 90, n: [-1, 0], d: [1, 0], t: [0, 1], anchor: c => [c[0] + 1, c[1] + 0.5] }
      ];
      const exposed = (x, y, sd) => mine(x, y) && !mine(x + sd.d[0], y + sd.d[1]);
      for (const sd of sides) {
        for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
          if (!exposed(xx, yy, sd)) continue;
          if (!exposed(xx - sd.t[0], yy - sd.t[1], sd) || !exposed(xx + sd.t[0], yy + sd.t[1], sd)) continue;
          const i = (sd.t[0] ? xx - r.x : yy - r.y);
          if (i % 2 === 0 || !free(xx, yy)) continue;
          const [ax, ay] = sd.anchor([xx, yy]);
          add({ room: r.id, kind: "wall", mode: "wall", ax, ay, nx: sd.n[0], ny: sd.n[1], rot: sd.rot, side: sd.name });
        }
      }
      for (const [dx, dy, rot] of [[-1, -1, 0], [1, -1, 0], [-1, 1, 180], [1, 1, 180]]) {
        for (let yy = r.y; yy < r.y + r.h; yy++) for (let xx = r.x; xx < r.x + r.w; xx++) {
          if (!mine(xx, yy) || mine(xx + dx, yy) || mine(xx, yy + dy) || !free(xx, yy)) continue;
          const sx = -dx, sy = -dy;
          add({ room: r.id, kind: "corner", mode: "corner", ax: sx > 0 ? xx : xx + 1, ay: sy > 0 ? yy : yy + 1, nx: sx, ny: sy, rot });
        }
      }
    } else {
      const ring = rings.get(r.id), poly = r.poly, n = ring.length;
      const inwardOf = (a, b) => {
        const l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        return pointInPoly(poly, mx - uy * 0.15, my + ux * 0.15) ? [-uy, ux] : [uy, -ux];
      };
      const sharp = ring.map((v, i) => { const p = ring[(i + n - 1) % n], q = ring[(i + 1) % n]; const a1 = Math.atan2(v.y - p.y, v.x - p.x), a2 = Math.atan2(q.y - v.y, q.x - v.x); let d = Math.abs(a2 - a1); if (d > Math.PI) d = 2 * Math.PI - d; return d > 0.9; });
      // chains of open outline, one prop spot about every two cells along the arc
      const start = ring.findIndex((v, i) => ring[(i + n - 1) % n].gap && !v.gap);
      const open = ring.some(v => v.gap);
      const first = open ? (start < 0 ? 0 : start) : 0;
      let i = first, count = 0, along = 1.0;
      while (count < n) {
        const a = ring[i], b = ring[(i + 1) % n];
        if (a.gap) { along = 1.0; i = (i + 1) % n; count++; continue; }
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 1e-6) {
          const [nx, ny] = inwardOf(a, b);
          while (along <= len + 1e-6) {
            const t = along / len, px = a.x + (b.x - a.x) * t, py = a.y + (b.y - a.y) * t;
            const nearSharp = ring.some((v, k) => sharp[k] && Math.hypot(v.x - px, v.y - py) < 0.8);
            if (!nearSharp && !nearDoor(px, py)) add({ room: r.id, kind: "wall", mode: "wall", ax: px, ay: py, nx, ny, rot: deg(nx, ny), side: Math.abs(ny) >= Math.abs(nx) ? (ny > 0 ? "N" : "S") : nx > 0 ? "W" : "E" });
            along += 2;
          }
          along -= len;
        }
        i = (i + 1) % n; count++;
      }
      // corners: square corners that point into the room
      ring.forEach((v, k) => {
        const p = ring[(k + n - 1) % n], q = ring[(k + 1) % n];
        if (p.gap || v.gap) return;
        const e1x = v.x - p.x, e1y = v.y - p.y, e2x = q.x - v.x, e2y = q.y - v.y;
        const axis = (x, y) => Math.abs(x) < 1e-6 || Math.abs(y) < 1e-6;
        if (!axis(e1x, e1y) || !axis(e2x, e2y) || Math.hypot(e1x, e1y) < 1.2 || Math.hypot(e2x, e2y) < 1.2) return;
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
          if (pointInPoly(poly, v.x + sx * 0.3, v.y + sy * 0.3) && !pointInPoly(poly, v.x - sx * 0.3, v.y + sy * 0.3) && !pointInPoly(poly, v.x + sx * 0.3, v.y - sy * 0.3) && !nearDoor(v.x, v.y)) {
            add({ room: r.id, kind: "corner", mode: "corner", ax: v.x, ay: v.y, nx: sx, ny: sy, rot: sy > 0 ? 0 : 180 });
          }
        }
      });
    }
    const mr = r.poly ? r : mainRect(r); // (an L-shaped room: the middle of its main part, clear of the corner it gave away)
    const cen = r.poly ? centroid(r.poly) : { x: mr.x + mr.w / 2, y: mr.y + mr.h / 2 };
    const okCentre = r.poly ? pointInPoly(r.poly, cen.x, cen.y) && distToPoly(r.poly, cen.x, cen.y) >= 1.2 : [-1, 0].every(j => [-1, 0].every(i => mine(Math.floor(cen.x + i), Math.floor(cen.y + j))));
    if (mr.w >= 5 && mr.h >= 5 && okCentre) add({ room: r.id, kind: "centre", mode: "centre", ax: cen.x, ay: cen.y, nx: 0, ny: 0, rot: 0 });
    for (let y = r.y + 2; y < r.y + r.h - 2; y++) for (let x = r.x + 2; x < r.x + r.w - 2; x++) {
      if (r.poly) { if (!pointInPoly(r.poly, x + 0.5, y + 0.5) || distToPoly(r.poly, x + 0.5, y + 0.5) < 2) continue; }
      else {
        let all = true;
        for (let j = -2; j <= 2 && all; j++) for (let i = -2; i <= 2 && all; i++) if (!mine(x + i, y + j)) all = false;
        if (!all) continue;
      }
      const nearCentre = Math.abs(x + 0.5 - cen.x) < 1 && Math.abs(y + 0.5 - cen.y) < 1;
      if (!nearCentre && free(x, y) && R() < 0.18) add({ room: r.id, kind: "scatter", mode: "centre", ax: x + 0.5, ay: y + 0.5, nx: 0, ny: 0, rot: R.int(0, 7) * 45, fx: cen.x, fy: cen.y });
    }
    if (r.purposeUsed !== "general") { pool.set(r.id, slots.splice(oldStart).filter(q => q.kind === "wall")); slots.forEach((q, i) => (q.id = i)); }
  }
  // stairs that must meet the stairs of the next level stand exactly where those do
  const doneDirs = new Set();
  for (const a of anchors) {
    const rid = roomAt[Math.floor(a.c.y) * cols + Math.floor(a.c.x)];
    if (rid === undefined || rid < 0) continue;
    const st = { id: slots.length, room: rid, kind: "stairs", ...a.slot, dir: a.dir, floor: floor + (a.dir === "up" ? 1 : -1) };
    st.key = `${st.mode}:${r2(st.ax)},${r2(st.ay)}`;
    // nothing may stand on the stairs or on either landing (a table from the room's own plan included)
    let keepOff = [];
    { const g = stairGeoOf(st); if (g) keepOff = [...g.shapes, g.landLow, g.landHigh]; }
    const onIt = o2 => keepOff.some(([x0, y0, x1, y1]) => o2.ax > x0 - 0.3 && o2.ax < x1 + 0.3 && o2.ay > y0 - 0.3 && o2.ay < y1 + 0.3);
    // a flight going the other way that would stand on these stairs or their landings, or have its landings on them, goes elsewhere
    const clash = o2 => { const g = stairGeoOf(o2); return !!g && [...g.shapes, g.landLow, g.landHigh].some(p => keepOff.some(q => boxesMeet(p, q))); };
    for (let k = slots.length - 1; k >= 0; k--) { const o2 = slots[k]; if ((o2.kind === "stairs" && (o2.dir === a.dir || clash(o2))) || (o2.room === rid && o2.kind !== "centre" && o2.kind !== "stairs" && Math.hypot(o2.ax - a.c.x, o2.ay - a.c.y) < 2.4) || (o2.kind !== "stairs" && o2.kind !== "light" && onIt(o2))) slots.splice(k, 1); }
    slots.push(st); slots.forEach((q, i) => (q.id = i)); doneDirs.add(a.dir);
  }
  dirs = dirs.filter(d => !doneDirs.has(d)); stairs = Math.max(0, stairs - doneDirs.size);
  if (dirs.length) { const have = new Set(slots.filter(q => q.kind === "stairs" && q.dir).map(q => q.dir)); dirs = dirs.filter(d => !have.has(d)); stairs = dirs.length; } // a stairwell that had no room for a flight: put it on a wall of the biggest room instead
  // stairs still to place (no stairwell, or no room in it): a wall spot, in the biggest room that has one where the stairs and both
  // landings are inside the room, out of doorways and clear of the other stairs and their landings
  const bySize = [...rooms].sort((a, b) => b.w * b.h - a.w * a.h);
  for (let si = 0; si < stairs; si++) {
    const dir = dirs[si];
    // on a plain wall there is room for a ladder or a spiral stair, but not for a grand, L or U stair (those need a stairwell)
    const ty0 = dir ? stairOf(dir === "up" ? floor : floor - 1) : "straight", ty = ty0 === "ladder" || ty0 === "spiral" ? ty0 : "straight";
    const fit = ty === "ladder" ? { w: 1, h: 1 } : ty === "spiral" ? { w: 2, h: 2 } : { w: 2.5, h: STAIRS.straight.depth };
    const taken = slots.filter(q => q.kind === "stairs"), busy = taken.flatMap(q => { const g = stairGeoOf(q); return g ? [...g.shapes, g.landLow, g.landHigh] : [[q.ax - 1.6, q.ay - 1.6, q.ax + 1.6, q.ay + 1.6]]; });
    let pick = null, last = null, slanted = null, best = null;
    // how bad a spot is, 0 = good: worst on other stairs or their landings, then a landing in a doorway, then off this room's floor
    const badness = (sl, rid) => {
      const n = [sl.nx || 0, sl.ny || 0], g = stairGeometry(ty, fit.w, fit.h, sl.ax + n[0] * fit.h / 2, sl.ay + n[1] * fit.h / 2, sl.rot);
      let v = 0;
      for (const p of [...g.shapes, g.landLow, g.landHigh]) {
        if (busy.some(q => boxesMeet(p, q))) v += 100;
        for (let y = Math.floor(p[1] + 0.05); y <= Math.floor(p[3] - 0.05); y++) for (let x = Math.floor(p[0] + 0.05); x <= Math.floor(p[2] - 0.05); x++)
          v += x < 0 || y < 0 || x >= cols || y >= rows || roomAt[y * cols + x] !== rid ? 1 : doorAt(x, y) ? 10 : 0;
      }
      return v;
    };
    for (const r of dir ? bySize : bySize.slice(si, si + 1)) {
      // only a wall square to the grid: the stairs, their landings, railings and the Change Level area are all square to it
      const all = (pool.has(r.id) ? pool.get(r.id) : slots.filter(sl => sl.room === r.id && sl.kind === "wall")).filter(sl => sl.kind === "wall");
      let cand = all.filter(sl => Math.abs((sl.rot || 0) - Math.round((sl.rot || 0) / 90) * 90) < 0.5);
      // a round tower: the side of the tower this floor's flight belongs on, then the others (see makeTowerPlan)
      const towerOrder = dir && r.shape === "round" ? towerSides?.[dir] : null;
      if (towerOrder) cand = towerOrder.map(sd => { const cx = r.x + r.w / 2, cy = r.y + r.h / 2, v = { N: [cx, r.y, 0, 1, 0], S: [cx, r.y + r.h, 0, -1, 180], W: [r.x, cy, 1, 0, 270], E: [r.x + r.w, cy, -1, 0, 90] }[sd];
        return { kind: "wall", mode: "wall", room: r.id, ax: v[0], ay: v[1], nx: v[2], ny: v[3], rot: v[4], key: `wall:${r2(v[0])},${r2(v[1])}`, _new: true }; });
      if (!cand.length) { if (all.length) slanted ??= { r, st: all[Math.floor(all.length / 2)] }; continue; }
      last ??= { r, st: cand[Math.floor(cand.length / 2)] };
      if (!dir) break;
      // the spots nearest the middle of the room first; then each slid along its wall by up to a square and a half
      const mid = (cand.length - 1) / 2, order = towerOrder ? cand : cand.map((c, i) => [c, Math.abs(i - mid)]).sort((p, q) => p[1] - q[1]).map(p => p[0]);
      for (const k of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
        for (const c of order) {
          const h = [Math.round(Math.cos((c.rot || 0) * Math.PI / 180)), Math.round(Math.sin((c.rot || 0) * Math.PI / 180))], at = { ax: c.ax + h[0] * k, ay: c.ay + h[1] * k };
          const v = badness({ ...c, ...at }, r.id);
          if (!best || v < best.v) best = { v, r, st: c, at };
          if (!v) break;
        }
        if (!best.v) break;
      }
      if (!best.v) break;
    }
    // nowhere quite right: the least bad spot (clear of the other stairs if at all possible), not just any
    if (best) { pick = best; if (best.at.ax !== best.st.ax || best.at.ay !== best.st.ay) { Object.assign(best.st, best.at); best.st.key = `${best.st.mode}:${r2(best.st.ax)},${r2(best.st.ay)}`; } }
    pick ??= last ?? slanted; if (!pick) continue;
    const { r, st } = pick;
    st.kind = "stairs"; st.along = true; st.fit = fit; // a flight along the wall
    const q90 = ((Math.round((st.rot || 0) / 90) * 90) % 360 + 360) % 360, back = ROT_N[q90][1] ? st.ay : st.ax;
    if (Math.abs((st.rot || 0) - Math.round((st.rot || 0) / 90) * 90) > 0.01 || Math.abs(back - Math.round(back)) > 0.02) {
      // no straight wall anywhere (a cave, a round room): the stairs still stand square to the grid, their back on the grid line
      // nearest the wall, where the flight and both landings are on the floor
      const rot = ((Math.round((st.rot || 0) / 90) * 90) % 360 + 360) % 360, n = ROT_N[rot], onFloor = ([x0, y0, x1, y1]) => {
        for (let y = Math.floor(y0 + 0.05); y <= Math.floor(y1 - 0.05); y++) for (let x = Math.floor(x0 + 0.05); x <= Math.floor(x1 - 0.05); x++) if (x < 0 || y < 0 || x >= cols || y >= rows || !(type[y * cols + x] > 0)) return false;
        return true;
      };
      const tries = [];
      for (const dn of [0, 1, -1, 2, -2]) for (const dt of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]) {
        const ax = n[0] ? Math.round(st.ax) + dn * n[0] : Math.round(st.ax * 2) / 2 + dt, ay = n[1] ? Math.round(st.ay) + dn * n[1] : Math.round(st.ay * 2) / 2 + dt;
        const g = stairGeometry(ty, fit.w, fit.h, ax + n[0] * fit.h / 2, ay + n[1] * fit.h / 2, rot);
        const parts = [...g.shapes, g.landLow, g.landHigh];
        // 0 = good; on the other stairs or their landings is worst, then off the floor
        tries.push({ ax, ay, v: parts.filter(p => busy.some(q => boxesMeet(p, q))).length * 100 + parts.filter(p => !onFloor(p)).length });
      }
      const best = tries.reduce((a, t) => (t.v < a.v ? t : a));
      Object.assign(st, { ax: best.ax, ay: best.ay, nx: n[0], ny: n[1], rot }); st.key = `${st.mode}:${r2(st.ax)},${r2(st.ay)}`;
    }
    if (dir) { st.dir = dir; st.floor = floor + (dir === "up" ? 1 : -1); st.stairType = ty; } // on a level in a stack: the first stairs go up (if there is a level above), the next go down
    if (pool.has(r.id) || st._new) { delete st._new; st.id = slots.length; slots.push(st); }
    // nothing may stand on the stairs or their landings, or crowd them
    const g = stairGeoOf(st), parts = g ? [...g.shapes, g.landLow, g.landHigh] : [];
    for (let k = slots.length - 1; k >= 0; k--) {
      const o2 = slots[k]; if (o2.kind === "stairs" || o2.kind === "light") continue;
      if (parts.some(([x0, y0, x1, y1]) => o2.ax > x0 - 0.3 && o2.ax < x1 + 0.3 && o2.ay > y0 - 0.3 && o2.ay < y1 + 0.3) || (o2.room === r.id && o2.kind !== "centre" && Math.hypot(o2.ax - st.ax - st.nx * 0.8, o2.ay - st.ay - st.ny * 0.8) < 2.1)) slots.splice(k, 1);
    }
    slots.forEach((q, i) => (q.id = i));
  }
  // corridors: one slot every fourth cell along the middle of the run (not on stairs or a landing that stand in a passage, as in a cave)
  const onStairs = slots.filter(q => q.kind === "stairs" && q.along).flatMap(q => { const g = stairGeoOf(q); return g ? [...g.shapes, g.landLow, g.landHigh] : []; });
  let n = 0;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (type[y * cols + x] === 2 && (n++ % 4 === 0) && !keep.has(`${x},${y}`) && !onStairs.some(([x0, y0, x1, y1]) => x + 1.3 > x0 && x - 0.3 < x1 && y + 1.3 > y0 && y - 0.3 < y1)) add({ room: -1, kind: "corridor", mode: "centre", ax: x + 0.5, ay: y + 0.5, nx: 0, ny: 0, rot: SR.int(0, 3) * 90, wm: nearestWall(walls, x + 0.5, y + 0.5) });
  }
  return slots;
}

export const SLOT_KINDS = {
  wall: "Along the walls", stairs: "Stairs", corner: "Corners", centre: "Room centre", scatter: "Scattered", corridor: "Corridors",
  ...Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [k, v.name]))
};
/** the kinds that come from a room's purpose (shown under their own heading) */
export const ROLE_KINDS = Object.keys(ROLES);

export const doorKey = d => `${d.dir}${r2(d.x1)},${r2(d.y1)}`;

/** Door states: 0 normal, 1 locked, 2 secret, 3 open archway, 4 plain opening (no door, no frame). Rolled from the seed and the door's place, so edits elsewhere never change a door. */
/** Two plain rectangles that share a wall: the two cells on either side of the middle of that wall (or null). */
function wideCells(A, B) {
  const span = (a0, a1, b0, b1) => { const lo = Math.max(a0, b0), hi = Math.min(a1, b1); if (hi - lo < 2) return null; const s = Math.floor((lo + hi) / 2) - 1; return [s, s + 1]; };
  for (const [P, Q] of [[A, B], [B, A]]) {
    if (P.x + P.w === Q.x) { const s = span(P.y, P.y + P.h, Q.y, Q.y + Q.h); if (s) return s.map(y => [{ x: P.x + P.w - 1, y }, { x: Q.x, y }]); }
    if (P.y + P.h === Q.y) { const s = span(P.x, P.x + P.w, Q.x, Q.x + Q.w); if (s) return s.map(x => [{ x, y: P.y + P.h - 1 }, { x, y: Q.y }]); }
  }
  return null;
}
/** A door between two rooms where one is L-shaped: the middle of the longest straight run of wall they really share (at least 3 squares). */
function directCellsL(A, B, nearEnd) {
  const runs = [];
  const box = R => { let x0 = R.x, y0 = R.y, x1 = R.x + R.w, y1 = R.y + R.h; for (const a of R.add ?? []) { x0 = Math.min(x0, R.x + a.x); y0 = Math.min(y0, R.y + a.y); x1 = Math.max(x1, R.x + a.x + a.w); y1 = Math.max(y1, R.y + a.y + a.h); } return { x0, y0, x1, y1 }; };
  const a = box(A), b = box(B), x0 = Math.max(a.x0, b.x0) - 1, y0 = Math.max(a.y0, b.y0) - 1, x1 = Math.min(a.x1, b.x1) + 1, y1 = Math.min(a.y1, b.y1) + 1;
  for (const [dx, dy] of [[1, 0], [0, 1]]) { // cell p in A, its neighbour p + (dx, dy) in B (or the other way round), along lines
    const lines = new Map();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const pa = holds(A, x, y) && holds(B, x + dx, y + dy) ? [{ x, y }, { x: x + dx, y: y + dy }] : holds(B, x, y) && holds(A, x + dx, y + dy) ? [{ x: x + dx, y: y + dy }, { x, y }] : null;
      if (!pa) continue;
      const key = dx ? x : y, pos = dx ? y : x; if (!lines.has(key)) lines.set(key, []); lines.get(key).push({ pos, pa });
    }
    for (const list of lines.values()) { list.sort((u, v) => u.pos - v.pos); let run = [list[0]]; for (let i = 1; i <= list.length; i++) { if (i < list.length && list[i].pos === list[i - 1].pos + 1) run.push(list[i]); else { if (run.length >= 3) runs.push(run); if (i < list.length) run = [list[i]]; } } }
  }
  if (!runs.length) return null;
  const run = runs.sort((u, v) => v.length - u.length || u[0].pos - v[0].pos)[0], pick = run[nearEnd ? 0 : Math.floor((run.length - 1) / 2)].pa;
  return [pick[0], pick[1]];
}
/** Is cell (x, y) in one of a room's extra rectangles (given relative to the room)? */
const inRects = (list, r, x, y) => !!list?.some(a => x >= r.x + a.x && x < r.x + a.x + a.w && y >= r.y + a.y && y < r.y + a.y + a.h);
/** Does room R hold cell (x, y)? (its rectangle, less any corner it gave away, plus any it took) */
const holds = (R, x, y) => (x >= R.x && x < R.x + R.w && y >= R.y && y < R.y + R.h && !inRects(R.cut, R, x, y)) || inRects(R.add, R, x, y);
/** The box round all of a room's cells (an L-shaped room that took a corner reaches outside its rectangle); furniture is laid out in it, and the cells that are not the room's are blocked. */
export function ownBox(r) {
  if (!r.add?.length) return r;
  let x0 = r.x, y0 = r.y, x1 = r.x + r.w, y1 = r.y + r.h;
  for (const a of r.add) { x0 = Math.min(x0, r.x + a.x); y0 = Math.min(y0, r.y + a.y); x1 = Math.max(x1, r.x + a.x + a.w); y1 = Math.max(y1, r.y + a.y + a.h); }
  return { ...r, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
/** The biggest plain rectangle of a room that gave a corner away (for laying out its furniture). */
export function mainRect(r) {
  const c = r.cut?.[0]; if (!c) return r;
  const opts = [{ x: r.x, y: r.y, w: r.w, h: r.h }];
  const a = { x: r.x, y: r.y, w: c.x > 0 ? c.x : r.w - c.w, h: r.h }; if (c.x === 0) a.x = r.x + c.w; // beside the corner, full depth
  const b = { x: r.x, y: c.y > 0 ? r.y : r.y + c.h, w: r.w, h: c.y > 0 ? c.y : r.h - c.h }; // the full width, short of the corner
  return [a, b].sort((u, v) => v.w * v.h - u.w * u.h)[0];
}
function directCells(A, B, nearEnd = false) {
  if (A.poly || B.poly || A.shape !== "rect" || B.shape !== "rect") return null;
  if (A.add || A.cut || B.add || B.cut) return directCellsL(A, B, nearEnd);
  // nearEnd: the door goes next to the end of the shared wall, not the middle (a washroom: the rest of the wall is free for the tub)
  const mid = (a0, a1, b0, b1) => { const lo = Math.max(a0, b0), hi = Math.min(a1, b1); return hi - lo >= 3 ? (nearEnd ? lo : Math.floor((lo + hi - 1) / 2)) : null; };
  for (const [P, Q] of [[A, B], [B, A]]) {
    if (P.x + P.w === Q.x) { const y = mid(P.y, P.y + P.h, Q.y, Q.y + Q.h); if (y !== null) return [{ x: P.x + P.w - 1, y }, { x: Q.x, y }]; }
    if (P.y + P.h === Q.y) { const x = mid(P.x, P.x + P.w, Q.x, Q.x + Q.w); if (x !== null) return [{ x, y: P.y + P.h - 1 }, { x, y: Q.y }]; }
  }
  return null;
}

export function rollDoor(seed, d, { locked = 15, secret = 5, hallSecret = null } = {}) {
  if (d.cave) return 4; // caves open straight into each other: no door, no frame
  if (d.open) return 4; // two hallways meeting
  if (d.exit) return hash01(`${seed}:exit:${doorKey(d)}`) < 0.15 ? 1 : 0; // the way in from outside: never secret
  const r = hash01(`${seed}:door:${doorKey(d)}`) * 100;
  // a secret door only makes sense where two rooms share a wall: a hallway that ends at a blank wall gives it away
  const direct = d.rooms && d.rooms.length === 2 && d.rooms[0] >= 0 && d.rooms[1] >= 0 && d.rooms[0] !== d.rooms[1] && !d.hall; // a door off a hallway is not hidden unless the person asks for it
  if (direct ? r < Math.min(100, secret * 3) : (hallSecret ?? secret > 15) && r < secret) return 2;
  return r >= 100 - locked ? 1 : 0;
}

/** Rooms whose door would be kept locked: if one door into such a room is locked, every ordinary door into it is too (a strong-room is not locked on one side only). */
const LOCKY = new Set(["treasure", "armory", "prison", "storage", "torture", "alchemist", "ritual", "warroom"]);
export function rollDoors(L, doorOpts, seed, ov = {}) {
  const ship = L.opts?.layout === "ship";
  // a ship has no secret doors, and her gangway is a gap in the rail, not a door
  const out = L.doors.map(d => ov[doorKey(d)] ?? (ship ? (d.exit ? 4 : Math.min(rollDoor(seed, d, { ...doorOpts, secret: 0, hallSecret: false }), 1)) : rollDoor(seed, d, doorOpts)));
  for (const r of L.rooms) {
    if (!LOCKY.has(r.purposeUsed)) continue;
    const mine = L.doors.map((d, i) => i).filter(i => L.doors[i].rooms?.includes(r.id) && !L.doors[i].exit);
    if (mine.some(i => out[i] === 1)) for (const i of mine) if (out[i] === 0 && !(doorKey(L.doors[i]) in ov)) out[i] = 1;
  }
  return out;
}
