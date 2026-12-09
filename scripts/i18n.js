/**
 * localizeTables() puts the translated names into the name tables (room purposes, kinds of building, wards...),
 * once, when Foundry has loaded the language. Outside Foundry they stay English. See text.js for t() and tl().
 */
import { BUILDING_TYPES, ROOM_SHAPES, FOOTPRINTS, HALL_STYLES, LEVEL_LAYOUTS, SLOT_KINDS, WINDOW_LEVELS } from "./layout.js";
import { PURPOSES, ROLES } from "./rooms.js";
import { STAIR_TYPES } from "./stairs.js";
import { ROOF_STYLES } from "./bake.js";
import { TOWN_SIZES, TOWN_TYPES, TOWN_MUST, TOWN_SHAPES, TOWN_CLIMATES, TOWN_WATERS, TOWN_LAND } from "./town.js";
import { WARD_KINDS } from "./city.js";
import { BUILTIN, THEMES } from "./presets.js";
import { RECIPES } from "./recipes.js";
import { BUNDLE_SIZES } from "./aipack.js";

import { t } from "./text.js";

const has = k => !!globalThis.game?.i18n?.has?.(`DDMB.${k}`);

/** Every translatable name in the tables: [key, get, set]. Also used to write lang/en.json. */
export function tableEntries() {
  const out = [];
  const add = (key, obj, prop) => { if (typeof obj?.[prop] === "string") out.push([key, () => obj[prop], v => { obj[prop] = v; }]); };
  const flat = { BuildingType: BUILDING_TYPES, RoomShape: ROOM_SHAPES, Footprint: FOOTPRINTS, HallStyle: HALL_STYLES, SlotKind: SLOT_KINDS, StairType: STAIR_TYPES, RoofStyle: ROOF_STYLES, TownType: TOWN_TYPES, Windows: WINDOW_LEVELS };
  for (const [n, tab] of Object.entries(flat)) for (const k of Object.keys(tab)) add(`${n}.${k}`, tab, k);
  for (const p of LEVEL_LAYOUTS) add(`LevelLayout.${p[0]}`, p, 1);
  for (const [k, v] of Object.entries(PURPOSES)) { add(`Purpose.${k}.Name`, v, "name"); add(`Purpose.${k}.Story`, v, "story"); }
  for (const [k, v] of Object.entries(ROLES)) add(`Role.${k}`, v, "name");
  for (const [k, v] of Object.entries(TOWN_SIZES)) { add(`TownSize.${k}.Name`, v, "name"); add(`TownSize.${k}.Text`, v, "text"); }
  for (const [k, v] of Object.entries(TOWN_MUST)) add(`TownMust.${k}`, v, "name");
  for (const [n, tab] of Object.entries({ TownShape: TOWN_SHAPES, Climate: TOWN_CLIMATES, Water: TOWN_WATERS, Land: TOWN_LAND }))
    for (const [k, v] of Object.entries(tab)) { add(`${n}.${k}.Name`, v, 0); add(`${n}.${k}.Text`, v, 1); }
  for (const [k, v] of Object.entries(WARD_KINDS)) { add(`Ward.${k}.Name`, v, "name"); add(`Ward.${k}.Brush`, v, "brush"); }
  for (const v of BUILTIN) add(`Builtin.${v.id}`, v, "name");
  for (const v of THEMES) add(`Theme.${v.id}`, v, "name");
  for (const v of RECIPES) { add(`Recipe.${v.id}.Name`, v, "name"); add(`Recipe.${v.id}.Text`, v, "text"); (v.has ?? []).forEach((_, i) => add(`Recipe.${v.id}.Has${i}`, v.has, i)); }
  for (const [k, v] of Object.entries(BUNDLE_SIZES)) add(`BundleSize.${k}`, v, "label");
  return out;
}

let done = false;
export function localizeTables() {
  if (done) return; done = true;
  for (const [k, , set] of tableEntries()) if (has(k)) set(t(k));
}
