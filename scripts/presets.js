/**
 * Presets: a ready-made set of objects for each kind of spot.
 * Built-in presets name things in words ("barrel", "table") and are matched against whatever packs the person
 * has imported, so they work with any pack. Saved presets keep the exact objects, floors and walls.
 */

import { ROLES } from "./rooms.js";
const DEFAULT_CHANCE = { wall: 0.6, corner: 0.8, centre: 1, scatter: 0.5, corridor: 0.4, stairs: 1 };

export const BUILTIN = [
  { id: "tavern", name: "Tavern", kinds: {
    wall: ["shelf", "barrel", "cabinet", "cupboard", "bench"], corner: ["barrel", "crate", "potted"], centre: ["table"],
    scatter: ["chair", "stool", "mug", "bottle"], corridor: ["torch", "lamp"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "crypt", name: "Crypt / Tomb", kinds: {
    wall: ["sarcophag", "coffin", "torch", "chain", "skeleton", "urn"], corner: ["cobweb", "urn", "statue", "skull"], centre: ["altar", "sarcophag", "statue", "coffin"],
    scatter: ["bone", "skull", "rubble", "rock"], corridor: ["bone", "torch", "rubble"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "library", name: "Library / Study", kinds: {
    wall: ["bookcase", "bookshelf", "shelf", "cabinet"], corner: ["potted", "globe", "urn", "lamp"], centre: ["table", "desk", "rug"],
    scatter: ["chair", "book", "candle", "stool"], corridor: ["torch", "lamp"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "barracks", name: "Barracks", kinds: {
    wall: ["bed", "bunk", "rack", "locker", "chest", "cot"], corner: ["barrel", "crate", "chest"], centre: ["table"],
    scatter: ["stool", "bench", "chair"], corridor: ["torch"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "storage", name: "Storage / Warehouse", kinds: {
    wall: ["crate", "barrel", "shelf", "sack", "chest"], corner: ["crate", "barrel", "sack"], centre: ["crate", "table"],
    scatter: ["sack", "crate", "barrel", "box"], corridor: ["crate", "torch"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "scifi-lab", name: "Sci-fi lab", kinds: {
    wall: ["locker", "shelf", "console", "terminal", "computer", "cabinet", "scanner"], corner: ["potted", "canister", "barrel", "crate", "tube"], centre: ["table", "machine", "scanner"],
    scatter: ["chair", "stool", "tube", "box"], corridor: ["pipe", "light", "cable"], stairs: ["stairs up", "stairs down", "stair"] } },
  { id: "prison", name: "Prison / Cells", kinds: {
    wall: ["bench", "chain", "shackle", "bed", "bucket", "cage"], corner: ["bucket", "barrel", "crate"], centre: ["table", "cage"],
    scatter: ["bone", "skull", "bucket", "stool"], corridor: ["torch", "chain"], stairs: ["stairs up", "stairs down", "stair"] } }
];

const norm = s => String(s).toLowerCase().replace(/[_\-()[\]]+/g, " ").replace(/\s+/g, " ").trim();
const escapeRx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "chair padded 01 a" and "chair padded 01 b" are the same object in two colours: treat them as one. */
const family = name => norm(name).replace(/(\s+([a-z]|clr))+$/, "");

/** Up to `per` different objects that match a word, taken evenly from the matches so they differ. */
export function findAssets(items, word, per = 2, not = []) {
  const rx = new RegExp(`(^|\\s)${escapeRx(norm(word))}`), bad = not.map(norm);
  const objs = items.filter(i => i.category === "objects" && !bad.some(n => norm(i.name).includes(n))); // (names a word must not bring in: cannonballs for "cannon")
  let hits = objs.filter(i => rx.test(norm(i.name)));
  if (!hits.length) hits = objs.filter(i => rx.test(norm([...(i.tags ?? []), ...(i.folders ?? [])].join(" "))));
  const seen = new Set(), uniq = [];
  for (const i of hits.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const k = `${i.packSlug}|${family(i.name)}`;
    if (!seen.has(k)) { seen.add(k); uniq.push(i); }
  }
  if (uniq.length <= per) return uniq;
  return Array.from({ length: per }, (_, n) => uniq[Math.floor((n + 0.5) * uniq.length / per)]);
}

export const toPayload = i => ({
  type: "DDTile", src: i.src, thumb: i.thumb, pack: i.packSlug, orig: i.orig, w: i.w, h: i.h, scale: 1, tint: null, name: i.name, category: i.category ?? "objects"
});

/**
 * Turn a built-in preset into assignments for "all rooms".
 * @returns {{assigns: object[], missing: string[]}} missing = words that matched nothing
 */
export function resolveBuiltin(preset, items, { perWord = 2 } = {}) {
  const assigns = [], missing = [];
  for (const [kind, words] of Object.entries(preset.kinds)) {
    const assets = [], seen = new Set();
    for (const w of words) {
      const found = findAssets(items, w, perWord);
      if (!found.length) { missing.push(w); continue; }
      for (const f of found) if (!seen.has(f.src)) { seen.add(f.src); assets.push(toPayload(f)); }
    }
    if (assets.length) assigns.push({ room: "*", kind, assets, chance: DEFAULT_CHANCE[kind] ?? 0.6 });
  }
  // furniture for room purposes: found by the same words in every theme (a theme may list its own under `roles`)
  for (const [role, def] of Object.entries(ROLES)) {
    const assets = [], seen = new Set();
    for (const w of preset.roles?.[role] ?? def.words) for (const f of findAssets(items, w, perWord, def.not)) if (!seen.has(f.src)) { seen.add(f.src); assets.push(toPayload(f)); }
    if (assets.length) assigns.push({ room: "*", kind: role, assets, chance: 1 });
  }
  return { assigns, missing };
}

// ---- saved presets (one file in the data folder, so every world sees them) ----
export const emptyStore = () => ({ version: 1, presets: [] });

// ---- built-in themes: floors, corridor floors, walls and props, all from the art that ships with the module ----
export const THEMES = [
  { id: "dungeon", name: "Dungeon", floor: "Flagstone", corridor: "Flagstone", wall: "Stone wall", kinds: {
    wall: ["crate", "barrel", "torch", "bones"], corner: ["barrel", "crate", "rubble"], centre: ["table", "pillar", "rubble"],
    scatter: ["bones", "skull", "rubble", "bucket"], corridor: ["torch", "bones", "rubble"], stairs: ["stairs up", "stairs down", "stairs narrow", "stairs wide"] } },
  { id: "crypt", name: "Crypt", floor: "Dark flagstone", corridor: "Dark flagstone", wall: "Dark stone wall", kinds: {
    wall: ["sarcophagus", "coffin", "urn", "torch"], corner: ["urn", "skull", "rubble"], centre: ["altar", "sarcophagus"],
    scatter: ["bones", "skull", "rubble"], corridor: ["bones", "torch", "rubble"], stairs: ["stairs up", "stairs down", "stairs narrow", "stairs descending"] } },
  { id: "tavern", name: "Tavern", floor: "Wooden planks", corridor: "Wooden planks", wall: "Wood wall", roles: { decor: ["potted", "candle", "bucket"] }, kinds: {
    wall: ["barrel", "cabinet", "bench", "bookshelf"], corner: ["barrel", "crate", "potted"], centre: ["table"],
    scatter: ["chair", "stool", "candle"], corridor: ["torch"], stairs: ["stairs up", "stairs down", "stairs wood"] } },
  { id: "library", name: "Library", floor: "Stone tiles", corridor: "Stone tiles", wall: "Brick wall", roles: { decor: ["potted", "urn", "candle"] }, kinds: {
    wall: ["bookshelf", "cabinet"], corner: ["potted", "urn"], centre: ["table round", "rug"],
    scatter: ["chair", "candle", "stool"], corridor: ["torch"], stairs: ["stairs up", "stairs down", "stairs narrow", "stairs spiral"] } },
  { id: "barracks", name: "Barracks", floor: "Stone tiles", corridor: "Stone tiles", wall: "Brick wall", kinds: {
    wall: ["bed", "weapon rack", "locker", "chest"], corner: ["barrel", "crate"], centre: ["table rectangle"],
    scatter: ["stool", "bench", "bucket"], corridor: ["torch"], stairs: ["stairs up", "stairs down", "stairs wood", "stairs narrow"] } },
  { id: "storage", name: "Storage", floor: "Dark planks", corridor: "Dark planks", wall: "Stone wall", kinds: {
    wall: ["crate", "barrel", "sack", "chest"], corner: ["crate", "barrel", "sack"], centre: ["crate", "table rectangle"],
    scatter: ["sack", "crate", "barrel"], corridor: ["crate", "torch"], stairs: ["stairs up", "stairs down", "stairs wood", "stairs narrow"] } },
  { id: "cave", name: "Cave", floor: "Cave floor", corridor: "Cave floor", wall: "Rock wall", kinds: {
    wall: ["stalagmite", "boulder", "crystals", "ore rock", "moss"], corner: ["stalagmite cluster", "stalagmite group", "cobweb", "plant mushrooms", "boulder"], centre: ["stalagmite group", "stalagmite cluster", "crystals", "campfire", "treasure pile", "puddle"],
    scatter: ["rubble", "bones", "skull", "puddle", "moss", "plant mushrooms", "crystals purple"], corridor: ["rubble", "stalagmite spire", "torch", "puddle"], stairs: ["cave entrance"] } },
  { id: "ship", name: "Ship", floor: "Ship deck", corridor: "Ship deck", wall: "Wood wall", roles: { light: ["floor lantern"], decor: ["bucket", "rope coil", "bottles"] }, kinds: {
    wall: ["barrel", "crate", "rope coil", "chest"], corner: ["barrel", "crate", "sack"], centre: ["table rectangle"],
    scatter: ["rope coil", "bucket", "barrel"], corridor: ["floor lantern"], stairs: ["ladder hatch", "hatch down", "ladder up"] } },
  { id: "temple", name: "Temple", floor: "Stone tiles", corridor: "Stone tiles", wall: "Stone wall", roles: { decor: ["potted", "urn", "candle"] }, kinds: {
    wall: ["urn", "candle", "potted"], corner: ["pillar", "urn"], centre: ["altar", "rug"],
    scatter: ["candle", "bench"], corridor: ["torch", "pillar"], stairs: ["stairs up", "stairs down", "stairs wide"] } }
];

/** Look + objects for a theme, from the built-in art only. */
export function resolveTheme(theme, basics) {
  const byName = (cat, name) => basics.find(i => i.category === cat && norm(i.name) === norm(name));
  const look = {
    room: byName("patterns", theme.floor), corridor: byName("patterns", theme.corridor), wall: byName("walls", theme.wall)
  };
  for (const k of Object.keys(look)) look[k] = look[k] ? toPayload(look[k]) : null;
  const { assigns } = resolveBuiltin(theme, basics, { perWord: 1 });
  return { look, assigns };
}
