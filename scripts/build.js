/** Turns a layout into Foundry document data. Pure functions, no Foundry calls, so they can be tested. */
import { hash01 } from "./layout.js";

/** doorStates: 0 normal door, 1 locked door, 2 secret door, 3 open archway (one per entry of L.doors). */
export function wallData(L, cellPx, doorStates = [], fx = null, { distance = 5 } = {}) {
  const seg = r => [r.x1 * cellPx, r.y1 * cellPx, r.x2 * cellPx, r.y2 * cellPx];
  const INSET = 0.14; // the door leaf sits inside a stone frame, so the door wall is shorter than the opening
  const out = L.walls.map(r => ({ c: seg(r).map(v => Math.round(v * 100) / 100) }));
  L.doors.forEach((r, i) => {
    const st = doorStates[i] ?? 0;
    if (st === 3 || st === 4) return; // an open archway or plain opening has no wall at all
    const [x1, y1, x2, y2] = seg(r), px = x1 + (x2 - x1) * INSET, py = y1 + (y2 - y1) * INSET, qx = x2 - (x2 - x1) * INSET, qy = y2 - (y2 - y1) * INSET;
    out.push({ c: [x1, y1, px, py] }, { c: [qx, qy, x2, y2] });
    const w = { c: [px, py, qx, qy].map(v => Math.round(v * 100) / 100), door: st === 2 ? 2 : 1, ds: st === 1 ? 2 : 0 };
    if (fx) { // Foundry's own door animation, picture and sound
      const k = st === 2 ? "secret" : st === 1 ? "locked" : "normal";
      if (fx.sounds?.[k]) w.doorSound = fx.sounds[k];
      const tex = st === 2 ? null : fx.textures?.[k]; // a secret door has no animation: a tile that looks like wall covers it until it is opened
      if (fx.animation && tex) {
        // an opening wider than about a square and a fifth (the mouth of a two wide hallway, a grand entrance) gets a pair of doors
        const double = Math.hypot(r.x2 - r.x1, r.y2 - r.y1) > 1.2;
        const all = { type: fx.animation.type, texture: tex, duration: fx.animation.duration, strength: fx.animation.strength ?? 1, flip: false, double, direction: 1 };
        w.animation = fx.animFields ? Object.fromEntries(Object.entries(all).filter(([key]) => fx.animFields.has(key))) : all;
      }
    }
    if (st === 2) w.flags = { "dungeondraft-map-builder": { secretAt: `${Math.round((x1 + x2) / 2)},${Math.round((y1 + y2) / 2)}` } };
    out.push(w);
  });
  // a chimney breast from a fire below: solid stone, so its three open sides stop movement and sight
  for (const r of L.chimneys ?? []) { const [x0, y0, x1, y1] = [r.x0, r.y0, r.x1, r.y1].map(v => Math.round(v * cellPx * 100) / 100); out.push({ c: [x0, y0, x1, y0] }, { c: [x1, y0, x1, y1] }, { c: [x1, y1, x0, y1] }, { c: [x0, y1, x0, y0] }); }
  // windows: Foundry's own Window wall (stops movement and sound; sight and light pass only within two squares of it)
  for (const r of L.windows ?? []) out.push({ c: seg(r).map(v => Math.round(v * 100) / 100), move: 20, sound: 20, sight: 30, light: 30, threshold: { sight: 2 * distance, light: 2 * distance, attenuation: true }, flags: { "dungeondraft-map-builder": { window: true } } });
  return out;
}

/** Which asset a spot gets when its kind has several to choose from (stable, so the preview matches the build). */
export function chooseAsset(entry, slot) {
  let list = entry?.assets ?? [];
  const stack = slot?.kind === "stairs" && slot.dir && slot.along, type = slot?.stairType ?? "straight";
  if (stack) { // stairs between two floors: a picture of the right kind (ladder, spiral, grand) going the right way, or the module's own
    const kind = list.filter(a => (STAIR_RE[type] ?? NOT_SPECIAL).test(nameOf(a)));
    // packs seldom say up or down; a ladder is the way up and an open trapdoor or hatch the way down
    const dirOf = type === "ladder" ? { up: /ladder/i, down: /(trap ?door|hatch)(?!.*closed)/i } : DIR_RE;
    const dirHit = kind.filter(a => dirOf[slot.dir].test(nameOf(a)) && !(type === "ladder" && slot.dir === "up" && /trap ?door|hatch/i.test(nameOf(a))));
    // a picture that does not say which way it goes cannot show both the flight below and the opening above: use the module's pair
    if (dirHit.length) list = dirHit; else return (STAIR_ART[type] ?? STAIR_ART.straight)[slot.dir];
  } else if (slot?.dir) { // stairs that go up or down: prefer a picture that says so
    const hit = list.filter(a => DIR_RE[slot.dir]?.test(nameOf(a)));
    if (hit.length) list = hit;
  }
  if (!list.length) return null;
  // a spot with a set size (a bed, a shelf, a cabinet against a wall): pictures close to that size first. A picture shrunk to a third of
  // its size is a speck that looks like nothing, so a spot whose pictures are all far too big stays empty.
  if (slot?.fit && !slot.dir && list.length && !(stack)) {
    const k = a => { const px = pxPerSquareOf(a), w = ((a?.w || 64) * (a?.scale || 1)) / px, h = ((a?.h || 64) * (a?.scale || 1)) / px; return Math.min(slot.fit.w / w, slot.fit.h / h); };
    const scored = list.map(a => ({ a, k: k(a) })), good = scored.filter(x => x.k >= 0.6 && x.k <= 1.8);
    if (good.length) list = good.map(x => x.a);
    else { const best = scored.reduce((p, q) => (Math.abs(Math.log(q.k)) < Math.abs(Math.log(p.k)) ? q : p)); if (best.k < 0.38) return null; list = [best.a]; }
  }
  return list[Math.floor(hash01(`${slot.key ?? slot.id}:pick`) * list.length)];
}
const DIR_RE = { up: /\bup\b|ascend/i, down: /\bdown\b|descend/i };
// "spiral" alone also names shells and decorations: only a spiral that is a stair counts
const STAIR_RE = { ladder: /^(?!text\b|.*(step ?ladder|bunk|library|shelf)).*(ladder|\bhatch(es)?\b|trap ?door)/i, // not a stepladder, a bunk bed's ladder, a car hatchback or a map label
  spiral: /spiral.*(stair|step)|(stair|step).*spiral/i, grand: /grand.*(stair|step)|(stair|step).*grand/i,
  lshape: /\bl.?shaped?\b|quarter.?turn|corner.*(stair|step)/i, ushape: /\bu.?shaped?\b|dog.?leg|half.?turn|switchback/i };
const NOT_SPECIAL = { test: n => !/ladder|hatch|trap ?door|spiral|grand|corner|l.?shaped|u.?shaped|dog.?leg|turn/i.test(n) };
const art = (name, file, w, h) => ({ type: "DDTile", src: `modules/dungeondraft-map-builder/assets/props/${file}.png`, thumb: null, pack: "map-builder-basics", orig: `props/${file}.png`, w, h, scale: 1, tint: null, name, category: "objects" });
/** the module's own stairs, used when the theme has none of the kind a building needs */
const STAIR_ART = {
  straight: { up: art("Stairs up", "stairs_up", 480, 176), down: art("Stairs down", "stairs_down", 480, 176) },
  grand: { up: art("Grand stairs up", "grand_stairs_up", 640, 256), down: art("Grand stairs down", "grand_stairs_down", 640, 256) },
  spiral: { up: art("Spiral stairs up", "spiral_stairs_up", 320, 320), down: art("Spiral stairs down", "spiral_stairs_down", 320, 320) },
  ladder: { up: art("Ladder up", "ladder_up", 160, 160), down: art("Hatch down", "hatch_down", 160, 160) },
  lshape: { up: art("L-shaped stairs up", "lshape_stairs_up", 480, 480), down: art("L-shaped stairs down", "lshape_stairs_down", 480, 480) },
  ushape: { up: art("U-shaped stairs up", "ushape_stairs_up", 560, 320), down: art("U-shaped stairs down", "ushape_stairs_down", 560, 320) }
};

/** Per-pack facts the generator needs (set by the UI from the pack profiles): { [packSlug]: { stairRot: 0|90|180|270 } } */
let PACKS = {};
export const setPackProfiles = p => { PACKS = p ?? {}; };
const packStairRot = a => (((Number(PACKS[a?.pack ?? a?.packSlug]?.stairRot) || 0) % 360) + 360) % 360;
/**
 * How far to turn a stair picture so it lies the way the spot does. A pack profile's "stairs turn" wins; otherwise, packs draw stairs both
 * ways round (some flights across the picture, some up it), so a picture whose long side is across the spot's long side gets a quarter turn.
 */
const stairRotOf = (a, s = null) => {
  const set = packStairRot(a); if (set) return set; // 0 (the default) means automatic
  if (!s?.fit || !a?.w || !a?.h || a?.pack === "map-builder-basics") return 0;
  const pa = a.w / a.h, sa = s.fit.w / s.fit.h;
  return (pa > 1.15 && sa < 1 / 1.15) || (pa < 1 / 1.15 && sa > 1.15) ? 90 : 0;
};

const nameOf = a => `${a?.name ?? ""} ${a?.src ?? ""}`.toLowerCase();
/** Things that hang on a wall (they are never put out on the floor). */
export const isWallMount = a => /torch|sconce|(?<!floor )lantern/.test(nameOf(a));
/** Things that must line up with the room (square-on), as opposed to things that can lie at any angle. */
const AXIS = /steps|crate|table|bench|chest|bed|cabinet|altar|rug|sarcoph|coffin|bookshelf|bookcase|locker|rack|stairs|shelf|desk|bedroll|cart/;
const SEAT = /chair/;

/**
 * Where and how turned an object ends up, in cells. w,h = its size in cells, wallIn = half a wall's thickness in cells.
 * Wall things have their back edge against the wall, torches are fixed to the wall itself, tables and crates sit square to the room,
 * chairs turn to face the middle of the room, and loose things (bones, rubble, plants) lie at any angle. Returns null when it cannot be placed.
 */
export function placeSlot(s, asset, w, h, wallIn = 0) {
  const r = placeSlot0(s, asset, w, h, wallIn);
  // a flight between two floors is one straight flight: it heads into the wall going down, so the same flight seen from below rises out of it, its top toward the room
  // a flight run along a wall (s.along) is drawn the same way up and down, so it needs no turn
  if (r && s?.kind === "stairs" && s.dir === "up" && !s.along) r.rot = (r.rot || 0) + 180;
  return r;
}
function placeSlot0(s, asset, w, h, wallIn = 0) {
  const nm = nameOf(asset);
  if (s.mode === "free") {
    // furniture stands square to the room even in a spot meant for loose things (a cabinet put in "decor"): only small loose things,
    // things turned to face the middle of a round room and chairs keep any angle
    let rot = s.rot || 0;
    if (!s.radial && s.kind !== "stairs" && !SEAT.test(nm) && (AXIS.test(nm) || Math.max(w, h) >= 1.3)) { const q = Math.round(rot / 90) * 90; rot = q + Math.max(-4, Math.min(4, rot - q)); }
    return { cx: s.ax, cy: s.ay, rot };
  }
  if (isWallMount(asset)) {
    const m = s.mode === "wall" ? s : s.wm;
    if (!m) return null;
    return { cx: m.ax + m.nx * (h / 2 + wallIn), cy: m.ay + m.ny * (h / 2 + wallIn), rot: m.rot ?? s.rot ?? 0 };
  }
  if (s.kind === "stairs" && stairRotOf(asset, s)) { // a pack whose stairs are drawn turned a different way: turn them back
    const q = stairRotOf(asset, s), sw = q === 90 || q === 270, r = placeSlot({ ...s, kind: "stairs-x" }, asset, sw ? h : w, sw ? w : h, wallIn); if (r) r.rot += q; return r;
  }
  if (s.mode === "wall") return { cx: s.ax + s.nx * (h / 2 + wallIn), cy: s.ay + s.ny * (h / 2 + wallIn), rot: s.rot };
  if (s.mode === "corner") return { cx: s.ax + s.nx * (w / 2 + wallIn), cy: s.ay + s.ny * (h / 2 + wallIn), rot: s.rot };
  let rot = s.rot || 0;
  const h01 = k => hash01(`${s.key}:${k}`);
  if (SEAT.test(nm) && s.fx != null) rot = Math.round((Math.atan2(-(s.fx - s.ax), s.fy - s.ay) * 180 / Math.PI) / 15) * 15 + (h01("t") - 0.5) * 8;
  else if (AXIS.test(nm)) rot = s.kind === "centre" ? Math.round(rot / 90) * 90 : Math.floor(h01("r") * 4) * 90;
  else if (s.kind === "scatter" || s.kind === "corridor") rot = h01("r") * 360;
  return { cx: s.ax, cy: s.ay, rot };
}

/** An object's size in cells at a spot: its own size, or scaled to sit inside the box the room's layout gave the spot. */
const VARY = /\b(scatter|corner|decor|household|crate|sack|keg)\b|boulder|rock|stalag|crystal|rubble|bush|tree|statue|crate|sack|potted|plant|moss|bone|skull|mushroom|pillar|urn|hay|rope|barrel/i;

/**
 * Pixels a square for a picture. Dungeondraft packs are drawn at 256 (the Asset Tiles setting); the module's own art
 * ("Map Builder Basics") is drawn at 160, so it comes out the same size as the same object from a pack.
 */
export const BASICS_PX = 160;
export const pxPerSquareOf = (asset, ppsq = 256) => (asset?.pack === "map-builder-basics" || asset?.packSlug === "map-builder-basics" ? BASICS_PX : ppsq);

export function slotSize(s, asset, ppsq = 256) {
  const k = (asset?.scale || 1) / pxPerSquareOf(asset, ppsq); let w = (asset?.w || 64) * k, h = (asset?.h || 64) * k;
  const turned = s?.kind === "stairs" && (stairRotOf(asset, s) === 90 || stairRotOf(asset, s) === 270);
  if (turned) [w, h] = [h, w]; // measure in the room's frame
  if (s?.fit && s.kind === "stairs") {
    // stairs from another pack rarely match the size the layout reserved: stretch them to fill it when the shape is close, otherwise fit them inside
    const ra = w / h, rb = s.fit.w / s.fit.h, off = Math.max(ra / rb, rb / ra);
    if (off <= 1.6) { w = s.fit.w; h = s.fit.h; } else { const f = Math.min(s.fit.w / w, s.fit.h / h, 2.2); w *= f; h *= f; }
  } else if (s?.fit) { const f = Math.min(s.fit.w / w, s.fit.h / h, 2.2); w *= f; h *= f; }
  if (turned) [w, h] = [h, w];
  // loose things come in different sizes: the same crate, rock or statue is a little bigger or smaller each time it is used
  if (s?.key && !s.dir && VARY.test(`${s.kind} ${nameOf(asset)}`)) { const v = s.fit ? 0.8 + 0.2 * hash01(`${s.key}:size`) : 0.82 + 0.4 * hash01(`${s.key}:size`); w *= v; h *= v; }
  return { w, h };
}

const pickEntry0 = (assigns, room, kind) => assigns.find(a => a.room === room && a.kind === kind) ?? assigns.find(a => a.room === "*" && a.kind === kind);
/** a kind the theme has no pictures for borrows from a kind that stands in the same sort of place and is about the same size (a theme made
 *  by an AI, or by hand, seldom fills every kind; without this a runner, a chest or a brazier would just leave a bare floor) */
export const KIND_FALLBACK = { runner: ["rug", "centre"], rug: ["runner", "centre"], chest: ["treasure", "store"], treasure: ["chest"], keg: ["store"], crate: ["store"], sack: ["store"], store: ["crate", "keg"],
  household: ["decor", "store"], globe: ["decor"], candelabra: ["brazier", "decor"], brazier: ["candelabra"], lectern: ["desk"], desk: ["table"], maptable: ["table"], chess: ["table"],
  longtable: ["table"], armorstand: ["rack", "statue"], winerack: ["shelf"], wardrobe: ["shelf"], bench: ["seat"], sofa: ["seat"], brew: ["alchemy"], alchemy: ["workbench", "table"],
  basin: ["decor"], light: ["candelabra"], workbench: ["table"], bar: ["longtable"], stove: ["hearth"], butcher: ["workbench"], seatOfPower: ["seat"], tabletop: ["decor"], scatter: ["debris"] };
const filled = e => e && (e.assets?.length ?? 0) > 0;
const pickEntry = (assigns, room, kind, seen = new Set([kind])) => {
  const e = pickEntry0(assigns, room, kind); if (e) return e; // a kind the theme lists, even with nothing in it, was chosen that way
  for (const k of KIND_FALLBACK[kind] ?? []) { if (seen.has(k)) continue; seen.add(k); const b = pickEntry(assigns, room, k, seen); if (filled(b)) return b; }
  return e;
};

/**
 * What a spot gets, with the reason. Used by both the preview and the build so they always agree.
 * slotOv: { [slot.key]: { removed: true } | { asset: payload | null } }
 * @returns {{state: "removed"|"override"|"empty"|"fill"|"skipped"|"none", asset: object|null, entry?: object}}
 */
export function slotFill(L, assigns, slotOv, slot, seed = "props") {
  const ov = slotOv?.[slot.key];
  if (ov?.removed) return { state: "removed", asset: null };
  if (ov && "asset" in ov) return ov.asset ? { state: "override", asset: ov.asset } : { state: "empty", asset: null };
  const entry = pickEntry(assigns, slot.room, slot.kind);
  const asset = chooseAsset(entry, slot);
  if (!asset) return { state: "none", asset: null };
  if (hash01(`${L.seed}:${seed}:${slot.key}:chance`) > (entry?.chance ?? 1)) return { state: "skipped", asset, entry };
  return { state: "fill", asset, entry };
}

/**
 * assigns: [{ room: id | "*", kind, assets: [{src,w,h,tint,scale?}, ...], chance: 0..1 }]  (a room-specific entry beats "*")
 * slotOv: per-spot overrides (see slotFill). custom: extra spots [{x, y, rot, asset}] with x,y in cells.
 * Returns tile data for every filled spot. Tiles use a centre anchor, so x,y is the centre (Foundry v14).
 */
export function propTiles(L, { cellPx, ppsq = 256, assigns, slotOv = {}, custom = [], seed = "props", wallInset = 0, sortBase = 100 }) {
  const tiles = [];
  const make = (asset, cx, cy, rot, size = null, kind = null) => {
    const k = (cellPx / pxPerSquareOf(asset, ppsq)) * (asset.scale || 1);
    const w = size?.w ?? asset.w * k, h = size?.h ?? asset.h * k;
    const t = {
      texture: { src: asset.src, anchorX: 0.5, anchorY: 0.5 }, x: Math.round(cx), y: Math.round(cy),
      width: Math.round(w), height: Math.round(h), rotation: Math.round((((rot % 360) + 360) % 360) * 10) / 10, sort: sortBase + tiles.length
    };
    if (asset.tint && asset.tint.toLowerCase() !== "#ffffff") t.texture.tint = asset.tint;
    if (kind) t.flags = { "dungeondraft-map-builder": { kind } }; // (what it is: a ship's wheel is found again by this)
    tiles.push(t);
  };
  for (const s of L.slots) {
    if (s.skip) continue;
    const f = slotFill(L, assigns, slotOv, s, seed);
    if (!f.asset || (f.state !== "fill" && f.state !== "override")) continue;
    const asset = f.asset, sz = slotSize(s, asset, ppsq), w = sz.w * cellPx, h = sz.h * cellPx;
    const pl = placeSlot(s, asset, w / cellPx, h / cellPx, wallInset / cellPx);
    if (!pl) continue;
    const cx = pl.cx * cellPx, cy = pl.cy * cellPx, rot = pl.rot;
    make(asset, cx, cy, rot, { w, h }, s.kind);
  }
  for (const c of custom) if (c.asset) make(c.asset, c.x * cellPx, c.y * cellPx, c.rot || 0);
  return tiles;
}

/** What light, if any, an object gives off: { dim, bright, color, flicker } in grid distance units (feet), or null. */
export function lightOf(asset) {
  // the object's own name and file name only: a pack or folder called "Sci-Fi ..." or "... Lights" says nothing about one object
  const n = `${asset?.name ?? ""} ${String(asset?.src ?? "").split("/").pop()}`.toLowerCase().replace(/[_-]+/g, " ");
  if (/candelabra/.test(n)) return { dim: 25, bright: 10, color: "#ffb45a", flicker: true };
  if (/brazier|campfire|fire pit|bonfire/.test(n)) return { dim: 30, bright: 15, color: "#ff8a2a", flicker: true };
  if (/fireplace|hearth|forge|furnace|stove|oven|kiln|spit ?roast|cooking fire/.test(n)) return { dim: 25, bright: 10, color: "#ff8a2a", flicker: true };
  if (/torch|sconce/.test(n)) return { dim: 20, bright: 10, color: "#ffa040", flicker: true };
  if (/candle/.test(n)) return { dim: 10, bright: 5, color: "#ffc36b", flicker: true };
  if (/fluorescent|light ?panel|ceiling ?light|flood ?light|spot ?light|light ?bulb|\bbulb\b/.test(n) && !/sensor|switch/.test(n)) return { dim: 20, bright: 10, color: "#e8f4ff", flicker: false };
  if (/neon|laser|light ?panel|console|terminal|screen on|monitor|hologram|scanner|reactor/.test(n) && !/sensor|switch|folding/.test(n)) return { dim: 20, bright: 8, color: "#8fd3ff", flicker: false };
  if (/lantern|lamp|chandelier/.test(n)) return { dim: 20, bright: 10, color: "#ffd9a0", flicker: false };
  return null;
}

/** Lights for the spots that hold a torch, lamp, brazier or fire. Same choices as propTiles, so a light always sits under its picture. Returns Foundry AmbientLight data (without levels). */
export function propLights(L, { cellPx, ppsq = 256, assigns, slotOv = {}, custom = [], seed = "props", wallInset = 0 }) {
  const out = [], seen = new Set();
  const add = (asset, cx, cy) => {
    const l = lightOf(asset); if (!l) return;
    const k = `${Math.round(cx / (cellPx * 0.6))},${Math.round(cy / (cellPx * 0.6))}`; if (seen.has(k)) return; seen.add(k); // two lights on one spot make one
    out.push({
      x: Math.round(cx), y: Math.round(cy), rotation: 0, hidden: false, walls: true, vision: false,
      config: { dim: l.dim, bright: l.bright, color: l.color, alpha: 0.25, angle: 360, luminosity: 0.5, attenuation: 0.5, coloration: 1, contrast: 0, shadows: 0, negative: false, priority: 0, animation: l.flicker ? { type: "torch", speed: 2, intensity: 2 } : { type: null, speed: 5, intensity: 5, reverse: false } }
    });
  };
  for (const s of L.slots) {
    if (s.skip) continue;
    const f = slotFill(L, assigns, slotOv, s, seed);
    if (!f.asset || (f.state !== "fill" && f.state !== "override")) continue;
    const sz = slotSize(s, f.asset, ppsq), pl = placeSlot(s, f.asset, sz.w, sz.h, wallInset / cellPx);
    if (pl) add(f.asset, pl.cx * cellPx, pl.cy * cellPx);
  }
  for (const c of custom) if (c.asset) add(c.asset, c.x * cellPx, c.y * cellPx);
  return out.slice(0, 500);
}
