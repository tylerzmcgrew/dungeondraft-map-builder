/**
 * Design a building from your own asset packs with the help of any AI.
 * 1. buildBundle() writes one text: instructions, this module's vocabulary, your pack profiles and the NAMES of the assets in your packs (no images).
 * 2. You paste it into an AI, which answers with a small JSON file.
 * 3. applyAnswer() checks every name in that answer against your real assets and turns it into a theme and a starting point.
 */
import { tl } from "./text.js";
import { BUILDING_TYPES, SLOT_KINDS, cleanKit, registerKit } from "./layout.js";
import { PURPOSES, ROLES } from "./rooms.js";
import { ROOF_STYLES } from "./bake.js";
import { toPayload } from "./presets.js";

export const FORMAT = "ddmb-ai-theme-1";
export const PACK_DEFAULT = { rank: 3, view: "top-down", shadows: "none", group: "", stairRot: 0 };
export const profileOf = (profiles, slug) => ({ ...PACK_DEFAULT, ...(profiles?.[slug] ?? {}) });
export const SIZE_MAP = { small: { rooms: 4, cols: 30, rows: 24 }, medium: { rooms: 8, cols: 40, rows: 30 }, large: { rooms: 12, cols: 55, rows: 40 }, huge: { rooms: 18, cols: 70, rows: 55 } };
/** The room the module leaves for one object of each kind (measured over the built-in buildings), for the AI bundle. */
const KIND_SIZE = { wall: "against a wall, about 1x1", corner: "small, about 1x1", centre: "one piece in the middle, up to 3x3", scatter: "small loose things, under 1x1", corridor: "small, about 1x1",
  bed: "2x1", table: "1.2x0.9", seat: "0.6x0.6", bench: "1.6x0.5", shelf: "1.3x0.6", store: "0.8x0.8", chest: "0.9x0.7", tomb: "2x1", pillar: "1x1", altar: "2x1", rug: "2.6x1.8", rack: "1.4x0.6",
  light: "on the wall, 0.5x0.4", decor: "small, 0.5x0.5", debris: "small, 0.7x0.5", treasure: "about 2x1.7", brew: "1.5x1.5", alchemy: "2x1", forge: "1.8x1.8", anvil: "1.4x0.8", workbench: "2x0.9",
  brazier: "0.8x0.8", water: "about 2x2", statue: "1x1", cage: "1.4x1.4", torture: "2x1", seatOfPower: "about 1.5x1.5", hearth: "3x0.9", longtable: "4.4x1.2", dummy: "1x1", lectern: "0.9x0.9",
  globe: "0.9x0.9", ritual: "3.6x3.6", candelabra: "0.6x0.6", armorstand: "0.9x0.9", desk: "1.8x1", sofa: "2.6x1.2", wardrobe: "1.8x0.9", bath: "2.2x1.2", bar: "about 3x1", stove: "1.5x1.3",
  butcher: "1x1", loom: "about 2x1.5", maptable: "2.8x2.1", chess: "1x1", winerack: "1.8x0.8", basin: "0.8x0.8", runner: "a long strip, 1.2 wide", keg: "0.8x0.8", crate: "0.8x0.8", sack: "0.8x0.8",
  tabletop: "tiny, 0.3x0.3", oven: "1.5x1.3", spit: "2.2x1.2", herbs: "1.6x0.6", foodcrate: "0.9x0.9", household: "small, 0.5x0.5" };
const DEFAULT_CHANCE = { wall: 0.6, corner: 0.8, centre: 1, scatter: 0.5, corridor: 0.4, stairs: 1 };
const TYPE_DOC = {
  inn: "common room, kitchen, pantry, rooms to rent, dormitories (a tavern or inn)", manor: "parlour, dining hall, kitchen, library, study, bedrooms, treasure room (a large home)",
  keep: "guard post, barracks, armoury, war room, prison, training hall (a fort)", temple: "shrine, library, dormitories, ritual room (a temple or abbey)",
  workshop: "smithy, weaver, alchemist, storage (a craft guild)", cottage: "main room, kitchen, one or two bedrooms (a small home)",
  smithy: "forge, storage, living rooms", alchemist: "alchemist's workroom, storage, library, bedroom", tower: "study, library, workroom, bedrooms stacked over many floors",
  townhall: "a great hall where the council meets, offices, records, the town chest, a lock-up", office: "the mayor's office by the door, a parlor, a library, a dining room, bedrooms upstairs",
  storehouse: "storerooms (a granary or warehouse) and a small office", guardhouse: "guard post, barracks, armory, cells", stables: "stalls, tack and feed stores, a groom's room"
};
const norm = s => String(s ?? "").toLowerCase().replace(/[_\-()[\]]+/g, " ").replace(/\s+/g, " ").trim();
const family = name => norm(name).replace(/(\s+([a-z]|clr|\d+|\d+x\d+))+$/, "");
const KEYWORDS = ["table", "chair", "stool", "bench", "bed", "bunk", "shelf", "bookcase", "cabinet", "barrel", "crate", "sack", "chest", "torch", "lamp", "light", "rug", "carpet", "stairs", "stair", "door", "statue", "altar", "coffin", "sarcophag", "anvil", "forge", "cauldron", "console", "terminal", "machine", "tube", "tank", "locker", "desk", "pillar", "column", "bone", "skull", "rubble", "plant", "potted", "candle", "banner", "fountain", "well", "cage", "chain", "rack", "wardrobe", "sofa", "bath", "stove", "oven", "bar", "cart", "pipe", "cable", "scanner", "monitor", "computer", "blood", "body", "corpse", "fireplace", "hearth", "brazier", "throne", "weapon", "armor", "armour", "book", "bottle", "keg", "pot", "basket", "hay", "toilet", "sink", "counter", "workbench", "cell", "bars", "lantern", "sconce"];

/** Group the objects of a category by family (the same thing in several colours or numbers counts once). */
function group(items, category) {
  const m = new Map(), mine = items.filter(i => (i.category ?? "objects") === category), seen = new Map();
  const tagsOf = i => [...new Set([...(i.tags ?? []), ...(i.folders ?? [])])];
  for (const i of mine) for (const t of tagsOf(i)) seen.set(t, (seen.get(t) ?? 0) + 1);
  const common = t => mine.length > 20 && seen.get(t) > mine.length * 0.4; // a tag nearly every item has (the pack's own name) says nothing
  for (const i of mine) {
    const k = `${i.packSlug}|${family(i.name)}`, g = m.get(k);
    const words = norm(i.name).toLowerCase(); // a tag the name already says adds nothing
    if (g) g.n++; else m.set(k, { name: i.name, pack: i.packSlug, n: 1, tags: tagsOf(i).filter(t => !common(t) && !words.includes(norm(t).toLowerCase())).slice(0, 2) });
  }
  return [...m.values()];
}
const KEY_RES = KEYWORDS.map(w => new RegExp(`(^|[^a-z])${w}`));
const keyOf = g => { const t = norm(`${g.name} ${g.tags.join(" ")}`).replace(/([a-z])([A-Z])/g, "$1 $2"); const i = KEY_RES.findIndex(r => r.test(t)); return i < 0 ? -1 : i; };
/** Too many to list: take a few of every kind of furniture in turn (tables, beds, torches...), so a big pack is not cut off at the letter C, then the rest. */
function sample(list, max) {
  const buckets = new Map();
  list.forEach((g, i) => { const k = keyOf({ ...g, name: g.name.replace(/([a-z])([A-Z])/g, "$1 $2") }); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); });
  const order = [...buckets.keys()].filter(k => k >= 0), pick = new Set();
  for (let round = 0; pick.size < max && order.some(k => buckets.get(k).length > round); round++) for (const k of order) { const b = buckets.get(k); if (round < b.length && pick.size < max) pick.add(b[round]); }
  for (const i of buckets.get(-1) ?? []) { if (pick.size >= max) break; pick.add(i); }
  return [...pick].sort((a, b) => a - b).map(i => list[i]);
}

/** Everything the AI needs, as one piece of text. */
/** How long a bundle may be, in characters. Free AI chats take about 50,000 characters in one message. */
export const BUNDLE_SIZES = { short: { chars: 50000, label: "Short (about 50,000 characters, for free AI chats)" }, medium: { chars: 120000, label: "Medium (about 120,000 characters)" }, full: { chars: Infinity, label: "Everything (can be very long)" } };
/** Packs from one maker usually share a style: when you have not set a style group, packs whose names start the same (TC..., WFW...) are put together. */
export function guessGroups(slugs) {
  const head = s => (String(s).split(/[_\s-]+/)[0] ?? "").replace(/\d+$/, "").toUpperCase();
  const count = new Map(); for (const s of slugs) { const h = head(s); if (h.length >= 2) count.set(h, (count.get(h) ?? 0) + 1); }
  return Object.fromEntries(slugs.map(s => [s, count.get(head(s)) > 1 ? head(s) : ""]));
}
export function buildBundle({ brief, items, profiles = {}, slugs, size = "short", maxPerPack = null }) {
  const limit = BUNDLE_SIZES[size]?.chars ?? BUNDLE_SIZES.short.chars;
  if (maxPerPack != null || limit === Infinity) return buildBundle0({ brief, items, profiles, slugs, maxPerPack: maxPerPack ?? Infinity });
  // share the room between the packs: a big pack gets more lines than a small one, but not so many that the small ones vanish
  let budget = 4000, text = "";
  for (let k = 0; k < 8; k++) {
    text = buildBundle0({ brief, items, profiles, slugs, budget });
    if (text.length <= limit) { if (k === 0) return text; break; }
    budget = Math.floor(budget * (limit / text.length) * 0.93);
  }
  return text;
}
function buildBundle0({ brief, items, profiles = {}, slugs, maxPerPack = Infinity, budget = null }) {
  const use = items.filter(i => slugs.includes(i.packSlug));
  const out = [];
  out.push(`# Task\nYou are helping design a building for a Foundry VTT map generator ("Dungeondraft Map Builder"). Design the building described below using ONLY the assets listed at the end, then answer with ONE JSON object in the format given. Reply with the JSON only (a code block is fine), no other text.`);
  out.push(`# The building I want\n${brief?.trim() || "(no description given: pick something sensible for the assets)"}`);
  out.push(`# Answer format (${FORMAT})
{
  "format": "${FORMAT}",
  "name": "short name for this theme",
  "description": "one sentence",
  "building": {
    "layout": "house | building | dungeon",
    "buildingType": "${Object.keys(BUILDING_TYPES).join(" | ")}",
    "size": "small | medium | large | huge",
    "floors": 1-12, "basements": 0-10, "underneath": "dungeon | cave",
    "roof": true or false, "roofStyle": "${Object.keys(ROOF_STYLES).join(" | ")}",
    "windows": "none | few | some | many"   (windows in the outside walls above ground; "none" for a fortress, crypt or bunker),
    "footprint": "auto | round"   (optional; "round" makes a round tower: every floor one round room, with stairs against the wall. Use it for wizard towers, lighthouses and watchtowers, with layout "house")
  },
  "look": { "floor": "exact pattern name", "corridor": "exact pattern name", "wall": "exact wall name" },
  "kinds": { "<kind>": ["exact object name", ...], ... },
  "kit": optional, see "Inventing new room types" below
}
Rules:
- Every name must be copied EXACTLY from the asset lists below. Never invent a name. If nothing fits a kind, leave that kind out.
- A name is the whole text of a line BEFORE any "(x2 variants)" note or [tags] in brackets. A size such as "2x1" is part of the name: copy it.
- The same name may be used in several kinds. One name for a kind is fine when only one fits.
- If there is no WALLS list, leave "look.wall" out; if no floor fits, leave "look.floor" out. The module then uses its own.
- "corridor" in "look" is the corridor's floor pattern; the kind "corridor" is objects along corridors.
- Building types, roofs, sizes and "underneath" must be one of the values shown. Basements are always dungeon or cave levels with the module's own rooms (crypts, cells, storage).
- "look.floor" and "look.corridor" come from the PATTERNS lists, "look.wall" from the WALLS lists, "kinds" from the OBJECTS lists.
- Give 2 to 6 names per kind. More variety is good, but they must look like they belong together.
- Prefer packs with a higher quality rank and keep to ONE style group (and one view: top-down or angled) for the whole building. Do not mix packs whose style group differs unless one pack has nothing for that kind.
- Wall lights, torches and banners go on walls; do not put them in kinds meant for the floor.
- "stairs": choose the stairs pictures (up and down if both exist). Only real stairs, ladders or hatches; if the packs have none, leave "stairs" out and the module draws its own stairs.`);
  out.push(`# Kinds you can fill (each is a kind of spot in a room)\n${Object.entries(SLOT_KINDS).map(([k, v]) => `- ${k}: ${v}${KIND_SIZE[k] ? ` (${KIND_SIZE[k]})` : ""}`).join("\n")}
The first six (wall, stairs, corner, centre, scatter, corridor) are the general spots; the others are furniture roles used by particular rooms.
Sizes are the room the module leaves for one object, in grid squares (long side x short side). Choose pictures CLOSE TO THAT SIZE: the size in a name ("2x1", "3x2") is the picture's size in squares. A picture much bigger than its spot is skipped or shrunk, so a 3x2 cabinet must never go in "decor", "scatter", "household", "debris", "tabletop" or "corner" (those are small things, about half a square to one square).
Avoid pictures named "Prefab", "Set" or "Group" in single-object kinds (table, desk, seat, bed, shelf): they already hold chairs, clutter or several pieces, and the module adds its own chairs and clutter around them. Use them only where one big piece is wanted (centre, ritual, longtable).`);
  out.push(`# Building types (buildingType decides which rooms the building gets)\n${Object.entries(BUILDING_TYPES).map(([k, v]) => `- ${k}: ${v}${TYPE_DOC[k] ? ", with " + TYPE_DOC[k] : ""}`).join("\n")}\nIf the building has kinds of rooms that do not exist here (a hospital ward, a laboratory), choose the nearest type and let the assets carry the theme. Room types that exist: ${Object.values(PURPOSES).map(p => p.name).join(", ")}.`);
  out.push(`# Inventing new room types (optional "kit")
Use this when the building needs rooms that do not exist yet (a hospital ward, a laboratory). Add "kit" to your answer and set "building.buildingType" to the kit's id. A kit is data, not code:
"kit": {
  "id": "hospital",                      (letters and digits only)
  "name": "Hospital",
  "roles": { "gurney": { "name": "Gurneys", "words": ["gurney", "stretcher"] } },     (new kinds of furniture; "words" are search words for assets; optional "clear": cells kept free in front)
  "rooms": {
    "ward": { "name": "Patient ward", "min": [6, 5], "story": "one or two sentences a GM can read out about this room",
      "ops": [ { "along": "long", "role": "bed", "w": 1, "h": 2, "gap": 0.6 }, { "along": "short", "role": "gurney", "w": 0.8, "h": 2, "max": 1 }, { "lights": true } ] }
  },
  "building": { "ground": [["reception", "front", 1], ["ward", "any"]], "upper": [["ward", "any", 1]], "fillers": ["ward"], "upfill": ["ward"] }
}
Sizes are in grid squares (1 = one 5-foot square). "min" is the smallest room it fits in: rooms in a house are 4 to 6 squares deep and 4 to 9 long, so keep "min" at [5, 4] or less unless the room is marked big (1), which asks for one of about 6 x 6. A room whose "min" no room reaches is never built. "role" is a furniture kind: reuse one from the list above where it fits, or invent a new one in "roles".
Steps ("ops"), in the order they are laid out. Any step can have "chance" (0 to 1), "minW" and "minH":
- {"along": "N|S|E|W|long|short|all|any", "role", "w", "h", "gap", "max", "prob"}  objects standing against a wall (long and short mean the room's long or short walls)
- {"spread": 1, "role", "w", "h", "n"}  loose objects in the middle
- {"grid": 1, "role", "w", "h", "every"}  a regular grid (pillars, chairs)
- {"tables": 1, "role", "w", "h", "seats": true or false}  tables laid out across the room, with chairs unless seats is false
- {"pile": 1, "role", "w", "h", "nx", "ny", "corner": 0-3}  a block of the same thing built out from a corner; {"heap": 1, ...,"n"} a loose heap
- {"centre": 1, "role", "w", "h"}  one object in the middle;  {"lights": true}  wall lights
"building.ground" lists the rooms of the ground floor, most important first: [room, where, big]. where is front (near the entrance), back, any, or near:<room>. "big" (1) asks for a large room. Rooms may be your own or built in (built-in room ids: ${Object.keys(PURPOSES).filter(k => !PURPOSES[k].custom).join(", ")}).
"ground" is the ground floor's rooms; "upper" the rooms of floors above (empty: same as ground); "fillers" and "upfill" are rooms used to fill leftover space on the ground floor and above. A kit's building replaces the building type: set "building.buildingType" to the kit's id, and you may list built-in rooms in it too. A role in "roles" must also be filled in "kinds". Do not list "stairwell" or hallways: the module adds the stairwell and halls itself, in the same place on every floor.
Keep a kit to 3 to 8 rooms with 3 to 8 steps each. Then fill the furniture kinds your rooms use (including new roles) in "kinds".`);
  out.push(`# Layouts\n- house: hallways with rooms off them, an entrance, rooms that suit the building type. Can have floors above and levels underneath.\n- building: rooms that share walls, no hallways.\n- dungeon: rooms joined by corridors.`);
  const slugsUsed = [...new Set(use.map(i => i.packSlug))], guessed = guessGroups(slugsUsed);
  out.push(`# Pack profiles\n${slugsUsed.map(s => { const p = profileOf(profiles, s), g = p.group || guessed[s]; return `- ${s}: quality rank ${p.rank}/5, ${p.view}, shadows ${p.shadows}${g ? `, style group "${g}"${p.group ? "" : " (guessed from the pack names)"}` : ""}`; }).join("\n")}`);
  const groups = new Map(); for (const cat of ["patterns", "walls", "objects"]) for (const s of slugsUsed) { const l = group(use.filter(i => i.packSlug === s), cat); if (l.length) groups.set(`${cat}|${s}`, l); }
  const weight = new Map([...groups].map(([k, l]) => [k, Math.sqrt(l.length)])), wsum = [...weight.values()].reduce((a, b) => a + b, 0) || 1;
  const capOf = k => budget == null ? maxPerPack : Math.max(25, Math.round(budget * weight.get(k) / wsum));
  for (const [cat, label] of [["patterns", "PATTERNS (floors)"], ["walls", "WALLS"], ["objects", "OBJECTS"]]) {
    for (const s of slugsUsed) {
      let list = groups.get(`${cat}|${s}`); if (!list) continue;
      const total = list.length, cap = capOf(`${cat}|${s}`);
      if (list.length > cap) list = sample(list, cap);
      out.push(`# ${label} from "${s}"${list.length < total ? ` (${list.length} of ${total} shown: a few of every kind of furniture)` : ""}\n${list.map(g => `${g.name}${g.n > 1 ? ` (x${g.n} variants)` : ""}${g.tags.length ? ` [${g.tags.join(", ")}]` : ""}`).join("\n")}`);
    }
  }
  return out.join("\n\n");
}

/** JSON as AIs write it: also takes line and block comments and a comma before } or ]. */
function looseJSON(src) {
  try { return JSON.parse(src); } catch (e) { /* try the loose form */ }
  let out = "", inStr = false, esc = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inStr) { out += c; if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; out += c; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; out += "\n"; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 1; continue; }
    out += c;
  }
  out = out.replace(/,(\s*[}\]])/g, "$1");
  try { return JSON.parse(out); } catch (e) { throw new Error(tl("Ai.NotValidJson", "The AI's answer is not valid JSON ({error}). Ask it to send the JSON again.", { error: e.message })); }
}

/** Find the JSON object in whatever the AI wrote (code fences, chatter before and after). */
export function parseAnswer(text) {
  const t = String(text ?? ""); const start = t.indexOf("{"); if (start < 0) throw new Error(tl("Ai.NoJson", "There is no JSON in that text."));
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (inStr) { if (esc) esc = false; else if (c === "\\") esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true; else if (c === "{") depth++; else if (c === "}" && --depth === 0) { const o = looseJSON(t.slice(start, i + 1)); if (o.format !== FORMAT) throw new Error(tl("Ai.WrongFormat", "This is not a {want} answer (its \"format\" is {got}). Paste the whole answer, or ask the AI to follow the answer format in the bundle.", { want: FORMAT, got: o.format ? `"${o.format}"` : tl("Ai.Missing2", "missing") })); return o; }
  }
  throw new Error(tl("Ai.CutOff", "The JSON in that text is cut off. Ask the AI to continue and paste the whole answer."));
}

const tokens = s => new Set(norm(s).split(" ").filter(Boolean));
function matcher(items) {
  const byNorm = new Map(); for (const i of items) { const k = `${i.category ?? "objects"}|${norm(i.name)}`; if (!byNorm.has(k)) byNorm.set(k, i); }
  return (name, cats) => {
    const TAGS = /\s+\[(?:[^[\]]|\[[^[\]]*\])*\]\s*$/; // " [tag, [ADA]tag]" at the end, as the lists show them
    name = String(name).trim().replace(TAGS, "").replace(/\s*\(x\d+ variants?\)\s*$/i, "").replace(TAGS, "").trim();
    for (const c of cats) { const hit = byNorm.get(`${c}|${norm(name)}`); if (hit) return { item: hit, how: "exact" }; }
    const want = tokens(name); let best = null;
    for (const i of items) { if (!cats.includes(i.category ?? "objects")) continue; const have = tokens(i.name); let inter = 0; for (const w of want) if (have.has(w)) inter++; const score = inter / (want.size + have.size - inter || 1); if (score >= 0.6 && (!best || score > best.score)) best = { item: i, how: "close", score }; }
    return best;
  };
}

/** Check an answer against the real assets. Returns { theme, start, report } (nothing is saved here). */
export function applyAnswer(ans, items, profiles = {}, { minRank = 1 } = {}) {
  const kitRes = ans.kit ? cleanKit(ans.kit) : null;
  if (kitRes?.kit) registerKit(kitRes.kit);
  const find = matcher(items), report = { exact: 0, close: [], missing: [], dropped: [], notes: [] };
  const get = (name, cats, where) => { const r = find(String(name ?? ""), cats); if (!r) { report.missing.push(`${where}: "${name}"`); return null; } if (r.how === "close") report.close.push(tl("Ai.Became", "{where}: \"{name}\" became \"{found}\"", { where, name, found: r.item.name })); else report.exact++; return r.item; };
  if (kitRes) { report.notes.push(...kitRes.problems); if (kitRes.kit) report.notes.push(tl("Ai.NewRoomTypes", "New room types: {names}.", { names: Object.values(kitRes.kit.rooms).map(r => r.name).join(", ") })); }
  const look = {};
  for (const [key, cat, as] of [["floor", "patterns", "room"], ["corridor", "patterns", "corridor"], ["wall", "walls", "wall"]]) { const n = ans.look?.[key]; if (n) { const it = get(n, [cat], `look ${key}`); if (it) look[as] = toPayload(it); } }
  if (!look.corridor && look.room) look.corridor = look.room;
  const assigns = [];
  for (const [kind, names] of Object.entries(ans.kinds ?? {})) {
    if (!SLOT_KINDS[kind]) { report.notes.push(tl("Ai.UnknownKind", "Unknown kind \"{kind}\" was skipped.", { kind })); continue; }
    let found = (Array.isArray(names) ? names : []).slice(0, 8).map(n => get(n, ["objects"], kind)).filter(Boolean);
    const ranked = found.filter(i => profileOf(profiles, i.packSlug).rank >= minRank);
    if (ranked.length < found.length) report.dropped.push(tl("Ai.RankedBelow", "{kind}: {n} asset(s) from packs ranked below {rank}", { kind, n: found.length - ranked.length, rank: minRank }));
    found = ranked.length ? ranked : found;
    const top = Math.max(0, ...found.map(i => profileOf(profiles, i.packSlug).rank));
    const keep = found.filter(i => profileOf(profiles, i.packSlug).rank >= top - 1); // do not mix the best art with the worst
    if (keep.length < found.length && keep.length) report.dropped.push(tl("Ai.LowerRanked", "{kind}: {n} asset(s) from a much lower-ranked pack", { kind, n: found.length - keep.length }));
    const use = keep.length ? keep : found;
    if (use.length) assigns.push({ kind, chance: DEFAULT_CHANCE[kind] ?? 0.8, assets: use.map(toPayload) });
  }
  const b = ans.building ?? {}, size = SIZE_MAP[b.size] ?? SIZE_MAP.medium;
  const fix = (what, v, used) => { if (v !== undefined && v !== null && String(v) !== String(used)) report.notes.push(tl("Ai.NotPossible", "{what} \"{value}\" is not possible, so it is {used}.", { what: tl(`Ai.Field.${what.replace(/ /g, "")}`, what), value: v, used })); };
  const ROOF_ALIAS = { slate: "shingle", shingles: "shingle", clay: "tile", tiles: "tile", wood: "shake", wooden: "shake", shakes: "shake" };
  if (b.roofStyle && !ROOF_STYLES[b.roofStyle] && ROOF_ALIAS[String(b.roofStyle).toLowerCase()]) b.roofStyle = ROOF_ALIAS[String(b.roofStyle).toLowerCase()];
  if (typeof b.windows === "string" && ["none", "few", "some", "many"].includes(b.windows.trim().toLowerCase())) b.windows = b.windows.trim().toLowerCase();
  const layout = ["house", "building", "dungeon"].includes(b.layout) ? b.layout : "house";
  const type = kitRes?.kit ? kitRes.kit.id : BUILDING_TYPES[b.buildingType] ? b.buildingType : "auto";
  const clamp = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || d));
  const name = String(ans.name ?? tl("Ai.DefaultName", "AI theme")).slice(0, 60);
  const opts = { layout, buildingType: layout === "dungeon" ? "auto" : type, ...size, floors: layout === "dungeon" ? 1 : clamp(b.floors, 1, 12, 1), basements: clamp(b.basements, 0, 10, 0), basementType: b.underneath === "cave" ? "cave" : "dungeon", roof: layout !== "dungeon" && !!b.roof, footprint: layout === "house" && (String(b.footprint ?? "").toLowerCase() === "round" || (b.footprint == null && (type === "tower" || /tower|spire|lighthouse|minaret/i.test(`${type} ${kitRes?.kit?.name ?? ""}`)))) ? "round" : "auto", windows: layout === "dungeon" ? "none" : ["none", "few", "some", "many"].includes(b.windows) ? b.windows : "some", roofStyle: ROOF_STYLES[b.roofStyle] ? b.roofStyle : "shingle", levels: {} };
  fix("Size", b.size, SIZE_MAP[b.size] ? b.size : "medium"); fix("Layout", b.layout, layout);
  if (!kitRes?.kit && layout !== "dungeon") fix("Building type", b.buildingType, type);
  fix("Floors", b.floors, opts.floors); fix("Basements", b.basements, opts.basements);
  if (b.underneath && b.underneath !== "dungeon" && b.underneath !== "cave") fix("Underneath", b.underneath, opts.basementType);
  if (b.roof && layout !== "dungeon") fix("Roof style", b.roofStyle, opts.roofStyle);
  if (layout !== "dungeon") fix("Windows", b.windows, opts.windows);
  if (opts.basements) opts.levels[-1] = { layout: opts.basementType === "cave" ? "cave" : "dungeon", type: "dungeon" };
  const theme = { name, assigns, look, doorOpts: { locked: 15, secret: 5, hallSecret: null }, ...(kitRes?.kit ? { kit: kitRes.kit } : {}) };
  const has = Object.keys(ans.kinds ?? {}).filter(k => assigns.some(a => a.kind === k)).slice(0, 6).map(k => SLOT_KINDS[k]);
  const start = { id: "u:" + name, name, text: String(ans.description ?? tl("Ai.DefaultText", "Designed with AI from your own assets.")).slice(0, 160), opts, preset: "u:" + name, belowTheme: "dungeon", ai: true, has };
  if (!assigns.length && !Object.keys(look).length) report.notes.push(tl("Ai.NothingMatched", "None of the names in that answer match your assets, so nothing was imported. Check that you pasted the list from the same packs."));
  return { theme, start, report };
}

export function reportText(r) {
  const parts = [tl("Ai.Exact", "{n} names matched exactly.", { n: r.exact })];
  if (r.close.length) parts.push(tl("Ai.Closest", "Matched by closest name (check these): {list}", { list: r.close.slice(0, 6).join("; ") + (r.close.length > 6 ? "…" : "") }));
  if (r.missing.length) parts.push(r.missing.length > 6 ? tl("Ai.MissingMore", "Not found and left out: {list} (+{more} more)", { list: r.missing.slice(0, 6).join("; "), more: r.missing.length - 6 }) : tl("Ai.Missing", "Not found and left out: {list}", { list: r.missing.join("; ") }));
  if (r.dropped.length) parts.push(tl("Ai.Dropped", "Left out because of pack ranks: {list}", { list: r.dropped.join("; ") }));
  return [...parts, ...r.notes].join("\n");
}
