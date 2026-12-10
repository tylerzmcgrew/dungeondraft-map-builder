import { pickTraps, trapNotes, trapText, trapRule, trapName, TRAPS } from "./traps.js";
import { mountBuilder } from "./ui.js";
import { bakeMap, bakeRoof, chimneyStacks, stacksOnFloor, canvasToBlob, wallThickness, secretDoorTexture, WALL_FRAC } from "./bake.js";
import { wallData, propTiles, propLights } from "./build.js";
import { makePlan, buildLayout, rollDoors } from "./layout.js";
import { stairGeometry } from "./stairs.js";
import { loadBasics } from "./basics.js";
import { roomNotes } from "./notes.js";
import { bakeTown, townWalls, groundOf } from "./town.js";
import { shipDeckName, paintWater, paintHullWater, paintSails, hullPoly, clipRect, SHIP_KINDS, MARGIN as SHIP_MARGIN } from "./ship.js";
import { t as loc, tl } from "./text.js";
import { makeEncounter, paintEncounter, ENC_SITES, ENC_SIZES, ENC_CLIMATES } from "./encounter.js";
import { localizeTables } from "./i18n.js";

let basicsP = null;
const basics = () => (basicsP ??= loadBasics("dungeondraft-map-builder", p => foundry.utils.getRoute(p.split("/").map(encodeURIComponent).join("/"))).catch(e => { console.warn(e); return null; }));

const MOD = "dungeondraft-map-builder", DDT = "dungeondraft-tiles";
const { ApplicationV2 } = foundry.applications.api;
const api = () => game.modules.get(DDT)?.api;
const route = p => foundry.utils.getRoute(p.split("/").map(encodeURIComponent).join("/"));
const thumbUrl = p => route(p.thumb || p.src);
const storage = {
  get: k => { try { return localStorage.getItem(`${MOD}.${k}`); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(`${MOD}.${k}`, v); } catch (e) { /* ignore */ } }
};

class PlainApp extends ApplicationV2 {
  async _renderHTML() { return null; }
  _replaceHTML(result, content) { if (!content.querySelector(".ddmb-mount")) content.replaceChildren(Object.assign(document.createElement("div"), { className: "ddmb-mount" })); }
  get mountEl() { return this.element.querySelector(".ddmb-mount"); }
}

const PICK = {
  floor: { title: loc("App.ChooseAFloor"), cats: ["patterns", "terrain", "materials"] },
  wall: { title: loc("App.ChooseWalls"), cats: ["walls", "patterns", "terrain", "paths"] },
  prop: { title: loc("App.ChooseAnObject"), cats: ["objects"] }
};

class PickerApp extends PlainApp {
  static DEFAULT_OPTIONS = { id: "ddmb-picker", classes: ["ddt", "ddmb-win"], tag: "div", window: { title: loc("App.ChooseAnAsset"), icon: "fa-solid fa-cubes", resizable: true }, position: { width: 900, height: 620 } };
  async _onRender(context, options) {
    await super._onRender?.(context, options);
    if (this._mounted) return;
    this._mounted = true;
    const mount = this.mountEl;
    mount.style.height = "100%"; mount.textContent = loc("App.Loading");
    const cfg = PICK[this.what];
    const library = [...(await basics() ? [await basics()] : []), ...(await api().loadLibrary())];
    const packs = library.map(p => ({ ...p, items: p.items.filter(i => cfg.cats.includes(i.category)) })).filter(p => p.items.length);
    if (library.length && !packs.length) {
      const names = cfg.cats.map(c => c[0].toUpperCase() + c.slice(1)).join(", ");
      mount.replaceChildren(Object.assign(document.createElement("div"), { className: "ddt-empty", innerHTML:
        loc("App.H3NoneOfYourImported", { names: foundry.utils.escapeHTML(names) }) +
        loc("App.PYourPacksAreImported", { kinds: foundry.utils.escapeHTML(names) }) +
        loc("App.POpenThePackManager") }));
      const btn = Object.assign(document.createElement("button"), { type: "button", innerHTML: `<i class="fa-solid fa-file-import"></i> ${foundry.utils.escapeHTML(loc("App.ImportPacks"))}` });
      btn.addEventListener("click", () => api().openManager());
      mount.firstChild.append(btn);
      return;
    }
    this._ui = api().mountBrowser(mount, { packs, storage, onImport: () => api().openManager(), onBrush: p => { const done = this.done; this.close(); done?.(p); } });
  }
  async _onClose(o) { this._ui?.destroy(); return super._onClose?.(o); }
  static open(what, done) {
    foundry.applications.instances.get("ddmb-picker")?.close();
    const app = new PickerApp();
    app.what = what; app.done = done;
    app.options.window.title = PICK[what].title;
    return app.render({ force: true });
  }
}

async function loadImage(src) {
  const res = await fetch(route(src));
  if (!res.ok) throw new Error(loc("App.CouldNotLoad", { src }));
  return createImageBitmap(await res.blob());
}

/** Foundry's animated doors: which picture, animation and sound each kind of door gets (null = paint the doors into the map). */
function doorFx(S) {
  if (!S.doorFx?.animated) return null;
  const sounds = CONFIG.Wall?.doorSounds ?? {};
  const keys = Object.keys(sounds);
  const find = (...res) => { for (const re of res) { const k = keys.find(k => re.test(k)); if (k) return k; } return ""; };
  const field = foundry.documents.WallDocument.schema?.getField?.("animation");
  const animFields = field?.fields ? new Set(Object.keys(field.fields)) : null;
  const base = `modules/${MOD}/assets/doors`;
  if (!animFields) console.warn("Map Builder: this Foundry has no door animation field on walls; doors are painted into the map instead.");
  return {
    animation: animFields ? { type: (Object.keys(CONFIG.Wall?.animationTypes ?? {}).includes(S.doorFx.type) ? S.doorFx.type : Object.keys(CONFIG.Wall?.animationTypes ?? {})[0] ?? S.doorFx.type), duration: S.doorFx.duration, strength: S.doorFx.type === "slide" ? 1 : 1 } : null,
    animFields,
    textures: { normal: `${base}/door-wood.webp`, locked: `${base}/door-iron.webp`, secret: `${base}/door-stone.webp` },
    sounds: { normal: find(/wood/i, /light/i, /basic/i), locked: find(/metal/i, /iron/i, /heavy/i, /wood/i), secret: find(/stone/i, /sliding/i, /heavy/i) }
  };
}

const MASS = "multi-token-edit";
/** Baileywiki Mass Edit's Linker: floor pieces (and the roof) are two-way linked, everything else only receives. Moving the building moves all of it; moving or deleting a prop or wall leaves the building alone. */
const massEditOn = S => !!game.modules.get(MASS)?.active && S.opts?.linkBuilding !== false;
const linkFlag = (S, type) => (massEditOn(S) && S.linkId ? { flags: { [MASS]: { links: [{ id: S.linkId, type, label: "Building" }] } } } : {});
const withFlags = (arr, S, type) => arr.map(d => { const f = linkFlag(S, type); return f.flags ? { ...d, flags: { ...(d.flags ?? {}), ...f.flags } } : d; });
const LINK_TWO_WAY = 0, LINK_RECEIVE = 1;

/** Put the finished building into Mass Edit's preset browser: the floor pieces are the preset, everything else is attached to it. */
async function savePreset(S, scene, levels, docs, name) {
  try {
    const api = game.modules.get(MASS)?.api; if (!api?.createPreset || !docs.main?.length) { console.warn("Map Builder: Mass Edit has no createPreset", api); return; }
    // Mass Edit only lists a new preset once its index for the working compendium exists (Baileywiki's own content module recovers it first)
    try { const wp = game.settings.get(MASS, "workingPack") || "world.mass-edit-presets-main"; if (!game.packs.get(wp)?._meIndex && api.recoverPresetIndex) await api.recoverPresetIndex(wp); }
    catch (e) { console.warn("Map Builder: could not prepare Mass Edit's preset index", e); }
    const obj = d => d.toObject();
    const attached = [];
    for (const dn of ["Wall", "Tile", "Region"]) for (const d of docs[dn] ?? []) attached.push({ documentName: dn, data: obj(d) });
    const metaLevels = levels.map(l => ({ id: l._id, name: l.name, elevation: { top: l.elevation.top, bottom: l.elevation.bottom }, visibility: { levels: [...(l.visibility?.levels ?? [])] } }));
    const made = await api.createPreset({ name, documentName: "Tile", data: docs.main.map(obj), attached, img: docs.main[0].texture.src, gridSize: scene.grid.size, tags: ["building", "dungeondraft-map-builder"], metadata: { coreVersion: game.version, ...(metaLevels.length ? { levels: metaLevels } : {}) } });
    const pack = game.settings.get(MASS, "workingPack");
    const found = await api.getPresets?.({ name, types: ["Tile"], externalCompendiums: false, virtualDirectory: false }).catch(() => null);
    console.log("Map Builder: Mass Edit preset", { made, pack, found });
    if (!made?.length && !found?.length) throw new Error(`Mass Edit did not create it (working compendium: ${pack}, ${game.packs.get(pack) ? "exists" : "does not exist"})`);
    ui.notifications.info(loc("App.WasAddedToMassEdit", { name, pack }));
    if (S.opts?.openBrowser !== false) try { api.openPresetBrowser?.({ documentName: "Tile", query: name }); } catch (e) { console.warn("Map Builder: could not open the Preset Browser", e); }
  } catch (e) { console.warn("Map Builder: could not add the building to Mass Edit's presets", e); ui.notifications.warn(loc("App.TheBuildingWasMadeBut", { error: e.message ?? e })); }
}

async function buildScene(S, quiet = false, target = null) {
  if (!S.linkId) S = { ...S, linkId: foundry.utils.randomID() };
  const a = api();
  const L = S.L;
  const ppsq = Number(game.settings.get(DDT, "pxPerSquare")) || 256;
  let cellPx = S.cellPx;
  const maxPx = 16000;
  if (Math.max(L.cols, L.rows) * cellPx > maxPx) { cellPx = Math.floor(maxPx / Math.max(L.cols, L.rows)); ui.notifications.warn(loc("App.TheMapIsVeryLarge", { cellPx })); }

  // 1. unpack every asset we need (asks for a pack file once per pack if it is not loaded yet)
  const images = {}, overrides = { rooms: {}, corridors: {} };
  const looks = new Map(); // src -> payload
  for (const p of Object.values(S.look)) if (p) looks.set(p.src, p);
  for (const grp of [S.over.rooms, S.over.corridors]) for (const o of Object.values(grp)) for (const p of [o.floor, o.wall]) if (p) looks.set(p.src, p);
  const extra = [...Object.values(S.slotOv ?? {}).map(o => o.asset), ...(S.custom ?? []).map(c => c.asset)].filter(Boolean);
  const props = [...new Map([...S.assigns.flatMap(x => x.assets), ...extra].map(as => [as.src, as])).values()];
  {
    // Dungeondraft Asset Tiles asks for a pack's original file when an object has not been copied into Foundry yet. Ask once for every pack that needs it,
    // and when a file is not given, offer to build without that pack's objects instead of asking again and again.
    const all = [...looks.values(), ...props], absent = [], has = async it => { try { return !!(await a.fileExists(it.src)); } catch (e) { return false; } };
    if (typeof a.fileExists === "function") for (const it of all) if (!(await has(it))) absent.push(it);
    const byPack = new Map(); for (const it of absent) if (!byPack.has(it.pack)) byPack.set(it.pack, it);
    const gone = new Set();
    if (byPack.size) {
      ui.notifications.info(loc("App.NeedsPackFile", { names: [...byPack.keys()].join(", ") }));
      await a.ensureAssets([...byPack.values()]);
      for (const [pk, it] of byPack) if (!(await has(it))) gone.add(pk);
    }
    if (gone.size) {
      const names = [...gone].join(", "), needed = [...looks.values()].some(p => gone.has(p.pack));
      if (needed) { ui.notifications.error(loc("App.TheFloorsOrWallsCome", { names })); return null; }
      const go = await foundry.applications.api.DialogV2.confirm({ window: { title: loc("App.PackFileMissing") }, content: loc("App.PThePackFileFor", { names: foundry.utils.escapeHTML(names) }), yes: { label: loc("App.BuildWithoutThem") }, no: { label: loc("App.Cancel") }, rejectClose: false }).catch(() => false);
      if (!go) { ui.notifications.warn(loc("App.BuildCancelled")); return null; }
      const bad = as => as && gone.has(as.pack);
      S = { ...S, assigns: S.assigns.map(x => ({ ...x, assets: x.assets.filter(as => !bad(as)) })), slotOv: Object.fromEntries(Object.entries(S.slotOv ?? {}).map(([k, o]) => [k, o?.asset && bad(o.asset) ? { removed: true } : o])), custom: (S.custom ?? []).filter(c => !bad(c.asset)) };
      for (let i = props.length - 1; i >= 0; i--) if (bad(props[i])) props.splice(i, 1);
      extra.splice(0, extra.length, ...extra.filter(x => !bad(x)));
    }
    if (!(await a.ensureAssets([...looks.values(), ...props]))) { ui.notifications.warn(loc("App.BuildCancelled")); return null; }
  }
  const loaded = new Map();
  for (const p of looks.values()) loaded.set(p.src, { img: await loadImage(p.src), category: p.category });
  for (const [k, p] of Object.entries(S.look)) if (p) images[k] = loaded.get(p.src);
  for (const [kind, grp] of [["rooms", S.over.rooms], ["corridors", S.over.corridors]]) {
    for (const [id, o] of Object.entries(grp)) overrides[kind][id] = { floor: o.floor ? loaded.get(o.floor.src) : null, wall: o.wall ? loaded.get(o.wall.src) : null };
  }

  // 2. paint floors and walls into one background image
  ui.notifications.info(loc("App.PaintingTheMap"));
  const fx = doorFx(S);
  // painted at up to twice the size of the scene grid and shown scaled down, so the map stays sharp when zoomed in
  const bakePx = Math.max(cellPx, Math.min(256, Math.floor(Math.sqrt(60e6 / (L.cols * L.rows))), Math.floor(8192 / Math.max(L.cols, L.rows)))), q = bakePx / cellPx;
  const cv = bakeMap(L, { cellPx: bakePx, ppsq, images, overrides, doorStates: S.doorStates, animatedDoors: !!fx?.animation, wallShadow: S.wallShadow ?? 1.6, wallFrac: S.wallThick ?? WALL_FRAC });
  // The map is cut into one tile per room and one per hallway (so moving or swapping a room is one tile), not into a grid of pieces.
  // Every tile holds only the squares it owns, plus a 2 px overlap so no hairline shows between neighbours.
  const dir = `worlds/${game.world.id}/dungeon-builder`;
  const slug = (S.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "dungeon").toLowerCase();
  const stamp = Date.now().toString(36), pieces = [];
  await a.ensureDir?.(dir);
  const ship = S.opts.layout === "ship", MAXT = ship ? 16384 : 4096, PAD = 2; // (a ship's deck is one picture, whatever its size: the deck is moved as one)
  const cellOwner = new Array(L.cols * L.rows).fill(null);
  const ownerAt = (x, y) => { // who a square belongs to; empty squares beside a room or hallway belong to it (its shadow falls there)
    const i = y * L.cols + x, t = L.type[i];
    if (t === 1) return L.roomAt[i] >= 0 ? `room${L.roomAt[i] + 1}` : null;
    if (t === 2) return `hall${(L.corrAt?.[i] ?? -1) + 2}`;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= L.cols || yy >= L.rows) continue;
      const tt = L.type[yy * L.cols + xx];
      if (tt === 1 && L.roomAt[yy * L.cols + xx] >= 0) return `room${L.roomAt[yy * L.cols + xx] + 1}`;
      if (tt === 2) return `hall${(L.corrAt?.[yy * L.cols + xx] ?? -1) + 2}`;
    }
    return null;
  };
  const groups = new Map();
  const perRoom = !ship && !L.union && !L.caveCell?.some?.(Boolean);
  if (perRoom) {
    for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) { const o = ownerAt(x, y); if (o) { if (!groups.has(o)) groups.set(o, []); groups.get(o).push([x, y]); } }
  } else groups.set(ship ? "deck" : "map", Array.from({ length: L.cols * L.rows }, (_, i) => [i % L.cols, Math.floor(i / L.cols)]).filter(([x, y]) => ownerAt(x, y))); // cave maps have no room outlines on the grid: one block, cut into big pieces
  for (const [name, cells] of groups) {
    const x0 = Math.min(...cells.map(c => c[0])), y0 = Math.min(...cells.map(c => c[1])), x1 = Math.max(...cells.map(c => c[0])) + 1, y1 = Math.max(...cells.map(c => c[1])) + 1;
    const step = Math.max(1, Math.floor((MAXT - 2 * PAD) / bakePx)); // squares per piece when a block is too big for one texture
    let n = 0;
    for (let cy = y0; cy < y1; cy += step) for (let cx = x0; cx < x1; cx += step) {
      const mine = cells.filter(([x, y]) => x >= cx && x < cx + step && y >= cy && y < cy + step);
      if (!mine.length) continue;
      const bx0 = Math.min(...mine.map(c => c[0])), by0 = Math.min(...mine.map(c => c[1])), bx1 = Math.max(...mine.map(c => c[0])) + 1, by1 = Math.max(...mine.map(c => c[1])) + 1;
      const px = Math.max(0, bx0 * bakePx - PAD), py = Math.max(0, by0 * bakePx - PAD), pw = Math.min(cv.width, bx1 * bakePx + PAD) - px, ph = Math.min(cv.height, by1 * bakePx + PAD) - py;
      const part = document.createElement("canvas"); part.width = pw; part.height = ph;
      const g = part.getContext("2d");
      for (const [x, y] of mine) {
        const sx = Math.max(0, x * bakePx - PAD), sy = Math.max(0, y * bakePx - PAD), ex = Math.min(cv.width, (x + 1) * bakePx + PAD), ey = Math.min(cv.height, (y + 1) * bakePx + PAD);
        g.drawImage(cv, sx, sy, ex - sx, ey - sy, sx - px, sy - py, ex - sx, ey - sy);
      }
      const path = `${dir}/${slug}-${S.seed}-${stamp}-${name}${n ? "-" + (n + 1) : ""}.png`; n++;
      await a.uploadTo(path, await canvasToBlob(part), "image/png");
      pieces.push({ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: (px + pw / 2) / q, y: (py + ph / 2) / q, width: pw / q, height: ph / q, locked: !ship, sort: -1000, flags: { [MOD]: { part: name } } }); // (a ship's deck is left unlocked: it is the handle the ship is moved by)
    }
  }

  // a secret door is a gap in the painted wall, covered by a tile cut from the very same wall pixels: it cannot be told from the wall until the door is opened
  const secretTiles = [];
  for (const [i, tex] of cv.secretTextures ?? []) {
    const d = L.doors[i], path = `${dir}/${slug}-${S.seed}-${stamp}-secret${i}.png`;
    await a.uploadTo(path, await canvasToBlob(tex), "image/png");
    const cx = (d.x1 + d.x2) / 2 * cellPx, cy = (d.y1 + d.y2) / 2 * cellPx;
    secretTiles.push({ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: cx, y: cy, width: tex.width / q, height: tex.height / q, rotation: Math.atan2(d.y2 - d.y1, d.x2 - d.x1) * 180 / Math.PI, locked: true, sort: -900, flags: { [MOD]: { secretAt: `${Math.round(cx)},${Math.round(cy)}` } } });
  }

  // 3. scene, walls, doors and props (on a level of an existing scene when `target` is given)
  const lv = target ? { levels: [target.levelId] } : {};
  const tagT = arr => (target ? arr.map(d => ({ ...d, ...lv, elevation: target.bottom })) : arr), tagW = arr => (target ? arr.map(d => ({ ...d, ...lv })) : arr);
  let scene = target?.scene;
  if (!scene) {
    scene = await getDocumentClass("Scene").create({
      name: S.name, width: L.cols * cellPx, height: L.rows * cellPx, padding: 0, backgroundColor: "#0b0b0e",
      grid: { size: cellPx, distance: 5, units: "ft" }, tokenVision: true
    });
    // make sure Foundry kept the size we asked for (anything outside the scene rectangle is not drawn)
    const want = { width: L.cols * cellPx, height: L.rows * cellPx };
    SHIP_OPTS = S.opts.layout === "ship" ? S.opts : null; await shipWater(scene, S, L.cols, L.rows, cellPx);
    if (scene.width !== want.width || scene.height !== want.height) await scene.update({ ...want, padding: 0 });
    if (scene.width !== want.width || scene.height !== want.height) {
      console.warn("Map Builder: scene size", scene.width, scene.height, "wanted", want);
      ui.notifications.warn(loc("App.FoundryMadeTheSceneBut", { width: scene.width, height: scene.height, width2: want.width, height2: want.height }));
    }
  }
  // the map is a few locked tiles at the bottom (pieces of at most 1000 px), so it can be moved or swapped like any other tile
  const docs = { main: [], Tile: [], Wall: [], Region: [] };
  docs.main = await scene.createEmbeddedDocuments("Tile", withFlags(tagT(pieces), S, LINK_TWO_WAY));
  if (secretTiles.length) docs.Tile.push(...await scene.createEmbeddedDocuments("Tile", withFlags(tagT(secretTiles), S, LINK_RECEIVE)));
  try { docs.Wall.push(...await scene.createEmbeddedDocuments("Wall", withFlags(tagW(wallData(L, cellPx, S.doorStates, fx, { distance: scene.grid?.distance ?? 5 })), S, LINK_RECEIVE))); }
  catch (e) {
    console.warn("Map Builder: animated doors were refused, building plain doors instead", e);
    ui.notifications.warn(loc("App.FoundryDidNotAcceptThe"));
    docs.Wall.push(...await scene.createEmbeddedDocuments("Wall", withFlags(tagW(wallData(L, cellPx, S.doorStates, null, { distance: scene.grid?.distance ?? 5 })), S, LINK_RECEIVE)));
  }
  const tiles = propTiles(L, { cellPx, ppsq, assigns: S.assigns, slotOv: S.slotOv, custom: S.custom, seed: S.seed, wallInset: wallThickness(images.wall, cellPx, ppsq, S.wallThick ?? WALL_FRAC) / 2 });
  if (tiles.length) docs.Tile.push(...await scene.createEmbeddedDocuments("Tile", withFlags(tagT(tiles), S, LINK_RECEIVE)));
  let lightCount = 0;
  if (S.opts.lights !== false) { // torches, lamps, braziers and fires give light, and the scene is darkened so they matter
    const lights = propLights(L, { cellPx, ppsq, assigns: S.assigns, slotOv: S.slotOv, custom: S.custom, seed: S.seed, wallInset: wallThickness(images.wall, cellPx, ppsq, S.wallThick ?? WALL_FRAC) / 2 });
    if (lights.length) {
      try { await scene.createEmbeddedDocuments("AmbientLight", withFlags(tagT(lights), S, LINK_RECEIVE)); lightCount = lights.length; } // (linked: a ship's lanterns sail with her)
      catch (e) {
        try { await scene.createEmbeddedDocuments("AmbientLight", withFlags(lights, S, LINK_RECEIVE)); lightCount = lights.length; }
        catch (e2) { console.warn("Map Builder: could not add lights", e2); ui.notifications.warn(loc("App.FoundryDidNotAcceptThe2")); }
      }
      try { if (lightCount && !((scene.environment?.darknessLevel ?? scene.darkness ?? 0) > 0)) await scene.update({ "environment.darknessLevel": S.opts.darkness ?? 0.6 }); }
      catch (e) { console.warn("Map Builder: could not darken the scene", e); }
    }
  }
  const traps = S.opts.layout === "ship" ? [] : pickTraps(L, S.opts.traps ?? "none", `${S.seed}:${S.opts.floor ?? 0}`);
  if (traps.length) await makeTraps(scene, traps, L, cellPx, S, target);
  const notes = S.opts.notes !== false ? [...roomNotes(L, { assigns: S.assigns, slotOv: S.slotOv, seed: S.seed, doorStates: S.doorStates, levelName: target ? levelLabel(S.opts.floor ?? 0) : "" }), ...trapNotes(L, traps, S.doorStates)] : [];
  if (!target && notes.length) await makeJournal(scene, S.name, [{ level: "", cellPx, notes }]);
  if (!target && massEditOn(S)) await savePreset(S, scene, [], docs, S.name);
  if (!target) ui.notifications.info(loc(lightCount ? "App.ReadyLights" : "App.Ready", { name: S.name, walls: L.walls.length + L.doors.length, props: tiles.length, lights: lightCount }));
  if (!quiet && !target) await scene.view();
  return { scene, L, cellPx, docs, notes };
}

/**
 * A town as a scene: the whole town from above (a light map: one painted picture, no walls), or a part of it at full size (one square is
 * 5 feet, every building with its outside walls and closed doors, and the town wall). The buildings that were built with their rooms
 * get a pin that opens their own scene. links: [{ name, label, x, y }] (x, y in squares of the town).
 */
async function buildTown({ T, name, R, links = [], cellPx = 100, full = false, inPlace = [], ships = [], night = false, market = false, ground = true }) {
  SHIP_OPTS = null;
  const a = api(); R ??= { x: 0, y: 0, w: T.cols, h: T.rows };
  // the whole town: up to about 6000 pixels across; a part: the builder's own size of square, as a building is built
  const c = full ? Math.min(cellPx, Math.floor(16000 / Math.max(R.w, R.h))) : Math.max(10, Math.min(32, Math.floor(6000 / Math.max(R.w, R.h))));
  const k = full ? 1 : Math.ceil(50 / c); // squares to a grid square (Foundry's grid is at least 50 pixels)
  ui.notifications.info(loc("App.PaintingTheTown"));
  // buildings built in place (a part at full size): their floors are levels of this scene, so their roofs and walls are not painted here
  const own = new Set(full ? inPlace : []), moor = full ? ships : [], top = Math.max(0, ...T.buildings.filter(b => own.has(b.id)).map(b => b.floors ?? 1), ...moor.map(q => q.floors ?? 1));
  const ids = own.size || moor.length ? Array.from({ length: top + 1 }, () => foundry.utils.randomID()) : [];
  const levels = ids.map((id, f) => ({ _id: id, name: f === top ? loc("App.Roofs") : levelLabel(f), sort: f, elevation: { bottom: f * STORY, top: f * STORY + STORY }, visibility: { levels: ids } }));
  const cv = bakeTown(T, { cellPx: c, R, bakeRoof, skip: own, skipShips: new Set(moor.map(q => q.id)), night, market });
  const dir = `worlds/${game.world.id}/dungeon-builder`, slug = (name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "town").toLowerCase(), stamp = Date.now().toString(36);
  await a.ensureDir?.(dir);
  const W = R.w * c, H = R.h * c;
  const scene = await getDocumentClass("Scene").create({ name, width: W, height: H, padding: 0, backgroundColor: "#4d6634", grid: { size: c * k, distance: 5 * k, units: "ft" }, tokenVision: full, flags: { [MOD]: { town: { seed: T.seed, size: T.size, part: full ? R : null } } }, ...(ids.length ? { levels, initialLevel: ids[0] } : {}) });
  if (scene.width !== W || scene.height !== H) await scene.update({ width: W, height: H, padding: 0 });
  // the picture, cut into tiles of at most 4096 pixels
  const MAXT = 4096, tiles = [];
  for (let y = 0; y < H; y += MAXT) for (let x = 0; x < W; x += MAXT) {
    const w = Math.min(MAXT, W - x), h = Math.min(MAXT, H - y), part = document.createElement("canvas"); part.width = w; part.height = h;
    part.getContext("2d").drawImage(cv, x, y, w, h, 0, 0, w, h);
    const path = `${dir}/${slug}-${stamp}-${x / MAXT}-${y / MAXT}.webp`;
    await a.uploadTo(path, await canvasToBlob(part, "image/webp", 0.9), "image/webp");
    tiles.push({ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: x + w / 2, y: y + h / 2, width: w, height: h, locked: true, sort: -2000, flags: { [MOD]: { part: "town" } } }); // (under the floors of the buildings built in place)
  }
  // the height of the land, for tokens to follow (see groundAt)
  if (ground) try { const step = Math.max(1, Math.ceil(Math.max(R.w, R.h) / 400)), G = groundOf(T, R, step);
    if (G.ft.some(v => v > 0)) await scene.update({ [`flags.${MOD}.ground`]: { px: step * c, w: G.w, h: G.h, ft: bytesToB64(new Uint8Array(G.ft.buffer)) } });
  } catch (e) { console.warn("Map Builder: could not keep the height of the land", e); }
  // the town picture is on every level (at ground height), so the street and the other roofs show below an upper floor too
  await scene.createEmbeddedDocuments("Tile", tiles.map(d => (ids.length ? { ...d, levels: ids, elevation: 0 } : d)));
  if (full) {
    const walls = townWalls(T, R, own).map(s => ({ c: [s.x1 * c, s.y1 * c, s.x2 * c, s.y2 * c], ...(s.door ? { door: 1, ds: 0 } : {}), flags: { [MOD]: { part: "town" } } }));
    if (walls.length) await scene.createEmbeddedDocuments("Wall", walls.map(d => (ids.length ? { ...d, levels: [ids[0]] } : d)));
  }
  if (links.length) {
    try {
      const entry = await getDocumentClass("JournalEntry").create({ name: `${name} - buildings`, ownership: { default: 0 }, pages: links.map(l => {
        const sc = game.scenes.getName(l.name);
        return { name: l.label, type: "text", text: { content: sc ? `<p>${loc("App.OpenItsScene", { link: `@UUID[Scene.${sc.id}]{${foundry.utils.escapeHTML(l.label)}}` })}</p>` : loc("App.PTheSceneWasNot", { name: foundry.utils.escapeHTML(l.name) }), format: 1 } }; }) });
      const pages = entry.pages.contents ?? [...entry.pages];
      const pins = links.map((l, i) => ({ entryId: entry.id, pageId: pages[i]?.id, x: Math.round((l.x - R.x) * c), y: Math.round((l.y - R.y) * c), text: l.label, iconSize: full ? 48 : 28, fontSize: full ? 20 : 14, textAnchor: 1, texture: { src: "icons/svg/door-exit.svg" }, global: false }))
        .filter(p => p.pageId && p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H);
      if (pins.length) await scene.createEmbeddedDocuments("Note", pins);
    } catch (e) { console.warn("Map Builder: could not pin the buildings", e); ui.notifications.warn(loc("App.TheTownWasMadeBut")); }
  }
  // the places that matter, named on the map as text tags (generic names: "Inn 2", "North gate"). They are Drawings, so they always show;
  // the GM renames one by double-clicking it, or hides it. (A building with its own scene already has a pin with its name.)
  const pinned = new Set(links.map(l => l.id)), fsz = full ? 30 : Math.max(16, Math.round(c * 1.8)); // (on the whole town: about two squares high, to read when the map fits the screen)
  const labels = (T.places ?? []).filter(p => !(p.kind === "building" && pinned.has(p.id))).map(p => {
    const fz = p.kind === "ward" ? fsz * 2.4 : fsz; // (a ward of a grand city: a big name, as on a city map)
    const w = Math.round(p.text.length * fz * 0.56 + fz), h = Math.round(fz * 1.6), x = Math.round((p.x - R.x) * c - w / 2), y = Math.round((p.y - R.y) * c - h / 2);
    return { x, y, shape: { type: "r", width: w, height: h }, fillType: 1, fillColor: p.kind === "gate" ? "#282c38" : "#141414", fillAlpha: 0.78, strokeWidth: 2, strokeColor: "#ffffff", strokeAlpha: 0.35,
      ...(p.kind === "ward" ? { fillType: 0, strokeWidth: 0 } : {}), text: p.kind === "ward" ? p.text.toUpperCase() : p.text, fontSize: fz, textColor: p.kind === "ward" ? "#fff6e0" : "#ffffff", textAlpha: 1, fontFamily: "Signika", interface: false, flags: { [MOD]: { part: "town", place: p.kind } } };
  }).filter(d => d.x + d.shape.width > 0 && d.y + d.shape.height > 0 && d.x < W && d.y < H);
  if (labels.length) try { await scene.createEmbeddedDocuments("Drawing", labels.map(d => (ids.length ? { ...d, levels: ids, elevation: 0 } : d))); }
    catch (e) { console.warn("Map Builder: could not name the places of the town", e); }
  const finish = async () => {
    // a building's lamps darken the scene it is built in; a street in a town stays in daylight (the GM can still darken it)
    if (own.size || moor.length) try { await scene.update({ "environment.darknessLevel": 0 }); } catch (e) { /* ignore */ }
    ui.notifications.info(full ? loc("App.TownReady", { name }) : loc("App.TownReadyBuildings", { name, n: T.buildings.length })); await scene.view(); };
  if (!own.size && !moor.length) { await finish(); return { scene, finish: async () => {} }; }
  // each building in place: its floors on the levels of the scene, at its own spot (S: the builder set up for that building)
  const levelFor = f => ({ id: ids[Math.min(f, top)], bottom: Math.min(f, top) * STORY });
  const place = (S, b) => buildLevels(S, { scene, proxy: offsetScene(scene, (b.ox - R.x) * c, (b.oy - R.y) * c), cellPx: c, levelFor, allIds: ids });
  // a ship moored in place (at a pier or at anchor): her decks on the levels of the scene, built with her bow to the east and her middle where she lies, then turned from
  // her wheel to lie as she does on the map (the wheel turns the whole ship about itself, so she is moved back onto her spot after); her hold is in her own scene only
  const placeShip = async (S, sh) => {
    const K = SHIP_KINDS[sh.kind] ?? SHIP_KINDS.cog, tx = (sh.x - R.x) * c, ty = (sh.y - R.y) * c, dx = tx - (SHIP_MARGIN + K.len / 2) * c, dy = ty - (SHIP_MARGIN + K.beam / 2) * c;
    const made = await buildLevels(S, { scene, proxy: offsetScene(scene, dx, dy), cellPx: c, levelFor, allIds: ids, off: { x: dx, y: dy } });
    const tok = made?.helm; if (!tok) return made;
    const deg = Math.round(((sh.a * 180 / Math.PI) % 360 + 360) % 360); if (!deg) return made;
    try {
      const g = c / 2, wx = tok.x + g, wy = tok.y + g, a = deg * Math.PI / 180, ux = tx - wx, uy = ty - wy;
      const mx = tx - (wx + ux * Math.cos(a) - uy * Math.sin(a)), my = ty - (wy + ux * Math.sin(a) + uy * Math.cos(a)); // (where her middle goes when she turns about the wheel, and back)
      await tok.update({ rotation: deg }); await new Promise(r => setTimeout(r, 600));
      await tok.update({ x: Math.round(tok.x + mx), y: Math.round(tok.y + my) }, { movement: { [tok.id]: { method: "api", constrainOptions: { ignoreWalls: true, ignoreCost: true } } } });
    } catch (e) { console.warn("Map Builder: could not turn the ship to lie at her mooring", e); }
    return made;
  };
  return { scene, place, placeShip, finish };
}

/** One Journal for the building (a page per room) and a pin on every room. The GM sees them; players do not. groups: [{ level, levelId?, bottom?, cellPx, notes }] */
/** a trap's script: on the GM's side, say in the chat what happened and what to roll, then go quiet (it goes off once) */
function trapScript(kind) {
  const rule = trapRule(kind), dmg = TRAPS[kind]?.dmg, stop = kind === "pit" || kind === "net";
  return `if (!game.users.activeGM?.isSelf) return;
const tok = event.data.token, name = tok?.name ?? "Someone";
${stop ? "try { await tok.stopMovement?.(); } catch (e) {}\n" : ""}const text = ${JSON.stringify(trapText(kind, "{name}"))}.replace("{name}", name);
await ChatMessage.create({ speaker: { alias: ${JSON.stringify(trapName(kind))} }, content: "<p><b>" + ${JSON.stringify(loc("App.TrapBang"))} + "</b> " + text + "</p>" + ${JSON.stringify(rule ? `<p>${rule}</p>` : "")} + ${JSON.stringify(dmg ? `<p>[[/r ${dmg}]]</p>` : "")} });
await behavior.update({ disabled: true });`;
}
/** each trap is a region only the GM sees: stepping in sets it off (once); a teleport rune also has its landing square */
async function makeTraps(scene, traps, L, cellPx, S, target) {
  const vis = CONST.REGION_VISIBILITY?.GAMEMASTER ?? 1, lv = target ? { levels: [target.levelId], elevation: { bottom: target.bottom, top: target.bottom + STORY - 1 } } : {};
  const box = (x, y) => [{ type: "rectangle", x: x * cellPx, y: y * cellPx, width: cellPx, height: cellPx, rotation: 0, hole: false }];
  try {
    for (const [i, tr] of traps.entries()) {
      const behaviors = [{ name: trapName(tr.kind), type: "executeScript", system: { events: ["tokenMoveIn"], source: trapScript(tr.kind) } }];
      if (tr.dest) {
        const [land] = await scene.createEmbeddedDocuments("Region", withFlags([{ name: `${loc("App.TrapLanding")} ${i + 1}`, color: "#7a5cff", shapes: box(tr.dest.x, tr.dest.y), visibility: vis, ...lv, flags: { [MOD]: { trap: "landing" } } }], S, LINK_RECEIVE));
        behaviors.push({ name: loc("App.TrapLanding"), type: "teleportToken", system: { destinations: [land.uuid], placement: "center", snap: true, choice: false, revealed: false } });
      }
      await scene.createEmbeddedDocuments("Region", withFlags([{ name: `${target ? `${levelLabel(S.opts.floor ?? 0)}: ` : ""}${loc("App.Trap")} ${i + 1}: ${trapName(tr.kind)}`, color: "#d0342c", shapes: box(tr.x, tr.y), visibility: vis, ...lv, behaviors, flags: { [MOD]: { trap: tr.kind } } }], S, LINK_RECEIVE));
    }
  } catch (e) { console.warn("Map Builder: could not set the traps", e); ui.notifications.warn(loc("App.TrapsFailed")); }
}

async function makeJournal(scene, name, groups, S = null) {
  try {
    const rows = groups.flatMap(g => g.notes.map(n => ({ g, n })));
    const entry = await getDocumentClass("JournalEntry").create({
      name: loc("App.GMNotes", { name }), ownership: { default: 0 },
      pages: rows.map(({ g, n }) => ({ name: groups.length > 1 ? `${g.level}: ${n.title}` : n.title, type: "text", text: { content: n.html, format: 1 } }))
    });
    const pages = entry.pages.contents ?? [...entry.pages];
    const pins = rows.map(({ g, n }, i) => ({ g, n, page: pages[i] })).filter(r => r.page && !r.n.hall).map(({ g, n, page }) => ({
      entryId: entry.id, pageId: page.id, x: Math.round(n.x * g.cellPx), y: Math.round(n.y * g.cellPx), text: n.title.replace(/^\d+\.\s*/, ""), iconSize: 36, fontSize: 18, textAnchor: 1, texture: { src: n.icon ?? "icons/svg/book.svg" }, global: false,
      ...(g.levelId ? { levels: [g.levelId], elevation: g.bottom } : {})
    }));
    if (pins.length) {
      const link = arr => (S?.opts?.layout === "ship" ? withFlags(arr, S, LINK_RECEIVE) : arr); // (a ship's notes sail with her)
      try { await scene.createEmbeddedDocuments("Note", link(pins)); }
      catch (e) { await scene.createEmbeddedDocuments("Note", link(pins.map(({ levels, elevation, ...p }) => p))); }
    }
  } catch (e) { console.warn("Map Builder: could not make the GM notes", e); ui.notifications.warn(loc("App.TheBuildingWasMadeBut2")); }
}

const STORY = 10; // height of one level in scene units
let SHIP_OPTS = null; // a ship being built: its levels are its decks
/** a ship's scene: open water all round it (the scene's background, under every deck) */
async function shipWater(scene, S, cols, rows, cellPx) {
  if (S.opts.layout !== "ship") return;
  try {
    const k = Math.min(1, 6000 / Math.max(cols, rows) / cellPx), W = Math.round(cols * cellPx * k), H = Math.round(rows * cellPx * k), cv = paintWater(W, H, cellPx * k, S.seed.length * 131 + 7);
    const dir = `worlds/${game.world.id}/dungeon-builder`, path = `${dir}/${(S.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "ship").toLowerCase()}-${S.seed}-water-${Date.now().toString(36)}.webp`;
    await api().ensureDir?.(dir); await api().uploadTo(path, await canvasToBlob(cv, "image/webp"), "image/webp");
    const lv = scene.levels?.contents ?? [...(scene.levels ?? [])]; // (Foundry 14 keeps the background on each level)
    // only the lowest of the levels seen together gets it: a level drawn above another covers it with its background
    const low = l => !lv.some(o => o !== l && [...(l.visibility?.levels ?? [])].includes(o.id) && (o.elevation?.bottom ?? 0) < (l.elevation?.bottom ?? 0));
    if (lv.length) await scene.updateEmbeddedDocuments("Level", lv.map(l => ({ _id: l.id, "background.color": "#24506a", ...(low(l) ? { "background.src": path } : {}) })));
    else await scene.update({ "background.src": path, backgroundColor: "#24506a" });
    // the hull's shadow and the white water round it, on each level the water shows on
    await shipWake(scene, S, cols, rows, cellPx, lv.filter(low).map(l => ({ ids: [l.id], bottom: l.elevation?.bottom ?? 0 })));
  } catch (e) { console.warn("Map Builder: could not paint the water round the ship", e); }
}
/** the main deck shows from the castles above it: its tiles are on those levels too (Foundry draws a tile only on the levels it lists) */
async function mainDeckFromCastles(scene, lv, only = null) {
  if (!SHIP_OPTS) return;
  try { const main = lv.find(l => l.f === 0), ups = [...new Set(lv.filter(l => l.f > 0).map(l => l.id))].filter(u => u !== main?.id);
    const upd = main && ups.length ? scene.tiles.filter(t => t.levels?.has(main.id) && !ups.some(u => t.levels.has(u)) && t.flags?.[MOD]?.part !== "town" && (!only || only.has(t.id))).map(t => ({ _id: t.id, levels: [...t.levels, ...ups] })) : [];
    if (upd.length) await scene.updateEmbeddedDocuments("Tile", upd, { ignoreLinks: true });
  } catch (e) { console.warn("Map Builder: could not show the main deck from the castles", e); }
}
/** the hull's shadow and the white water round it: a tile under the deck (on each of `under`: { ids, bottom }), linked to the ship so it sails with it */
async function shipWake(scene, S, cols, rows, cellPx, under) {
  const k = Math.min(1, 6000 / Math.max(cols, rows) / cellPx), W = Math.round(cols * cellPx * k), H = Math.round(rows * cellPx * k);
  const dir = `worlds/${game.world.id}/dungeon-builder`, wake = `${dir}/${(S.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "ship").toLowerCase()}-${S.seed}-wake-${Date.now().toString(36)}.png`;
  await api().ensureDir?.(dir); await api().uploadTo(wake, await canvasToBlob(paintHullWater(W, H, cellPx * k, hullPoly(S.opts.ship), S.opts.ship), "image/png"), "image/png");
  const tile = u => ({ texture: { src: wake, anchorX: 0.5, anchorY: 0.5 }, x: cols * cellPx / 2, y: rows * cellPx / 2, width: cols * cellPx, height: rows * cellPx, locked: true, sort: -1100,
    flags: { [MOD]: { part: "hull-water" } }, ...(u ? { levels: u.ids, elevation: u.bottom } : {}) });
  await scene.createEmbeddedDocuments("Tile", withFlags(under.length ? under.map(tile) : [tile(null)], S, LINK_RECEIVE));
}
const levelLabel = f => SHIP_OPTS ? shipDeckName(SHIP_OPTS, f) : (f < 0 ? (f === -1 ? loc("App.Basement") : loc("App.Basement2", { n: -f })) : f === 0 ? loc("App.GroundFloor") : loc("App.Floor", { n: f + 1 }));

/** A building with several levels as ONE scene using Foundry's own Scene Levels: every floor, basement and the roof is a level; stairs are Change Level regions. */
/** A scene that moves everything made on it by dx, dy pixels: a building built into a bigger scene (a town) at its own spot. */
function offsetScene(scene, dx, dy) {
  const mv = (type, d) => {
    if (type === "Wall") return { ...d, c: [d.c[0] + dx, d.c[1] + dy, d.c[2] + dx, d.c[3] + dy] };
    if (type === "Region") { const f = d.flags?.[MOD], pt = q => (Array.isArray(q) && q.length === 2 ? [q[0] + dx, q[1] + dy] : q); // (the stairs' landing points, where a token arrives)
      if (f && (f.up || f.down)) d = { ...d, flags: { ...d.flags, [MOD]: { ...f, ...(f.up ? { up: pt(f.up) } : {}), ...(f.down ? { down: pt(f.down) } : {}) } } }; }
    if (type === "Region") return { ...d, shapes: (d.shapes ?? []).map(q => q.points ? { ...q, points: q.points.map((v, i) => v + (i % 2 ? dy : dx)) } : { ...q, x: (q.x ?? 0) + dx, y: (q.y ?? 0) + dy }) };
    if (typeof d.x === "number") return { ...d, x: d.x + dx, y: d.y + dy };
    return d;
  };
  return new Proxy(scene, { get(t, p) { if (p === "createEmbeddedDocuments") return (type, data, o) => t.createEmbeddedDocuments(type, data.map(d => mv(type, d)), o); const v = Reflect.get(t, p, t); return typeof v === "function" ? v.bind(t) : v; } });
}

/** into (a building built in place in a town): { scene, proxy (offsetScene), cellPx, levelFor(f) -> { id, bottom }, allIds } */
async function buildLevels(S, into = null) {
  SHIP_OPTS = S.opts.layout === "ship" ? S.opts : null;
  const floors = S.opts.floors ?? 1, below = into ? 0 : S.opts.basements ?? 0, roof = into ? true : !!S.opts.roof && S.opts.layout !== "ship", cur = S.opts.floor ?? 0;
  const states = { ...(S.levelState ?? {}), [cur]: { assigns: S.assigns, look: S.look, preset: S.preset, doorOpts: S.doorOpts } };
  const lv = [], linkId = foundry.utils.randomID(); S = { ...S, linkId };
  for (let f = -below; f < floors; f++) {
    const st = states[f] ?? states[0] ?? states[cur];
    let S2;
    if (f === cur) S2 = { ...S, linkId, name: `${S.name} - ${levelLabel(f)}` };
    else { const opts = { ...S.opts, floor: f }, plan = makePlan(S.seed, opts), L = buildLayout(plan, opts, S.seed); S2 = { ...S, ...st, linkId, opts, plan, L, doorStates: rollDoors(L, st.doorOpts, S.seed, {}), slotOv: {}, custom: [], over: { rooms: {}, corridors: {} }, name: `${S.name} - ${levelLabel(f)}` }; }
    lv.push({ f, S2, id: foundry.utils.randomID(), bottom: f * STORY });
  }
  if (into) for (const l of lv) { const q = into.levelFor(l.f); l.id = q.id; l.bottom = q.bottom; }
  const ground = lv.find(l => l.f === 0) ?? lv[0], L0 = ground.S2.L, roofId = into ? (SHIP_OPTS ? null : into.levelFor(floors).id) : roof ? foundry.utils.randomID() : null; // (a ship's top is her sails)
  // the scene must hold the biggest level (a dungeon basement can be larger than the building above it)
  const SC = Math.max(...lv.map(l => l.S2.L.cols)), SR = Math.max(...lv.map(l => l.S2.L.rows));
  let cellPx = into ? into.cellPx : S.cellPx; if (!into && Math.max(SC, SR) * cellPx > 16000) cellPx = Math.floor(16000 / Math.max(SC, SR));
  const above = lv.filter(l => l.f >= 0).map(l => l.id), seeAbove = into ? into.allIds : roofId ? [...above, roofId] : above;
  const levels = lv.map((l, i) => ({ _id: l.id, name: levelLabel(l.f), sort: i, elevation: { bottom: l.bottom, top: l.bottom + STORY }, visibility: { levels: l.f >= 0 ? seeAbove : [l.id] } }));
  if (roofId) levels.push({ _id: roofId, name: loc("App.Roof"), sort: levels.length, elevation: { bottom: floors * STORY, top: floors * STORY + STORY }, visibility: { levels: seeAbove } });
  let scene;
  if (into) scene = into.proxy; else {
  ui.notifications.info(loc("App.CreatingTheSceneWithIts"));
  scene = await getDocumentClass("Scene").create({ name: S.name, width: SC * cellPx, height: SR * cellPx, padding: 0, backgroundColor: "#0b0b0e", grid: { size: cellPx, distance: 5, units: "ft" }, tokenVision: true, levels, initialLevel: ground.id });
  if (scene.width !== SC * cellPx || scene.height !== SR * cellPx) await scene.update({ width: SC * cellPx, height: SR * cellPx, padding: 0 });
  if (!scene.levels?.size && !scene.levels?.length) ui.notifications.warn(loc("App.ThisFoundryDidNotKeep"));
  await shipWater(scene, S, SC, SR, cellPx);
  }
  for (const l of lv) for (const sl of l.S2.L.slots ?? []) sl.skip = false;
  // chimneys: the stack of every fireplace, forge, stove and oven runs up through the floors above it to the roof, so each of those floors shows the
  // stone breast round the flue, with nothing placed in it (a round tower's cone roof has no chimney)
  const upper = lv.filter(l => l.f >= 0).sort((a, b) => a.f - b.f);
  if (S.opts.chimneys !== false && upper.length && !(L0.rooms?.length === 1 && L0.rooms[0].shape === "round")) {
    const HEAT = new Set(["hearth", "forge", "stove", "oven"]), Ls = upper.map(l => l.S2.L), stacks = chimneyStacks(Ls);
    upper.forEach((l, f) => {
      const mine = stacksOnFloor(stacks, Ls, f), L = l.S2.L; l.S2 = { ...l.S2, L: { ...L, chimneys: mine.map(c => c.rect) } }; // a copy: the editor's own layout stays as it was
      for (const sl of L.slots ?? []) if (!HEAT.has(sl.kind) && sl.kind !== "stairs" && mine.some(c => sl.ax > c.rect.x0 - 0.7 && sl.ax < c.rect.x1 + 0.7 && sl.ay > c.rect.y0 - 0.7 && sl.ay < c.rect.y1 + 0.7)) sl.skip = true;
    });
  }
  const made = [];
  for (const l of lv) {
    if (!into) ui.notifications.info(loc("App.Building", { level: levelLabel(l.f) }));
    const res = await buildScene({ ...l.S2, cellPx }, true, { scene, levelId: l.id, bottom: l.bottom });
    if (!res) return;
    made.push({ ...res, level: l });
  }
  if (S.opts.layout === "ship" && S.opts.roof) { // a ship's sails: over its open decks, fading away as a token goes under them (as a roof over a deck)
    try {
      const px = Math.max(24, Math.min(128, Math.floor(8192 / Math.max(L0.cols, L0.rows)))), cv = paintSails(L0.cols * px, L0.rows * px, px, S.opts.ship, S.seed.length * 31 + 5);
      const dir = `worlds/${game.world.id}/dungeon-builder`, path = `${dir}/${(S.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "ship").toLowerCase()}-${S.seed}-sails-${Date.now().toString(36)}.png`;
      await api().ensureDir?.(dir); await api().uploadTo(path, await canvasToBlob(cv, "image/png"), "image/png");
      const occ = CONST.OCCLUSION_MODES ?? {}, decks = lv.filter(l => l.f >= 0);
      const st = await scene.createEmbeddedDocuments("Tile", withFlags([{ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: L0.cols * cellPx / 2, y: L0.rows * cellPx / 2, width: L0.cols * cellPx, height: L0.rows * cellPx, elevation: floors * STORY, levels: decks.map(l => l.id), sort: 5000, locked: true, occlusion: { mode: occ.FADE ?? 1, alpha: 0.15 }, flags: { [MOD]: { part: "sails" } } }], S, LINK_RECEIVE)); // (locked: a click on the deck must not pick up the sails)
      made[0].docs.Tile.push(...st);
    } catch (e) { console.warn("Map Builder: could not put up the sails", e); }
  }
  if (S.opts.layout === "ship" && S.opts.lights !== false) try { // the lanterns on a big ship's taffrail (painted on her hull's picture) give light
    const K = SHIP_KINDS[S.opts.ship], top = lv.filter(l => l.f >= 0).sort((a, b) => b.f - a.f)[0];
    if (K && ["carrack", "galleon"].includes(S.opts.ship) && top) {
      const cy = SHIP_MARGIN + K.beam / 2, sx = SHIP_MARGIN - 0.1;
      const lights = [-0.32, 0, 0.32].map(v => ({ x: Math.round(sx * cellPx), y: Math.round((cy + v * K.beam * K.stern) * cellPx), rotation: 0, hidden: false, walls: true, vision: false, elevation: top.bottom, levels: lv.filter(l => l.f >= 0).map(l => l.id),
        config: { dim: 20, bright: 8, color: "#ffd9a0", alpha: 0.25, angle: 360, luminosity: 0.5, attenuation: 0.5, coloration: 1, animation: { type: "torch", speed: 2, intensity: 2 } }, flags: { [MOD]: { part: "stern-lantern" } } }));
      await scene.createEmbeddedDocuments("AmbientLight", withFlags(lights, S, LINK_RECEIVE));
    }
  } catch (e) { console.warn("Map Builder: could not light the stern lanterns", e); }
  if (roofId) {
    try {
      ui.notifications.info(loc("App.BuildingTheRoof"));
      const px = Math.max(24, Math.min(128, Math.floor(Math.sqrt(40e6 / (L0.cols * L0.rows))), Math.floor(8192 / Math.max(L0.cols, L0.rows))));
      const cv = bakeRoof(L0, { cellPx: px, style: S.opts.roofStyle ?? "shingle", chimneys: S.opts.chimneys !== false, more: lv.filter(l => l.f > 0).map(l => l.S2.L), seed: S.seed.length * 997 + [...S.seed].reduce((a, c) => a + c.charCodeAt(0), 0) });
      const dir = `worlds/${game.world.id}/dungeon-builder`, path = `${dir}/${(S.name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "building").toLowerCase()}-${S.seed}-roof-${Date.now().toString(36)}.png`;
      await api().ensureDir?.(dir); await api().uploadTo(path, await canvasToBlob(cv, "image/png"), "image/png");
      const occ = CONST.OCCLUSION_MODES ?? {};
      const rt = await scene.createEmbeddedDocuments("Tile", withFlags([{ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: L0.cols * cellPx / 2, y: L0.rows * cellPx / 2, width: L0.cols * cellPx, height: L0.rows * cellPx, elevation: floors * STORY, levels: [roofId], sort: 5000, occlusion: { mode: occ.SURFACE ?? occ.FADE ?? 1, alpha: 0 }, flags: { [MOD]: { part: "roof" } } }], S, LINK_TWO_WAY));
      made[0].docs.main.push(...rt);
    } catch (e) { console.warn("Map Builder: could not build the roof", e); ui.notifications.warn(loc("App.TheRoofCouldNotBe")); }
  }
  if (S.opts.notes !== false) await makeJournal(scene, S.name, made.map(m => ({ level: levelLabel(m.level.f), levelId: m.level.id, bottom: m.level.bottom, cellPx, notes: m.notes ?? [] })), S);
  try { await linkStairsLevels(scene, made, cellPx, S); }
  catch (e) { console.warn("Map Builder: could not link the stairs", e); ui.notifications.warn(loc("App.TheLevelsWereBuiltBut")); }
  try { await addFloorSurfaces(scene, made, cellPx, S, seeAbove); } catch (e) { console.warn("Map Builder: could not add the floor surfaces", e); }
  if (into && S.opts.layout === "ship") { // a ship moored in a town part: the water round her hull, her decks seen from her castles, her wheel
    try { await shipWake(scene, S, L0.cols, L0.rows, cellPx, [{ ids: lv.filter(l => l.f >= 0).map(l => l.id), bottom: 0 }]); } catch (e) { console.warn("Map Builder: could not paint the water round the ship", e); }
    await mainDeckFromCastles(scene, lv, new Set(made.flatMap(m => Object.values(m.docs ?? {}).flat()).filter(d => d?.documentName === "Tile").map(d => d.id))); // (this ship's own tiles only: the other buildings of the part keep theirs)
    made.helm = await shipHelm(into.scene, made, S, cellPx, into.off);
  }
  if (into) return made;
  await mainDeckFromCastles(scene, lv);
  await shipHelm(scene, made, S, cellPx);
  if (massEditOn(S)) {
    const all = { main: made.flatMap(m => m.docs.main), Tile: made.flatMap(m => m.docs.Tile), Wall: made.flatMap(m => m.docs.Wall), Region: made.flatMap(m => m.docs.Region) };
    await savePreset(S, scene, levels, all, S.name);
  }
  ui.notifications.info(loc("App.IsReadyWithLevels", { name: S.name, levelsCount: levels.length }));
  await scene.view();
}

/** Stairs between levels: a region over each staircase that changes the level (or, if this Foundry has no such behavior, teleports to the matching staircase). */
/**
 * How Foundry v14 itself does stairs (and how Better Levels does): ONE region per staircase, listed on BOTH levels it joins, with an elevation band that
 * runs from the lower floor to the upper floor, and a Change Level behavior with no destination (the levels the region is on are the destinations).
 * Our stairs line up exactly from one level to the next, so every "up" flight on a level and the "down" flight above it are the same region.
 */
async function linkStairsCore(scene, made, cell, S) {
  if (!CONFIG.RegionBehavior?.dataModels?.changeLevel) return false;
  const sorted = [...made].sort((a, b) => a.level.f - b.level.f), docs = [], rails = [];
  for (let i = 0; i + 1 < sorted.length; i++) {
    const lo = sorted[i], hi = sorted[i + 1];
    if (hi.level.f !== lo.level.f + 1) continue;
    for (const s of (lo.L.slots ?? []).filter(q => q.kind === "stairs" && q.dir === "up")) {
      const q = Math.round((((s.rot || 0) % 360) + 360) % 360 / 90) % 4, name = loc("App.Stair", { from: levelLabel(lo.level.f), to: levelLabel(hi.level.f) });
      const base = { name, color: "#4aa3ff", levels: [lo.level.id, hi.level.id], elevation: { bottom: lo.level.bottom, top: hi.level.bottom, topInclusive: true }, _lo: lo };
      if (s.along) {
        // a stair along a wall, laid out by stairs.js: its region (one rectangle, or two for an L), the railings on each floor,
        // and where a token comes off at the top and at the bottom
        const type = s.stairType ?? "straight", W = s.fit?.w ?? 3, H = s.fit?.h ?? 1.1, nv = s.nx || s.ny ? [Math.sign(s.nx || 0), Math.sign(s.ny || 0)] : null;
        const cx = s.mode === "free" || !nv ? s.ax : s.ax + nv[0] * H / 2, cy = s.mode === "free" || !nv ? s.ay : s.ay + nv[1] * H / 2;
        const g = stairGeometry(type, W, H, cx, cy, s.rot), px = v => Math.round(v * cell);
        docs.push({ ...base, shapes: g.shapes.map(([x0, y0, x1, y1]) => ({ type: "rectangle", x: px(x0), y: px(y0), width: px(x1) - px(x0), height: px(y1) - px(y0), rotation: 0, hole: false })),
          flags: { [MOD]: { stairs: "pair", lo: lo.level.id, hi: hi.level.id, kind: type, up: g.up.map(px), down: g.down.map(px) } }, _hi: hi });
        // railings stop movement but not sight; they are drawn in the pictures in the same places
        for (const [lv, list] of [[lo, g.railsLow], [hi, g.railsHigh]]) for (const c of list.map(v => v.map(px))) if (c[0] !== c[2] || c[1] !== c[3]) rails.push({ lv, c });
        continue;
      }
      const fw = s.fit?.w ?? 1.6, fh = s.fit?.h ?? 2.2, turned = q % 2 === 1;
      const w = Math.max(1, turned ? fh : fw), h = Math.max(1, turned ? fw : fh);
      const cx = s.mode === "free" ? s.ax : s.ax + (s.nx || 0) * (turned ? w : h) / 2, cy = s.mode === "free" ? s.ay : s.ay + (s.ny || 0) * (turned ? w : h) / 2;
      const nv = s.nx || s.ny ? [Math.sign(s.nx || 0), Math.sign(s.ny || 0)] : [[0, 1], [-1, 0], [0, -1], [1, 0]][q]; // from the wall into the room
      docs.push({ ...base, shapes: [{ type: "rectangle", x: Math.round((cx - w / 2) * cell), y: Math.round((cy - h / 2) * cell), width: Math.round(w * cell), height: Math.round(h * cell), rotation: 0, hole: false }],
        flags: { [MOD]: { stairs: "pair", lo: lo.level.id, hi: hi.level.id, nx: nv[0], ny: nv[1], len: Math.round((turned ? w : h) * cell) } } });
    }
  }
  if (!docs.length) return true;
  const created = await scene.createEmbeddedDocuments("Region", withFlags(docs.map(({ _lo, _hi, ...d }) => d), S, LINK_RECEIVE));
  try {
    for (const [i, reg] of created.entries()) {
      await reg.createEmbeddedDocuments("RegionBehavior", [{ name: loc("App.ChangeLevel"), type: "changeLevel", system: { movementActions: [] } }]);
      docs[i]._lo.docs.Region.push(reg);
    }
  } catch (e) { await scene.deleteEmbeddedDocuments("Region", created.map(r => r.id)).catch(() => {}); throw e; } // do not leave half-made stairs behind
  if (rails.length) { // only once the stairs themselves are made
    const WS = CONST.WALL_SENSE_TYPES ?? {}, WM = CONST.WALL_MOVEMENT_TYPES ?? {}, none = WS.NONE ?? 0;
    for (const l of new Set(rails.map(r => r.lv))) {
      const data = rails.filter(r => r.lv === l).map(r => ({ c: r.c, move: WM.NORMAL ?? 20, sight: none, light: none, sound: none, levels: [l.level.id], flags: { [MOD]: { part: "railing" } } }));
      try { l.docs.Wall.push(...await scene.createEmbeddedDocuments("Wall", withFlags(data, S, LINK_RECEIVE))); } catch (e) { console.warn("Map Builder: could not add the stair railings", e); }
    }
  }
  return true;
}

/**
 * Every level gets a floor to stand on: a Define Surface region over its rooms and hallways (Foundry's own way of saying where a level's
 * floor is). Without one, game systems that know about levels (dnd5e 6) can treat a token upstairs as standing on air, and Better Levels
 * reports the level as having nowhere to stand. The region is made of the floor's squares, joined into as few rectangles as it can.
 */
async function addFloorSurfaces(scene, made, cell, S, aboveIds) {
  if (!CONFIG.RegionBehavior?.dataModels?.defineSurface) return;
  const docs = [];
  for (const m of made) {
    const L = m.L, rects = [], open = new Map(); // open: "x0,x1" -> rect still growing downward
    for (let y = 0; y <= L.rows; y++) {
      const runs = [];
      for (let x = 0; y < L.rows && x < L.cols; ) { if (L.type[y * L.cols + x] > 0) { const x0 = x; while (x < L.cols && L.type[y * L.cols + x] > 0) x++; runs.push(`${x0},${x}`); } else x++; }
      for (const [k, r] of open) if (!runs.includes(k)) { rects.push(r); open.delete(k); }
      for (const k of runs) { if (open.has(k)) open.get(k).h++; else { const [x0, x1] = k.split(",").map(Number); open.set(k, { x: x0, y, w: x1 - x0, h: 1 }); } }
    }
    if (!rects.length) continue;
    const l = m.level, K = S.opts.layout === "ship" ? SHIP_KINDS[S.opts.ship] : null;
    // a ship's deck is the shape of her hull (cut to the castles, on the deck above the main deck), on every level of the ship: so a token on
    // one deck is hidden from the decks below it, and those above it where a deck is in between
    const sees = K ? made.map(x => x.level.id) : l.f >= 0 ? aboveIds : [l.id];
    let shapes = rects.map(r => ({ type: "rectangle", x: r.x * cell, y: r.y * cell, width: r.w * cell, height: r.h * cell, rotation: 0, hole: false }));
    if (K) { const hull = hullPoly(S.opts.ship), spans = [];
      for (const [a, b] of (K.decks?.[l.f] ?? K.decks?.[0] ?? [[0, K.len]]).map(([a, b]) => [a, b]).sort((p, q) => p[0] - q[0])) { const last = spans.at(-1); if (last && a <= last[1] + 1e-6) last[1] = Math.max(last[1], b); else spans.push([a, b]); }
      const polys = spans.map(([a, b]) => clipRect(hull, SHIP_MARGIN + a, -1e3, SHIP_MARGIN + b, 1e3)).filter(P => P.length >= 3);
      if (polys.length) shapes = polys.map(P => ({ type: "polygon", points: P.flatMap(p => [Math.round(p.x * cell), Math.round(p.y * cell)]), hole: false })); }
    docs.push({ m, doc: { name: loc("App.Surface", { level: levelLabel(l.f) }), color: "#6b8e5a", levels: sees, elevation: { bottom: l.bottom, top: l.bottom + STORY },
      shapes,
      visibility: CONST.REGION_VISIBILITY?.LAYER ?? 0, flags: { [MOD]: { part: "floor-surface" } } } });
  }
  if (!docs.length) return;
  const created = await scene.createEmbeddedDocuments("Region", withFlags(docs.map(d => d.doc), S, LINK_RECEIVE));
  for (const [i, reg] of created.entries()) {
    docs[i].m.docs.Region.push(reg);
    await reg.createEmbeddedDocuments("RegionBehavior", [{ name: loc("App.DefineSurface"), type: "defineSurface", system: { placement: "bottom", light: true, move: true, sight: true, sound: true, occlusion: true, exposure: false, culling: true } }]);
  }
  const decks = await shipVehicle(created, S);
  if (decks) for (const [i, r] of decks.entries()) docs[i].m.docs.Region.push(r);
}

/**
 * A ship is a vehicle: its decks carry the tokens standing on them when the ship is moved (Mass Edit's Link Token, as Better Levels'
 * "Auto-configure Vehicle" sets it up: one shared link on every deck's surface). Move the ship's floor tile and the crew sails with it.
 */
const LINK_TOKEN_TYPE = `${MASS}.linkToken`, LINK_TOKEN_LABEL = "LinkTokenBehavior";
async function shipVehicle(surfaces, S) {
  if (S.opts.layout !== "ship" || S.opts.linkBuilding === false || !surfaces?.length || !CONFIG.RegionBehavior?.dataModels?.[LINK_TOKEN_TYPE]) return;
  // (on a region of its own: a Define Surface region does not hear a token step onto it, so it could not pick up the crew)
  const linkId = `${LINK_TOKEN_LABEL} - ${foundry.utils.randomID(8)}`, scene = surfaces[0].parent;
  try {
    const decks = await scene.createEmbeddedDocuments("Region", withFlags(surfaces.map(r => ({ name: loc("App.ShipDeck", { level: r.name.replace(/^\S+\s/, "") }), color: "#5a7fa0",
      levels: [...(r.levels ?? [])], elevation: { bottom: r.elevation.bottom, top: r.elevation.top }, shapes: r.toObject().shapes, visibility: CONST.REGION_VISIBILITY?.LAYER ?? 0,
      flags: { [MOD]: { part: "ship-deck" } } })), S, LINK_RECEIVE));
    for (const [i, r] of decks.entries()) {
      await r.createEmbeddedDocuments("RegionBehavior", [{ name: "Link Token", type: LINK_TOKEN_TYPE, system: { linkId } }], { ignoreLinks: true });
      await r.update({ [`flags.${MASS}.links`]: [...(r.flags?.[MASS]?.links ?? []), { id: linkId, type: 0, label: LINK_TOKEN_LABEL }] }, { ignoreLinks: true });
    }
    return decks;
  } catch (e) { console.warn("Map Builder: could not make the decks carry tokens", e); }
}

/**
 * The ship's wheel: a token at the helm that is the ship. It is linked both ways to everything the ship is made of (Mass Edit's vehicle, as
 * Baileywiki sets one up: it ignores the decks' Link Token, does not turn by itself as it moves, and moves by displacing, through walls), so
 * moving it sails the ship, decks, sails, crew and all, and turning it turns the whole ship about the wheel. Its actor is the ship: a vehicle
 * in D&D 5e (owned by the players, so they can sail it), with its hull points, armour and weapons when it is fitted for battle.
 */
const HELM_IMG = `modules/${MOD}/assets/tokens/helm_token.png`;
const SHIP_STATS = { // our own numbers for a ship in battle: armour class, hull points, damage threshold, speed under sail (ft a round), crew
  rowboat: { ac: 11, hp: 50, dt: 0, speed: 15, crew: 4 }, fishing: { ac: 12, hp: 80, dt: 5, speed: 20, crew: 4 }, keelboat: { ac: 13, hp: 100, dt: 10, speed: 15, crew: 6 },
  longship: { ac: 12, hp: 150, dt: 10, speed: 40, crew: 40 }, cog: { ac: 13, hp: 200, dt: 10, speed: 25, crew: 12 },
  carrack: { ac: 15, hp: 300, dt: 15, speed: 35, crew: 40 }, galleon: { ac: 15, hp: 400, dt: 20, speed: 35, crew: 80 } };
const SHIP_WEAPONS = { // a cannon and a ballista: attack bonus, range, damage, crew to work it, its own armour and hit points
  cannon: { name: "App.ShipCannon", img: `modules/${MOD}/assets/props/cannon.png`, bonus: 6, range: [300, 1200], dmg: [6, 10, "bludgeoning"], crew: 3, ac: 19, hp: 75 },
  ballista: { name: "App.ShipBallista", img: `modules/${MOD}/assets/props/ballista.png`, bonus: 6, range: [120, 480], dmg: [3, 10, "piercing"], crew: 3, ac: 15, hp: 50 } };
async function shipHelm(scene, made, S, cellPx, off = { x: 0, y: 0 }) {
  if (S.opts.layout !== "ship" || S.opts.shipHelm === false) return;
  try {
    // where the helm is: the ship's wheel on its deck (or, on a longship, the steering oar at the stern of its one deck)
    let at = null;
    for (const m of made) { const t = (m.docs?.Tile ?? []).find(d => d.flags?.[MOD]?.kind === "helm"); if (t) { at = { m, x: t.x, y: t.y, tile: t }; break; } }
    if (!at) { const m = made.find(x => x.level.f === 0) ?? made[0], K = SHIP_KINDS[S.opts.ship] ?? SHIP_KINDS.cog; at = { m, x: (SHIP_MARGIN + (K.small ? 0.55 : 1.6)) * cellPx + off.x, y: (SHIP_MARGIN + K.beam / 2) * cellPx + off.y }; } // (off: a ship built into a bigger scene)
    const kind = S.opts.ship, K = SHIP_KINDS[kind] ?? SHIP_KINDS.cog, st = SHIP_STATS[kind] ?? SHIP_STATS.cog, combat = !!S.opts.shipCombat, lvl = at.m.level;
    // the ship's weapons: the guns and ballistae standing on its decks
    const count = k => made.reduce((n, m) => n + (m.docs?.Tile ?? []).filter(d => d.flags?.[MOD]?.kind === k).length, 0);
    const arms = combat ? Object.entries(SHIP_WEAPONS).map(([k, w]) => ({ ...w, n: count(k) })).filter(w => w.n) : [];
    const weapons = arms.length ? arms.map(w => `${w.n} × ${loc(w.name)}`).join(", ") : loc("App.ShipNoWeapons");
    const bio = loc("App.ShipBio") + (combat ? loc("App.ShipBioCombat", { speed: st.speed, weapons }) : "");
    const mass = { lockAutoRotation: true, disableLinkToken: true }, own = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    const proto = { name: S.name, texture: { src: HELM_IMG }, width: 1, height: 1, lockRotation: false, actorLink: true, disposition: CONST.TOKEN_DISPOSITIONS.NEUTRAL, displayName: CONST.TOKEN_DISPLAY_MODES.HOVER, movementAction: "displace", flags: { [MASS]: mass, [MOD]: { helm: true, ship: kind } } };
    let actor = null;
    if (game.documentTypes?.Actor?.includes?.("vehicle") || CONFIG.Actor.dataModels?.vehicle) {
      const base = { name: S.name, type: "vehicle", img: HELM_IMG, ownership: { default: own.OWNER }, prototypeToken: proto, flags: { [MOD]: { ship: kind } } };
      const sys = game.system.id === "dnd5e" ? { details: { type: "water", biography: { value: bio } }, traits: { size: "grg", keel: { value: K.len * 5, units: "ft" }, beam: { value: K.beam * 5, units: "ft" } },
        attributes: { ...(combat ? { ac: { calc: "flat", flat: st.ac }, hp: { value: st.hp, max: st.hp, dt: st.dt } } : {}), movement: { speeds: { swim: st.speed }, units: "ft" }, capacity: { creature: `${st.crew}` } } } : {};
      try { actor = await getDocumentClass("Actor").create({ ...base, system: sys }); } catch (e) { console.warn("Map Builder: the ship's own numbers were refused, making a plain vehicle", e); actor = await getDocumentClass("Actor").create(base); }
      if (actor && combat && arms.length && game.system.id === "dnd5e") {
        const items = await actor.createEmbeddedDocuments("Item", arms.map(w => ({ name: loc(w.name), type: "weapon", img: w.img, system: { quantity: w.n, equipped: true, type: { value: "siege" },
          damage: { base: { number: w.dmg[0], denomination: w.dmg[1], types: [w.dmg[2]] } }, range: { value: w.range[0], long: w.range[1], units: "ft" }, armor: { value: w.ac }, hp: { value: w.hp, max: w.hp },
          description: { value: loc("App.ShipWeaponCrew", { n: w.crew }) } } })));
        for (const [i, it] of items.entries()) { const act = it.system.activities?.contents?.[0] ?? [...(it.system.activities?.values?.() ?? [])][0]; if (act) await act.update({ "attack.bonus": String(arms[i].bonus), "attack.flat": true }).catch(e => console.warn("Map Builder: could not set the weapon's attack", e)); }
      }
    }
    const link = linkFlag(S, LINK_TWO_WAY).flags?.[MASS]?.links;
    if (!link) ui.notifications.warn(loc("App.HelmNoLinks"));
    const [tok] = await scene.createEmbeddedDocuments("Token", [{ ...proto, name: S.name, actorId: actor?.id ?? null, actorLink: !!actor, x: Math.round(at.x - cellPx / 2), y: Math.round(at.y - cellPx / 2), rotation: 0,
      level: lvl.id, elevation: lvl.bottom, flags: { [MOD]: { helm: true, ship: kind }, [MASS]: { ...mass, ...(link ? { links: link } : {}) } } }]);
    if (tok && at.tile) { await scene.deleteEmbeddedDocuments("Tile", [at.tile.id], { ignoreLinks: true }).catch(() => {}); for (const m of made) m.docs.Tile = (m.docs.Tile ?? []).filter(d => d.id !== at.tile.id); } // (the token is the wheel now)
    if (tok) ui.notifications.info(loc("App.HelmReady", { name: S.name }));
    return tok;
  } catch (e) { console.warn("Map Builder: could not put the ship's wheel on", e); ui.notifications.warn(loc("App.HelmFailed")); }
}

/** Sail the ship from its wheel: turn it (degrees, + to starboard) and move it ahead or astern along its heading (squares). The bow points along the token's rotation (0: east, as the ship was built). */
async function steerShip(doc, turn = 0, squares = 0) {
  if (turn) await doc.update({ rotation: (((doc.rotation ?? 0) + turn) % 360 + 360) % 360 });
  if (squares) { const g = doc.parent.grid.size, a = (doc.rotation ?? 0) * Math.PI / 180;
    await doc.update({ x: Math.round(doc.x + Math.cos(a) * g * squares), y: Math.round(doc.y + Math.sin(a) * g * squares) }, { movement: { [doc.id]: { method: "api", constrainOptions: { ignoreWalls: true, ignoreCost: true } } } }); }
}
/** A ship shrugs off a hit below its damage threshold (D&D 5e: the damage is applied by the system, which leaves the threshold to the GM). Only damage applied as damage: a GM setting the hull points by hand is left alone. */
Hooks.on("preUpdateActor", (actor, changes, options) => {
  if (!actor.flags?.[MOD]?.ship || !options.dnd5e?.hp) return;
  const dt = Number(actor.system?.attributes?.hp?.dt) || 0, now = foundry.utils.getProperty(changes, "system.attributes.hp.value"); if (!dt || now == null) return;
  const lost = (options.dnd5e.hp.value ?? 0) - now;
  if (lost > 0 && lost < dt) { ui.notifications.info(loc("App.ShipShrugs", { name: actor.name, lost, dt })); return false; }
});
Hooks.on("renderTokenHUD", (hud, html) => {
  const doc = hud.document ?? hud.object?.document; if (!doc?.flags?.[MOD]?.helm || !doc.isOwner) return;
  const root = html instanceof HTMLElement ? html : html?.[0], col = root?.querySelector(".col.right"); if (!col || col.querySelector(".ddmb-helm")) return;
  const mk = (icon, tip, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "control-icon ddmb-helm"; b.dataset.tooltip = tip; b.innerHTML = `<i class="fa-solid ${icon}"></i>`;
    b.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); steerShip(doc, ...fn(ev.shiftKey)).catch(e => console.warn("Map Builder: could not steer the ship", e)); }); return b; };
  col.append(mk("fa-arrow-up", loc("App.HelmAhead"), big => [0, big ? 6 : 1]), mk("fa-rotate-left", loc("App.HelmPort"), big => [big ? -45 : -15, 0]),
    mk("fa-rotate-right", loc("App.HelmStarboard"), big => [big ? 45 : 15, 0]), mk("fa-arrow-down", loc("App.HelmAstern"), big => [0, big ? -6 : -1]));
});

async function linkStairsLevels(scene, made, cell, S) {
  try { if (await linkStairsCore(scene, made, cell, S)) return; } catch (e) { console.warn("Map Builder: Foundry's Change Level stairs failed, trying teleports", e); }
  const types = CONFIG.RegionBehavior?.dataModels ?? {}, key = Object.keys(types).find(k => /change.?level/i.test(k)) ?? null;
  const fields = key ? Object.keys(types[key].schema?.fields ?? types[key].defineSchema?.() ?? {}) : [];
  const behaviorFor = (to, from, dir) => {
    const system = {};
    for (const f of fields) { if (/level/i.test(f) && !/^levels$/i.test(f) || /^(destination|target)$/i.test(f)) system[f] = to.id; else if (/elev/i.test(f)) system[f] = to.bottom; }
    return { name: dir === "up" ? loc("App.GoUpstairs") : loc("App.GoDownstairs"), type: key, system };
  };
  const regions = [];
  for (const m of made) for (const s of (m.L.slots ?? []).filter(s => s.kind === "stairs" && s.dir)) {
    const x = (s.ax + s.nx * 1.4 - 0.7) * cell, y = (s.ay + s.ny * 1.4 - 0.7) * cell;
    regions.push({ m, s, doc: { name: s.dir === "up" ? loc("App.StairsUp") : loc("App.StairsDown"), color: s.dir === "up" ? "#4aa3ff" : "#ffb84a", levels: [m.level.id], elevation: { bottom: m.level.bottom, top: m.level.bottom + STORY }, shapes: [{ type: "rectangle", x, y, width: cell * 1.4, height: cell * 1.4, rotation: 0, hole: false }], flags: { [MOD]: { stairs: s.dir } } } });
  }
  if (!regions.length) return;
  const created = await scene.createEmbeddedDocuments("Region", withFlags(regions.map(r => r.doc), S, LINK_RECEIVE));
  created.forEach((reg, i) => made.find(m => m === regions[i].m).docs.Region.push(reg));
  created.forEach((reg, i) => { regions[i].reg = reg; });
  for (const r of regions) {
    const to = made.find(m => m.level.f === r.m.level.f + (r.s.dir === "up" ? 1 : -1))?.level;
    if (!to) continue;
    if (key) { try { await r.reg.createEmbeddedDocuments("RegionBehavior", [behaviorFor(to, r.m.level, r.s.dir)]); continue; } catch (e) { console.warn("Map Builder: Change Level refused", e); } }
    const back = regions.find(o => o.m.level.id === to.id && o.s.dir === (r.s.dir === "up" ? "down" : "up"));
    if (back) await r.reg.createEmbeddedDocuments("RegionBehavior", [{ name: r.s.dir === "up" ? loc("App.GoUpstairs") : loc("App.GoDownstairs"), type: "teleportToken", system: { destination: back.reg.uuid, choice: false } }]);
  }
}

/** (Old way, kept as an option.) A house with several floors: one scene per floor, and a Region over each staircase that carries tokens to the matching staircase on the next floor. */
async function buildFloors(S) {
  const floors = S.opts.floors ?? 1, below = S.opts.basements ?? 0;
  if (floors < 2 && !below && !S.opts.roof && S.opts.layout !== "ship") return buildScene(S); // (a ship always has levels: its sails and its decks that carry tokens need them)
  if (!S.opts.separateScenes) return buildLevels(S);
  const label = f => (f < 0 ? (f === -1 ? loc("App.Basement") : loc("App.Basement2", { n: -f })) : f === 0 ? loc("App.GroundFloor") : loc("App.Floor", { n: f + 1 })), made = [];
  const states = { ...(S.levelState ?? {}), [S.opts.floor ?? 0]: { assigns: S.assigns, look: S.look, preset: S.preset, doorOpts: S.doorOpts } };
  for (let f = -below; f < floors; f++) {
    let S2;
    const st = states[f] ?? states[0] ?? states[S.opts.floor ?? 0];
    if (f === (S.opts.floor ?? 0)) S2 = { ...S, name: `${S.name} - ${label(f)}` };
    else {
      const opts = { ...S.opts, floor: f }, plan = makePlan(S.seed, opts), L = buildLayout(plan, opts, S.seed);
      S2 = { ...S, ...st, opts, plan, L, doorStates: rollDoors(L, st.doorOpts, S.seed, {}), slotOv: {}, custom: [], over: { rooms: {}, corridors: {} }, name: `${S.name} - ${label(f)}` };
    }
    ui.notifications.info(loc("App.Building", { level: label(f) }));
    const res = await buildScene(S2, true);
    if (!res) return;
    made.push(res);
  }
  try { await linkStairs(S, made); }
  catch (e) { console.warn("Map Builder: could not link the stairs", e); ui.notifications.warn(loc("App.TheLevelsWereBuiltBut2")); }
  await made[(S.opts.floor ?? 0) + below].scene.view();
}

async function linkStairs(S, made) {
  const cell = made[0].scene.grid.size, spots = made.map(({ L }) => (L.slots ?? []).filter(s => s.kind === "stairs" && s.dir));
  const regions = made.map(() => ({}));
  for (let f = 0; f < made.length; f++) {
    const docs = spots[f].map(s => { // the square in front of the stairs
      const x = (s.ax + s.nx * 1.4 - 0.7) * cell, y = (s.ay + s.ny * 1.4 - 0.7) * cell;
      return { name: s.dir === "up" ? loc("App.StairsUp") : loc("App.StairsDown"), color: s.dir === "up" ? "#4aa3ff" : "#ffb84a", shapes: [{ type: "rectangle", x, y, width: cell * 1.4, height: cell * 1.4, rotation: 0, hole: false }], flags: { [MOD]: { stairs: s.dir } } };
    });
    if (!docs.length) continue;
    const created = await made[f].scene.createEmbeddedDocuments("Region", docs);
    created.forEach((reg, i) => { regions[f][spots[f][i].dir] = reg; });
  }
  for (let f = 0; f < made.length; f++) {
    for (const dir of ["up", "down"]) {
      const from = regions[f][dir], to = regions[f + (dir === "up" ? 1 : -1)]?.[dir === "up" ? "down" : "up"];
      if (from && to) await from.createEmbeddedDocuments("RegionBehavior", [{ name: dir === "up" ? loc("App.GoUpstairs") : loc("App.GoDownstairs"), type: "teleportToken", system: { destination: to.uuid, choice: false } }]);
    }
  }
}

/** Saved presets live in one file in the data folder, so every world sees them. */
function presetApi() {
  const file = () => `${api().importRoot()}/map-builder-presets.json`;
  const packFile = () => `${api().importRoot()}/map-builder-packs.json`;
  const { DialogV2 } = foundry.applications.api;
  return {
    getItems: async () => [...((await basics())?.items ?? []), ...(await api().loadLibrary()).flatMap(p => p.items)],
    getBasics: async () => (await basics())?.items ?? [],
    presets: {
      load: async () => {
        try {
          const res = await fetch(`${route(file())}?v=${Date.now()}`, { cache: "no-store" });
          return res.ok ? ((await res.json()).presets ?? []) : [];
        } catch (e) { return []; }
      },
      save: list => api().uploadTo(file(), new Blob([JSON.stringify({ version: 1, presets: list })], { type: "application/json" }), "application/json")
    },
    packs: {
      load: async () => { try { const res = await fetch(`${route(packFile())}?v=${Date.now()}`, { cache: "no-store" }); return res.ok ? ((await res.json()).profiles ?? {}) : {}; } catch (e) { return {}; } },
      save: p => api().uploadTo(packFile(), new Blob([JSON.stringify({ version: 1, profiles: p })], { type: "application/json" }), "application/json")
    },
    saveFile: (name, text) => foundry.utils.saveDataToFile(text, "text/plain", name),
    notify: (msg, warn) => (warn ? ui.notifications.warn(msg) : ui.notifications.info(msg)),
    askName: (title, value) => DialogV2.prompt({
      window: { title }, content: `<p>${foundry.utils.escapeHTML(loc("App.NameForTheme"))}</p><input type="text" name="name" value="${foundry.utils.escapeHTML(value ?? "")}" autofocus>`,
      ok: { label: loc("App.Save"), callback: (ev, btn, dialog) => (dialog.element ?? btn.form).querySelector("input[name=name]")?.value.trim() || null }, rejectClose: false
    }).catch(() => null),
    confirm: (content, title = loc("App.DeleteTheme")) => DialogV2.confirm({ window: { title }, content: `<p>${foundry.utils.escapeHTML(content)}</p>` }).catch(() => false)
  };
}

class BuilderApp extends PlainApp {
  static DEFAULT_OPTIONS = { id: "ddmb-builder", classes: ["ddt", "ddmb-win"], tag: "div", window: { title: loc("App.DungeondraftMapBuilder"), icon: "fa-solid fa-dungeon", resizable: true }, position: { width: 1100, height: 720 } };
  async _onRender(context, options) {
    await super._onRender?.(context, options);
    if (this._mounted) return;
    this._mounted = true;
    const mount = this.mountEl;
    mount.style.height = "100%";
    this._ui = mountBuilder(mount, { townOnly: this.constructor.TOWN, openTown: () => TownApp.open(), doorTypes: () => Object.entries(CONFIG.Wall?.animationTypes ?? {}).map(([k, v]) => [k, game.i18n.localize(v.label ?? k)]), pick: (what, done) => PickerApp.open(what, done), ...presetApi(), thumbUrl, build: S => buildFloors(S).catch(e => { console.error(e); ui.notifications.error(loc("App.MapBuilder", { message: e.message })); }), buildTown: o => buildTown(o).catch(e => { console.error(e); ui.notifications.error(loc("App.MapBuilder", { message: e.message })); return null; }), storage });
  }
  async _onClose(o) { this._ui?.destroy(); return super._onClose?.(o); }
  static open() {
    if (!api()) return ui.notifications.error(loc("App.DungeondraftAssetTiles11"));
    const app = foundry.applications.instances.get("ddmb-builder") ?? new BuilderApp();
    return app.render({ force: true });
  }
}

/** The town and city builder: its own window, apart from the building wizard. */
class TownApp extends BuilderApp {
  static TOWN = true;
  static DEFAULT_OPTIONS = { id: "ddmb-town", classes: ["ddt", "ddmb-win"], tag: "div", window: { title: loc("App.TownAndCityBuilder"), icon: "fa-solid fa-city", resizable: true }, position: { width: 1280, height: 800 } };
  static open() {
    if (!api()) return ui.notifications.error(loc("App.DungeondraftAssetTiles11"));
    const app = foundry.applications.instances.get("ddmb-town") ?? new TownApp();
    return app.render({ force: true });
  }
}

/** Build an overland encounter map: the painted ground (in tiles of at most 4096 pixels), walls for the ruin, the tents and the big trunks,
 * our own props, the camp fire's light, difficult-terrain regions, and a GM note. */
async function buildEncounter(o) {
  const a = api(), E = makeEncounter(o.seed, o), c = 100, W = E.cols * c, H = E.rows * c, name = o.name || tl(`Enc.Site.${E.site}`, ENC_SITES[E.site]);
  ui.notifications.info(tl("Enc.Painting", "Painting the map..."));
  const cv = paintEncounter(E, c), dir = `worlds/${game.world.id}/dungeon-builder`, slug = (name.replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "") || "encounter").toLowerCase(), stamp = Date.now().toString(36);
  await a.ensureDir?.(dir);
  const scene = await getDocumentClass("Scene").create({ name, width: W, height: H, padding: 0, backgroundColor: "#4d6634", grid: { size: c, distance: 5, units: "ft" }, tokenVision: true,
    environment: { darknessLevel: E.night ? 0.75 : 0 }, flags: { [MOD]: { encounter: { seed: E.seed, site: E.site, climate: E.climate } } } });
  if (scene.width !== W || scene.height !== H) await scene.update({ width: W, height: H, padding: 0 });
  const MAXT = 4096, tiles = [];
  for (let y = 0; y < H; y += MAXT) for (let x = 0; x < W; x += MAXT) {
    const w = Math.min(MAXT, W - x), h = Math.min(MAXT, H - y), part = document.createElement("canvas"); part.width = w; part.height = h;
    part.getContext("2d").drawImage(cv, x, y, w, h, 0, 0, w, h);
    const path = `${dir}/${slug}-${stamp}-${x / MAXT}-${y / MAXT}.webp`;
    await a.uploadTo(path, await canvasToBlob(part, "image/webp", 0.9), "image/webp");
    tiles.push({ texture: { src: path, anchorX: 0.5, anchorY: 0.5 }, x: x + w / 2, y: y + h / 2, width: w, height: h, locked: true, sort: -2000, flags: { [MOD]: { part: "ground" } } });
  }
  const B = await basics(), src = n => B?.items.find(i => i.name === n)?.src;
  for (const p of E.props) { const s0 = src(p.name); if (s0) tiles.push({ texture: { src: s0, anchorX: 0.5, anchorY: 0.5 }, x: Math.round(p.x * c), y: Math.round(p.y * c), width: Math.round(p.w * c), height: Math.round(p.h * c), rotation: Math.round(p.rot ?? 0), sort: 100, flags: { [MOD]: { part: "prop" } } }); }
  await scene.createEmbeddedDocuments("Tile", tiles);
  const walls = E.walls.map(w => ({ c: [w.x1, w.y1, w.x2, w.y2].map(v => Math.round(v * c)), ...(w.door ? { door: 1, ds: 0 } : {}), ...(w.kind === "trunk" ? { sound: 0 } : {}), ...(w.kind === "parapet" ? { sight: 0, light: 0, sound: 0 } : {}), flags: { [MOD]: { part: w.kind } } })).filter(w => w.c[0] !== w.c[2] || w.c[1] !== w.c[3]);
  if (walls.length) await scene.createEmbeddedDocuments("Wall", walls);
  if (E.lights.length) await scene.createEmbeddedDocuments("AmbientLight", E.lights.map(l => ({ x: Math.round(l.x * c), y: Math.round(l.y * c), walls: true,
    config: { dim: l.dim, bright: l.bright, color: l.color, alpha: 0.25, angle: 360, luminosity: 0.5, attenuation: 0.5, coloration: 1, animation: l.flicker ? { type: "torch", speed: 2, intensity: 2 } : { type: null } } })));
  try { // difficult terrain: the ford, the fallen rubble, a fallen tree, a pond; deep water up and down stream (and under a bridge)
    const regs = E.regions.map(r => {
      let shapes;
      if (r.circle) shapes = [{ type: "circle", x: r.circle.x * c, y: r.circle.y * c, radius: r.circle.r * c, hole: false }];
      else if (r.ellipse) shapes = [{ type: "ellipse", x: r.ellipse.x * c, y: r.ellipse.y * c, radiusX: r.ellipse.rx * c, radiusY: r.ellipse.ry * c, rotation: r.ellipse.a * 180 / Math.PI, hole: false }];
      else { const L = [], Rr = [], pts = r.line; pts.forEach((p, i) => { const q0 = pts[Math.max(0, i - 1)], q1 = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(q1.x - q0.x, q1.y - q0.y) || 1, nx = -(q1.y - q0.y) / l, ny = (q1.x - q0.x) / l;
          if (i % 2 && i !== pts.length - 1) return; L.push([(p.x + nx * r.w / 2) * c, (p.y + ny * r.w / 2) * c]); Rr.push([(p.x - nx * r.w / 2) * c, (p.y - ny * r.w / 2) * c]); });
        shapes = [{ type: "polygon", points: [...L, ...Rr.reverse()].flat().map(Math.round), hole: false }];
        if (r.minus) shapes.push({ type: "circle", x: r.minus.x * c, y: r.minus.y * c, radius: r.minus.r * c, hole: true });
        if (r.minusPoly) shapes.push({ type: "polygon", points: r.minusPoly.flatMap(q => [q.x * c, q.y * c]).map(Math.round), hole: true }); }
      return { name: r.name, color: r.kind === "deep" ? "#2f6fa0" : "#a07a3a", shapes, visibility: CONST.REGION_VISIBILITY?.GAMEMASTER ?? 1,
        behaviors: [{ name: r.name, type: "modifyMovementCost", system: { difficulties: { walk: 2 } } }], flags: { [MOD]: { part: r.kind } } };
    });
    if (regs.length) await scene.createEmbeddedDocuments("Region", regs);
  } catch (e) { console.warn("Map Builder: could not mark the difficult terrain", e); }
  if (o.notes !== false && E.notes.length) await makeJournal(scene, name, [{ level: "", cellPx: c, notes: E.notes }]);
  ui.notifications.info(tl("Enc.Ready", "\"{name}\" is ready.", { name }));
  await scene.view();
  return scene;
}

/** The encounter-map window: what kind of place, how big, the climate, day or night, a seed; a preview; Build. */
class EncounterApp extends PlainApp {
  static DEFAULT_OPTIONS = { id: "ddmb-encounter", classes: ["ddt", "ddmb-win"], tag: "div", window: { title: tl("Enc.Title", "Encounter map"), icon: "fa-solid fa-tree", resizable: true }, position: { width: 760, height: 560 } };
  async _onRender(context, options) {
    await super._onRender?.(context, options);
    if (this._mounted) return; this._mounted = true;
    const KEY = `${MOD}.encounter`, S = Object.assign({ site: "road", size: "medium", climate: "temperate", night: false, seed: foundry.utils.randomID(6).toLowerCase(), name: "" }, JSON.parse(localStorage.getItem(KEY) || "{}"));
    const mount = this.mountEl, h = (tag, attrs = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v !== false && v != null) e.setAttribute(k, v === true ? "" : v); e.append(...kids.filter(k => k != null)); return e; };
    const save = () => localStorage.setItem(KEY, JSON.stringify(S));
    const pick = (key, opts) => h("select", { onchange: e => { S[key] = e.target.value; save(); draw(); } }, ...opts.map(([v, label]) => h("option", { value: v, selected: S[key] === v }, label)));
    const cvs = h("canvas", { style: "max-width:100%;max-height:100%;border:1px solid #0006;border-radius:4px" });
    const seedIn = h("input", { type: "text", value: S.seed, style: "width:7em", onchange: e => { S.seed = e.target.value.trim() || foundry.utils.randomID(6).toLowerCase(); save(); draw(); } });
    const nameIn = h("input", { type: "text", value: S.name, style: "width:9em", onchange: e => { S.name = e.target.value; save(); } });
    const draw = () => { nameIn.placeholder = tl(`Enc.Site.${S.site}`, ENC_SITES[S.site]); const E = makeEncounter(S.seed, S), k = Math.max(6, Math.floor(Math.min(460 / E.cols, 420 / E.rows))), cv = paintEncounter(E, k); cvs.width = cv.width; cvs.height = cv.height; const g = cvs.getContext("2d"); g.drawImage(cv, 0, 0);
      g.strokeStyle = "#c33"; g.lineWidth = 2; for (const w of E.walls) if (w.kind !== "trunk") { g.beginPath(); g.moveTo(w.x1 * k, w.y1 * k); g.lineTo(w.x2 * k, w.y2 * k); g.stroke(); }
      if (S.night) { g.fillStyle = "rgba(10,15,40,.45)"; g.fillRect(0, 0, cvs.width, cvs.height); } };
    const row = (label, input) => h("label", { style: "display:flex;justify-content:space-between;align-items:center;gap:.5em;margin:.35em 0" }, label, input);
    const left = h("div", { style: "flex:0 0 230px;display:flex;flex-direction:column" },
      h("p", { class: "ddmb-hint", style: "margin-top:0" }, tl("Enc.Intro", "A piece of the country at battle-map size (one square, 5 feet), painted for you: woods, a road, a river, a camp, a ruin, standing stones, a chapel and its graveyard, an ambush. Big trunks, tents, boulders and ruined walls block sight.")),
      row(tl("Enc.SiteLabel", "Place"), pick("site", Object.entries(ENC_SITES).map(([k, v]) => [k, tl(`Enc.Site.${k}`, v)]))),
      row(tl("Enc.SizeLabel", "Size"), pick("size", Object.entries(ENC_SIZES).map(([k, [w, hh]]) => [k, `${tl(`Enc.Size.${k}`, k[0].toUpperCase() + k.slice(1))} (${w} × ${hh})`]))),
      row(tl("Enc.ClimateLabel", "Climate"), pick("climate", ENC_CLIMATES.map(k => [k, tl(`Enc.Climate.${k}`, k[0].toUpperCase() + k.slice(1))]))),
      h("label", { class: "ddmb-check", style: "margin:.35em 0" }, h("input", { type: "checkbox", checked: S.night, onchange: e => { S.night = e.target.checked; save(); draw(); } }), ` ${tl("Enc.Night", "At night (the scene dark, the fire lit)")}`),
      row(tl("Enc.Seed", "Seed"), h("span", { style: "display:flex;white-space:nowrap" }, seedIn, h("button", { type: "button", title: tl("Enc.Reroll", "Another one"), style: "width:auto;margin-left:.3em", onclick: () => { S.seed = foundry.utils.randomID(6).toLowerCase(); seedIn.value = S.seed; save(); draw(); } }, h("i", { class: "fa-solid fa-dice" })))),
      row(tl("Enc.Name", "Scene name"), nameIn),
      h("div", { style: "flex:1" }),
      h("button", { type: "button", onclick: async e => { const btn = e.currentTarget; btn.disabled = true; try { await buildEncounter({ ...S }); } catch (err) { console.error(err); ui.notifications.error(loc("App.MapBuilder", { message: err.message })); } finally { btn.disabled = false; } } }, h("i", { class: "fa-solid fa-hammer" }), ` ${tl("Enc.Build", "Build scene")}`));
    mount.style.cssText = "height:100%;display:flex;gap:1em;padding:.6em";
    mount.append(left, h("div", { style: "flex:1;display:flex;align-items:center;justify-content:center;min-width:0" }, cvs));
    draw();
  }
  static open() {
    if (!api()) return ui.notifications.error(loc("App.DungeondraftAssetTiles11"));
    return (foundry.applications.instances.get("ddmb-encounter") ?? new EncounterApp()).render({ force: true });
  }
}

/** Settings menus must be application classes; this one just opens the builder. */
class OpenerMenu extends ApplicationV2 {
  static DEFAULT_OPTIONS = { id: "ddmb-menu-opener", window: { title: loc("App.DungeondraftMapBuilder") }, position: { width: 1, height: 1 } };
  async render() { BuilderApp.open(); return this; }
}

/**
 * Foundry keeps a token's x and y when it changes level, so a token that stepped onto a flight would come out at the same end it went in.
 * Taking the stairs carries the token along the flight: it arrives at the end opposite to the one it stepped on at, going up or down.
 * (Tokens almost always step on from the room end, so a fixed "up lands here, down lands there" rule left one direction barely moving.)
 */
/** Put a token on a spot of the stairs at once. A plain update counts as walking there, so a railing in between (the inner rail of an
 * L or a U) would stop it partway: "displace" moves it without walls, the way Foundry moves a token that is pushed. */
async function placeOnStairs(doc, x, y) {
  if (typeof doc.move === "function" && CONFIG.Token?.movement?.actions?.displace) {
    try { await doc.move([{ x, y, action: "displace" }], { animate: false, ddmbStairs: true }); return; } catch (e) { console.warn("Map Builder: could not displace the token, moving it instead", e); }
  }
  await doc.update({ x, y }, { animate: false, ddmbStairs: true });
}

Hooks.on("updateToken", async (doc, changes, options, userId) => {
  try {
    if (userId !== game.user.id || options?.ddmbStairs || !foundry.utils.hasProperty(changes, "level")) return;
    const scene = doc.parent, lvl = doc.level?.id ?? doc.level ?? changes.level; if (!scene || !lvl) return;
    const g = scene.grid.size;
    // where the token stood on the flight when it changed level: Foundry moves it just inside the region first, at the end it came from
    const cx = doc.x + doc.width * g / 2, cy = doc.y + doc.height * g / 2;
    // let a move that is still running finish, so the nudge is not undone by the rest of the path
    let lx = NaN, ly = NaN;
    for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 100)); if (doc.x === lx && doc.y === ly) break; lx = doc.x; ly = doc.y; }
    if ((doc.level?.id ?? doc.level) !== lvl) return; // it moved on to another floor
    for (const reg of scene.regions ?? []) {
      const f = reg.flags?.[MOD]?.stairs === "pair" ? reg.flags[MOD] : null; if (!f || (f.lo !== lvl && f.hi !== lvl)) continue;
      if (!(reg.shapes ?? []).some(sh => cx >= sh.x - 1 && cx <= sh.x + sh.width + 1 && cy >= sh.y - 1 && cy <= sh.y + sh.height + 1)) continue;
      if (f.up && f.down) { // arrive on the top step going up, on the bottom step going down
        const [ax, ay] = lvl === f.hi ? f.up : f.down, tx = Math.round(ax - doc.width * g / 2), ty = Math.round(ay - doc.height * g / 2);
        if (Math.hypot(tx - doc.x, ty - doc.y) > g * 0.3) await placeOnStairs(doc, tx, ty);
        return;
      }
      const sh = reg.shapes[0]; // stairs built by 0.35: carry the token to the other end of the flight
      const e = Math.max(0, f.len / 2 - g / 2), mx0 = sh.x + sh.width / 2, my0 = sh.y + sh.height / 2;
      // a flight along a wall: come off on its open side (the room side), where the way on and off is, not against the wall
      const o = f.depth ? Math.max(0, f.depth / 2 - g / 2) : 0, mx = mx0 + (f.ox ?? 0) * o, my = my0 + (f.oy ?? 0) * o;
      // which end it stepped on at, along the flight (nx, ny: from the bottom step to the top step, or for older stairs from the wall into the room)
      const along = (cx - mx0) * f.nx + (cy - my0) * f.ny, sign = along < -0.5 ? 1 : -1;
      const tx = Math.round(mx + sign * f.nx * e - doc.width * g / 2), ty = Math.round(my + sign * f.ny * e - doc.height * g / 2);
      if (Math.hypot(tx - doc.x, ty - doc.y) > g * 0.3) await placeOnStairs(doc, tx, ty);
      return;
    }
  } catch (e) { console.warn("Map Builder: could not move the token along the stairs", e); }
});

/**
 * Aboard a ship: a token put down on a deck, or coming up or down a ladder onto one, is linked to that deck so it sails with the ship.
 * (Mass Edit's Link Token picks up a token only as it walks or is dragged onto the deck from outside; these two ways on are not walks.)
 */
async function boardShip(doc) {
  const scene = doc.parent; if (!scene || !game.user.isGM || doc.flags?.[MOD]?.helm || doc.flags?.[MASS]?.disableLinkToken) return; // (the wheel is the ship: it is not carried by it)
  const lvl = doc.level?.id ?? doc.level, g = scene.grid.size, cx = doc.x + doc.width * g / 2, cy = doc.y + doc.height * g / 2;
  const mine = (doc.flags?.[MASS]?.links ?? []).filter(l => l.label !== LINK_TOKEN_LABEL), was = (doc.flags?.[MASS]?.links ?? []).filter(l => l.label === LINK_TOKEN_LABEL);
  const deck = (scene.regions ?? []).find(r => r.flags?.[MOD]?.part === "ship-deck" && (!lvl || !r.levels?.size || r.levels.has(lvl)) &&
    (typeof r.testPoint === "function" ? r.testPoint({ x: cx, y: cy, elevation: r.elevation?.bottom ?? 0 }) : (r.shapes ?? []).some(sh => cx >= sh.x && cx <= sh.x + sh.width && cy >= sh.y && cy <= sh.y + sh.height))); // (a ship that has turned has turned decks)
  const id = deck?.behaviors?.find(b => b.type === LINK_TOKEN_TYPE)?.system?.linkId;
  if ((id ?? null) === (was[0]?.id ?? null) && was.length <= 1) return;
  await doc.update({ [`flags.${MASS}.links`]: id ? [...mine, { id, type: 1, label: LINK_TOKEN_LABEL }] : mine }, { ignoreLinks: true });
}
Hooks.on("createToken", doc => { if (game.users.activeGM?.isSelf) boardShip(doc).catch(e => console.warn("Map Builder: could not put the token aboard", e)); });
Hooks.on("updateToken", (doc, changes, options, userId) => {
  if (!game.users.activeGM?.isSelf || !foundry.utils.hasProperty(changes, "level") || !doc.parent?.regions?.some(r => r.flags?.[MOD]?.part === "ship-deck")) return; // (the GM's client does it, whoever moved)
  setTimeout(() => boardShip(doc).catch(e => console.warn("Map Builder: could not put the token aboard", e)), 2500); // (once the ladder has set it down)
});

/**
 * The ground's height in a town scene (its flags: { px: pixels a sample, w, h, ft: the feet, Int16, base64 }): tokens on the ground rise and
 * fall with it as they move. A token is on the ground when it stood at the ground's height before the move; one flying, or on an upper
 * floor (a level above 0), is left alone. Done by the GM's client, whoever moved.
 */
const bytesToB64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const GROUNDS = new Map();
function groundAt(scene, x, y) {
  const G = scene?.flags?.[MOD]?.ground; if (!G?.ft) return null;
  let c = GROUNDS.get(scene.id); if (c?.src !== G.ft) { const b = atob(G.ft), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); c = { src: G.ft, ft: new Int16Array(u.buffer) }; GROUNDS.set(scene.id, c); }
  const i = Math.floor(x / G.px), j = Math.floor(y / G.px); if (i < 0 || j < 0 || i >= G.w || j >= G.h) return 0;
  return c.ft[j * G.w + i];
}
const onGroundFloor = doc => { const lvl = doc.level?.id ?? doc.level, L = lvl ? doc.parent?.levels?.get?.(lvl) : null; return !L || (L.elevation?.bottom ?? 0) <= 0; };
const tokenCentre = (doc, at = doc) => { const g = doc.parent.grid.size; return [(at.x ?? doc.x) + doc.width * g / 2, (at.y ?? doc.y) + doc.height * g / 2]; };
Hooks.on("preUpdateToken", (doc, changes, options) => { if (("x" in changes || "y" in changes) && doc.parent?.flags?.[MOD]?.ground) options.ddmbFrom = { x: doc.x, y: doc.y, e: doc.elevation }; });
Hooks.on("updateToken", (doc, changes, options) => {
  const from = options.ddmbFrom; if (!from || !game.users.activeGM?.isSelf || "elevation" in changes || !onGroundFloor(doc)) return;
  const was = groundAt(doc.parent, ...tokenCentre(doc, from)); if (was === null || Math.abs(from.e - was) > 1) return; // (flying, or put up there by hand)
  const to = { x: changes.x ?? doc.x, y: changes.y ?? doc.y }, now = groundAt(doc.parent, ...tokenCentre(doc, to)); if (now === null || now === from.e) return; // (in v14 the document can still hold where it was: the move is in changes)
  let tries = 0; const settle = () => { if ((doc.x !== to.x || doc.y !== to.y) && ++tries < 150) { setTimeout(settle, 100); return; } // (once it has got there, a long walk taking a while)
    if (doc.elevation !== now) doc.update({ elevation: now }, { ddmbGround: true }).catch(e => console.warn("Map Builder: could not set the token on the ground", e)); };
  setTimeout(settle, 50);
});
Hooks.on("createToken", doc => { if (!game.users.activeGM?.isSelf || doc.elevation || !onGroundFloor(doc)) return; const h = groundAt(doc.parent, ...tokenCentre(doc)); if (h) doc.update({ elevation: h }, { ddmbGround: true }).catch(() => {}); });

Hooks.once("i18nInit", localizeTables); // the names in the tables (kinds of room, building, ward...) in the language of this world

Hooks.once("init", () => {
  game.settings.registerMenu(MOD, "open", {
    name: loc("App.MapBuilder2"), label: loc("App.OpenMapBuilder"), hint: loc("App.GenerateADungeonLayoutAnd"),
    icon: "fa-solid fa-dungeon", type: OpenerMenu, restricted: true
  });
});

Hooks.on("getSceneControlButtons", controls => {
  if (!game.user.isGM) return;
  const tool = { name: "ddmbBuilder", title: loc("App.DungeondraftMapBuilder"), icon: "fa-solid fa-dungeon", button: true, order: 98, visible: true, onChange: () => BuilderApp.open(), onClick: () => BuilderApp.open() };
  const tiles = Array.isArray(controls) ? controls.find(c => c.name === "tiles") : controls.tiles;
  if (!tiles) return;
  const town = { name: "ddmbTown", title: loc("App.TownAndCityBuilder"), icon: "fa-solid fa-city", button: true, order: 99, visible: true, onChange: () => TownApp.open(), onClick: () => TownApp.open() };
  const enc = { name: "ddmbEncounter", title: tl("Enc.Title", "Encounter map"), icon: "fa-solid fa-tree", button: true, order: 100, visible: true, onChange: () => EncounterApp.open(), onClick: () => EncounterApp.open() };
  if (Array.isArray(tiles.tools)) tiles.tools.push(tool, town, enc); else { tiles.tools.ddmbBuilder = tool; tiles.tools.ddmbTown = town; tiles.tools.ddmbEncounter = enc; }
});

Hooks.on("renderSceneDirectory", (app, html) => {
  if (!game.user.isGM) return;
  const root = html instanceof HTMLElement ? html : html[0];
  const header = root?.querySelector(".header-actions, .action-buttons, header .directory-header");
  if (!header || header.querySelector(".ddmb-open")) return;
  const b = Object.assign(document.createElement("button"), { type: "button", className: "ddmb-open", innerHTML: `<i class="fa-solid fa-dungeon"></i> ${foundry.utils.escapeHTML(loc("App.MapBuilder2"))}` });
  b.addEventListener("click", () => BuilderApp.open());
  const t = Object.assign(document.createElement("button"), { type: "button", className: "ddmb-open ddmb-open-town", innerHTML: `<i class="fa-solid fa-city"></i> ${foundry.utils.escapeHTML(loc("App.TownBuilder"))}` });
  t.addEventListener("click", () => TownApp.open());
  const en = Object.assign(document.createElement("button"), { type: "button", className: "ddmb-open ddmb-open-enc", innerHTML: `<i class="fa-solid fa-tree"></i> ${foundry.utils.escapeHTML(tl("Enc.Title", "Encounter map"))}` });
  en.addEventListener("click", () => EncounterApp.open());
  header.append(b, t, en);
});

// opening a secret door takes the wall-look tile away; closing it puts it back
Hooks.on("updateWall", (wall, change) => {
  const key = wall.flags?.[MOD]?.secretAt;
  if (!key || change.ds === undefined || !game.users.activeGM?.isSelf) return;
  const open = change.ds === CONST.WALL_DOOR_STATES.OPEN;
  for (const t of wall.parent?.tiles ?? []) if (t.flags?.[MOD]?.secretAt === key && t.hidden !== open) t.update({ hidden: open });
});

Hooks.once("ready", () => {
  game.modules.get(MOD).api = { open: () => BuilderApp.open(), openTown: () => TownApp.open(), openEncounter: () => EncounterApp.open(), buildEncounter };
});
