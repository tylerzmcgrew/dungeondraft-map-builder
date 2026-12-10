/**
 * The Map Builder window, as plain DOM.
 * ctx = {
 *   pick(what, done)   open an asset picker; `what` is "floor" | "wall" | "prop"; call done(payload)
 *   thumbUrl(payload)  URL of a small picture for a picked asset
 *   build(state)       make the scene (returns a promise)
 *   storage            optional { get, set }
 * }
 */
import { ROOF_STYLES, bakeRoof } from "./bake.js";
import { PURPOSES, PURPOSE_SETS, STAIR_TYPES } from "./rooms.js";
import { registerKit, cleanKit, makePlan, buildLayout, baseOf, doorKey, rollDoor, rollDoors, LEVEL_LAYOUTS, SLOT_KINDS, ROLE_KINDS, hash01, ROOM_SHAPES, HALL_STYLES, FOOTPRINTS, BUILDING_TYPES, CUSTOM_SHAPE, CUSTOM_HALL, WINDOW_LEVELS, ownBox, wallKey, moveWall } from "./layout.js";
import { slotFill, placeSlot, slotSize, setPackProfiles, pxPerSquareOf } from "./build.js";
import { buildBundle, parseAnswer, applyAnswer, reportText, PACK_DEFAULT, profileOf, BUNDLE_SIZES, guessGroups } from "./aipack.js";
import { shapePoly, boundsOf, selfIntersects, segDist, pointInPoly, r2 } from "./geom.js";
import { drawDoor, drawWindow } from "./bake.js";
import { RECIPES, RECIPE_RESET } from "./recipes.js";
import { shipDeckName } from "./ship.js";
import { paintCity, shipAt, WARD_BRUSHES, WARD_KINDS } from "./city.js";
import { paintLand } from "./relief.js";
import { paintMarket, paintNight, paintTownRelief, LAND_BRUSHES, bakeTown, makeTown, TOWN_SIZES, TOWN_TYPES, TOWN_MUST, TOWN_SHAPES, TOWN_CLIMATES, TOWN_WATERS, TOWN_LAND, TOWN_PAL, townDefaults, buildingAt, townBuildingOpts } from "./town.js";
import { BUILTIN, THEMES, resolveBuiltin, resolveTheme } from "./presets.js";
import { t as loc } from "./text.js";

const fill = (node, ...kids) => node.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
};
const randomSeed = () => Math.random().toString(36).slice(2, 8);
const KIND_COLOR = { ...Object.fromEntries(ROLE_KINDS.map(k => [k, "#ff9d4a"])), stairs: "#f2e04a", wall: "#4aa3ff", corner: "#ffb84a", centre: "#ff6b9a", scatter: "#a98bff", corridor: "#4adf9a" };
// English joins words in lower case ("3 rooms, round"); other languages keep the case their translation has
const lower = s => (globalThis.game?.i18n?.lang ?? "en") === "en" ? String(s).toLowerCase() : s;
// "2 inns" in English; "2 × Inn" in other languages, which make plurals their own way
const countOf = (n, name) => (globalThis.game?.i18n?.lang ?? "en") === "en" ? `${n} ${lower(name)}${n > 1 && !/s$/i.test(name) ? "s" : ""}` : `${n} × ${name}`;
const BUILD_ONLY = new Set(["corridor", "stairs"]); // settings that change the build but not the plan

export function mountBuilder(root, ctx) {
  // (made here, not at the top of the file: the text needs the language Foundry has loaded)
  const KIND_HELP = {
    ...Object.fromEntries(ROLE_KINDS.map(k => [k, loc("Ui.FurniturePlacedToSuitWhat")])),
    wall: loc("Ui.FurnitureAndObjectsThatStand"),
    stairs: loc("Ui.ASpotKeptForStairs"),
    corner: loc("Ui.ObjectsTuckedIntoTheCorners"),
    centre: loc("Ui.OneLargeObjectInThe"),
    scatter: loc("Ui.SmallThingsSpreadOverThe"),
    corridor: loc("Ui.ThingsAlongTheMiddleOf")
  };
  const SIDE = { N: loc("Ui.Side.N"), S: loc("Ui.Side.S"), W: loc("Ui.Side.W"), E: loc("Ui.Side.E") };
  const DOOR_NAMES = [loc("Ui.Door"), loc("Ui.LockedDoor"), loc("Ui.SecretDoor"), loc("Ui.OpenArchway"), loc("Ui.Opening")];
  const DOOR_HELP = [
    loc("Ui.ANormalWoodenDoorPlayers"),
    loc("Ui.ALockedDoorPlayersCannot"),
    loc("Ui.ASecretDoorItLooks"),
    loc("Ui.AnOpenArchwayNoDoor"),
    loc("Ui.APlainOpeningInThe")
  ];
  const DOOR_BRUSH = [
    [0, "fa-door-closed", loc("Ui.Door"), loc("Ui.ANormalDoor")], [1, "fa-lock", loc("Ui.Locked"), loc("Ui.ALockedDoor")], [2, "fa-user-secret", loc("Ui.Secret"), loc("Ui.ASecretDoorThatLooks")],
    [3, "fa-archway", loc("Ui.Archway"), loc("Ui.AnOpenArchway")], [4, "fa-door-open", loc("Ui.Opening"), loc("Ui.APlainOpening")], ["wall", "fa-trash", loc("Ui.Wall"), loc("Ui.WallADoorYouAdded")]
  ];
  const store = ctx.storage ?? { get: () => null, set: () => {} };
  const S = {
    seed: randomSeed(),
    simple: (() => { try { return localStorage.getItem("ddmb.simple") !== "0"; } catch (e) { return true; } })(),
    opts: { cols: 40, rows: 30, rooms: 8, minRoom: 4, maxRoom: 9, corridor: 1, loops: 0.2, stairs: 2, shapes: "mixed", hall: "mixed", windows: "some" },
    wallShadow: 1.6, wallThick: 0.3, doorFx: { animated: true, type: "swing", duration: 500 },
    doorOpts: { locked: 15, secret: 5, hallSecret: null }, doorBrush: 0, ghost: null, hoverDoor: null, doorStates: [], doorOv: {}, userPresets: [], preset: "", items: null, packProfiles: {}, aiBrief: "", aiPacks: null, aiAnswer: "", aiReport: "", aiOpen: false,
    plan: null, L: null, hist: [],
    look: { room: null, corridor: null, wall: null }, over: { rooms: {}, corridors: {} }, basics: [],
    assigns: [], slotOv: {}, custom: [], scope: "*", name: loc("Ui.GeneratedDungeon"), cellPx: 100, selected: null,
    mode: "inspect", zoom: 1, edit: null, cedit: null, oedit: null, linkFrom: null, addArmed: false, pop: null
  };
  try { Object.assign(S.opts, JSON.parse(store.get("opts") || "{}")); } catch (e) { /* ignore */ }
  try { for (const st of JSON.parse(localStorage.getItem("ddmb.starts") ?? "[]")) if (st.kit) registerKit(st.kit); } catch (e) { /* ignore */ } // your own buildings made by hand
  S.opts.corridor = 1; // corridor width is changed by hand in the Corridors tool
  const save = () => store.set("opts", JSON.stringify(S.opts));
  const notify = (msg, warn) => (ctx.notify ?? (() => {}))(msg, warn);

  root.replaceChildren();
  root.classList.add("ddmb");
  const left = el("div", { class: "ddmb-left" });
  const right = el("div", { class: "ddmb-right" });
  const toolbar = el("div", { class: "ddmb-tools" });
  const canvas = el("canvas", { class: "ddmb-preview" });
  const tip = el("div", { class: "ddmb-tip", hidden: true });
  const pop = el("div", { class: "ddmb-pop", hidden: true });
  const hud = el("div", { class: "ddmb-hud", hidden: true });
  const stage = el("div", { class: "ddmb-stage" }, canvas, tip, pop);
  const status = el("div", { class: "ddmb-status" });
  const legend = el("div", { class: "ddmb-legend" });
  right.append(toolbar, hud, stage, status, legend);
  root.append(left, right);

  const thumbs = new Map();
  const thumb = payload => {
    const url = ctx.thumbUrl(payload);
    if (!thumbs.has(url)) { const i = new Image(); i.onload = () => draw(); i.src = url; thumbs.set(url, i); }
    return thumbs.get(url);
  };

  // ---------------------------------------------------------------- layout state
  const snapshot = () => JSON.stringify({ plan: S.plan, over: S.over, doorOv: S.doorOv, slotOv: S.slotOv, custom: S.custom, wallMoves: S.opts.wallMoves ?? null });
  const pushHist = snap => { S.hist.push(snap ?? snapshot()); if (S.hist.length > 60) S.hist.shift(); };
  function refreshDoors() { S.doorStates = rollDoors(S.L, S.doorOpts, S.seed, S.doorOv); }
  function rebuild(light) {
    S.L = buildLayout(S.plan, S.opts, S.seed);
    refreshDoors();
    if (typeof S.scope === "number" && S.scope >= S.L.rooms.length) S.scope = "*";
    if (typeof S.scope === "string" && S.scope !== "*" && Number(S.scope.slice(1)) >= S.L.links.length) S.scope = "*";
    S.selected = typeof S.scope === "number" ? S.scope : null;
    if (!light) drawLeft();
    drawTools(); draw();
  }
  function regenerate(keepSeed) {
    if (!keepSeed) { S.seed = randomSeed(); if (S.opts.wallMoves) { delete S.opts.wallMoves; save(); } } // (walls moved by hand belong to the old building)
    S.plan = makePlan(S.seed, S.opts);
    S.hist = []; S.doorOv = {}; S.slotOv = {}; S.custom = []; S.over = { rooms: {}, corridors: {} };
    S.scope = "*"; S.linkFrom = null; closePop();
    rebuild();
  }
  /** Move to another level of the building. Each level keeps its own theme (floors, walls, objects, doors); a level you have not visited yet starts as a copy of the ground floor's. */
  function switchLevel(f, cur = S.opts.floor ?? 0) {
    S.levelState ??= {};
    S.levelState[cur] = { assigns: S.assigns, look: S.look, preset: S.preset, doorOpts: S.doorOpts };
    const src = S.levelState[f] ?? S.levelState[0] ?? S.levelState[cur];
    S.assigns = src.assigns.map(a => ({ ...a })); S.look = { ...src.look }; S.preset = src.preset; S.doorOpts = src.doorOpts ? { ...src.doorOpts } : src.doorOpts;
    S.opts.floor = f; save(); regenerate(true); drawLeft();
  }
  const levelCfg = f => S.opts.levels?.[f] ?? {};
  function setLevelCfg(f, patch) { S.opts.levels = { ...(S.opts.levels ?? {}), [f]: { ...levelCfg(f), ...patch } }; save(); regenerate(true); drawLeft(); }
  function levelPanel() {
    const f = S.opts.floor ?? 0; if (!f) return null;
    const c = levelCfg(f), kind = c.layout ?? (f < 0 ? (S.opts.basementType === "cave" ? "cave" : "dungeon") : "same"), eff = kind === "same" ? S.opts.layout : kind;
    const types = eff === "house" || eff === "building" ? Object.entries(BUILDING_TYPES).map(([k, v]) => [k, v]) : Object.keys(PURPOSE_SETS).map(k => [k, k.charAt(0).toUpperCase() + k.slice(1)]);
    const cur = c.type ?? (eff === "house" || eff === "building" ? "auto" : "dungeon");
    return el("div", { class: "ddmb-level" },
      el("div", { class: "ddmb-hint" }, loc("Ui.YouAreOn", { level: f < -1 ? loc("Ui.LevelBasementN", { n: -f }) : f < 0 ? loc("Ui.LevelBasement") : loc("Ui.LevelFloorN", { n: f + 1 }) })),
      el("button", { type: "button", title: loc("Ui.MakeADifferentArrangementOf"), onclick: () => { pushHist(); S.opts.levelSalt = { ...(S.opts.levelSalt ?? {}), [f]: (S.opts.levelSalt?.[f] | 0) + 1 }; save(); regenerate(true); drawLeft(); } }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.RerollThisLevelSLayout")}`),
      el("label", { class: "ddmb-num" }, loc("Ui.ThisLevelIsA"), el("select", { onchange: e => setLevelCfg(f, { layout: e.target.value, type: undefined }) }, ...LEVEL_LAYOUTS.map(([k, v]) => el("option", { value: k, selected: kind === k }, v)))),
      el("label", { class: "ddmb-num" }, eff === "house" || eff === "building" ? loc("Ui.KindOfBuilding") : loc("Ui.KindOfRooms"), el("select", { onchange: e => setLevelCfg(f, { type: e.target.value }) }, ...types.map(([k, v]) => el("option", { value: k, selected: cur === k }, v)))),
      baseControls(f, c));
  }
  const levelName = k => S.opts.layout === "ship" ? shipDeckName(S.opts, k) : (k < 0 ? (k === -1 ? loc("Ui.Basement") : loc("Ui.Basement2", { n: -k })) : k === 0 ? loc("Ui.GroundFloor") : loc("Ui.Floor", { n: k + 1 }));
  /** Base this level on another one, so the two fit together: its outline, its rooms and walls, the place of its stairs. */
  function baseControls(f, c) {
    const others = []; for (let k = -(S.opts.basements ?? 0); k < (S.opts.floors ?? 1); k++) if (k !== f) others.push(k);
    const b = baseOf(S.opts, f), bc = c.base ?? {}, set = patch => setLevelCfg(f, { base: { ...bc, ...patch } });
    return el("div", { class: "ddmb-base" },
      el("div", { class: "ddmb-sub" }, loc("Ui.BaseThisLevelOnAnother")),
      el("label", { class: "ddmb-num" }, loc("Ui.BasedOn"), el("select", { title: loc("Ui.TheLevelThisOneIs"), onchange: e => set({ from: e.target.value === "none" ? "none" : Number(e.target.value) }) },
        el("option", { value: "none", selected: !b }, loc("Ui.NothingItsOwnLayout")), ...others.map(k => el("option", { value: k, selected: b?.from === k }, levelName(k))))),
      b ? el("div", { class: "ddmb-checks" },
        el("label", { class: "ddmb-check", title: loc("Ui.RoomsStayInsideTheArea") }, el("input", { type: "checkbox", checked: b.outline, disabled: b.walls, onchange: e => set({ outline: e.target.checked }) }), ` ${loc("Ui.FitInsideItsOutline")}`),
        el("label", { class: "ddmb-check", title: loc("Ui.UseTheSameRoomsAnd") }, el("input", { type: "checkbox", checked: b.walls, onchange: e => set({ walls: e.target.checked }) }), ` ${loc("Ui.CopyItsRoomsAndWalls")}`),
        el("label", { class: "ddmb-check", title: loc("Ui.StairsStandExactlyWhereThe") }, el("input", { type: "checkbox", checked: b.stairs && Math.abs(f - b.from) === 1, disabled: Math.abs(f - b.from) !== 1, onchange: e => set({ stairs: e.target.checked }) }), ` ${loc("Ui.LineUpTheStairs")}`)) : null);
  }

  function undo() {
    const snap = S.hist.pop(); if (!snap) return;
    const o = JSON.parse(snap);
    S.plan = o.plan; S.over = o.over; S.doorOv = o.doorOv ?? {}; if (o.slotOv) S.slotOv = o.slotOv; if (o.custom) S.custom = o.custom;
    if ("wallMoves" in o && JSON.stringify(o.wallMoves) !== JSON.stringify(S.opts.wallMoves ?? null)) { if (o.wallMoves) S.opts.wallMoves = o.wallMoves; else delete S.opts.wallMoves; save(); }
    if (S.cedit && !S.plan.links[S.cedit.i]) S.cedit = null; if (S.oedit && !S.plan.rooms[S.oedit.id]) S.oedit = null; drawHud();
    closePop(); rebuild();
  }

  // ---- room and corridor edits (all go through here so Undo works) ----
  const minSize = 3;
  function fits(r, id) {
    const { cols, rows } = S.plan;
    if (r.w < minSize || r.h < minSize || r.x < 1 || r.y < 1 || r.x + r.w > cols - 1 || r.y + r.h > rows - 1) return false;
    return !S.plan.rooms.some((o, i) => i !== id && r.x < o.x + o.w + 1 && o.x < r.x + r.w + 1 && r.y < o.y + o.h + 1 && o.y < r.y + r.h + 1);
  }
  const roomHasLink = id => S.plan.links.some(l => l.a === id || l.b === id);
  function addRoomAt(fx, fy) {
    for (const size of [5, 4, 3]) {
      const r = { x: Math.round(fx - size / 2), y: Math.round(fy - size / 2), w: size, h: size };
      if (fits(r, -1)) {
        pushHist();
        S.plan.rooms.push({ id: S.plan.rooms.length, ...r });
        S.scope = S.plan.rooms.length - 1;
        rebuild();
        return notify(loc("Ui.RoomAddedUseTheCorridors", { roomsCount: S.plan.rooms.length }));
      }
    }
    notify(loc("Ui.ThereIsNoSpaceFor"), true);
  }
  function remapAfterLinkRemoved(i) {
    const c = {};
    for (const [k, v] of Object.entries(S.over.corridors)) { const n = Number(k); if (n < i) c[n] = v; else if (n > i) c[n - 1] = v; }
    S.over.corridors = c;
  }
  function removeLink(i) { pushHist(); S.plan.links.splice(i, 1); remapAfterLinkRemoved(i); S.scope = "*"; rebuild(); }
  function deleteRoom(id) {
    const r = S.plan.rooms[id]; if (!r) return;
    pushHist();
    S.plan.rooms.splice(id, 1);
    S.plan.rooms.forEach((x, i) => { x.id = i; });
    const keep = [];
    S.plan.links.forEach((l, i) => { if (l.a === id || l.b === id) return; keep.push({ ...l, a: l.a > id ? l.a - 1 : l.a, b: l.b > id ? l.b - 1 : l.b, _old: i }); });
    const corr = {};
    keep.forEach((l, ni) => { if (S.over.corridors[l._old]) corr[ni] = S.over.corridors[l._old]; delete l._old; });
    S.over.corridors = corr; S.plan.links = keep;
    const rm = {};
    for (const [k, v] of Object.entries(S.over.rooms)) { const n = Number(k); if (n < id) rm[n] = v; else if (n > id) rm[n - 1] = v; }
    S.over.rooms = rm;
    S.assigns = S.assigns.filter(a => a.room !== id).map(a => (typeof a.room === "number" && a.room > id ? { ...a, room: a.room - 1 } : a));
    S.scope = "*"; S.linkFrom = null;
    rebuild();
  }
  function toggleLink(a, b) {
    const i = S.plan.links.findIndex(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
    if (i >= 0) { removeLink(i); return notify(loc("Ui.RemovedTheCorridorBetweenRoom", { a: a + 1, b: b + 1 })); }
    const A = S.plan.rooms[a], B = S.plan.rooms[b], k = `${S.seed}:link:${a}-${b}:${S.plan.links.length}`;
    const inn = (r, ax, len, u) => r[ax] + 1 + Math.floor(hash01(k + u) * Math.max(1, len - 2));
    pushHist();
    S.plan.links.push({ a, b, h: hash01(k + "h") < 0.5, p: { x: inn(A, "x", A.w, "px"), y: inn(A, "y", A.h, "py") }, q: { x: inn(B, "x", B.w, "qx"), y: inn(B, "y", B.h, "qy") } });
    rebuild();
    notify(loc("Ui.ConnectedRoomAndRoom", { a: a + 1, b: b + 1 }));
  }
  function flipLink(i) { pushHist(); S.plan.links[i].h = !S.plan.links[i].h; rebuild(); }
  function rerollLink(i) {
    const l = S.plan.links[i], A = S.plan.rooms[l.a], B = S.plan.rooms[l.b], k = `${S.seed}:reroll:${i}:${Math.random()}`;
    const inn = (r, ax, len, u) => r[ax] + 1 + Math.floor(hash01(k + u) * Math.max(1, len - 2));
    pushHist();
    l.p = { x: inn(A, "x", A.w, "px"), y: inn(A, "y", A.h, "py") }; l.q = { x: inn(B, "x", B.w, "qx"), y: inn(B, "y", B.h, "qy") };
    rebuild();
  }

  // ---------------------------------------------------------------- preview
  const floorOf = (t, id) => (t === 1 ? S.over.rooms[id]?.floor ?? S.look.room : S.over.corridors[id]?.floor ?? S.look.corridor);
  const patCache = new Map();
  function patternOf(g, payload, cell) {
    if (!payload) return null;
    const im = thumb(payload);
    if (!im.complete || !im.naturalWidth) return null;
    const key = `${im.src}|${cell}`;
    if (!patCache.has(key)) {
      const w = Math.max(2, Math.round((payload.w || 256) * cell / 256)), h = Math.max(2, Math.round((payload.h || 256) * cell / 256));
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h);
      patCache.set(key, g.createPattern(c, "repeat"));
    }
    return patCache.get(key);
  }
  const slotPos = s => [s.ax + (s.nx || 0) * 0.35, s.ay + (s.ny || 0) * 0.35];

  function draw() {
    if (S.town) return drawTown();
    const L = S.L; if (!L) return;
    const box = right.getBoundingClientRect();
    // while editing a room, a corridor or a room's objects the view zooms in on it; otherwise it shows the whole map (times the zoom buttons)
    let fb = null;
    if (S.oedit?.wall) fb = S.oedit.wall.fb; // (the view holds still while a wall is dragged)
    else if (S.edit || S.oedit) { const r = L.rooms[(S.edit ?? S.oedit).id]; if (r) { const b = ownBox(r); fb = [b.x - 2, b.y - 2, b.x + b.w + 2, b.y + b.h + 2]; if (S.oedit) S.oedit.fb = fb; } }
    else if (S.cedit) { const P = L.paths?.[S.cedit.i]; if (P?.length) { const xs = P.map(c => c.x), ys = P.map(c => c.y); fb = [Math.min(...xs) - 3, Math.min(...ys) - 3, Math.max(...xs) + 4, Math.max(...ys) + 4]; } }
    const zoomed = !!fb;
    const view = fb ? { x0: Math.max(0, fb[0]), y0: Math.max(0, fb[1]), x1: Math.min(L.cols, fb[2]), y1: Math.min(L.rows, fb[3]) } : { x0: 0, y0: 0, x1: L.cols, y1: L.rows };
    S.view = view;
    const vw = view.x1 - view.x0, vh = view.y1 - view.y0;
    let cell = Math.max(6, Math.floor(Math.min((box.width - 24) / vw, (box.height - (zoomed ? 260 : 150)) / vh)) || 14);
    if (zoomed) cell = Math.min(cell, 90); else cell = Math.max(6, Math.round(cell * S.zoom));
    S.cell = cell;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = vw * cell * dpr; canvas.height = vh * cell * dpr;
    canvas.style.width = `${vw * cell}px`; canvas.style.height = `${vh * cell}px`;
    const g = canvas.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, -view.x0 * cell * dpr, -view.y0 * cell * dpr);
    g.fillStyle = "#15151a"; g.fillRect(view.x0 * cell, view.y0 * cell, vw * cell, vh * cell);
    g.strokeStyle = "rgba(255,255,255,.04)"; g.lineWidth = 1;
    for (let x = 0; x <= L.cols; x++) { g.beginPath(); g.moveTo(x * cell + .5, 0); g.lineTo(x * cell + .5, L.rows * cell); g.stroke(); }
    for (let y = 0; y <= L.rows; y++) { g.beginPath(); g.moveTo(0, y * cell + .5); g.lineTo(L.cols * cell, y * cell + .5); g.stroke(); }
    for (let y = 0; y < L.rows; y++) for (let x = 0; x < L.cols; x++) {
      const t = L.type[y * L.cols + x]; if (!t) continue;
      const rid = L.roomAt[y * L.cols + x], cid = L.corrAt[y * L.cols + x];
      if (t === 1 && L.rooms[rid]?.poly) continue; // shaped rooms are drawn from their outline below
      if (L.caveCell?.[y * L.cols + x]) continue; // and so are cave passages
      g.fillStyle = patternOf(g, floorOf(t, t === 1 ? rid : cid), cell) ?? (t === 2 ? "#4b4538" : "#6e6250");
      g.fillRect(x * cell, y * cell, cell, cell);
      if (t === 1 ? rid === S.scope : "c" + cid === S.scope) { g.fillStyle = "rgba(255,230,140,.28)"; g.fillRect(x * cell, y * cell, cell, cell); }
    }
    const polyPath = pts => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * cell, p.y * cell) : g.moveTo(p.x * cell, p.y * cell))); g.closePath(); };
    for (const e of L.floorExt ?? []) { const id = Number(e.owner.slice(1)), t = e.owner[0] === "r" ? 1 : 2; g.fillStyle = patternOf(g, floorOf(t, id), cell) ?? (t === 2 ? "#4b4538" : "#6e6250"); if (e.loops) { g.beginPath(); for (const lp of e.loops) { lp.forEach((p, i) => (i ? g.lineTo(p.x * cell, p.y * cell) : g.moveTo(p.x * cell, p.y * cell))); g.closePath(); } g.fill("evenodd"); if (S.scope === e.owner) { g.fillStyle = "rgba(255,230,140,.28)"; g.fill("evenodd"); } } else { polyPath(e.pts); g.fill(); } }
    for (const r of L.rooms) if (r.poly) {
      g.fillStyle = patternOf(g, floorOf(1, r.id), cell) ?? "#6e6250"; polyPath(r.poly); g.fill();
      if (r.id === S.scope) { g.fillStyle = "rgba(255,230,140,.28)"; g.fill(); }
    }
    g.lineCap = "square";
    g.strokeStyle = "#d9d4c7"; g.lineWidth = Math.max(2, cell * 0.14);
    for (const r of L.walls) { g.beginPath(); g.moveTo(r.x1 * cell, r.y1 * cell); g.lineTo(r.x2 * cell, r.y2 * cell); g.stroke(); }
    // doors, drawn like the ones that are painted into the map
    L.doors.forEach((r, i) => {
      const st = S.doorStates[i] ?? 0;
      const dl = Math.hypot(r.x2 - r.x1, r.y2 - r.y1) * cell;
      g.save(); g.translate(r.x1 * cell, r.y1 * cell); g.rotate(Math.atan2(r.y2 - r.y1, r.x2 - r.x1));
      if (st === 2) { // secret: looks like wall, with a dashed blue hint
        g.strokeStyle = "#d9d4c7"; g.lineWidth = Math.max(2, cell * 0.14); g.beginPath(); g.moveTo(0, 0); g.lineTo(dl, 0); g.stroke();
        g.strokeStyle = "#6ec6ff"; g.setLineDash([3, 3]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(2, 0); g.lineTo(dl - 2, 0); g.stroke(); g.setLineDash([]);
        g.fillStyle = "#6ec6ff"; g.font = `bold ${Math.max(8, cell * 0.5)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "bottom"; g.fillText("S", dl / 2, -cell * 0.12);
      } else if (st === 4) { g.strokeStyle = "rgba(217,212,199,.55)"; g.setLineDash([2, 4]); g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(dl, 0); g.stroke(); g.setLineDash([]);
      } else drawDoor(g, dl, Math.max(5, cell * 0.2), st);
      g.restore();
    });
    for (const r of L.windows ?? []) { const dl = Math.hypot(r.x2 - r.x1, r.y2 - r.y1) * cell; g.save(); g.translate(r.x1 * cell, r.y1 * cell); g.rotate(Math.atan2(r.y2 - r.y1, r.x2 - r.x1)); drawWindow(g, dl, Math.max(5, cell * 0.2)); g.restore(); }
    // the Doors tool: every doorway is marked, and the one under the pointer (or hovered in the list) is lit
    if (S.mode === "doors" || S.hoverDoor !== null) {
      const ring = (r, a, w) => { const dl = Math.hypot(r.x2 - r.x1, r.y2 - r.y1) * cell; g.save(); g.translate(r.x1 * cell, r.y1 * cell); g.rotate(Math.atan2(r.y2 - r.y1, r.x2 - r.x1)); g.strokeStyle = `rgba(255,210,74,${a})`; g.lineWidth = w; g.beginPath(); g.roundRect(-4, -cell * 0.3, dl + 8, cell * 0.6, 4); g.stroke(); g.restore(); };
      if (S.mode === "doors") L.doors.forEach(r => ring(r, 0.35, 1.5));
      if (S.hoverDoor !== null && L.doors[S.hoverDoor]) ring(L.doors[S.hoverDoor], 1, 3);
      const gh = S.mode === "doors" ? S.ghost : null;
      if (gh?.door !== undefined && L.doors[gh.door]) ring(L.doors[gh.door], 1, 3);
      else if (gh?.wall) {
        const m = /^([hv])(-?\d+),(-?\d+)$/.exec(gh.wall.key), x = +m[2], y = +m[3], r = m[1] === "h" ? { x1: x, y1: y, x2: x + 1, y2: y } : { x1: x, y1: y, x2: x, y2: y + 1 };
        ring(r, 1, 3);
        if (typeof S.doorBrush === "number" && S.doorBrush !== 4) { g.save(); g.globalAlpha = 0.65; g.translate(r.x1 * cell, r.y1 * cell); g.rotate(Math.atan2(r.y2 - r.y1, r.x2 - r.x1)); if (S.doorBrush === 2) { g.strokeStyle = "#6ec6ff"; g.setLineDash([3, 3]); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(cell, 0); g.stroke(); } else drawDoor(g, cell, Math.max(5, cell * 0.2), S.doorBrush); g.restore(); }
      }
    }
    // object spots
    const inOE = (room) => S.oedit && room === S.oedit.id;
    const prop = (im, asset, x, y, rot, exact) => {
      const iw = im.naturalWidth, ih = im.naturalHeight; let w, h;
      if (exact && asset) { const k = (cell * (asset.scale || 1)) / pxPerSquareOf(asset); w = (asset.w || iw) * k; h = (asset.h || ih) * k; } else { const f = (cell * 0.8) / Math.max(iw, ih); w = iw * f; h = ih * f; }
      g.save(); g.translate(x, y); g.rotate(((rot || 0) * Math.PI) / 180); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
      return { w, h };
    };
    for (const s of L.slots) {
      if (inOE(s.room)) continue;
      const f = slotFill(L, S.assigns, S.slotOv, s);
      const [px, py] = slotPos(s), x = px * cell, y = py * cell;
      if (f.state === "removed") { g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = 1; const d = cell * 0.12; g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke(); continue; }
      if (f.asset && (f.state === "fill" || f.state === "override")) {
        const im = thumb(f.asset);
        if (im.complete && im.naturalWidth) { g.globalAlpha = 0.95; prop(im, null, x, y, s.rot); g.globalAlpha = 1; }
        g.strokeStyle = f.state === "override" ? "#fff" : KIND_COLOR[s.kind]; g.lineWidth = f.state === "override" ? 2 : 1.5;
        g.beginPath(); g.arc(x, y, cell * 0.42, 0, 7); g.stroke();
      } else if (f.state === "skipped" || f.state === "empty") {
        g.strokeStyle = KIND_COLOR[s.kind]; g.globalAlpha = 0.55; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, Math.max(2.5, cell * 0.2), 0, 7); g.stroke();
        if (f.state === "empty") { g.beginPath(); g.moveTo(x - cell * 0.15, y + cell * 0.15); g.lineTo(x + cell * 0.15, y - cell * 0.15); g.stroke(); }
        g.globalAlpha = 1;
      } else { g.fillStyle = KIND_COLOR[s.kind]; g.globalAlpha = 0.8; g.beginPath(); g.arc(x, y, Math.max(2, cell * 0.17), 0, 7); g.fill(); g.globalAlpha = 1; }
    }
    S.custom.forEach((c, ci) => {
      if (S.oedit && oRoomOf(c.x, c.y) === S.oedit.id) return;
      const im = c.asset ? thumb(c.asset) : null;
      if (im?.complete && im.naturalWidth) prop(im, null, c.x * cell, c.y * cell, c.rot || 0);
      g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.setLineDash([3, 2]); g.beginPath(); g.arc(c.x * cell, c.y * cell, cell * 0.42, 0, 7); g.stroke(); g.setLineDash([]);
    });
    // the object editor: everything in the room at its real size
    if (S.oedit) {
      const o = S.oedit;
      for (const it of oItems()) {
        const x = it.cx * cell, y = it.cy * cell, sel = o.sel && ((o.sel.type === "custom" && it.type === "custom" && o.sel.i === it.i) || (o.sel.type === "slot" && it.type === "slot" && o.sel.key === it.s.key));
        if (it.state === "removed") { g.strokeStyle = sel ? "#ffe066" : "rgba(255,255,255,.5)"; g.lineWidth = sel ? 3 : 1.5; const d = cell * 0.18; g.beginPath(); g.moveTo(x - d, y - d); g.lineTo(x + d, y + d); g.moveTo(x + d, y - d); g.lineTo(x - d, y + d); g.stroke(); continue; }
        if (!it.asset) { g.strokeStyle = sel ? "#ffe066" : KIND_COLOR[it.s.kind]; g.lineWidth = sel ? 3 : 1.5; g.globalAlpha = sel ? 1 : 0.7; g.beginPath(); g.arc(x, y, Math.max(5, cell * 0.2), 0, 7); g.stroke(); g.globalAlpha = 1; continue; }
        const im = thumb(it.asset);
        if (im.complete && im.naturalWidth) prop(im, it.asset, x, y, it.rot, true);
        g.save(); g.translate(x, y); g.rotate((it.rot * Math.PI) / 180);
        g.strokeStyle = sel ? "#ffe066" : it.type === "custom" ? "rgba(255,255,255,.7)" : "rgba(110,198,255,.7)"; g.lineWidth = sel ? 3 : 1.5; g.setLineDash(sel ? [] : [4, 3]);
        g.strokeRect(-it.w * cell / 2, -it.h * cell / 2, it.w * cell, it.h * cell); g.setLineDash([]); g.restore();
      }
    }
    g.font = `bold ${Math.max(10, cell * 0.8)}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
    for (const r of L.rooms) { g.fillStyle = "rgba(0,0,0,.55)"; const lx = (r.lab?.x ?? r.x + r.w / 2) * cell, ly = (r.lab?.y ?? r.y + r.h / 2) * cell; g.fillText((S.plan.rooms[r.id]?.locked ? "\u{1F512}" : "") + String(r.id + 1), lx + 1, ly + 1); g.fillStyle = S.linkFrom === r.id ? "#ffe066" : "#fff"; g.fillText(String(r.id + 1), lx, ly); }
    // the room view: the room's outline, and a handle on each wall to drag it
    if (S.oedit && S.plan.rooms[S.oedit.id]) {
      const pr = S.plan.rooms[S.oedit.id];
      g.strokeStyle = "rgba(255,224,102,.8)"; g.lineWidth = 2; g.setLineDash([6, 4]); g.strokeRect(pr.x * cell, pr.y * cell, pr.w * cell, pr.h * cell); g.setLineDash([]);
      for (const hd of wallHandles()) { const on = S.oedit.wall?.side === hd.side; g.fillStyle = on ? "#ff8a3d" : "#ffe066"; g.strokeStyle = "#222"; g.lineWidth = 1.5;
        const hw = hd.side === "N" || hd.side === "S" ? 18 : 8, hh = hd.side === "N" || hd.side === "S" ? 8 : 18; g.fillRect(hd.x * cell - hw / 2, hd.y * cell - hh / 2, hw, hh); g.strokeRect(hd.x * cell - hw / 2, hd.y * cell - hh / 2, hw, hh); }
    }
    // room editing handles
    if (S.mode === "rooms" && !S.edit && typeof S.scope === "number") {
      const r = L.rooms[S.scope];
      if (r) {
        g.strokeStyle = "#ffe066"; g.lineWidth = 2; g.strokeRect(r.x * cell, r.y * cell, r.w * cell, r.h * cell);
        g.fillStyle = "#ffe066";
        for (const [hx, hy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h / 2], [r.x + r.w, r.y + r.h / 2]]) g.fillRect(hx * cell - 4, hy * cell - 4, 8, 8);
      }
    }
    if (S.edit) {
      const r = L.rooms[S.edit.id];
      if (r) {
        const pts = shapePoly(r);
        g.strokeStyle = "#ffe066"; g.lineWidth = 3; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x * cell, p.y * cell) : g.moveTo(p.x * cell, p.y * cell))); g.closePath(); g.stroke();
        pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; g.fillStyle = "rgba(255,224,102,.55)"; g.beginPath(); g.arc(((p.x + q.x) / 2) * cell, ((p.y + q.y) / 2) * cell, 5, 0, 7); g.fill(); });
        pts.forEach((p, i) => { g.fillStyle = S.edit.sel === i ? "#ff8a3d" : "#ffe066"; g.strokeStyle = "#222"; g.lineWidth = 1.5; g.beginPath(); g.arc(p.x * cell, p.y * cell, S.edit.sel === i ? 9 : 7, 0, 7); g.fill(); g.stroke(); });
      }
    }
    if (S.cedit) {
      const P = L.paths?.[S.cedit.i];
      if (P?.length) {
        g.strokeStyle = "#ffe066"; g.lineWidth = Math.max(3, cell * 0.12); g.lineJoin = "round"; g.lineCap = "round"; g.globalAlpha = 0.9;
        g.beginPath(); P.forEach((c, k) => (k ? g.lineTo((c.x + 0.5) * cell, (c.y + 0.5) * cell) : g.moveTo((c.x + 0.5) * cell, (c.y + 0.5) * cell))); g.stroke(); g.globalAlpha = 1;
        cHandles().forEach((h, k) => {
          const sel = S.cedit.sel === k, x = (h.x + 0.5) * cell, y = (h.y + 0.5) * cell, r = sel ? 10 : 8;
          g.fillStyle = sel ? "#ff8a3d" : h.kind === "wp" ? "#ffe066" : "#6ec6ff"; g.strokeStyle = "#222"; g.lineWidth = 1.5; g.beginPath();
          if (h.kind === "wp") g.arc(x, y, r, 0, 7); else g.rect(x - r, y - r, r * 2, r * 2);
          g.fill(); g.stroke();
        });
      }
    }
    status.textContent = loc("Ui.RoomsDoorsWallRunsObject", { roomsCount: L.rooms.length, doorsCount: L.doors.length, wallsCount: L.walls.length, points: L.slots.length + S.custom.length, seed: S.seed });
  }

  function drawLegend() {
    legend.replaceChildren(
      ...Object.keys(SLOT_KINDS).filter(k => !ROLE_KINDS.includes(k)).map(k => el("span", { class: "ddmb-lg", title: KIND_HELP[k] }, el("i", { style: `background:${KIND_COLOR[k]}` }), SLOT_KINDS[k])),
      el("span", { class: "ddmb-lg", title: KIND_HELP.bed }, el("i", { style: "background:#ff9d4a" }), loc("Ui.RoomFurniture")),
      el("span", { class: "ddmb-lg", title: loc("Ui.AnObjectPointYouChanged") }, el("i", { class: "ring" }), loc("Ui.ChangedByYou")),
      el("span", { class: "ddmb-lg", title: loc("Ui.HoverAPointOrDoor") }, loc("Ui.HoverForDetails")));
  }

  // ---------------------------------------------------------------- tools
  const MODES = [
    ["inspect", "fa-hand-pointer", loc("Ui.FillEditPoints"), loc("Ui.ClickARoomOrCorridor")],
    ["rooms", "fa-vector-square", loc("Ui.Rooms"), loc("Ui.DragARoomToMove")],
    ["links", "fa-diagram-project", loc("Ui.Corridors"), loc("Ui.ClickOneRoomThenAnother")],
    ["doors", "fa-door-closed", loc("Ui.Doors"), loc("Ui.ChooseAKindOfDoor")],
    ["add", "fa-location-dot", loc("Ui.AddObject"), loc("Ui.ClickAnywhereOnAFloor")]
  ];
  /** Give every corridor the same kind of shape in one go (hand-drawn corridors are replaced too). */
  function applyHall(v) {
    S.opts.hall = v; save(); pushHist();
    S.plan.links.forEach((l, i) => {
      const rooms = S.plan.rooms, mix = ["bend", "z", "steps"][Math.floor(hash01(`${S.seed}:mix:${i}`) * 3)];
      l.style = v === "match" ? (rooms[l.a]?.shape === "cave" || rooms[l.b]?.shape === "cave" ? "cave" : mix) : v === "mixed" ? mix : v;
      delete l.wp;
    });
    S.cedit = null; rebuild(); drawHud();
  }
  const focusing = () => !!(S.edit || S.cedit || S.oedit);
  function setMode(m) { S.mode = m; S.ghost = null; S.edit = null; S.cedit = null; S.oedit = null; drawHud(); S.linkFrom = null; S.addArmed = false; closePop(); drawTools(); draw(); }
  function drawTools() {
    const mode = MODES.find(m => m[0] === S.mode);
    toolbar.replaceChildren(...[
      el("div", { class: "ddmb-modes" }, ...MODES.map(([id, icon, label]) => el("button", { type: "button", class: "ddmb-mode" + (S.mode === id ? " on" : ""), onclick: () => setMode(id) }, el("i", { class: `fa-solid ${icon}` }), " ", label))),
      S.mode === "rooms" ? el("div", { class: "ddmb-modes" },
        el("button", { type: "button", class: S.addArmed ? "on" : "", onclick: () => { S.addArmed = !S.addArmed; drawTools(); } }, el("i", { class: "fa-solid fa-plus" }), S.addArmed ? ` ${loc("Ui.ClickAnEmptySpot")}` : ` ${loc("Ui.AddRoom")}`),
        el("button", { type: "button", disabled: typeof S.scope !== "number", onclick: () => deleteRoom(S.scope) }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.DeleteRoom")}`),
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("select", { title: loc("Ui.ShapeOfTheSelectedRoom"), onchange: e => { pushHist(); S.plan.rooms[S.scope].shape = e.target.value; rebuild(); } },
          ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: (S.plan.rooms[S.scope].shape || "rect") === k }, v)),
          S.plan.rooms[S.scope].shape === CUSTOM_SHAPE ? el("option", { value: CUSTOM_SHAPE, selected: true }, loc("Ui.DrawnByHand")) : null) : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("button", { type: "button", title: loc("Ui.DragPointsToDrawThe"), onclick: () => startEdit(S.scope) }, el("i", { class: "fa-solid fa-draw-polygon" }), ` ${loc("Ui.DrawShape")}`) : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("button", { type: "button", title: loc("Ui.ZoomInOnThisRoom"), onclick: () => startOEdit(S.scope) }, el("i", { class: "fa-solid fa-arrows-up-down-left-right" }), ` ${loc("Ui.EditObjects")}`) : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] && (S.plan.rooms[S.scope].shape || "rect") !== "rect" ? el("button", { type: "button", title: loc("Ui.TurnOrReRollThe"), onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.sd = ((r.sd | 0) + 1) % 4; rebuild(); } }, el("i", { class: "fa-solid fa-rotate-right" }), ` ${loc("Ui.TurnShape")}`) : null) : null,
      (S.mode === "inspect" || S.mode === "rooms") && typeof S.scope === "number" && S.plan.rooms[S.scope] && S.mode === "inspect" ? el("div", { class: "ddmb-modes" },
        el("button", { type: "button", title: loc("Ui.ZoomInOnThisRoom"), onclick: () => startOEdit(S.scope) }, el("i", { class: "fa-solid fa-arrows-up-down-left-right" }), ` ${loc("Ui.EditTheObjectsInRoom", { n: S.scope + 1 })}`),
        el("label", { class: "ddmb-inline" }, `${loc("Ui.RoomType")} `, roomTypeSelect()), roomShuffleButton()) : null,
      S.mode === "doors" ? el("div", { class: "ddmb-modes" },
        ...DOOR_BRUSH.map(([k, icon, label, tip]) => el("button", { type: "button", title: tip, class: "ddmb-mode" + (S.doorBrush === k ? " on" : ""), onclick: () => { S.doorBrush = k; drawTools(); } }, el("i", { class: `fa-solid ${icon}` }), " ", label))) : null,
      S.mode === "links" ? el("div", { class: "ddmb-modes" },
        el("span", { class: "ddmb-hint" }, loc("Ui.ClickACorridorThenEdit"))) : null,
      el("div", { class: "ddmb-modes" },
        el("button", { type: "button", disabled: !S.hist.length, onclick: undo, title: loc("Ui.UndoTheLastLayoutChange") }, el("i", { class: "fa-solid fa-rotate-left" }), ` ${loc("Ui.Undo")}`),
        el("button", { type: "button", onclick: removeAllDoors, title: loc("Ui.TurnEveryDoorIntoA") }, el("i", { class: "fa-solid fa-door-open" }), ` ${loc("Ui.NoDoors")}`),
        !focusing() ? el("button", { type: "button", title: loc("Ui.ZoomOut"), onclick: () => { S.zoom = Math.max(0.5, S.zoom / 1.25); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-minus" })) : null,
        !focusing() ? el("button", { type: "button", title: loc("Ui.ShowTheWholeMap"), onclick: () => { S.zoom = 1; draw(); } }, loc("Ui.Fit")) : null,
        !focusing() ? el("button", { type: "button", title: loc("Ui.ZoomInScrollToMove"), onclick: () => { S.zoom = Math.min(4, S.zoom * 1.25); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-plus" })) : null,
        S.custom.length || Object.keys(S.slotOv).length ? el("button", { type: "button", title: loc("Ui.PutEveryObjectPointBack"), onclick: () => { S.slotOv = {}; S.custom = []; closePop(); draw(); } }, el("i", { class: "fa-solid fa-broom" }), ` ${loc("Ui.ResetPoints")}`) : null),
      el("div", { class: "ddmb-hint" }, mode[3])].filter(Boolean));
  }

  // ---------------------------------------------------------------- hit testing, hover and popups
  const cellAt = ev => { const b = canvas.getBoundingClientRect(), v = S.view ?? { x0: 0, y0: 0 }; return { fx: v.x0 + (ev.clientX - b.left) / S.cell, fy: v.y0 + (ev.clientY - b.top) / S.cell }; };
  function hitAt(fx, fy) {
    let best = null, bd = 0.45;
    S.custom.forEach((c, i) => { const dd = Math.hypot(c.x - fx, c.y - fy); if (dd < bd) { bd = dd; best = { type: "custom", i }; } });
    for (const s of S.L.slots) { const [x, y] = slotPos(s); const dd = Math.hypot(x - fx, y - fy); if (dd < bd) { bd = dd; best = { type: "slot", s }; } }
    return best;
  }
  const nearestDoor = (fx, fy, r = 0.9) => { let best = null, bd = r; S.L.doors.forEach((d, i) => { const dd = Math.hypot((d.x1 + d.x2) / 2 - fx, (d.y1 + d.y2) / 2 - fy); if (dd < bd) { bd = dd; best = i; } }); return best; };
  const where = s => (s.room >= 0 ? (s.side ? loc("Ui.WhereRoomSide", { n: s.room + 1, side: SIDE[s.side] }) : loc("Ui.WhereRoom", { n: s.room + 1 })) : loc("Ui.ACorridor"));
  function describe(h) {
    if (h.type === "door") {
      const d = S.L.doors[h.i], st = S.doorStates[h.i] ?? 0;
      const rooms = (d.rooms ?? []).filter(r => r >= 0).map(r => r + 1);
      return [(rooms.length ? loc("Ui.DoorBetween", { door: DOOR_NAMES[st], rooms: rooms.join(" ↔ ") }) : DOOR_NAMES[st]), DOOR_HELP[st], S.mode === "inspect" ? loc("Ui.ClickItToOpenThe") : ""];
    }
    if (h.type === "custom") {
      const c = S.custom[h.i];
      return [loc("Ui.ObjectYouAdded"), loc("Ui.PlacedByHand", { name: c.asset?.name ?? loc("Ui.Object") }), loc("Ui.ClickToChangeTurnOr")];
    }
    const s = h.s, f = slotFill(S.L, S.assigns, S.slotOv, s);
    const head = `${SLOT_KINDS[s.kind]} · ${where(s)}`;
    let line;
    if (f.state === "removed") line = loc("Ui.RemovedNothingWillBePlaced");
    else if (f.state === "override") line = loc("Ui.YouChose", { name: f.asset.name });
    else if (f.state === "empty") line = loc("Ui.YouChoseToLeaveThis");
    else if (f.state === "fill") line = ((f.entry?.assets?.length ?? 0) > 1 ? loc("Ui.WillGetOneOf", { name: f.asset.name, n: f.entry.assets.length }) : loc("Ui.WillGet", { name: f.asset.name }));
    else if (f.state === "skipped") line = loc("Ui.EmptyThisTimeOnlyOf", { pct: Math.round((f.entry?.chance ?? 1) * 100) });
    else line = loc("Ui.NoObjectChosenForYet", { kind: SLOT_KINDS[s.kind] });
    return [head, KIND_HELP[s.kind], line, loc("Ui.ClickToChangeThisPoint")];
  }
  function showTip(ev, lines) {
    tip.replaceChildren(el("b", {}, lines[0]), ...lines.slice(1).filter(Boolean).map(t => el("div", {}, t)));
    tip.hidden = false;
    const b = stage.getBoundingClientRect();
    let x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14;
    x = Math.min(x, b.width - tip.offsetWidth - 6); y = Math.min(y, b.height - tip.offsetHeight - 6);
    tip.style.left = `${Math.max(2, x)}px`; tip.style.top = `${Math.max(2, y)}px`;
  }
  const hideTip = () => { tip.hidden = true; };
  function closePop() { S.pop = null; pop.hidden = true; }
  function openPop(ev, title, sub, buttons) {
    hideTip();
    pop.replaceChildren(
      el("div", { class: "ddmb-pophead" }, el("b", {}, title), el("button", { type: "button", class: "ddmb-x", onclick: closePop }, "×")),
      sub ? el("div", { class: "ddmb-sub" }, sub) : null,
      ...buttons.filter(Boolean).map(([label, icon, fn]) => el("button", { type: "button", onclick: () => { closePop(); fn(); } }, el("i", { class: `fa-solid ${icon}` }), " ", label)));
    pop.hidden = false;
    const b = stage.getBoundingClientRect();
    pop.style.left = `${Math.max(2, Math.min(ev.clientX - b.left + 10, b.width - pop.offsetWidth - 6))}px`;
    pop.style.top = `${Math.max(2, Math.min(ev.clientY - b.top + 10, b.height - pop.offsetHeight - 6))}px`;
    S.pop = true;
  }
  function slotPopup(ev, s) {
    const f = slotFill(S.L, S.assigns, S.slotOv, s), ov = S.slotOv[s.key];
    const setOv = v => { if (v === null) delete S.slotOv[s.key]; else S.slotOv[s.key] = v; drawTools(); draw(); };
    openPop(ev, `${SLOT_KINDS[s.kind]}`, `${where(s)}. ${f.asset ? `Now: ${f.asset.name}.` : "Now: empty."}`, f.state === "removed" ? [
      [loc("Ui.BringThisPointBack"), "fa-rotate-left", () => setOv(null)]
    ] : [
      [loc("Ui.ChooseAnObjectForThis"), "fa-cubes", () => ctx.pick("prop", p => setOv({ asset: p }))],
      f.state !== "empty" ? [loc("Ui.LeaveThisPointEmpty"), "fa-ban", () => setOv({ asset: null })] : null,
      ov && !ov.removed ? [loc("Ui.UseTheNormalChoiceAgain"), "fa-rotate-left", () => setOv(null)] : null,
      [loc("Ui.RemoveThisPoint"), "fa-trash", () => setOv({ removed: true })]
    ]);
  }
  function customPopup(ev, i) {
    const c = S.custom[i];
    openPop(ev, loc("Ui.ObjectYouAdded"), loc("Ui.ObjectAt", { name: c.asset?.name ?? "", x: c.x, y: c.y }), [
      [loc("Ui.ChooseAnotherObject"), "fa-cubes", () => ctx.pick("prop", p => { c.asset = p; draw(); })],
      [loc("Ui.Turn90"), "fa-rotate-right", () => { c.rot = ((c.rot || 0) + 90) % 360; draw(); }],
      [loc("Ui.Remove"), "fa-trash", () => { S.custom.splice(i, 1); drawTools(); draw(); }]
    ]);
  }
  function removeAllDoors() { pushHist(); S.doorOv = Object.fromEntries(S.L.doors.map(d => [doorKey(d), 4])); refreshDoors(); drawTools(); draw(); }
  function restoreDoors() { pushHist(); S.doorOv = {}; refreshDoors(); drawTools(); draw(); }
  const setDoor = (i, st) => { pushHist(); S.doorOv[doorKey(S.L.doors[i])] = st; refreshDoors(); drawTools(); draw(); };
  function doorPopup(ev, i) {
    const d = S.L.doors[i], key = doorKey(d), st = S.doorStates[i] ?? 0, mine = (S.plan.extraDoors ?? []).includes(key);
    openPop(ev, DOOR_NAMES[st], DOOR_HELP[st], [
      ...[[0, "fa-door-closed", loc("Ui.MakeItADoor")], [1, "fa-lock", loc("Ui.MakeItALockedDoor")], [2, "fa-user-secret", loc("Ui.MakeItASecretDoor")], [3, "fa-archway", loc("Ui.MakeItAnOpenArchway")], [4, "fa-door-open", loc("Ui.RemoveTheDoorPlainOpening")]]
        .filter(([k]) => k !== st).map(([k, icon, label]) => [label, icon, () => setDoor(i, k)]),
      mine ? [loc("Ui.DeleteThisDoorWallAgain"), "fa-trash", () => { pushHist(); S.plan.extraDoors = S.plan.extraDoors.filter(k => k !== key); delete S.doorOv[key]; rebuild(true); }] : null
    ]);
  }
  /** The wall between two different floor spaces nearest to a point (if the point is on it), as a door key. */
  function wallEdgeAt(fx, fy, tol = 0.17) {
    const L = S.L, spaceAt = (x, y) => (x < 0 || y < 0 || x >= L.cols || y >= L.rows || !L.type[y * L.cols + x] ? null : L.type[y * L.cols + x] === 1 ? L.roomAt[y * L.cols + x] : -2);
    const cands = [];
    const gy = Math.round(fy), gx = Math.round(fx);
    if (Math.abs(fy - gy) < tol) cands.push({ dir: "h", x: Math.floor(fx), y: gy, d: Math.abs(fy - gy), a: spaceAt(Math.floor(fx), gy - 1), b: spaceAt(Math.floor(fx), gy) });
    if (Math.abs(fx - gx) < tol) cands.push({ dir: "v", x: gx, y: Math.floor(fy), d: Math.abs(fx - gx), a: spaceAt(gx - 1, Math.floor(fy)), b: spaceAt(gx, Math.floor(fy)) });
    cands.sort((p, q) => p.d - q.d);
    for (const c of cands) {
      if (c.a === null || c.b === null || c.a === c.b) continue;
      if ((c.a >= 0 && S.L.rooms[c.a]?.poly) || (c.b >= 0 && S.L.rooms[c.b]?.poly)) continue;
      const key = `${c.dir}${c.x},${c.y}`;
      if (S.L.doors.some(d => doorKey(d) === key)) continue;
      return { key, a: c.a, b: c.b };
    }
    return null;
  }
  const addDoorAt = (w, st) => { pushHist(); S.plan.extraDoors = [...(S.plan.extraDoors ?? []), w.key]; S.doorOv[w.key] = st; rebuild(); };
  /** The Doors tool: what is under the pointer (a doorway, or a wall that could take one). */
  const doorGhost = (fx, fy) => { const i = nearestDoor(fx, fy); if (i !== null) return { door: i }; const w = wallEdgeAt(fx, fy, 0.3); return w ? { wall: w } : null; };
  const ghostTip = g => {
    const b = S.doorBrush, brushName = b === "wall" ? lower(loc("Ui.Wall")) : lower(DOOR_NAMES[b]);
    if (g.door !== undefined) {
      const st = S.doorStates[g.door] ?? 0, mine = (S.plan.extraDoors ?? []).includes(doorKey(S.L.doors[g.door]));
      return [DOOR_NAMES[st], DOOR_HELP[st], b === "wall" ? (mine ? loc("Ui.ClickToWallItUp") : loc("Ui.ClickToRemoveThisConnection")) : b === st ? loc("Ui.AlreadyThisKindShiftClick") : loc("Ui.ClickToMakeItA", { brushName })];
    }
    return [loc("Ui.Wall"), loc("Ui.NoWayThroughHereYet"), b === "wall" ? "" : loc("Ui.ClickToAddAHere", { brushName })];
  };
  function doorsClick(ev, fx, fy) {
    const g = doorGhost(fx, fy); if (!g) return;
    if (g.door !== undefined) {
      const i = g.door, key = doorKey(S.L.doors[i]), mine = (S.plan.extraDoors ?? []).includes(key);
      if (ev.shiftKey) setDoor(i, ((S.doorStates[i] ?? 0) + 1) % 5);
      else if (S.doorBrush === "wall") {
        if (!mine) {
          // a door that belongs to a hallway or a hall-to-room link: remove the link, if every room can still be reached
          const d = S.L.doors[i], mx = (d.x1 + d.x2) / 2, my = (d.y1 + d.y2) / 2;
          let li = -1;
          if (d.rooms?.length === 2 && d.rooms[0] >= 0 && d.rooms[1] >= 0) li = S.plan.links.findIndex(l => (l.a === d.rooms[0] && l.b === d.rooms[1]) || (l.a === d.rooms[1] && l.b === d.rooms[0]));
          if (li < 0) for (const [dx, dy] of [[-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]]) { const cx = Math.floor(mx + dx), cy = Math.floor(my + dy); if (cx >= 0 && cy >= 0 && cx < S.L.cols && cy < S.L.rows && S.L.type[cy * S.L.cols + cx] === 2 && S.L.corrAt[cy * S.L.cols + cx] >= 0) { li = S.L.corrAt[cy * S.L.cols + cx]; break; } }
          if (li < 0 || !S.plan.links[li]) return notify(loc("Ui.ThatDoorwayCanTBe"), true);
          const rest = S.plan.links.filter((_, k) => k !== li), seen = new Set([0]);
          for (let ch = true; ch;) { ch = false; for (const l of rest) if (seen.has(l.a) !== seen.has(l.b)) { seen.add(l.a); seen.add(l.b); ch = true; } }
          if (seen.size < S.plan.rooms.length) return notify(loc("Ui.WallingThatUpWouldCut"), true);
          const l = S.plan.links[li];
          const rn = i => (S.plan.rooms[i]?.hall ? loc("Ui.TheHall") : loc("Ui.RoomLower", { n: i + 1 }));
          notify(loc(l.style === "direct" ? "Ui.RemovedConnection" : "Ui.RemovedCorridor", { a: rn(l.a), b: rn(l.b) }));
          removeLink(li); return;
        }
        pushHist(); S.plan.extraDoors = S.plan.extraDoors.filter(k => k !== key); delete S.doorOv[key]; S.ghost = null; rebuild();
        return;
      } else setDoor(i, S.doorBrush);
      drawLeft();
    } else if (S.doorBrush !== "wall") {
      const cave = [g.wall.a, g.wall.b].some(r => r >= 0 && S.plan.rooms[r]?.shape === "cave");
      if (cave && S.doorBrush < 3) return notify(loc("Ui.CavesHaveNoDoorsChoose"), true);
      S.ghost = null; addDoorAt(g.wall, S.doorBrush);
    }
  }
  /** Every door in a list, so one can be changed without finding it on the map. Hovering a row lights it up on the map. */
  function doorList() {
    if (!S.L.doors.length) return null;
    const nm = d => { const rs = (d.rooms ?? []).filter(r => r >= 0).map(r => loc("Ui.Room", { n: r + 1 })); return rs.length === 2 ? rs.join(" ↔ ") : rs.length ? loc("Ui.Hall", { rs: rs[0] }) : loc("Ui.Door"); };
    return el("details", { class: "ddmb-doorlist", open: S.mode === "doors" },
      el("summary", {}, loc("Ui.AllDoors", { doorsCount: S.L.doors.length })),
      ...S.L.doors.map((d, i) => el("div", { class: "ddmb-doorrow", onmouseenter: () => { S.hoverDoor = i; draw(); }, onmouseleave: () => { S.hoverDoor = null; draw(); } },
        el("span", {}, nm(d)),
        el("select", { onchange: e => { setDoor(i, Number(e.target.value)); drawLeft(); } }, ...DOOR_NAMES.map((n, k) => el("option", { value: k, selected: (S.doorStates[i] ?? 0) === k }, n))))));
  }
  function corridorPopup(ev, i) {
    const l = S.plan.links[i];
    openPop(ev, loc("Ui.Corridor", { n: i + 1 }), loc("Ui.ConnectsRoomAndRoom", { a: l.a + 1, b: l.b + 1 }), [
      [loc("Ui.EditItsShape"), "fa-draw-polygon", () => startCEdit(i)],
      l.style !== CUSTOM_HALL ? [loc("Ui.FlipTheBend"), "fa-arrows-turn-right", () => flipLink(i)] : null,
      ...Object.entries(HALL_STYLES).filter(([k]) => k !== (l.style ?? "bend")).map(([k, v]) => [loc("Ui.MakeIt", { kind: v }), "fa-route", () => { pushHist(); l.style = k; delete l.wp; rebuild(); }]),
      [loc("Ui.MoveItsEndsInThe"), "fa-shuffle", () => rerollLink(i)],
      [loc("Ui.MakeItWider"), "fa-left-right", () => { pushHist(); l.cw = Math.min(4, (l.cw ?? 1) + 1); rebuild(); }],
      (l.cw ?? 1) > 1 ? [loc("Ui.MakeItNarrower"), "fa-arrows-left-right-to-line", () => { pushHist(); l.cw = Math.max(1, (l.cw ?? 1) - 1); rebuild(); }] : null,
      [loc("Ui.RemoveThisCorridor"), "fa-trash", () => removeLink(i)]
    ]);
  }

  // ---------------------------------------------------------------- drawing a room's own shape
  const editRoom = () => S.plan.rooms[S.edit.id];
  const editAbs = () => { const r = editRoom(); return r.pts.map(p => ({ x: r.x + p.x, y: r.y + p.y })); };
  function commitAbs(abs) {
    const r = editRoom(), b = boundsOf(abs);
    const x = Math.floor(b.x1 + 1e-6), y = Math.floor(b.y1 + 1e-6), w = Math.max(3, Math.ceil(b.x2 - 1e-6) - x), h = Math.max(3, Math.ceil(b.y2 - 1e-6) - y);
    if (!fits({ x, y, w, h }, S.edit.id) || selfIntersects(abs)) return false;
    Object.assign(r, { x, y, w, h, pts: abs.map(p => ({ x: r2(p.x - x), y: r2(p.y - y) })) });
    rebuild(true);
    return true;
  }
  function startEdit(id, back) {
    const r = S.plan.rooms[id]; if (!r) return;
    pushHist();
    if (r.shape !== CUSTOM_SHAPE) { const poly = shapePoly(r); r.shape = CUSTOM_SHAPE; r.pts = poly.map(p => ({ x: r2(p.x - r.x), y: r2(p.y - r.y) })); }
    S.scope = id; S.cedit = null; S.oedit = null; S.edit = { id, sel: null, drag: null, back: !!back }; S.mode = back ? "inspect" : "rooms"; S.addArmed = false; closePop();
    rebuild(); drawHud();
  }
  function stopEdit() { const back = S.edit?.back ? S.edit.id : null; S.edit = null; if (back !== null) return startOEdit(back); drawHud(); drawLeft(); drawTools(); draw(); }
  function removeSelectedPoint() {
    const e = S.edit, abs = editAbs();
    if (e.sel === null || abs.length <= 3) return;
    pushHist(); abs.splice(e.sel, 1); e.sel = null;
    if (!commitAbs(abs)) notify(loc("Ui.ThatWouldMakeTheShape"), true);
    drawHud();
  }
  function resetShape() { pushHist(); const r = editRoom(); r.shape = "rect"; delete r.pts; S.edit = null; rebuild(); drawHud(); }
  function drawHud() {
    hud.hidden = !(S.edit || S.cedit || S.oedit || S.town);
    if (S.town) return drawTownHud();
    if (S.cedit) return drawCHud();
    if (S.oedit) return drawOHud();
    if (!S.edit) return;
    const n = editRoom()?.pts?.length ?? 0;
    hud.replaceChildren(
      el("b", {}, loc("Ui.DrawTheShapeOfRoom", { n: S.edit.id + 1 })),
      el("div", { class: "ddmb-sub" }, loc("Ui.DragAPointToMove")),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", disabled: S.edit.sel === null || n <= 3, onclick: removeSelectedPoint }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.RemovePoint")}`),
        el("button", { type: "button", onclick: resetShape }, el("i", { class: "fa-solid fa-square" }), ` ${loc("Ui.BackToARectangle")}`),
        el("button", { type: "button", class: "on", onclick: stopEdit }, el("i", { class: "fa-solid fa-check" }), ` ${loc("Ui.Done")}`)));
  }
  function editDown(ev) {
    const { fx, fy } = cellAt(ev), abs = editAbs(), e = S.edit;
    const pick = Math.max(0.45, 14 / S.cell);
    let vi = -1, bd = pick, inserted = false;
    abs.forEach((p, i) => { const d = Math.hypot(p.x - fx, p.y - fy); if (d < bd) { bd = d; vi = i; } });
    const snap = snapshot();
    if (vi < 0) {
      let ei = -1, ed = Math.max(0.3, 9 / S.cell), proj = null;
      abs.forEach((p, i) => { const q = abs[(i + 1) % abs.length]; const d = segDist(fx, fy, p.x, p.y, q.x, q.y); if (d < ed) { ed = d; ei = i; const dx = q.x - p.x, dy = q.y - p.y, t = Math.max(0, Math.min(1, ((fx - p.x) * dx + (fy - p.y) * dy) / (dx * dx + dy * dy))); proj = { x: p.x + dx * t, y: p.y + dy * t }; } });
      if (ei < 0) { e.sel = null; drawHud(); draw(); return; }
      const st = ev.shiftKey ? 0.1 : 0.5, pt = { x: Math.round(proj.x / st) * st, y: Math.round(proj.y / st) * st };
      abs.splice(ei + 1, 0, ev.shiftKey ? proj : pt);
      if (!commitAbs(abs)) { e.sel = null; draw(); return; }
      vi = ei + 1; inserted = true;
    }
    e.sel = vi; e.drag = { i: vi, snap, changed: inserted };
    canvas.setPointerCapture(ev.pointerId);
    drawHud(); draw();
  }
  function editMove(ev) {
    const e = S.edit, { fx, fy } = cellAt(ev);
    if (!e.drag) { const abs = editAbs(); canvas.style.cursor = abs.some(p => Math.hypot(p.x - fx, p.y - fy) < Math.max(0.45, 14 / S.cell)) ? "grab" : "crosshair"; return; }
    const st = ev.shiftKey ? 0.1 : 0.5, abs = editAbs();
    abs[e.drag.i] = { x: Math.round(fx / st) * st, y: Math.round(fy / st) * st };
    if (commitAbs(abs)) e.drag.changed = true;
  }
  function editUp() { const e = S.edit; if (!e?.drag) return; if (e.drag.changed) { pushHist(e.drag.snap); drawTools(); } e.drag = null; }

  // ---------------------------------------------------------------- drawing a corridor's own path
  const cLink = () => S.plan.links[S.cedit.i];
  function cHandles() {
    const P = S.L.paths?.[S.cedit.i] ?? [], l = cLink(); if (!P.length) return [];
    return [{ kind: "p", x: P[0].x, y: P[0].y }, ...(l.wp ?? []).map((w, k) => ({ kind: "wp", k, x: w.x, y: w.y })), { kind: "q", x: P[P.length - 1].x, y: P[P.length - 1].y }];
  }
  function startCEdit(i) {
    const l = S.plan.links[i]; if (!l) return;
    pushHist();
    if (l.style !== CUSTOM_HALL || !l.wp) {
      const P = S.L.paths?.[i] ?? [], wp = [];
      for (let k = 1; k < P.length - 1; k++) { const a = P[k - 1], b = P[k], c = P[k + 1]; if (b.x - a.x !== c.x - b.x || b.y - a.y !== c.y - b.y) { const last = wp[wp.length - 1]; if (!(last && last.x === b.x && last.y === b.y)) wp.push({ x: b.x, y: b.y }); } }
      l.wp = wp; l.style = CUSTOM_HALL;
    }
    S.edit = null; S.oedit = null; S.cedit = { i, sel: null, drag: null }; S.mode = "links"; S.scope = "c" + i; S.addArmed = false; closePop();
    rebuild(); drawHud();
  }
  function stopCEdit() { S.cedit = null; drawHud(); drawLeft(); drawTools(); draw(); }
  function cRemovePoint() {
    const e = S.cedit, h = cHandles()[e.sel]; if (!h || h.kind !== "wp") return;
    pushHist(); cLink().wp.splice(h.k, 1); e.sel = null; rebuild(true); drawHud();
  }
  function cAuto() { pushHist(); const l = cLink(); delete l.wp; l.style = "bend"; S.cedit = null; rebuild(); drawHud(); }
  function drawCHud() {
    const hs = cHandles(), sel = hs[S.cedit.sel];
    hud.replaceChildren(
      el("b", {}, loc("Ui.DrawThePathOfCorridor", { n: S.cedit.i + 1 })),
      el("div", { class: "ddmb-sub" }, loc("Ui.DragAYellowDotTo")),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", disabled: sel?.kind !== "wp", onclick: cRemovePoint }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.RemoveBend")}`),
        el("button", { type: "button", onclick: cAuto }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), ` ${loc("Ui.BackToAutomatic")}`),
        el("button", { type: "button", class: "on", onclick: stopCEdit }, el("i", { class: "fa-solid fa-check" }), ` ${loc("Ui.Done")}`)));
  }
  const cellOf = (fx, fy) => ({ x: Math.max(1, Math.min(S.L.cols - 2, Math.floor(fx))), y: Math.max(1, Math.min(S.L.rows - 2, Math.floor(fy))) });
  function cDown(ev) {
    const { fx, fy } = cellAt(ev), e = S.cedit, hs = cHandles(), pick = Math.max(0.6, 16 / S.cell);
    let vi = -1, bd = pick;
    hs.forEach((h, i) => { const d = Math.hypot(h.x + 0.5 - fx, h.y + 0.5 - fy); if (d < bd) { bd = d; vi = i; } });
    const snap = snapshot(); let inserted = false;
    if (vi < 0) {
      const P = S.L.paths[e.i]; let m = -1, md = 1.3;
      P.forEach((c, k) => { const d = Math.hypot(c.x + 0.5 - fx, c.y + 0.5 - fy); if (d < md) { md = d; m = k; } });
      if (m < 0) { e.sel = null; drawHud(); draw(); return; }
      const l = cLink(); l.wp ??= [];
      let prev = 0, leg = 0; l.wp.forEach((w, k) => { const j = P.findIndex((c, jj) => jj >= prev && c.x === w.x && c.y === w.y); if (j >= 0) prev = j; if (prev <= m) leg = k + 1; });
      l.wp.splice(leg, 0, { x: P[m].x, y: P[m].y }); rebuild(true);
      vi = cHandles().findIndex(h => h.kind === "wp" && h.k === leg); inserted = true;
    }
    e.sel = vi; e.drag = { i: vi, snap, changed: inserted };
    canvas.setPointerCapture(ev.pointerId); drawHud(); draw();
  }
  function cMove(ev) {
    const e = S.cedit, { fx, fy } = cellAt(ev);
    if (!e.drag) { canvas.style.cursor = cHandles().some(h => Math.hypot(h.x + 0.5 - fx, h.y + 0.5 - fy) < Math.max(0.6, 16 / S.cell)) ? "grab" : "crosshair"; return; }
    const h = cHandles()[e.drag.i]; if (!h) return;
    const c = cellOf(fx, fy), l = cLink();
    if (h.kind === "wp") { const w = l.wp[h.k]; if (w.x === c.x && w.y === c.y) return; l.wp[h.k] = c; }
    else { const ri = S.L.roomAt[c.y * S.L.cols + c.x], want = h.kind === "p" ? l.a : l.b, cur = l[h.kind]; if (ri !== want || S.L.type[c.y * S.L.cols + c.x] !== 1 || (cur && cur.x === c.x && cur.y === c.y)) return; l[h.kind] = c; }
    e.drag.changed = true; rebuild(true);
  }
  function cUp() { const e = S.cedit; if (!e?.drag) return; if (e.drag.changed) { pushHist(e.drag.snap); drawTools(); } e.drag = null; }

  // ---------------------------------------------------------------- editing the objects of one room
  const WALLIN = 0.07;
  const oRoomOf = (x, y) => { const L = S.L, cx = Math.floor(x), cy = Math.floor(y); return cx >= 0 && cy >= 0 && cx < L.cols && cy < L.rows && L.type[cy * L.cols + cx] === 1 ? L.roomAt[cy * L.cols + cx] : -1; };
  const sizeOf = a => { const k = (a?.scale || 1) / 256; return { w: (a?.w || 64) * k, h: (a?.h || 64) * k }; };
  /** Every object point of the room with the spot where the build will really put it, in cells. */
  function oItems() {
    const o = S.oedit, items = [];
    for (const s of S.L.slots) {
      if (s.room !== o.id) continue;
      const f = slotFill(S.L, S.assigns, S.slotOv, s), real = f.asset && (f.state === "fill" || f.state === "override");
      if (!real) { const [x, y] = slotPos(s); items.push({ type: "slot", s, state: f.state, asset: null, cx: x, cy: y, rot: s.rot || 0, w: 0.4, h: 0.4 }); continue; }
      const { w, h } = slotSize(s, f.asset), pl = placeSlot(s, f.asset, w, h, WALLIN);
      if (!pl) { const [x, y] = slotPos(s); items.push({ type: "slot", s, state: f.state, asset: null, cx: x, cy: y, rot: s.rot || 0, w: 0.4, h: 0.4 }); continue; }
      items.push({ type: "slot", s, state: f.state, asset: f.asset, cx: pl.cx, cy: pl.cy, rot: pl.rot, w, h });
    }
    S.custom.forEach((c, i) => { if (oRoomOf(c.x, c.y) !== o.id) return; const { w, h } = sizeOf(c.asset); items.push({ type: "custom", i, state: "custom", asset: c.asset, cx: c.x, cy: c.y, rot: c.rot || 0, w, h }); });
    return items;
  }
  function oHit(fx, fy) {
    const items = oItems();
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k], a = (-it.rot * Math.PI) / 180, dx = fx - it.cx, dy = fy - it.cy, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(lx) <= Math.max(0.3, it.w / 2) && Math.abs(ly) <= Math.max(0.3, it.h / 2)) return it;
    }
    return null;
  }
  const selKey = it => (it.type === "custom" ? { type: "custom", i: it.i } : { type: "slot", key: it.s.key });
  function oSelItem() { const o = S.oedit; if (!o?.sel) return null; return oItems().find(it => (o.sel.type === "custom" ? it.type === "custom" && it.i === o.sel.i : it.type === "slot" && it.s.key === o.sel.key)) ?? null; }
  /** A generated point that gets moved or turned becomes an object of its own, so the build puts it exactly where you left it. */
  function toCustom(it) {
    if (it.type === "custom") return it;
    S.slotOv[it.s.key] = { removed: true };
    S.custom.push({ x: r2(it.cx), y: r2(it.cy), rot: it.rot, asset: it.asset });
    S.oedit.sel = { type: "custom", i: S.custom.length - 1 };
    return oSelItem();
  }
  function startOEdit(id) {
    if (!S.plan.rooms[id]) return;
    S.edit = null; S.cedit = null; S.oedit = { id, sel: null, drag: null, adding: false }; S.mode = "inspect"; S.scope = id; S.addArmed = false; closePop();
    drawLeft(); drawTools(); drawHud(); draw();
  }
  function stopOEdit() { S.oedit = null; drawHud(); drawTools(); draw(); }
  function oTurn(deg) {
    const it = oSelItem(); if (!it || !it.asset || it.state === "removed") return;
    pushHist(); const c = toCustom(it); S.custom[c.i].rot = (((c.rot + deg) % 360) + 360) % 360; drawHud(); draw();
  }
  function oRemove() {
    const o = S.oedit, it = oSelItem(); if (!it) return;
    pushHist();
    if (it.type === "custom") S.custom.splice(it.i, 1); else S.slotOv[it.s.key] = { removed: true };
    o.sel = null; drawTools(); drawHud(); draw();
  }
  function oRestore() { const it = oSelItem(); if (!it || it.type !== "slot") return; pushHist(); delete S.slotOv[it.s.key]; drawHud(); draw(); }
  function oChoose() {
    const it = oSelItem(); if (!it) return;
    ctx.pick("prop", p => { pushHist(); if (it.type === "custom") S.custom[it.i].asset = p; else S.slotOv[it.s.key] = { asset: p }; drawHud(); draw(); });
  }
  function drawOHud() {
    const o = S.oedit, it = oSelItem(), removed = it?.state === "removed";
    const pr = S.plan.rooms[o.id], building = isBuilding(), shapeSel = !building && pr ? el("select", { title: loc("Ui.ShapeOfTheRoom"), onchange: e => { pushHist(); pr.shape = e.target.value; if (e.target.value !== CUSTOM_SHAPE) delete pr.pts; rebuild(true); drawHud(); } },
      ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: (pr.shape || "rect") === k }, v)),
      pr.shape === CUSTOM_SHAPE ? el("option", { value: CUSTOM_SHAPE, selected: true }, loc("Ui.DrawnByHand")) : null) : null;
    hud.replaceChildren(
      el("b", {}, loc("Ui.Room", { n: o.id + 1 })),
      el("div", { class: "ddmb-sub" }, building
        ? loc("Ui.DragAYellowHandleTo")
        + (multiLevel() ? ` ${loc("Ui.AWallMovesOnEvery")}` : "")
        : loc("Ui.DragAYellowHandleTo2")),
      el("div", { class: "ddmb-hudrow" },
        el("label", { class: "ddmb-inline" }, `${loc("Ui.Type")} `, roomTypeSelect()), shapeSel,
        !building ? el("button", { type: "button", title: loc("Ui.DragPointsToDrawThe"), onclick: () => startEdit(o.id, true) }, el("i", { class: "fa-solid fa-draw-polygon" }), ` ${loc("Ui.DrawShape")}`) : null,
        ...roomShuffleButton()),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", class: o.adding ? "on" : "", onclick: () => { o.adding = !o.adding; drawHud(); } }, el("i", { class: "fa-solid fa-plus" }), o.adding ? ` ${loc("Ui.ClickASpotInThe")}` : ` ${loc("Ui.AddObject")}`),
        it && !removed ? el("button", { type: "button", onclick: oChoose }, el("i", { class: "fa-solid fa-cubes" }), ` ${loc("Ui.ChooseObject")}`) : null,
        it && !removed && it.asset ? el("button", { type: "button", onclick: () => oTurn(-90) }, el("i", { class: "fa-solid fa-rotate-left" }), ` ${loc("Ui.TurnLeft")}`) : null,
        it && !removed && it.asset ? el("button", { type: "button", onclick: () => oTurn(90) }, el("i", { class: "fa-solid fa-rotate-right" }), ` ${loc("Ui.TurnRight")}`) : null,
        it && !removed ? el("button", { type: "button", onclick: oRemove }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.Remove")}`) : null,
        it && removed ? el("button", { type: "button", onclick: oRestore }, el("i", { class: "fa-solid fa-rotate-left" }), ` ${loc("Ui.BringItBack")}`) : null,
        el("button", { type: "button", class: "on", onclick: stopOEdit }, el("i", { class: "fa-solid fa-check" }), ` ${loc("Ui.Done")}`)));
  }
  function oDown(ev) {
    const o = S.oedit, { fx, fy } = cellAt(ev), st = ev.shiftKey ? 10 : 2;
    const hd = !o.adding && wallHandles().find(h => Math.abs(h.x - fx) * S.cell < 12 && Math.abs(h.y - fy) * S.cell < 12);
    if (hd) { o.sel = null; o.wall = { side: hd.side, fx, fy, d: 0, base: JSON.parse(JSON.stringify(S.plan)), snap: snapshot(), fb: o.fb, moved: false }; canvas.setPointerCapture(ev.pointerId); drawHud(); draw(); return; }
    if (o.adding) {
      o.adding = false; const px = Math.round(fx * st) / st, py = Math.round(fy * st) / st;
      if (oRoomOf(px, py) !== o.id) { notify(loc("Ui.ClickOnTheFloorOf"), true); return drawHud(); }
      drawHud();
      return ctx.pick("prop", p => { pushHist(); S.custom.push({ x: px, y: py, rot: 0, asset: p }); o.sel = { type: "custom", i: S.custom.length - 1 }; drawTools(); drawHud(); draw(); });
    }
    const hit = oHit(fx, fy);
    o.sel = hit ? selKey(hit) : null;
    if (hit) { o.drag = { snap: snapshot(), ox: fx - hit.cx, oy: fy - hit.cy, sx: fx, sy: fy, moved: false }; canvas.setPointerCapture(ev.pointerId); }
    drawHud(); draw();
  }
  function oMove(ev) {
    const o = S.oedit, { fx, fy } = cellAt(ev);
    if (o.wall) return wallDrag(fx, fy);
    if (!o.drag) { const hd = wallHandles().find(h => Math.abs(h.x - fx) * S.cell < 12 && Math.abs(h.y - fy) * S.cell < 12); canvas.style.cursor = o.adding ? "copy" : hd ? (hd.side === "N" || hd.side === "S" ? "ns-resize" : "ew-resize") : oHit(fx, fy) ? "move" : "default"; return; }
    const d = o.drag; if (!d.moved && Math.hypot(fx - d.sx, fy - d.sy) < 0.12) return;
    const it = oSelItem(); if (!it || it.state === "removed" || !it.asset) return;
    const st = ev.shiftKey ? 10 : 2, nx = Math.round((fx - d.ox) * st) / st, ny = Math.round((fy - d.oy) * st) / st;
    if (oRoomOf(nx, ny) !== o.id) return;
    const c = toCustom(it); S.custom[c.i].x = nx; S.custom[c.i].y = ny; d.moved = true; draw();
  }
  function oUp() { const o = S.oedit; if (o?.wall) { const w = o.wall; o.wall = null; if (w.moved) { pushHist(w.snap); if (isBuilding() && w.mv) { S.opts.wallMoves = { key: wallKey(S.seed, S.opts), list: [...wallMovesNow(), w.mv] }; save(); } drawTools(); } else notify(w.why ?? loc("Ui.DragTheHandleToMove"), !!w.why); drawHud(); draw(); return; } if (!o?.drag) return; if (o.drag.moved) { pushHist(o.drag.snap); drawTools(); drawHud(); } o.drag = null; }

  // ---------------------------------------------------------------- the room view: moving a room's walls
  const isBuilding = () => S.opts.layout === "house" || S.opts.layout === "building";
  const multiLevel = () => (S.opts.floors ?? 1) + (S.opts.basements ?? 0) > 1;
  /** a handle in the middle of each wall of the room in the room view */
  function wallHandles() {
    const r = S.oedit && S.plan.rooms[S.oedit.id]; if (!r || r.shape === CUSTOM_SHAPE || S.plan.round) return [];
    return [{ side: "N", x: r.x + r.w / 2, y: r.y }, { side: "S", x: r.x + r.w / 2, y: r.y + r.h }, { side: "W", x: r.x, y: r.y + r.h / 2 }, { side: "E", x: r.x + r.w, y: r.y + r.h / 2 }];
  }
  function wallDrag(fx, fy) {
    const o = S.oedit, w = o.wall, vert = w.side === "W" || w.side === "E";
    const d = Math.round(vert ? fx - w.fx : fy - w.fy); if (d === w.d) return;
    const next = isBuilding() ? moveSharedWall(w.base, o.id, w.side, d) : moveOwnWall(w.base, o.id, w.side, d);
    if (!next) return; // (a room would get too small, or run into another)
    w.d = d; w.moved = d !== 0; S.plan.rooms = next.rooms; if (next.exits) S.plan.exits = next.exits;
    rebuild(true);
  }
  /** a room that stands apart (a dungeon's) grows or shrinks on its own */
  function moveOwnWall(base, id, side, d) {
    const r = { ...base.rooms[id] };
    if (side === "W") { r.x += d; r.w -= d; } else if (side === "E") r.w += d; else if (side === "N") { r.y += d; r.h -= d; } else r.h += d;
    if (!fits(r, id)) return null;
    const rooms = base.rooms.map((q, i) => (i === id ? r : { ...q }));
    return { rooms };
  }
  /** The walls moved by hand so far, if they belong to this building. */
  const wallMovesNow = () => (S.opts.wallMoves?.key === wallKey(S.seed, S.opts) ? S.opts.wallMoves.list : []);
  /** In a building the rooms share their walls, so the whole wall moves (see moveWall), on every floor that shares the building's walls,
   *  so the floors stay lined up. Refused when it does not work on one of them. */
  function moveSharedWall(base, id, side, d) {
    const R = base.rooms[id], vert = side === "W" || side === "E", end = side === "E" || side === "S";
    const mv = { vert, end, d, c: side === "W" ? R.x : side === "E" ? R.x + R.w : side === "N" ? R.y : R.y + R.h, lo: vert ? R.y : R.x, hi: vert ? R.y + R.h : R.x + R.w };
    const next = moveWall(base, mv); if (!next) return null;
    if (d) { // the other floors
      const cur = S.opts.floor ?? 0, list = [...wallMovesNow(), mv], wm = { key: wallKey(S.seed, S.opts), list };
      for (let f = -(S.opts.basements ?? 0); f < Math.max(1, S.opts.floors ?? 1); f++) {
        if (f === cur) continue;
        let p; try { p = makePlan(S.seed, { ...S.opts, floor: f, wallMoves: wm }); } catch (e) { p = null; }
        if (!p || p.wallMiss) { S.oedit.wall.why = loc("Ui.WallCannotMove", { level: f < 0 ? loc("Ui.TheBasement") : f === 0 ? loc("Ui.TheGroundFloor") : loc("Ui.FloorLower", { n: f + 1 }) }); return null; }
      }
    }
    S.oedit.wall.mv = mv;
    return next;
  }

  // ---------------------------------------------------------------- pointer handling
  let drag = null;
  function roomHandle(fx, fy) {
    const m = 0.4;
    const order = typeof S.scope === "number" ? [S.plan.rooms[S.scope], ...S.plan.rooms] : S.plan.rooms;
    for (const r of order) {
      if (!r || fx < r.x - m || fx > r.x + r.w + m || fy < r.y - m || fy > r.y + r.h + m) continue;
      const l = Math.abs(fx - r.x) < m, rr = Math.abs(fx - (r.x + r.w)) < m, t = Math.abs(fy - r.y) < m, b = Math.abs(fy - (r.y + r.h)) < m;
      return { r, l, rr, t, b, move: !(l || rr || t || b) };
    }
    return null;
  }
  const cursorFor = h => (!h ? "crosshair" : h.move ? "move" : ((h.l || h.rr) && (h.t || h.b)) ? ((h.l && h.t) || (h.rr && h.b) ? "nwse-resize" : "nesw-resize") : (h.l || h.rr) ? "ew-resize" : "ns-resize");

  // zooming in: the mouse wheel zooms in and out where it points; a drag with the right (or middle) button moves the map about
  const zoomLimits = () => (S.town ? [1, 8] : [0.5, 4]);
  canvas.addEventListener("wheel", ev => {
    if (S.oedit?.sel || (!S.town && focusing())) return; // (turning an object, or zoomed on a room already)
    ev.preventDefault();
    const [lo, hi] = zoomLimits(), old = S.zoom ?? 1, z = Math.min(hi, Math.max(lo, old * (ev.deltaY < 0 ? 1.2 : 1 / 1.2))); if (z === old) return;
    const r = canvas.getBoundingClientRect(), fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
    S.zoom = z; draw();
    const r2 = canvas.getBoundingClientRect(); right.scrollLeft += r2.left + fx * r2.width - ev.clientX; right.scrollTop += r2.top + fy * r2.height - ev.clientY;
  }, { passive: false });
  let pan = null;
  right.addEventListener("pointerdown", ev => { if (ev.button !== 1 && ev.button !== 2) return; ev.preventDefault();
    pan = { x: ev.clientX, y: ev.clientY, sl: right.scrollLeft, st: right.scrollTop }; right.setPointerCapture(ev.pointerId); right.style.cursor = "grabbing"; }, true);
  right.addEventListener("pointermove", ev => { if (!pan) return; ev.stopPropagation(); right.scrollLeft = pan.sl - (ev.clientX - pan.x); right.scrollTop = pan.st - (ev.clientY - pan.y); }, true);
  const endPan = ev => { if (!pan) return; pan = null; right.style.cursor = ""; try { right.releasePointerCapture(ev.pointerId); } catch {} };
  right.addEventListener("pointerup", endPan, true); right.addEventListener("pointercancel", endPan, true);
  canvas.addEventListener("contextmenu", ev => ev.preventDefault());
  right.addEventListener("scroll", () => { if (S.town && (S.zoom ?? 1) >= CLOSE_ZOOM) closeLookSoon(); });

  canvas.addEventListener("pointerdown", ev => {
    if (ev.button !== 0) return;
    if (S.town) return townDown(ev);
    if (S.edit) return editDown(ev);
    if (S.cedit) return cDown(ev);
    if (S.oedit) return oDown(ev);
    if (S.mode !== "rooms") return;
    const { fx, fy } = cellAt(ev);
    if (S.addArmed) { S.addArmed = false; addRoomAt(fx, fy); drawTools(); return; }
    const h = roomHandle(fx, fy);
    if (!h) return;
    S.scope = h.r.id; S.selected = h.r.id; drawLeft(); drawTools();
    drag = { id: h.r.id, fx, fy, orig: { ...h.r }, h, snap: snapshot(), changed: false };
    canvas.setPointerCapture(ev.pointerId);
    draw();
  });
  canvas.addEventListener("pointermove", ev => {
    if (S.town) return townMove(ev);
    if (S.edit) return editMove(ev);
    if (S.cedit) return cMove(ev);
    if (S.oedit) return oMove(ev);
    const { fx, fy } = cellAt(ev);
    if (drag) {
      const dx = Math.round(fx - drag.fx), dy = Math.round(fy - drag.fy), o = drag.orig, h = drag.h;
      let r = { ...o };
      if (h.move) { r.x = o.x + dx; r.y = o.y + dy; }
      else {
        if (h.l) { r.x = o.x + dx; r.w = o.w - dx; }
        if (h.rr) r.w = o.w + dx;
        if (h.t) { r.y = o.y + dy; r.h = o.h - dy; }
        if (h.b) r.h = o.h + dy;
      }
      const cur = S.plan.rooms[drag.id];
      if (fits(r, drag.id) && (r.x !== cur.x || r.y !== cur.y || r.w !== cur.w || r.h !== cur.h)) { Object.assign(cur, { x: r.x, y: r.y, w: r.w, h: r.h }); if (o.shape === CUSTOM_SHAPE && o.pts) cur.pts = o.pts.map(p => ({ x: r2((p.x * r.w) / o.w), y: r2((p.y * r.h) / o.h) })); drag.changed = true; rebuild(true); }
      return;
    }
    if (S.mode === "rooms") canvas.style.cursor = S.addArmed ? "copy" : cursorFor(roomHandle(fx, fy));
    else canvas.style.cursor = S.mode === "add" ? "copy" : "pointer";
    if (S.pop) return;
    const rl = S.mode === "doors" ? null : S.L.rooms.find(r => { const c = r.lab ?? { x: r.x + r.w / 2, y: r.y + r.h / 2 }; return Math.hypot(c.x - fx, c.y - fy) < 0.8; });
    if (rl) {
      const pu = PURPOSES[rl.purposeUsed], chosen = S.plan.rooms[rl.id]?.purpose && S.plan.rooms[rl.id].purpose !== "auto";
      showTip(ev, [loc("Ui.RoomPurpose", { n: rl.id + 1, purpose: pu ? pu.name : loc("Ui.NoSpecialPurpose") }), loc(chosen ? "Ui.RoomSizeChosen" : "Ui.RoomSizeAuto", { w: rl.w, h: rl.h, shape: ROOM_SHAPES[rl.shape || "rect"] ? lower(ROOM_SHAPES[rl.shape || "rect"]) : loc("Ui.CustomShape") }), loc("Ui.PickTheRoomFillEdit")]);
      return;
    }
    if (S.mode === "doors") {
      const g = doorGhost(fx, fy), k = JSON.stringify(g && (g.door !== undefined ? { d: g.door } : { w: g.wall.key }));
      if (k !== S.ghostKey) { S.ghostKey = k; S.ghost = g; draw(); }
      if (g) showTip(ev, ghostTip(g)); else hideTip();
      return;
    }
    const hit = S.mode === "inspect" || S.mode === "add" ? hitAt(fx, fy) : null;
    if (hit) showTip(ev, describe(hit)); else hideTip();
  });
  const endDrag = () => { if (S.town) return townUp(); if (S.edit) return editUp(); if (S.cedit) return cUp(); if (S.oedit) return oUp(); if (!drag) return; if (drag.changed) { pushHist(drag.snap); drawLeft(); drawTools(); } drag = null; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", hideTip);

  canvas.addEventListener("click", ev => {
    if (drag || S.edit || S.cedit || S.oedit) return;
    const { fx, fy } = cellAt(ev);
    const x = Math.floor(fx), y = Math.floor(fy), i = y * S.L.cols + x;
    const inGrid = x >= 0 && y >= 0 && x < S.L.cols && y < S.L.rows;
    if (S.pop) { closePop(); return; }
    if (S.mode === "inspect") {
      const hit = hitAt(fx, fy);
      if (hit?.type === "slot") return slotPopup(ev, hit.s);
      if (hit?.type === "custom") return customPopup(ev, hit.i);
      const dn = nearestDoor(fx, fy, 0.6);
      if (dn !== null) { setMode("doors"); S.ghost = { door: dn }; draw(); return notify(loc("Ui.DoorsHaveTheirOwnTool")); }
      if (!inGrid) return;
      const target = S.L.type[i] === 1 ? S.L.roomAt[i] : S.L.type[i] === 2 && S.L.corrAt[i] >= 0 ? "c" + S.L.corrAt[i] : "*";
      S.scope = target === S.scope ? "*" : target;
      S.selected = typeof S.scope === "number" ? S.scope : null;
      drawLeft(); drawTools(); draw();
    } else if (S.mode === "doors") {
      doorsClick(ev, fx, fy);
    } else if (S.mode === "links") {
      if (!inGrid) return;
      if (S.L.type[i] === 2 && S.L.corrAt[i] >= 0) return corridorPopup(ev, S.L.corrAt[i]);
      const rid = S.L.type[i] === 1 ? S.L.roomAt[i] : -1;
      if (rid < 0) { S.linkFrom = null; return draw(); }
      if (S.linkFrom === null) { S.linkFrom = rid; S.scope = rid; drawLeft(); draw(); notify(loc("Ui.RoomPickedClickTheRoom", { n: rid + 1 })); }
      else if (S.linkFrom === rid) { S.linkFrom = null; draw(); }
      else { const a = S.linkFrom; S.linkFrom = null; toggleLink(a, rid); }
    } else if (S.mode === "add") {
      if (!inGrid || !S.L.type[i]) return notify(loc("Ui.ClickOnAFloorTo"), true);
      const px = ev.shiftKey ? Math.round(fx * 10) / 10 : Math.round(fx * 2) / 2, py = ev.shiftKey ? Math.round(fy * 10) / 10 : Math.round(fy * 2) / 2;
      const hit = hitAt(fx, fy);
      if (hit?.type === "custom") return customPopup(ev, hit.i);
      if (hit?.type === "slot") return slotPopup(ev, hit.s);
      ctx.pick("prop", p => { S.custom.push({ x: px, y: py, rot: 0, asset: p }); drawTools(); draw(); });
    }
  });
  canvas.addEventListener("dblclick", ev => {
    if (S.town || S.edit || S.cedit || drag) return;
    const { fx, fy } = cellAt(ev), x = Math.floor(fx), y = Math.floor(fy);
    if (x < 0 || y < 0 || x >= S.L.cols || y >= S.L.rows || S.L.type[y * S.L.cols + x] !== 1) return;
    const id = S.L.roomAt[y * S.L.cols + x]; if (id < 0 || !S.plan.rooms[id] || S.oedit?.id === id) return;
    ev.preventDefault(); closePop(); hideTip(); startOEdit(id);
  });
  canvas.addEventListener("wheel", ev => { if (!S.oedit?.sel) return; ev.preventDefault(); oTurn(ev.deltaY < 0 ? -15 : 15); }, { passive: false });
  window.addEventListener("keydown", onKey);
  function onKey(ev) {
    if (!root.isConnected) return window.removeEventListener("keydown", onKey);
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target?.tagName ?? "")) return;
    if (ctx.townOnly) return; // (the town window has no building to edit)
    if (S.edit && (ev.key === "Delete" || ev.key === "Backspace")) { ev.preventDefault(); return removeSelectedPoint(); }
    if (S.edit && ev.key === "Escape") return stopEdit();
    if (S.cedit && (ev.key === "Delete" || ev.key === "Backspace")) { ev.preventDefault(); return cRemovePoint(); }
    if (S.cedit && ev.key === "Escape") return stopCEdit();
    if (S.oedit && (ev.key === "Delete" || ev.key === "Backspace")) { ev.preventDefault(); const it = oSelItem(); return it?.state === "removed" ? oRestore() : oRemove(); }
    if (S.oedit && ev.key === "Escape") return stopOEdit();
    if (S.oedit && (ev.key === "r" || ev.key === "R")) return oTurn(90);
    if (S.mode === "rooms" && (ev.key === "Delete" || ev.key === "Backspace") && typeof S.scope === "number") { ev.preventDefault(); deleteRoom(S.scope); }
    if ((ev.ctrlKey || ev.metaKey) && ev.key === "z") { ev.preventDefault(); undo(); }
    if (ev.key === "Escape") { closePop(); S.addArmed = false; S.linkFrom = null; drawTools(); draw(); }
  }
  new ResizeObserver(() => draw()).observe(right);

  // ---------------------------------------------------------------- left panel
  const num = (label, key, min, max, step = 1) => el("label", { class: "ddmb-num" }, label,
    el("input", { type: "number", min, max, step, value: S.opts[key], onchange: e => { S.opts[key] = Math.max(min, Math.min(max, Number(e.target.value) || min)); e.target.value = S.opts[key]; save(); regenerate(true); } }));

  // scope: "*" = every room and corridor, a number = one room, "c<n>" = one corridor
  const scopeLabel = () => (S.scope === "*" ? loc("Ui.AllRoomsAndCorridors") : typeof S.scope === "number" ? loc("Ui.Room", { n: S.scope + 1 }) : loc("Ui.Corridor", { n: Number(S.scope.slice(1)) + 1 }));
  const overOf = (create = false) => {
    if (S.scope === "*") return null;
    const grp = typeof S.scope === "number" ? S.over.rooms : S.over.corridors, id = typeof S.scope === "number" ? S.scope : Number(S.scope.slice(1));
    if (create) return (grp[id] ??= { floor: null, wall: null });
    return grp[id] ?? null;
  };
  function pickBtn(what, label, get, set, fallbackText) {
    const cur = get();
    return el("div", { class: "ddmb-pick" },
      el("button", { type: "button", class: "ddmb-thumb", title: loc("Ui.Choose", { what: lower(label) }), onclick: () => ctx.pick(what, p => { set(p); draw(); drawLeft(); }) },
        cur ? el("img", { src: ctx.thumbUrl(cur) }) : el("i", { class: "fa-solid fa-plus" })),
      el("div", {}, el("b", {}, label), el("div", { class: "ddmb-sub" }, cur ? cur.name : fallbackText)),
      cur ? el("button", { type: "button", class: "ddmb-x", title: S.scope === "*" ? loc("Ui.Clear") : loc("Ui.GoBackToTheDefault"), onclick: () => { set(null); draw(); drawLeft(); } }, "×") : null);
  }
  function lookSection() {
    const sel = el("select", { onchange: e => { const v = e.target.value; S.scope = v === "*" ? "*" : v[0] === "c" ? v : Number(v); S.selected = typeof S.scope === "number" ? S.scope : null; drawLeft(); draw(); } },
      el("option", { value: "*", selected: S.scope === "*" }, loc("Ui.EverythingDefaults")),
      el("optgroup", { label: loc("Ui.OneRoom") }, ...S.L.rooms.map(r => el("option", { value: r.id, selected: S.scope === r.id }, loc("Ui.Room2", { n: r.id + 1, w: r.w, h: r.h })))),
      el("optgroup", { label: loc("Ui.OneCorridor") }, ...[...new Set(Array.from(S.L.corrAt).filter(c => c >= 0))].sort((a, b) => a - b).map(c => {
        const [ra, rb] = S.L.links[c] ?? [0, 0];
        return el("option", { value: "c" + c, selected: S.scope === "c" + c }, loc("Ui.CorridorRoom", { n: c + 1, a: ra + 1, b: rb + 1 }));
      })));
    const rows = [el("label", { class: "ddmb-num" }, loc("Ui.Edit"), sel)];
    if (S.scope === "*") rows.push(
      pickBtn("floor", loc("Ui.RoomFloor"), () => S.look.room, p => { S.look.room = p; }, loc("Ui.PlainColour")),
      pickBtn("floor", loc("Ui.CorridorFloor"), () => S.look.corridor, p => { S.look.corridor = p; }, loc("Ui.PlainColour")),
      pickBtn("wall", loc("Ui.Walls"), () => S.look.wall, p => { S.look.wall = p; }, loc("Ui.PlainColour")),
      el("div", { class: "ddmb-hint" }, loc("Ui.TheseAreTheDefaultsTo")));
    else {
      const isRoom = typeof S.scope === "number", dflt = n => (S.look[n] ? loc("Ui.LookDefaultNamed", { name: S.look[n].name }) : loc("Ui.LookDefault"));
      rows.push(
        pickBtn("floor", isRoom ? loc("Ui.ThisRoomSFloor") : loc("Ui.ThisCorridorSFloor"), () => overOf()?.floor ?? null, p => { overOf(true).floor = p; }, dflt(isRoom ? "room" : "corridor")),
        pickBtn("wall", isRoom ? loc("Ui.ThisRoomSWalls") : loc("Ui.ThisCorridorSWalls"), () => overOf()?.wall ?? null, p => { overOf(true).wall = p; }, dflt("wall")),
        el("div", { class: "ddmb-hint" }, isRoom ? loc("Ui.ARoomSWallsAre") : loc("Ui.CorridorWallsAreOnlyThe")));
    }
    return rows;
  }

  const roleKinds = () => ROLE_KINDS.filter(k => S.L.slots.some(q => q.kind === k && (S.scope === "*" || q.room === S.scope)));

  /** What each room is for: the whole map follows a mix of purposes, or one room can be set by hand. */
  function purposeRow() {
    if (S.scope === "*") {
      const names = { mixed: loc("Ui.AMixOfEverything"), dungeon: loc("Ui.Dungeon"), crypt: loc("Ui.Crypt"), tavern: loc("Ui.Tavern"), library: loc("Ui.Library"), barracks: loc("Ui.Barracks"), storage: loc("Ui.Storage"), temple: loc("Ui.Temple"), prison: loc("Ui.Prison") };
      return el("div", {},
        el("label", { class: "ddmb-num" }, loc("Ui.WhatTheRoomsAreFor"),
          el("select", { onchange: e => { S.opts.purposeSet = e.target.value; rebuild(); } },
            ...Object.entries(names).map(([k, v]) => el("option", { value: k, selected: (S.opts.purposeSet ?? "mixed") === k }, v)))),
        el("div", { class: "ddmb-hint" }, loc("Ui.EachRoomGetsAPurpose")));
    }
    if (typeof S.scope !== "number" || !S.plan.rooms[S.scope]) return null;
    return el("div", {},
      el("label", { class: "ddmb-num" }, loc("Ui.ThisRoomIsA"), roomTypeSelect()),
      el("div", { class: "ddmb-modes" }, roomShuffleButton()),
      el("div", { class: "ddmb-hint" }, loc("Ui.ChangingTheTypeLaysThe")));
  }
  /** The room type picker: changing it re-furnishes just that room. */
  function roomTypeSelect() {
    const r = S.plan.rooms[S.scope], lr = S.L.rooms[S.scope], used = lr?.purposeUsed ?? "general";
    return el("select", { title: loc("Ui.WhatThisRoomIsFor"), onchange: e => { pushHist(); r.purpose = e.target.value; r.shuffle = 0; rebuild(); typeNote(); } },
      el("option", { value: "auto", selected: !r.purpose || r.purpose === "auto" }, loc("Ui.AutomaticPurpose", { purpose: PURPOSES[used]?.name ?? loc("Ui.NothingSpecial") })),
      ...Object.entries(PURPOSES).map(([k, v]) => el("option", { value: k, selected: r.purpose === k }, v.name)),
      el("option", { value: "general", selected: r.purpose === "general" }, loc("Ui.NothingSpecialSpreadThingsOut")));
  }
  const typeNote = () => {
    const r = S.plan.rooms[S.scope], lr = S.L.rooms[S.scope];
    if (r?.purpose && r.purpose !== "auto" && r.purpose !== "general" && lr?.purposeUsed !== r.purpose) notify(loc("Ui.RoomIsTooSmallOr", { n: S.scope + 1, purpose: lower(PURPOSES[r.purpose]?.name ?? "") }), true);
  };
  const roomShuffleButton = () => [
    el("button", { type: "button", title: loc("Ui.KeepTheRoomTypeBut"), onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.shuffle = (r.shuffle | 0) + 1; rebuild(); typeNote(); } }, el("i", { class: "fa-solid fa-shuffle" }), ` ${loc("Ui.RearrangeFurniture")}`),
    el("button", { type: "button", title: loc("Ui.ALockedRoomKeepsIts"), onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.locked = !r.locked; rebuild(); } }, el("i", { class: `fa-solid ${S.plan.rooms[S.scope]?.locked ? "fa-lock" : "fa-lock-open"}` }), S.plan.rooms[S.scope]?.locked ? ` ${loc("Ui.Locked")}` : ` ${loc("Ui.Lock")}`)
  ];
  /** Reroll the furniture (and, where nothing fixes it, what each room is for) of every room that is not locked. Walls, doors and the locked rooms stay. */
  function rerollUnlocked(withPurpose) {
    pushHist(); let n = 0;
    for (const r of S.plan.rooms) { if (r.locked) continue; r.shuffle = (r.shuffle | 0) + 1; if (withPurpose && !r.hint && (!r.purpose || r.purpose === "auto")) r.repick = (r.repick | 0) + 1; n++; }
    rebuild(); notify(loc(`Ui.Rearranged${n === 1 ? "One" : "Many"}${S.plan.rooms.some(r => r.locked) ? "Kept" : ""}`, { n }));
  }
  const unlockAll = () => { pushHist(); for (const r of S.plan.rooms) delete r.locked; rebuild(); };
  const rerollBar = () => el("div", { class: "ddmb-reroll" },
    el("div", { class: "ddmb-sub" }, loc("Ui.Reroll")),
    el("div", { class: "ddmb-modes" },
      el("button", { type: "button", title: loc("Ui.NewFurnitureInEveryRoom"), onclick: () => rerollUnlocked(false) }, el("i", { class: "fa-solid fa-shuffle" }), ` ${loc("Ui.FurnitureInUnlockedRooms")}`),
      S.opts.layout === "house" || S.opts.layout === "building" ? null : el("button", { type: "button", title: loc("Ui.AlsoPickAgainWhatEach"), onclick: () => rerollUnlocked(true) }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.FurnitureAndRoomTypes")}`),
      S.plan.rooms.some(r => r.locked) ? el("button", { type: "button", onclick: unlockAll }, el("i", { class: "fa-solid fa-lock-open" }), ` ${loc("Ui.UnlockAll")}`) : null),
    el("div", { class: "ddmb-hint" }, loc("Ui.SelectARoomAndPress")));

  function kindRow(kind) {
    const count = S.L.slots.filter(s => s.kind === kind && (S.scope === "*" || s.room === S.scope)).length;
    if (typeof S.scope === "string" && S.scope !== "*") return null;
    if (ROLE_KINDS.includes(kind) && !count) return null;
    const a = S.assigns.find(a => a.room === S.scope && a.kind === kind);
    const inherited = !a && S.scope !== "*" ? S.assigns.find(x => x.room === "*" && x.kind === kind) : null;
    const shown = a ?? inherited;
    const add = () => ctx.pick("prop", p => {
      let e = S.assigns.find(x => x.room === S.scope && x.kind === kind);
      if (!e) { e = { room: S.scope, kind, assets: [], chance: inherited?.chance ?? (kind === "stairs" ? 1 : 0.7) }; S.assigns.push(e); }
      e.assets.push(p); drawLeft(); draw();
    });
    const minis = (shown?.assets ?? []).map((as, i) => el("button", {
      type: "button", class: "ddmb-mini" + (inherited ? " dim" : ""), title: inherited ? loc("Ui.SetForAllRooms", { name: as.name }) : loc("Ui.ClickToRemove", { name: as.name }),
      onclick: () => { if (!a) return; a.assets.splice(i, 1); if (!a.assets.length) S.assigns = S.assigns.filter(x => x !== a); drawLeft(); draw(); }
    }, el("img", { src: ctx.thumbUrl(as) })));
    return el("div", { class: "ddmb-kind" + (count ? "" : " none") },
      el("div", { class: "ddmb-khead" }, el("b", {}, SLOT_KINDS[kind]), el("span", { class: "ddmb-sub" }, `${count} spots${inherited ? " (all rooms)" : ""}`)),
      el("div", { class: "ddmb-kstrip" },
        ...minis,
        el("button", { type: "button", class: "ddmb-mini add", disabled: !count, title: loc("Ui.AddAnObjectAddSeveral"), onclick: add }, el("i", { class: "fa-solid fa-plus" })),
        a ? el("label", { class: "ddmb-chance", title: loc("Ui.HowManyOfTheSpots") }, el("input", { type: "range", min: 10, max: 100, step: 5, value: Math.round(a.chance * 100), oninput: e => { a.chance = e.target.value / 100; e.target.nextSibling.textContent = `${e.target.value}%`; } }), el("span", {}, `${Math.round(a.chance * 100)}%`)) : null));
  }

  // ---- presets ----
  const availableSrcs = async () => new Set((S.items ??= await ctx.getItems()).map(i => i.src));

  // a preset goes to whatever is selected in "Edit": everything, one room, or one corridor
  async function applyPreset() {
    const [kind, key] = [S.preset.slice(0, 1), S.preset.slice(2)];
    let entries = [], look = null, doorOpts = null;
    const items = (S.items ??= await ctx.getItems());
    if (kind === "t") {
      const p = THEMES.find(x => x.id === key); if (!p) return;
      ({ look, assigns: entries } = resolveTheme(p, S.basics = await ctx.getBasics()));
    } else if (kind === "b") {
      const p = BUILTIN.find(x => x.id === key); if (!p) return;
      const r = resolveBuiltin(p, items.filter(i => i.packSlug !== "map-builder-basics"));
      entries = r.assigns;
      if (!entries.length) return notify(loc("Ui.NoneOfYourImportedPacks", { name: p.name }), true);
      if (r.missing.length) notify(loc("Ui.NoObjectsNamed", { theme: p.name, names: [...new Set(r.missing)].slice(0, 8).join(", ") + (r.missing.length > 8 ? "…" : "") }));
    } else {
      const p = S.userPresets.find(x => x.name === key); if (!p) return;
      if (p.kit) registerKit(p.kit);
      const have = await availableSrcs();
      let skipped = 0;
      entries = p.assigns.map(a => ({ room: "*", kind: a.kind, chance: a.chance, assets: a.assets.filter(x => have.has(x.src) || (skipped++, false)) })).filter(a => a.assets.length);
      if (p.look) { look = {}; for (const k of ["room", "corridor", "wall"]) look[k] = p.look[k] && have.has(p.look[k].src) ? p.look[k] : null; }
      doorOpts = p.doorOpts ?? null;
      if (skipped) notify(loc(skipped > 1 ? "Ui.SkippedMany" : "Ui.SkippedOne", { theme: p.name, n: skipped }), true);
    }
    let relayout = false;
    if (S.scope === "*") {
      if (kind === "t") { const ps = PURPOSE_SETS[key] ? key : "mixed"; if (S.opts.purposeSet !== ps) { S.opts.purposeSet = ps; relayout = true; } }
      S.assigns = S.assigns.filter(a => a.room !== "*").concat(entries);
      if (look) for (const k of ["room", "corridor", "wall"]) if (look[k]) S.look[k] = look[k];
      if (doorOpts) { S.doorOpts = { ...doorOpts }; S.doorStates = rollDoors(S.L, S.doorOpts, S.seed, S.doorOv); }
    } else if (typeof S.scope === "number") {
      S.assigns = S.assigns.filter(a => a.room !== S.scope).concat(entries.map(a => ({ ...a, room: S.scope })));
      if (look && (look.room || look.wall)) { const o = overOf(true); if (look.room) o.floor = look.room; if (look.wall) o.wall = look.wall; }
    } else if (look) {
      const o = overOf(true); if (look.corridor || look.room) o.floor = look.corridor ?? look.room; if (look.wall) o.wall = look.wall;
    }
    notify(loc("Ui.AppliedTo", { where: scopeLabel() }));
    if (relayout) return rebuild();
    drawLeft(); draw();
  }

  async function savePreset() {
    const mine = S.assigns.filter(a => a.room === "*" && a.assets.length);
    if (!mine.length && !Object.values(S.look).some(Boolean)) return notify(loc("Ui.ChooseFloorsWallsOrObjects"), true);
    const name = await ctx.askName?.(loc("Ui.SaveTheme"), S.userPresets.find(p => "u:" + p.name === S.preset)?.name ?? "");
    if (!name) return;
    const preset = {
      name, assigns: mine.map(a => ({ kind: a.kind, chance: a.chance, assets: a.assets })),
      look: { ...S.look }, doorOpts: { ...S.doorOpts }
    };
    S.userPresets = [...S.userPresets.filter(p => p.name !== name), preset].sort((a, b) => a.name.localeCompare(b.name));
    await ctx.presets.save(S.userPresets);
    S.preset = "u:" + name; drawLeft();
    notify(loc("Ui.SavedThemeItIsAvailable", { name }));
  }

  async function deletePreset(name = S.preset.startsWith("u:") ? S.preset.slice(2) : null) {
    if (!name) return notify(loc("Ui.BuiltInThemesCannotBe"), true);
    if (!(await ctx.confirm?.(loc("Ui.DeleteTheThemeLevelsThat", { name })))) return;
    await dropTheme(name); drawLeft();
  }
  async function dropTheme(name) {
    S.userPresets = S.userPresets.filter(p => p.name !== name);
    await ctx.presets.save(S.userPresets);
    if (S.preset === "u:" + name) S.preset = "";
  }

  function presetBar() {
    const sel = el("select", { class: "ddmb-preset", onchange: e => { S.preset = e.target.value; drawLeft(); } },
      el("option", { value: "" }, loc("Ui.ChooseATheme")),
      el("optgroup", { label: loc("Ui.BuiltInThemesMadeFrom") }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: S.preset === "t:" + p.id }, p.name))),
      S.userPresets.length ? el("optgroup", { label: loc("Ui.MyThemesMadeFromYour") }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: S.preset === "u:" + p.name }, p.name))) : null);
    return el("div", { class: "ddmb-presets" }, sel,
      el("div", { class: "ddmb-row" },
        el("button", { type: "button", disabled: !S.preset, title: loc("Ui.ApplyThisPresetToWhat"), onclick: () => applyPreset() }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), ` ${loc("Ui.Apply")}`),
        el("button", { type: "button", title: loc("Ui.SaveTheCurrentFloorsWalls"), onclick: () => savePreset() }, el("i", { class: "fa-solid fa-floppy-disk" }), ` ${loc("Ui.SaveAsMyTheme")}`),
        el("button", { type: "button", disabled: !S.preset.startsWith("u:"), title: loc("Ui.DeleteThisSavedTheme"), onclick: () => deletePreset() }, el("i", { class: "fa-solid fa-trash" }))));
  }

  const SIZES = { small: [loc("Ui.Small"), 4, 30, 24], medium: [loc("Ui.Medium"), 8, 40, 30], large: [loc("Ui.Large"), 12, 55, 40], huge: [loc("Ui.Huge"), 18, 70, 55] };
  const sizeNow = () => Object.entries(SIZES).find(([, v]) => v[1] === S.opts.rooms)?.[0] ?? "custom";
  function sizePicker() {
    return el("label", { class: "ddmb-num" }, loc("Ui.Size"), el("select", { title: loc("Ui.HowManyRoomsAndHow"), onchange: e => { const v = SIZES[e.target.value]; if (!v) return; S.opts.rooms = v[1]; S.opts.cols = v[2]; S.opts.rows = v[3]; save(); regenerate(true); drawLeft(); } },
      ...Object.entries(SIZES).map(([k, v]) => el("option", { value: k, selected: sizeNow() === k }, loc("Ui.AboutRooms", { name: v[0], n: v[1] }))),
      sizeNow() === "custom" ? el("option", { value: "custom", selected: true }, loc("Ui.CustomRooms", { rooms: S.opts.rooms })) : null));
  }
  const TABS = [["layout", loc("Ui.Layout")], ["levels", loc("Ui.Levels")], ["doors", loc("Ui.Doors")], ["look", loc("Ui.Look")], ["fill", loc("Ui.Fill")], ["packs", loc("Ui.PacksAI")], ["build", loc("Ui.Build")]];
  const secLayout = adv => [
      el("div", { class: "ddmb-row" },
        el("input", { type: "text", class: "ddmb-seed", value: S.seed, title: loc("Ui.SeedTheSameSeedAnd"), onchange: e => { S.seed = e.target.value || randomSeed(); regenerate(true); } }),
        el("button", { type: "button", title: loc("Ui.MakeANewRandomLayout"), onclick: () => regenerate(false) }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.New")}`)),
      adv ? el("div", { class: "ddmb-grid2" }, num(loc("Ui.Width"), "cols", 12, 90), num(loc("Ui.Height"), "rows", 12, 90), num(loc("Ui.Rooms"), "rooms", 1, 40), num(loc("Ui.Loops"), "loops", 0, 1, 0.1),
        num(loc("Ui.MinRoom"), "minRoom", 3, 12), num(loc("Ui.MaxRoom"), "maxRoom", 3, 16),
        el("label", { class: "ddmb-num" }, loc("Ui.Stairs"), el("input", { type: "number", min: 0, max: 6, value: S.opts.stairs, onchange: e => { S.opts.stairs = Math.max(0, Math.min(6, Number(e.target.value) || 0)); e.target.value = S.opts.stairs; save(); rebuild(); } }))) : sizePicker(),
      el("label", { class: "ddmb-num" }, loc("Ui.Layout"), el("select", { title: loc("Ui.ADungeonHasRoomsJoined"), onchange: e => { S.opts.layout = e.target.value; save(); regenerate(true); drawLeft(); } },
        el("option", { value: "dungeon", selected: !["building", "house"].includes(S.opts.layout) }, loc("Ui.DungeonRoomsAndHallways")),
        el("option", { value: "house", selected: S.opts.layout === "house" }, loc("Ui.HouseHallwaysEntranceRoomsThat")),
        el("option", { value: "building", selected: S.opts.layout === "building" }, loc("Ui.BlockRoomsShareWallsNo")))),
      S.opts.layout === "house" ? el("label", { class: "ddmb-num" }, loc("Ui.BuildingType"), el("select", { title: loc("Ui.WhatTheBuildingIsFor"), onchange: e => { S.opts.buildingType = e.target.value; save(); regenerate(true); drawLeft(); } },
        ...Object.entries(BUILDING_TYPES).map(([k, v]) => el("option", { value: k, selected: (S.opts.buildingType ?? "auto") === k }, v)))) : null,
      S.opts.layout === "house" ? el("label", { class: "ddmb-num" }, loc("Ui.Shape"), el("select", { onchange: e => { S.opts.footprint = e.target.value; save(); regenerate(true); drawLeft(); } },
        ...Object.entries(FOOTPRINTS).map(([k, v]) => el("option", { value: k, selected: (S.opts.footprint ?? "auto") === k }, v)))) : null,
      !adv || ["building", "house"].includes(S.opts.layout) ? null : el("label", { class: "ddmb-num" }, loc("Ui.CorridorShapes"), el("select", { title: loc("Ui.AppliesToEveryCorridorRight"), onchange: e => applyHall(e.target.value) },
        el("option", { value: "mixed", selected: S.opts.hall === "mixed" }, loc("Ui.MixedBends")),
        el("option", { value: "match", selected: S.opts.hall === "match" }, loc("Ui.MatchTheRoomsCavesGet")),
        ...Object.entries(HALL_STYLES).map(([k, v]) => el("option", { value: k, selected: S.opts.hall === k }, k === "bend" ? loc("Ui.OneBend") : v)))),
      !adv || ["building", "house"].includes(S.opts.layout) ? null : el("label", { class: "ddmb-num" }, loc("Ui.RoomShapes"), el("select", { onchange: e => { S.opts.shapes = e.target.value; if (S.opts.shapes === "cave") S.opts.hall = "cave"; else if (S.opts.hall === "cave") S.opts.hall = "mixed"; save(); regenerate(true); drawLeft(); } },
        el("option", { value: "mixed", selected: S.opts.shapes === "mixed" }, loc("Ui.MixedShapes")),
        ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: S.opts.shapes === k }, k === "rect" ? loc("Ui.SquaresOnly") : `${v} only`)))),
      !adv ? null : el("div", { class: "ddmb-hint" }, loc("Ui.ChangingWidthHeightRoomsLoops")),

  ];
  const secLevels = adv => [
      el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, loc("Ui.FloorsAboveGround"), el("input", { type: "number", min: 1, max: 12, value: S.opts.floors ?? 1, title: loc("Ui.EveryFloorHasTheSame"), onchange: e => { const cur = S.opts.floor ?? 0; S.opts.floors = Math.max(1, Math.min(12, Number(e.target.value) || 1)); e.target.value = S.opts.floors; switchLevel(Math.min(cur, S.opts.floors - 1), cur); } })),
        el("label", { class: "ddmb-num" }, loc("Ui.Basements"), el("input", { type: "number", min: 0, max: 10, value: S.opts.basements ?? 0, title: loc("Ui.LevelsUnderTheBuildingThey"), onchange: e => { const cur = S.opts.floor ?? 0; S.opts.basements = Math.max(0, Math.min(10, Number(e.target.value) || 0)); e.target.value = S.opts.basements; switchLevel(Math.max(cur, -S.opts.basements), cur); } }))),
      ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0) ? el("div", { class: "ddmb-row ddmb-levels" }, ...Array.from({ length: (S.opts.floors ?? 1) + (S.opts.basements ?? 0) }, (_, k) => { const f = k - (S.opts.basements ?? 0); return el("button", { type: "button", class: (S.opts.floor ?? 0) === f ? "active" : "", title: loc("Ui.ShowThisLevelChangesYou"), onclick: () => switchLevel(f) }, f < 0 ? (f === -1 ? loc("Ui.Basement") : loc("Ui.Basement2", { n: -f })) : f === 0 ? loc("Ui.Ground") : loc("Ui.Floor", { n: f + 1 })); })) : null,
      el("div", { class: "ddmb-row ddmb-levels" },
        el("label", { class: "ddmb-inline", title: loc("Ui.AddsARoofAsIts") }, el("input", { type: "checkbox", checked: !!S.opts.roof, onchange: e => { S.opts.roof = e.target.checked; drawLeft(); } }), ` ${loc("Ui.RoofLevel")}`),
        S.opts.layout === "house" || S.opts.layout === "building" ? el("label", { class: "ddmb-inline", title: loc("Ui.WindowsInTheOutsideWalls") }, `${loc("Ui.Windows")} `, el("select", { onchange: e => { S.opts.windows = e.target.value; save(); regenerate(true); drawLeft(); } }, ...Object.entries(WINDOW_LEVELS).map(([k, v]) => el("option", { value: k, selected: (S.opts.windows ?? "none") === k }, v)))) : null,
        (S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0 ? el("label", { class: "ddmb-inline", title: loc("Ui.WhatTheStairsBetweenThe") }, `${loc("Ui.Stairs")} `, el("select", { onchange: e => { S.opts.stairType = e.target.value; save(); regenerate(true); drawLeft(); } }, ...Object.entries(STAIR_TYPES).map(([k, v]) => el("option", { value: k, selected: (S.opts.stairType ?? "auto") === k }, v)))) : null,
        S.opts.roof ? el("select", { title: loc("Ui.WhatTheRoofIsMade"), onchange: e => { S.opts.roofStyle = e.target.value; } }, ...Object.entries(ROOF_STYLES).map(([k, v]) => el("option", { value: k, selected: (S.opts.roofStyle ?? "shingle") === k }, v))) : null,
        S.opts.roof ? el("label", { class: "ddmb-check", title: loc("Ui.AChimneyOnTheRoof") }, el("input", { type: "checkbox", checked: S.opts.chimneys !== false, onchange: e => { S.opts.chimneys = e.target.checked; save(); } }), ` ${loc("Ui.ChimneysOverFireplaces")}`) : null,
        adv && ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0 || S.opts.roof) ? el("label", { class: "ddmb-inline", title: loc("Ui.OffRecommendedOneSceneWith") }, el("input", { type: "checkbox", checked: !!S.opts.separateScenes, onchange: e => { S.opts.separateScenes = e.target.checked; } }), ` ${loc("Ui.OneScenePerLevel")}`) : null),
      el("label", { class: "ddmb-inline", title: loc("Ui.NeedsBaileywikiMassEditLinks") }, el("input", { type: "checkbox", checked: S.opts.linkBuilding !== false, onchange: e => { S.opts.linkBuilding = e.target.checked; } }), ` ${loc("Ui.LinkTheBuildingAndAdd")}`),
      S.opts.layout === "ship" ? el("label", { class: "ddmb-inline", title: loc("Ui.ShipHelmHint") }, el("input", { type: "checkbox", checked: S.opts.shipHelm !== false, onchange: e => { S.opts.shipHelm = e.target.checked; } }), ` ${loc("Ui.ShipHelm")}`) : null,
      S.opts.layout === "ship" ? el("label", { class: "ddmb-inline", title: loc("Ui.ShipCombatHint") }, el("input", { type: "checkbox", checked: !!S.opts.shipCombat, onchange: e => { S.opts.shipCombat = e.target.checked; regenerate(true); draw(); } }), ` ${loc("Ui.ShipCombat")}`) : null,
      levelPanel(),

  ];
  const secDoors = adv => [
      el("h3", {}, loc("Ui.Doors")),
      el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, loc("Ui.Locked2"), el("input", { type: "number", min: 0, max: 100, value: S.doorOpts.locked, onchange: e => { S.doorOpts.locked = Math.max(0, Math.min(100, Number(e.target.value) || 0)); S.doorOv = {}; refreshDoors(); draw(); } })),
        el("label", { class: "ddmb-num" }, loc("Ui.Secret2"), el("input", { type: "number", min: 0, max: 100, value: S.doorOpts.secret, onchange: e => { S.doorOpts.secret = Math.max(0, Math.min(100, Number(e.target.value) || 0)); S.doorOv = {}; refreshDoors(); drawLeft(); draw(); } }))),
      el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.doorOpts.hallSecret ?? S.doorOpts.secret > 15, onchange: e => { S.doorOpts.hallSecret = e.target.checked; S.doorOv = {}; refreshDoors(); drawLeft(); draw(); } }), ` ${loc("Ui.SecretDoorsInHallwaysToo")}`),
      el("div", { class: "ddmb-hint" }, (() => {
        const direct = S.L.doors.filter(d => d.rooms && d.rooms.length === 2 && d.rooms[0] >= 0 && d.rooms[1] >= 0 && d.rooms[0] !== d.rooms[1] && !d.hall).length;
        return (S.doorOpts.hallSecret ?? S.doorOpts.secret > 15) ? loc("Ui.AnyDoorCanBeSecret") : direct ? loc("Ui.RandomSecretDoorsOnlyGo", { direct }) : loc("Ui.NoRoomsShareAWall");
      })()),
      !adv ? null : el("div", { class: "ddmb-grid2" },
        el("button", { type: "button", onclick: removeAllDoors, title: loc("Ui.TurnEveryDoorIntoA") }, el("i", { class: "fa-solid fa-door-open" }), ` ${loc("Ui.RemoveAllDoors")}`),
        el("button", { type: "button", onclick: restoreDoors, title: loc("Ui.GoBackToTheNormal") }, el("i", { class: "fa-solid fa-door-closed" }), ` ${loc("Ui.BringDoorsBack")}`)),
      el("label", { class: "ddmb-num" }, loc("Ui.WallThicknessSquaresThinnerPack"), el("input", { type: "range", min: 0.1, max: 0.4, step: 0.02, value: S.wallThick, oninput: e => { S.wallThick = Number(e.target.value); } })),
      el("label", { class: "ddmb-num" }, loc("Ui.WallShadows0Off"), el("input", { type: "range", min: 0, max: 2, step: 0.1, value: S.wallShadow, oninput: e => { S.wallShadow = Number(e.target.value); } })),
      el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.doorFx.animated, onchange: e => { S.doorFx.animated = e.target.checked; drawLeft(); } }), ` ${loc("Ui.AnimatedDoorsWithSoundFoundry")}`),
      S.doorFx.animated ? el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, loc("Ui.OpensBy"), el("select", { onchange: e => { S.doorFx.type = e.target.value; } },
          ...(ctx.doorTypes?.() ?? [["swing", loc("Ui.Swing")], ["slide", loc("Ui.Slide")], ["swivel", loc("Ui.Swivel")], ["ascend", loc("Ui.Ascend")], ["descend", loc("Ui.Descend")]]).map(([k, v]) => el("option", { value: k, selected: S.doorFx.type === k }, v)))),
        el("label", { class: "ddmb-num" }, loc("Ui.SpeedMs"), el("input", { type: "number", min: 100, max: 3000, step: 50, value: S.doorFx.duration, onchange: e => { S.doorFx.duration = Math.max(100, Math.min(3000, Number(e.target.value) || 500)); e.target.value = S.doorFx.duration; } }))) : document.createDocumentFragment(),
      doorList(),
      el("button", { type: "button", onclick: () => setMode("doors") }, el("i", { class: "fa-solid fa-door-closed" }), ` ${loc("Ui.EditDoorsOnTheMap")}`),
      el("div", { class: "ddmb-hint" }, loc("Ui.UseTheDoorsToolAbove")),
  ];
  const secLook = () => [
      el("h3", {}, loc("Ui.2Look")),
      presetBar(),
      ...lookSection(),
  ];
  const secFill = () => [
      el("h3", {}, loc("Ui.3FillTheRooms")),
      el("div", { class: "ddmb-hint" }, S.scope === "*" ? loc("Ui.ShowingEveryRoomPickA") : typeof S.scope === "number" ? loc("Ui.ObjectsForRoomOnlyThey", { n: S.scope + 1 }) : loc("Ui.CorridorObjectsAreSetWith")),
      rerollBar(),
      purposeRow(),
      ...Object.keys(SLOT_KINDS).filter(k => !ROLE_KINDS.includes(k)).map(kindRow).filter(Boolean),
      ...(roleKinds().length ? [el("div", { class: "ddmb-sub", style: "margin:.6em 0 .2em" }, loc("Ui.FurnitureFromEachRoomS"))] : []),
      ...roleKinds().map(kindRow).filter(Boolean),
      el("div", { class: "ddmb-hint" }, loc("Ui.AddOneOrMoreObjects")),
  ];
  /** switches that decide what else is made with the scene */
  const extras = cls => [
    el("label", { class: cls, title: loc("Ui.TorchesLampsBraziersAndFires") }, el("input", { type: "checkbox", checked: S.opts.lights !== false, onchange: e => { S.opts.lights = e.target.checked; save(); } }), ` ${loc("Ui.AddLightsTorchesLampsFires")}`),
    ...(S.opts.layout === "ship" ? [] : [el("label", { class: cls.replace("check", "num"), title: loc("Ui.TrapsTip") }, `${loc("Ui.Traps")} `, el("select", { onchange: e => { S.opts.traps = e.target.value; save(); } },
      ...["none", "few", "many"].map(v => el("option", { value: v, selected: (S.opts.traps ?? "none") === v }, loc(`Ui.Traps_${v}`)))))]),
    el("label", { class: cls, title: loc("Ui.AJournalWithAPage") }, el("input", { type: "checkbox", checked: S.opts.notes !== false, onchange: e => { S.opts.notes = e.target.checked; save(); } }), ` ${loc("Ui.AddGMNotesAJournal")}`)
  ];
  const secBuild = () => [
    el("button", { type: "button", title: loc("Ui.KeepTheseSettingsAndLooks"), onclick: saveStart }, el("i", { class: "fa-solid fa-star" }), ` ${loc("Ui.SaveAsMyStartingPoint")}`),
      ...extras("ddmb-check"),
      el("label", { class: "ddmb-num" }, loc("Ui.SceneName"), el("input", { type: "text", value: S.name, onchange: e => { S.name = e.target.value || loc("Ui.GeneratedDungeon"); } })),
      el("label", { class: "ddmb-num" }, loc("Ui.PixelsPerSquare"), el("input", { type: "number", min: 50, max: 200, step: 10, value: S.cellPx, onchange: e => { S.cellPx = Math.max(50, Math.min(200, Number(e.target.value) || 100)); e.target.value = S.cellPx; } })),
      el("button", { type: "button", class: "ddmb-build", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), ` ${loc("Ui.BuildScene")}`),
  ];
  const buildBtn = () => el("button", { type: "button", class: "ddmb-build", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), ` ${loc("Ui.BuildScene")}`);
  // ---- Packs: profiles of your asset packs, and the AI workflow ----
  const loadProfiles = async () => {
    try { S.packProfiles = (ctx.packs ? await ctx.packs.load() : JSON.parse(localStorage.getItem("ddmb.packs") ?? "{}")) ?? {}; } catch (e) { S.packProfiles = {}; }
    setPackProfiles(S.packProfiles); drawLeft(); regenerate(true);
  };
  const saveProfiles = () => {
    setPackProfiles(S.packProfiles);
    try { if (ctx.packs) ctx.packs.save(S.packProfiles); else localStorage.setItem("ddmb.packs", JSON.stringify(S.packProfiles)); } catch (e) { /* ignore */ }
  };
  const myPacks = () => [...new Set((S.items ?? []).filter(i => i.packSlug !== "map-builder-basics").map(i => i.packSlug))].sort();
  const setProfile = (slug, key, val) => { S.packProfiles[slug] = { ...profileOf(S.packProfiles, slug), [key]: val }; saveProfiles(); };
  const bundleText = () => buildBundle({ brief: S.aiBrief, items: S.items ?? [], profiles: S.packProfiles, slugs: [...(S.aiPacks ?? new Set(myPacks()))], size: S.aiSize ?? localStorage.getItem("ddmb.aiSize") ?? "short" });
  /** Save a text file. Foundry's own save function first (it works in the desktop app and every browser), then a plain download link. */
  const download = (name, text) => {
    try { if (ctx.saveFile) { ctx.saveFile(name, text); return notify(loc("Ui.SavingLookInYourDownloads", { name })); } } catch (e) { console.warn("Map Builder: saveFile failed", e); }
    try { const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "text/plain" })), download: name }); document.body.append(a); a.click(); a.remove(); } catch (e) { notify(loc("Ui.TheFileCouldNotBe"), true); }
  };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const t = el("textarea", { style: "position:fixed;opacity:0" }); t.value = text; document.body.append(t); t.select();
      try { return document.execCommand("copy"); } catch (e2) { return false; } finally { t.remove(); }
    }
  }
  async function importAnswer() {
    let r;
    if (!S.aiAnswer.trim()) { S.aiReport = loc("Ui.PasteTheAISAnswer"); return drawLeft(); }
    try { r = applyAnswer(parseAnswer(S.aiAnswer), S.items ?? [], S.packProfiles); } catch (e) { S.aiReport = e.message; return drawLeft(); }
    S.aiReport = reportText(r.report);
    if (!r.theme.assigns.length && !r.theme.look.room && !r.theme.look.wall) return drawLeft();
    S.userPresets = [...S.userPresets.filter(p => p.name !== r.theme.name), r.theme].sort((a, b) => a.name.localeCompare(b.name));
    try { await ctx.presets.save(S.userPresets); } catch (e) { notify(loc("Ui.TheThemeWasMadeBut"), true); }
    saveStarts([...loadStarts().filter(x => x.id !== r.start.id), r.start]);
    S.pick = r.start.id; S.aiOpen = false; S.aiAnswer = "";
    notify(loc(S.simple ? "Ui.ThemeReadySimple" : "Ui.ThemeReadyAdvanced", { name: r.theme.name }));
    drawLeft();
  }
  const aiPanel = () => {
    if (!S.items) { ctx.getItems().then(i => { S.items = i; drawLeft(); }).catch(() => {}); return [el("div", { class: "ddmb-hint" }, loc("Ui.LoadingYourAssetPacks"))]; }
    const packs = myPacks(); S.aiPacks ??= new Set(packs);
    const sel = (slug, key, opts) => el("select", { onchange: e => setProfile(slug, key, typeof PACK_DEFAULT[key] === "number" ? Number(e.target.value) : e.target.value) }, ...opts.map(([v, t]) => el("option", { value: v, selected: String(profileOf(S.packProfiles, slug)[key]) === String(v) }, t)));
    return [
      el("h3", {}, loc("Ui.DesignFromYourOwnPacks")),
      el("div", { class: "ddmb-hint" }, loc("Ui.1DescribeTheBuilding2")),
      el("label", { class: "ddmb-num", style: "display:block" }, loc("Ui.WhatDoYouWant"), el("textarea", { rows: 3, style: "width:100%", placeholder: loc("Ui.ForExampleSciFiHospital"), oninput: e => { S.aiBrief = e.target.value; } }, S.aiBrief)),
      el("div", { class: "ddmb-sub" }, loc("Ui.YourPacks")),
      packs.length ? null : el("div", { class: "ddmb-hint" }, loc("Ui.NoPacksAreImportedYet")),
      ...packs.map(slug => el("div", { class: "ddmb-pack" },
        el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.aiPacks.has(slug), onchange: e => { e.target.checked ? S.aiPacks.add(slug) : S.aiPacks.delete(slug); } }), " ", el("b", {}, slug)),
        el("div", { class: "ddmb-packrow" },
          el("label", { title: loc("Ui.HowGoodThisPackLooks") }, `${loc("Ui.Quality")} `, sel(slug, "rank", [[1, loc("Ui.1Rough")], [2, "2"], [3, loc("Ui.3Ok")], [4, "4"], [5, loc("Ui.5Best")]])),
          el("label", {}, `${loc("Ui.View")} `, sel(slug, "view", [["top-down", loc("Ui.TopDown")], ["angled", loc("Ui.Angled")]])),
          el("label", { title: loc("Ui.WhetherThePicturesHaveShadows") }, `${loc("Ui.Shadows")} `, sel(slug, "shadows", [["none", loc("Ui.None")], ["baked", loc("Ui.DrawnIn")]])),
          el("label", { title: loc("Ui.PacksWithTheSameName") }, `${loc("Ui.Style")} `, el("input", { type: "text", size: 8, value: profileOf(S.packProfiles, slug).group, placeholder: guessGroups(packs)[slug] ? loc("Ui.Guessed", { name: guessGroups(packs)[slug] }) : loc("Ui.EGScifi"), onchange: e => setProfile(slug, "group", e.target.value.trim()) })),
          el("label", { title: loc("Ui.AutomaticAStairPictureDrawn") }, `${loc("Ui.StairsTurn")} `, sel(slug, "stairRot", [[0, loc("Ui.Automatic")], [90, "90°"], [180, "180°"], [270, "270°"]]))))),
      el("label", { class: "ddmb-num", style: "display:block", title: loc("Ui.ABigSetOfPacks") }, `${loc("Ui.BundleSize")} `,
        el("select", { onchange: e => { S.aiSize = e.target.value; try { localStorage.setItem("ddmb.aiSize", S.aiSize); } catch (er) {} } }, ...Object.entries(BUNDLE_SIZES).map(([k, v]) => el("option", { value: k, selected: (S.aiSize ?? localStorage.getItem("ddmb.aiSize") ?? "short") === k }, v.label)))),
      el("div", { class: "ddmb-row" },
        el("button", { type: "button", disabled: !packs.length, onclick: async () => notify((await copyText(bundleText())) ? loc("Ui.BundleCopiedPasteItInto") : loc("Ui.CouldNotCopyUseDownload"), false) }, el("i", { class: "fa-solid fa-copy" }), ` ${loc("Ui.CopyBundle")}`),
        el("button", { type: "button", disabled: !packs.length, onclick: () => download("map-builder-bundle.txt", bundleText()) }, el("i", { class: "fa-solid fa-download" }), ` ${loc("Ui.DownloadTxt")}`),
        el("button", { type: "button", disabled: !packs.length, title: loc("Ui.ShowTheWholeBundleIn"), onclick: () => { S.aiShow = !S.aiShow; drawLeft(); } }, el("i", { class: "fa-solid fa-eye" }), S.aiShow ? ` ${loc("Ui.HideText")}` : ` ${loc("Ui.ShowText")}`)),
      S.aiShow && packs.length ? el("textarea", { rows: 8, style: "width:100%", readonly: true, onfocus: e => e.target.select() }, bundleText()) : null,
      el("div", { class: "ddmb-hint" }, loc("Ui.IfTheAIChatWill")),
      el("div", { class: "ddmb-sub" }, loc("Ui.TheAISAnswer")),
      el("textarea", { rows: 6, style: "width:100%", placeholder: loc("Ui.PasteTheAnswerHere"), oninput: e => { S.aiAnswer = e.target.value; } }, S.aiAnswer),
      el("button", { type: "button", class: "ddmb-build", onclick: importAnswer }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), ` ${loc("Ui.CheckAndImport")}`),
      S.aiReport ? el("pre", { class: "ddmb-report" }, S.aiReport) : null,
      ...(S.userPresets.some(p => p.kit) ? [el("div", { class: "ddmb-sub" }, loc("Ui.YourOwnRoomTypes")), ...S.userPresets.filter(p => p.kit).map(p => el("div", { class: "ddmb-hint" }, el("b", {}, p.kit.name), ": ", Object.values(p.kit.rooms).map(r => r.name).join(", "), ` ${loc("Ui.PartOfTheTheme")}`, p.name, "\")")) ] : [])
    ];
  };
  // ---- Towns and cities: a whole settlement from above; pick buildings to build with their rooms, and a part to play at full size ----
  const townLoad = () => { try { return JSON.parse(store.get("town") || "null"); } catch (e) { return null; } };
  // quarters painted by hand: one number a square, kept as runs ("value:count,...")
  const paintPack = a => { if (!a) return null; const out = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; out.push(`${a[i]}:${j - i}`); i = j; } return out.join(","); };
  const paintUnpack = (str, n) => { if (!str) return null; const a = new Uint8Array(n); let i = 0; for (const r of str.split(",")) { const [v, k] = r.split(":").map(Number); a.fill(v, i, Math.min(n, i + k)); i += k; } return a; };
  const LAND_UI = LAND_BRUSHES.map(([v, k, col]) => [v, loc(`Ui.Land.${k}`), loc(`Ui.Land.${k}Sub`), col]); // (the land: woods, hills, water...)
  const TOWN_BRUSHES = [[1, loc("Ui.Market"), loc("Ui.ACobbledSquare"), "#c9c3b4"], [2, loc("Ui.RichQuarter"), loc("Ui.ManorsBigHousesRoomBetween"), "#e8c35a"], [3, loc("Ui.PoorQuarter"), loc("Ui.SmallHousesInTightRows"), "#b06a3c"], [4, loc("Ui.Park"), loc("Ui.LawnAndTreesNoHouses"), "#8fd060"], [0, loc("Ui.RubOut"), null, null]];
  const townSave = () => { const t = S.town; if (t) store.set("town", JSON.stringify({ size: t.size, walls: t.walls, water: t.water, shape: t.shape, climate: t.climate, land: t.land, must: t.must, labels: t.labels, seed: t.seed, look: t.look, picked: [...t.picked], part: t.part, name: t.name, streets: t.streets, crowd: t.crowd, night: !!t.night, market: !!t.market, ground: t.ground !== false, paint: t.paint ? { size: t.size, cols: TOWN_SIZES[t.size].cols, runs: paintPack(t.paint) } : null })); };
  // your own building types (made by hand, or by an AI in a theme): they can be put in a town as well
  const townKits = () => { const out = new Map();
    try { for (const st of JSON.parse(localStorage.getItem("ddmb.starts") ?? "[]")) if (st.kit?.id) out.set(st.kit.id, st.kit.name ?? st.name ?? st.kit.id); } catch (e) { /* ignore */ }
    for (const p of S.userPresets ?? []) if (p.kit?.id) out.set(p.kit.id, p.kit.name ?? p.name);
    return out; };
  const townMust = t => t.must ?? townDefaults(t.size, t.walls === "auto" ? t.size === "town" || t.size === "city" : !!t.walls);
  function townMake() { const t = S.town;
    t.T = makeTown(t.seed, { size: t.size, walls: t.walls, water: t.water, shape: t.shape, climate: t.climate, land: t.land, must: townMust(t), names: Object.fromEntries(townKits()), paint: t.paint, streets: t.streets, crowd: t.crowd }); townSave(); }
  function townOpen() {
    const o = townLoad() ?? {};
    const size = o.size ?? "village", Z = TOWN_SIZES[size] ?? TOWN_SIZES.village;
    S.town = { size, walls: o.walls ?? "auto", water: o.water ?? "none", shape: o.shape ?? "auto", climate: o.climate ?? "temperate", land: o.land ?? [], must: o.must ?? null, labels: o.labels ?? true, seed: o.seed ?? randomSeed(), look: o.look ?? "t:tavern", picked: new Set(o.picked ?? []), part: o.part ?? null, name: o.name ?? "", mode: "pick", T: null, drag: null,
      paint: o.paint?.size === size && o.paint.cols === Z.cols ? paintUnpack(o.paint.runs, Z.cols * Z.rows) : null, brush: 2, brushR: 6, streets: o.streets ?? "mixed", crowd: o.crowd ?? "usual", night: !!o.night, ground: o.ground !== false, market: !!o.market };
    townMake(); drawLeft(); draw();
  }
  function townClose() { S.town = null; drawLeft(); draw(); }
  const townReset = () => { const t = S.town; t.picked = new Set(); t.part = null; townMake(); drawLeft(); draw(); };
  const shipKey = sh => `ship:${sh.id}`, shipLabel = sh => `${RECIPES.find(x => x.opts?.ship === sh.kind)?.name ?? sh.kind} ${sh.id + 1}`;
  const inPart = (b, R) => !!R && b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y;
  const ROOF_PREVIEW = { shingle: "#5c6474", tile: "#a8523a", thatch: "#b8995a", shake: "#705438" };
  // a close look: zoomed in on a town, the part in view is shown as the map will be painted (roofs, roads, trees), not as blocks
  const CLOSE_ZOOM = 2;
  let close = null, closeTimer = 0;
  const closeView = (T, cell) => { // the squares in view, with a margin
    const rc = canvas.getBoundingClientRect(), rr = right.getBoundingClientRect(), m = 0.25;
    const x0 = Math.max(0, (rr.left - rc.left) / cell), y0 = Math.max(0, (rr.top - rc.top) / cell), x1 = Math.min(T.cols, (rr.right - rc.left) / cell), y1 = Math.min(T.rows, (rr.bottom - rc.top) / cell);
    const w = x1 - x0, h = y1 - y0; if (w <= 0 || h <= 0) return null;
    const X0 = Math.max(0, Math.floor(x0 - w * m)), Y0 = Math.max(0, Math.floor(y0 - h * m)); return { x: X0, y: Y0, w: Math.min(T.cols, Math.ceil(x1 + w * m)) - X0, h: Math.min(T.rows, Math.ceil(y1 + h * m)) - Y0, in: { x0, y0, x1, y1 } };
  };
  function closeLookSoon() { clearTimeout(closeTimer); closeTimer = setTimeout(() => {
    const t = S.town, T = t?.T; if (!T || T.grand || (S.zoom ?? 1) < CLOSE_ZOOM) return;
    const cell = S.cell, V = closeView(T, cell); if (!V) return;
    const px = Math.min(48, Math.round(cell * (window.devicePixelRatio || 1)));
    if (close && close.T === T && close.px === px && V.in.x0 >= close.R.x && V.in.y0 >= close.R.y && V.in.x1 <= close.R.x + close.R.w && V.in.y1 <= close.R.y + close.R.h) return;
    try { const img = bakeTown(T, { cellPx: px, R: V, bakeRoof }); close = { T, px, R: V, img }; draw(); } // (market day and night go on top, as for the blocks)
    catch (e) { console.warn("Map Builder: could not paint the close look", e); }
  }, 180); }

  function drawTown() {
    const t = S.town, T = t.T; if (!T) return;
    const box = right.getBoundingClientRect();
    const cell = Math.max(1.5, Math.min((box.width - 24) / T.cols, (box.height - hud.offsetHeight - 60) / T.rows)) * (S.zoom ?? 1);
    S.cell = cell; S.view = { x0: 0, y0: 0, x1: T.cols, y1: T.rows };
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(T.cols * cell * dpr); canvas.height = Math.round(T.rows * cell * dpr);
    canvas.style.width = `${T.cols * cell}px`; canvas.style.height = `${T.rows * cell}px`;
    const g = canvas.getContext("2d"); g.setTransform(dpr * cell, 0, 0, dpr * cell, 0, 0); // drawn in squares
    const px = 1 / cell;
    const P = TOWN_PAL[T.climate] ?? TOWN_PAL.temperate;
    const timeOfDay = () => { // market day and night, as the map will be painted
      if (t.market) paintMarket(g, T); if (t.night) paintNight(g, T); };
    if (T.grand) { paintCity(g, T, P, { labels: t.labels !== false, px }); timeOfDay();
      if (t.paint) { g.globalAlpha = t.mode === "paint" ? 0.45 : 0.15;
        for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols;) { const v = t.paint[y * T.cols + x]; let e = x + 1; while (e < T.cols && t.paint[y * T.cols + e] === v) e++;
          if (v) { g.fillStyle = WARD_BRUSHES.find(b => b[0] === v)?.[2] ?? LAND_BRUSHES.find(b => b[0] === v)?.[2] ?? "#fff"; g.fillRect(x, y, e - x, 1.02); } x = e; }
        g.globalAlpha = 1; }
      if (t.mode === "paint" && t.cursor) { g.strokeStyle = "#fff"; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(t.cursor.x, t.cursor.y, t.brushR, 0, 6.3); g.stroke(); }
      for (const b of T.buildings) { const on = t.picked.has(b.id); if (!on && b.id !== t.hover) continue;
        if (on) { g.fillStyle = "#e8c35a"; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x]) g.fillRect(b.x + x, b.y + y, 1.02, 1.02); }
        g.strokeStyle = on ? "#fff3c0" : "rgba(255,255,255,.9)"; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h); }
      for (const sh of T.ships ?? []) { const on = t.picked.has(shipKey(sh)); if (!on && shipKey(sh) !== t.hover) continue; // a ship in the harbour, picked to be built
        g.save(); g.translate(sh.x, sh.y); g.rotate(sh.a); if (on) { g.fillStyle = "rgba(232,195,90,.55)"; g.fillRect(-sh.len / 2, -sh.w / 2, sh.len, sh.w); }
        g.strokeStyle = on ? "#fff3c0" : "rgba(255,255,255,.9)"; g.lineWidth = 2 * px; g.strokeRect(-sh.len / 2, -sh.w / 2, sh.len, sh.w); g.restore(); }
      status.textContent = loc("Ui.GrandStatus", { wards: T.wards.length, houses: T.houses.length, buildings: T.buildings.length, w: T.cols * 5, h: T.rows * 5, hint: loc(t.mode === "part" ? "Ui.DragToMarkPart" : "Ui.ClickNamedBuilding") });
      if (t.part) { const Q = t.part; g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(Q.x, Q.y, Q.w, Q.h); g.setLineDash([6 * px, 4 * px]); g.strokeStyle = "#ffe9a0"; g.lineWidth = 2 * px; g.strokeRect(Q.x, Q.y, Q.w, Q.h); g.setLineDash([]);
        g.fillStyle = "#ffe9a0"; g.font = `${12 * px}px sans-serif`; g.fillText(loc("Ui.SquaresFt", { w: Q.w, h: Q.h, fw: Q.w * 5, fh: Q.h * 5 }), Q.x + 4 * px, Q.y - 4 * px < 1 ? Q.y + 14 * px : Q.y - 4 * px); }
      return; }
    g.fillStyle = P.prev; g.fillRect(0, 0, T.cols, T.rows);
    for (const f of T.fields) { g.fillStyle = P.crops[f.crop][1]; g.fillRect(f.x, f.y, f.w, f.h); }
    paintTownRelief(g, T); paintLand(g, T);
    if (T.isle) { g.beginPath(); g.rect(0, 0, T.cols, T.rows); T.isle.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = "#3f6a80"; g.fill("evenodd"); }
    for (const p of T.ponds ?? []) { g.beginPath(); p.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.fillStyle = p.kind === "marsh" ? "#4d6a5e" : P.snow ? "#b5cdd9" : "#3f6a80"; g.fill(); }
    for (const st of T.streams ?? []) { g.beginPath(); st.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.strokeStyle = "#3f6a80"; g.lineWidth = st.w; g.lineJoin = "round"; g.stroke(); }
    if (T.cliff) { g.fillStyle = "#6e6a62"; for (let x = 0; x < T.cols; x++) { const y = T.cliff.ys[x]; g.fillRect(x, y - 1.2, 1.02, 2.4); } }
    for (const k of T.rocks ?? []) { g.fillStyle = "#8a867c"; g.beginPath(); g.arc(k.x, k.y, k.r, 0, 6.3); g.fill(); }
    for (const e of T.extras ?? []) { if (e.w) continue; g.fillStyle = e.kind === "windmill" ? "#d9cdb4" : "#5a3e24"; g.beginPath(); g.arc(e.x, e.y, e.kind === "windmill" ? 1.8 : 1, 0, 6.3); g.fill(); }
    for (const y of T.yards) { g.fillStyle = y.kind === "graves" ? "#9a9a8a" : y.kind === "garden" ? P.garden : y.kind === "paddock" ? P.green : P.yard; g.fillRect(y.x, y.y, y.w, y.h); g.strokeStyle = "rgba(60,45,30,.6)"; g.lineWidth = px; g.strokeRect(y.x, y.y, y.w, y.h); }
    g.fillStyle = P.lawn; for (let i = 0; i < T.cols * T.rows; i++) if (T.grid[i] === 10) g.fillRect(i % T.cols, (i / T.cols) | 0, 1.02, 1.02); // parks
    if (T.river) { g.fillStyle = "#3f6a80"; g.beginPath(); T.river.rows.forEach(([a], y) => (y ? g.lineTo(a, y) : g.moveTo(a, 0))); g.lineTo(T.river.rows[T.rows - 1][0], T.rows);
      g.lineTo(T.river.rows[T.rows - 1][1], T.rows); for (let y = T.rows - 1; y >= 0; y--) g.lineTo(T.river.rows[y][1], y); g.closePath(); g.fill(); }
    if (T.sea) { const fy = T.sea.side > 0 ? T.rows : 0; g.fillStyle = "#3f6a80"; g.beginPath(); T.sea.edge.forEach((e, x) => (x ? g.lineTo(x, e) : g.moveTo(0, e))); g.lineTo(T.cols, fy); g.lineTo(0, fy); g.closePath(); g.fill();
      g.fillStyle = "#8d877c"; for (const r of T.sea.mole?.parts ?? []) g.fillRect(r.x, r.y, r.w, r.h); }
    if (T.castle) { g.fillStyle = "#8a7858"; g.fillRect(T.castle.x, T.castle.y, T.castle.w, T.castle.h); }
    for (const r of T.roads) { g.fillStyle = r.kind === "quay" ? "#9a958a" : r.kind === "pier" ? "#8a6a44" : P.road; g.fillRect(r.x, r.y, r.w, r.h); }
    g.fillStyle = "#8d877c"; for (const b of T.spans ?? []) g.fillRect(b.x, b.y, b.w, b.h);
    for (const b of T.sea?.boats ?? []) { g.fillStyle = "#7a5230"; g.beginPath(); g.ellipse(b.x, b.y, b.len / 2, b.w / 2, b.a, 0, 6.3); g.fill(); }
    for (const s of T.squares) { g.fillStyle = s.kind === "green" ? P.green : "#8f8a80"; g.fillRect(s.x, s.y, s.w, s.h); }
    for (const tr of T.trees) { g.fillStyle = tr.kind === "palm" ? "#5f9440" : tr.kind === "pine" ? "#2f4a2c" : tr.kind === "willow" ? "#56703a" : tr.fruit ? "#4c7334" : "#3a5e2e"; g.beginPath(); g.arc(tr.x, tr.y, tr.r, 0, 6.3); g.fill(); }
    if (T.wall || T.castle || T.monastery) { g.fillStyle = "#86827a"; for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols; x++) if (T.grid[y * T.cols + x] === 3) g.fillRect(x, y, 1.02, 1.02);
      g.fillStyle = "#4f5462"; for (const gt of T.wall?.gates ?? []) if (gt.roof) g.fillRect(gt.roof.x, gt.roof.y, gt.roof.w, gt.roof.h);
      for (const tw of [...(T.wall?.towers ?? []), ...(T.wall?.gates ?? []).flatMap(gt => gt.towers ?? []), ...(T.castle?.towers ?? [])]) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(tw.x, tw.y, tw.r, 0, 6.3); g.fill(); } }
    for (const e of T.extras ?? []) if (e.w) { g.fillStyle = e.kind === "barn" ? "#a98a52" : "#5c6474"; g.fillRect(e.rx, e.ry, e.w, e.h); } // a barn, the watermill
    const closeUp = !T.grand && (S.zoom ?? 1) >= CLOSE_ZOOM; // (zoomed in: the painted map over the blocks, once it is ready)
    if (closeUp) { if (close?.T === T) g.drawImage(close.img, close.R.x, close.R.y, close.R.w, close.R.h); closeLookSoon(); }
    const painted = closeUp && close?.T === T;
    for (const b of T.buildings) {
      const on = t.picked.has(b.id); if (painted && !on && b.id !== t.hover) continue;
      if (painted && !on) { g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h); continue; }
      g.fillStyle = on ? "#e8c35a" : T.climate === "snow" ? "#d9dee2" : ROOF_PREVIEW[b.roofStyle] ?? "#8a5a40";
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x]) g.fillRect(b.x + x, b.y + y, 1.02, 1.02);
      if (on || b.id === t.hover) { g.strokeStyle = on ? "#fff3c0" : "rgba(255,255,255,.8)"; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h); }
    }
    timeOfDay();
    if (t.labels !== false) for (const pl of T.places ?? []) { // the names of the places that matter, as tags over the map
      const fs = 11 * px; g.font = `600 ${fs}px sans-serif`; const w = g.measureText(pl.text).width + 8 * px, h = fs + 6 * px;
      g.fillStyle = pl.kind === "gate" ? "rgba(40,44,56,.85)" : "rgba(20,20,20,.78)"; g.fillRect(pl.x - w / 2, pl.y - h / 2, w, h);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(pl.text, pl.x, pl.y + px);
    }
    if (t.paint) { // the quarters painted, over the preview (faint when another tool is in use)
      g.globalAlpha = t.mode === "paint" ? 0.45 : 0.18;
      for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols;) { const v = t.paint[y * T.cols + x]; let e = x + 1; while (e < T.cols && t.paint[y * T.cols + e] === v) e++;
        if (v) { g.fillStyle = (TOWN_BRUSHES.find(b => b[0] === v) ?? LAND_UI.find(b => b[0] === v) ?? [0, 0, 0, "#fff"])[3]; g.fillRect(x, y, e - x, 1.02); } x = e; }
      g.globalAlpha = 1;
    }
    if (t.mode === "paint" && t.cursor) { g.strokeStyle = "#fff"; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(t.cursor.x, t.cursor.y, t.brushR, 0, 6.3); g.stroke(); }
    status.textContent = loc("Ui.TownStatus", { size: TOWN_SIZES[t.size].name, buildings: T.buildings.length, w: T.cols * 5, h: T.rows * 5, seed: t.seed, hint: loc(t.mode === "part" ? "Ui.DragToMarkPart" : t.mode === "paint" ? "Ui.PaintOverPreview" : "Ui.ClickBuildingToBuild") });
    if (t.part) { const P = t.part; g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(P.x, P.y, P.w, P.h); g.setLineDash([6 * px, 4 * px]); g.strokeStyle = "#ffe9a0"; g.lineWidth = 2 * px; g.strokeRect(P.x, P.y, P.w, P.h); g.setLineDash([]);
      g.fillStyle = "#ffe9a0"; g.font = `${12 * px}px sans-serif`; g.fillText(loc("Ui.SquaresFt", { w: P.w, h: P.h, fw: P.w * 5, fh: P.h * 5 }), P.x + 4 * px, P.y - 4 * px < 1 ? P.y + 14 * px : P.y - 4 * px); }
  }
  const TOWN_MAX_PART = 120;
  function townDown(ev) {
    const t = S.town, { fx, fy } = cellAt(ev);
    if (t.mode === "part") { t.drag = { x: Math.floor(fx), y: Math.floor(fy) }; canvas.setPointerCapture(ev.pointerId); return; }
    if (t.mode === "paint") { t.painting = true; canvas.setPointerCapture(ev.pointerId); townDab(fx, fy); draw(); return; }
    const b = buildingAt(t.T, fx, fy), sh = b ? null : t.T.grand ? shipAt(t.T, fx, fy) : null, key = b ? b.id : sh ? shipKey(sh) : null; if (key == null) return;
    t.picked.has(key) ? t.picked.delete(key) : t.picked.add(key); townSave(); drawLeft(); draw();
  }
  /** Paint the brush's circle at (fx, fy). */
  function townDab(fx, fy) {
    const t = S.town, T = t.T, r = t.brushR;
    t.paint ??= new Uint8Array(T.cols * T.rows);
    for (let y = Math.max(0, Math.floor(fy - r)); y < Math.min(T.rows, Math.ceil(fy + r)); y++) for (let x = Math.max(0, Math.floor(fx - r)); x < Math.min(T.cols, Math.ceil(fx + r)); x++)
      if (Math.hypot(x + 0.5 - fx, y + 0.5 - fy) <= r) t.paint[y * T.cols + x] = t.brush;
  }
  function townMove(ev) {
    const t = S.town, T = t.T, { fx, fy } = cellAt(ev);
    if (t.mode === "paint") { canvas.style.cursor = "none"; t.cursor = { x: fx, y: fy }; if (t.painting) townDab(fx, fy); hideTip(); draw(); return; }
    if (t.drag) {
      const x = Math.max(0, Math.min(T.cols, Math.round(fx))), y = Math.max(0, Math.min(T.rows, Math.round(fy)));
      let x0 = Math.min(t.drag.x, x), y0 = Math.min(t.drag.y, y), w = Math.min(TOWN_MAX_PART, Math.abs(x - t.drag.x)), h = Math.min(TOWN_MAX_PART, Math.abs(y - t.drag.y));
      if (x < t.drag.x) x0 = t.drag.x - w; if (y < t.drag.y) y0 = t.drag.y - h;
      t.part = { x: x0, y: y0, w, h }; draw(); return;
    }
    canvas.style.cursor = t.mode === "part" ? "crosshair" : "pointer";
    const b = buildingAt(T, fx, fy), sh = b ? null : T.grand ? shipAt(T, fx, fy) : null, key = b ? b.id : sh ? shipKey(sh) : null;
    if (key !== (t.hover ?? null)) { t.hover = key; draw(); }
    if (b) showTip(ev, [loc(b.floors > 1 ? "Ui.BuildingTipMany" : "Ui.BuildingTipOne", { name: b.label, rooms: b.rooms, floors: b.floors }), t.picked.has(b.id) ? loc("Ui.BuiltWithItsRoomsInside") : loc("Ui.ClickToBuildItWith")]);
    else if (sh) showTip(ev, [shipLabel(sh), t.picked.has(key) ? loc("Ui.ShipPickedTip") : loc("Ui.ClickToBuildShip")]); else hideTip();
  }
  function townUp() { const t = S.town;
    if (t.painting) { t.painting = false; if (t.paint && !t.paint.some(Boolean)) t.paint = null; t.picked = new Set(); townMake(); drawLeft(); draw(); return; }
    if (!t.drag) return; t.drag = null; if (t.part && (t.part.w < 8 || t.part.h < 8)) t.part = null; townSave(); drawLeft(); draw(); }
  /** Build the town map, or the part marked at full size. On the map the buildings picked are built first, each as a scene of its own with
   *  all its floors, and pinned. In a part they are built in place: their floors become levels of the part's scene, and you walk in at the door. */
  async function townBuild(full) {
    const t = S.town, T = t.T, name = (t.name || `${TOWN_SIZES[t.size].name} ${t.seed}`).trim(), R = full ? t.part : null;
    const list = T.buildings.filter(b => t.picked.has(b.id) && (!full || inPart(b, R)));
    const fleet = (T.ships ?? []).filter(sh => t.picked.has(shipKey(sh)) && (!full || (sh.x > R.x && sh.x < R.x + R.w && sh.y > R.y && sh.y < R.y + R.h))); // (a ship is moored in a part if her middle is in it)
    /** each picked ship in turn: the builder set up as that kind of ship (her own seed, so the same ship each time), then put back */
    const eachShip = async fn => {
      const keep = { ...S, opts: JSON.parse(JSON.stringify(S.opts)) }, town = S.town;
      S.town = null;
      try {
        for (const [i, sh] of fleet.entries()) { const r = RECIPES.find(x => x.opts?.ship === sh.kind); if (!r) continue;
          notify(loc("Ui.BuildingShipOf", { name: shipLabel(sh), i: i + 1, n: fleet.length }));
          S.seed = `${T.seed}-ship-${sh.id}`; await applyRecipe(r); S.opts.floor = 0; S.opts.shipHelm = true; S.opts.openBrowser = false; S.name = `${name} - ${shipLabel(sh)}`;
          await fn(sh);
        }
      } finally { Object.assign(S, keep); S.town = town; }
    };
    const each = async fn => { // set the builder up for each building in turn, then put it back as it was
      const keep = { ...S, opts: JSON.parse(JSON.stringify(S.opts)) }, town = S.town;
      S.town = null;
      try {
        for (const [i, b] of list.entries()) {
          notify(loc("Ui.BuildingOfWithItsRooms", { name: lower(b.label), i: i + 1, listCount: list.length }));
          S.opts = { ...S.opts, ...townBuildingOpts(b) }; S.seed = b.seed; S.levelState = {}; S.name = `${name} - ${b.label} ${b.id + 1}`;
          regenerate(true); S.preset = town.look; await applyPreset();
          await fn(b);
        }
      } finally { Object.assign(S, keep); S.town = town; }
    };
    if (full) {
      const h = await ctx.buildTown?.({ T, name: loc("Ui.XAt", { name, w: R.w, h: R.h, x: R.x, y: R.y }), R, links: [], cellPx: S.cellPx, full, inPlace: list.map(b => b.id),
        ships: fleet.map(sh => ({ id: sh.id, floors: RECIPES.find(x => x.opts?.ship === sh.kind)?.opts.floors ?? 1 })), night: !!t.night, market: !!t.market, ground: t.ground !== false });
      if (h?.place) { await each(async b => { try { await h.place(S, b); } catch (e) { console.error(e); notify(loc("Ui.CouldNotBeBuiltIn", { label: b.label, n: b.id + 1, message: e.message }), true); } });
        await eachShip(async sh => { try { await h.placeShip(S, sh); } catch (e) { console.error(e); notify(loc("Ui.ShipCouldNotBeBuilt", { label: shipLabel(sh), message: e.message }), true); } });
        await h.finish(); }
    } else {
      const links = [];
      if (list.length) await each(async b => { await ctx.build(S); links.push({ id: b.id, name: S.name, label: T.places?.find(p => p.id === b.id)?.text ?? `${b.label} ${b.id + 1}`, x: b.x + b.w / 2, y: b.y + b.h / 2 }); });
      if (fleet.length) await eachShip(async sh => { await ctx.build(S); links.push({ id: shipKey(sh), name: S.name, label: shipLabel(sh), x: sh.x, y: sh.y }); }); // (each ship a scene of her own, on open water, pinned where she lies)
      await ctx.buildTown?.({ T, name, R, links, cellPx: S.cellPx, full, night: !!t.night, market: !!t.market, ground: t.ground !== false });
    }
    drawLeft(); draw();
  }
  /** The toolbar over the town's map, in the style of the room view: the three tools, what to do with the one in use, and its buttons. */
  const TOWN_TOOLS = [["pick", loc("Ui.PickBuildings"), "fa-hand-pointer"], ["paint", loc("Ui.PaintQuarters"), "fa-paintbrush"], ["part", loc("Ui.MarkAPartToPlay"), "fa-vector-square"]];
  function drawTownHud() {
    const t = S.town, T = t.T, redraw = () => { drawLeft(); draw(); };
    const picked = T.buildings.filter(b => t.picked.has(b.id)), inside = t.part ? T.buildings.filter(b => inPart(b, t.part)) : [];
    const steps = (...l) => el("ol", { class: "ddmb-steplist" }, ...l.map(x => el("li", {}, x)));
    const zoom = el("span", { class: "ddmb-hudzoom" },
      el("button", { type: "button", title: loc("Ui.ZoomOut"), onclick: () => { S.zoom = Math.max(1, (S.zoom ?? 1) / 1.5); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-minus" })),
      el("button", { type: "button", title: loc("Ui.ShowTheWholeTown"), onclick: () => { S.zoom = 1; draw(); } }, loc("Ui.Fit")),
      el("button", { type: "button", title: loc("Ui.ZoomInScrollToMove"), onclick: () => { S.zoom = Math.min(6, (S.zoom ?? 1) * 1.5); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-plus" })));
    if (!townAdv() && t.mode === "paint") t.mode = "pick"; // (painting is in Advanced)
    const brushes = T.grand ? [...WARD_BRUSHES.map(([v, k, col]) => [v, WARD_KINDS[k].brush, WARD_KINDS[k].name, col]), [0, loc("Ui.RubOut"), null, null]] : TOWN_BRUSHES;
    if (T.grand && t.brush < 11 && t.brush !== 0) t.brush = 18;
    if (!T.grand && t.brush > 10 && t.brush < 21) t.brush = 2;
    const body = {
      pick: () => [
        steps(loc("Ui.ClickABuildingOnThe"),
          loc("Ui.ChooseTheLookOfTheir"),
          loc("Ui.BuildTheTownMapEach")),
        el("div", { class: "ddmb-hudrow" },
          el("span", { class: "ddmb-hudnote" }, t.picked.size ? `${t.picked.size} picked` : loc("Ui.NonePickedYet")),
          t.picked.size ? el("button", { type: "button", onclick: () => { t.picked = new Set(); townSave(); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }), ` ${loc("Ui.LetThemAllGo")}`) : null,
          el("label", { class: "ddmb-inline" }, `${loc("Ui.LookInside")} `, el("select", { onchange: e => { t.look = e.target.value; townSave(); } },
            el("optgroup", { label: loc("Ui.BuiltInThemes") }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: t.look === "t:" + p.id }, p.name))),
            S.userPresets.length ? el("optgroup", { label: loc("Ui.MyThemes") }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: t.look === "u:" + p.name }, p.name))) : null)))],
      paint: () => [
        T.grand ? steps(loc("Ui.PickABrushTheKind"), loc("Ui.DragOverTheWardsYou"), loc("Ui.LetGoTheCityIs"))
          : steps(loc("Ui.PickABrushWhatThat"), loc("Ui.DragOverTheMapThe"), loc("Ui.LetGoTheTownIs")),
        el("div", { class: "ddmb-hudrow" }, ...brushes.map(([v, a, sub, col]) => el("button", { type: "button", class: t.brush === v ? "on" : "", title: sub ?? loc("Ui.TakesThePaintingAway"), onclick: () => { t.brush = v; drawHud(); } },
          col ? el("i", { class: "ddmb-swatch", style: `background:${col}` }) : el("i", { class: "fa-solid fa-eraser" }), " " + a))),
        el("div", { class: "ddmb-hudrow" }, el("span", { class: "ddmb-hudnote" }, loc("Ui.Land.Row")),
          ...LAND_UI.map(([v, a, sub, col]) => el("button", { type: "button", class: t.brush === v ? "on" : "", title: sub, onclick: () => { t.brush = v; drawHud(); } },
            el("i", { class: "ddmb-swatch", style: `background:${col}` }), " " + a))),
        el("div", { class: "ddmb-hudrow" },
          el("label", { class: "ddmb-inline" }, `${loc("Ui.BrushSize")} `, el("input", { type: "range", min: 2, max: T.grand ? 40 : 20, step: 1, value: t.brushR, oninput: e => { t.brushR = Number(e.target.value); draw(); } })),
          t.paint ? el("button", { type: "button", onclick: () => { t.paint = null; t.picked = new Set(); townMake(); redraw(); } }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.ClearThePainting")}`) : null),
        el("div", { class: "ddmb-sub" }, loc("Ui.PaintingLaysTheTownOut"))],
      part: () => [
        steps(loc("Ui.DragABoxOverThe", { TOWN_MAX_PART }),
          loc("Ui.SwitchToPickBuildingsAnd"),
          loc("Ui.PressBuildThisPartA")),
        el("div", { class: "ddmb-hudrow" },
          el("span", { class: "ddmb-hudnote" }, t.part ? loc(inside.length === 1 ? "Ui.PartHudOne" : "Ui.PartHudMany", { w: t.part.w, h: t.part.h, fw: t.part.w * 5, fh: t.part.h * 5, n: inside.length, picked: inside.filter(b => t.picked.has(b.id)).length }) : loc("Ui.NoPartMarkedYet")),
          t.part ? el("button", { type: "button", onclick: () => { t.part = null; townSave(); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }), ` ${loc("Ui.Clear")}`) : null,
          t.part ? el("button", { type: "button", class: "on", onclick: () => townBuild(true) }, el("i", { class: "fa-solid fa-person-walking" }), ` ${loc("Ui.BuildThisPart")}`) : null)]
    }[t.mode]();
    hud.replaceChildren(
      el("div", { class: "ddmb-hudrow ddmb-hudtools" }, ...TOWN_TOOLS.filter(([k]) => townAdv() || k !== "paint").map(([k, a, icon]) => el("button", { type: "button", class: t.mode === k ? "on" : "", onclick: () => { t.mode = k; t.cursor = null; redraw(); } }, el("i", { class: `fa-solid ${icon}` }), " " + (T.grand && k === "paint" ? loc("Ui.PaintWards") : a))), zoom),
      ...body);
  }
  /** The town window's own left side: three steps (lay out the town, change it on the map, build), in the style of the building wizard. */
  // Simple or Advanced, as in the building maker (remembered)
  const townAdv = () => { try { return localStorage.getItem("ddmb.townAdv") === "1"; } catch (e) { return false; } };
  const setTownAdv = on => { try { localStorage.setItem("ddmb.townAdv", on ? "1" : "0"); } catch (e) {} const t = S.town; if (t && !on && t.mode === "paint") t.mode = "pick"; drawLeft(); draw(); };
  // Simple mode's settings: the water and the land together
  const TOWN_SETTINGS = [["inland", loc("Ui.Inland"), loc("Ui.FieldsAndRoadsAllRound"), "none", []], ["river", loc("Ui.OnARiver"), loc("Ui.ARiverThroughItWith"), "river", []], ["coast", loc("Ui.OnTheCoast"), loc("Ui.TheSeaAlongOneSide"), "coast", []],
    ["bay", loc("Ui.RoundABay"), loc("Ui.TheTownRoundAHarbour"), "bay", []], ["cliffs", loc("Ui.SeaAndCliffs"), loc("Ui.SqueezedBetweenTheSeaAnd"), "coast", ["cliffs"]], ["mountain", loc("Ui.UnderACliff"), loc("Ui.HighGroundAboveItA"), "none", ["cliffs"]]];
  const townSetting = t => TOWN_SETTINGS.find(([, , , w, l]) => w === t.water && l.length === t.land.length && l.every(k => t.land.includes(k)))?.[0] ?? null;
  const TOWN_STEPS = [["fa-map", loc("Ui.LayOut")], ["fa-paintbrush", loc("Ui.Change")], ["fa-hammer", loc("Ui.Build")]];
  const TOWN_TOOL_TEXT = { pick: loc("Ui.ClickBuildingsOnTheMap"), paint: loc("Ui.BrushAMarketARich"), part: loc("Ui.DragABoxRoundThe") };
  function drawTownApp() {
    const t = S.town; if (!t) return;
    root.classList.add("ddmb-wiz", "ddmb-town", "ddmb-townapp");
    drawHud();
    t.step ??= 0;
    const go = i => { t.step = i; drawLeft(); };
    const body = [townStepLayout, townStepChange, townStepBuild][t.step]();
    fill(left, el("div", { class: "wz" },
      el("header", { class: "wz-title" }, loc("Ui.TownAndCityBuilder")),
      el("div", { class: "ddmb-modes ddmb-simple" },
        el("button", { type: "button", class: townAdv() ? "" : "on", title: loc("Ui.JustTheMainChoicesSize"), onclick: () => setTownAdv(false) }, loc("Ui.Simple")),
        el("button", { type: "button", class: townAdv() ? "on" : "", title: loc("Ui.EverySettingShapeWallWater"), onclick: () => setTownAdv(true) }, loc("Ui.Advanced"))),
      el("div", { class: "wz-progress" }, ...TOWN_STEPS.map(([icon, label], i) => el("div", { class: "wz-pstep" + (i === t.step ? " active" : i < t.step ? " done" : ""), onclick: () => go(i) }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("label", {}, `${i + 1}. ${label}`)))),
      el("div", { class: "wz-body" }, ...body.filter(Boolean)),
      el("div", { class: "wz-foot" },
        el("button", { type: "button", disabled: t.step === 0, onclick: () => go(t.step - 1) }, loc("Ui.Back")),
        t.step < 2 ? el("button", { type: "button", class: "wz-next", onclick: () => go(t.step + 1) }, loc("Ui.Next")) : null)));
  }
  // (what the water means in a grand city: a harbour on the coast or the bay)
  const GRAND_WATER = { coast: [loc("Ui.Coast"), loc("Ui.AHarbourDocksPiersShips")], bay: [loc("Ui.Bay"), loc("Ui.TheCityRoundAHarbour")] };
  const townStepLayout = () => {
    const t = S.town, T = t.T;
    if (!townAdv()) return [
      wzHead(loc("Ui.LayOutTheTown")),
      el("div", { class: "wz-subheader" }, loc("Ui.ChooseItsSizeSettingAnd")),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Size")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SIZES).map(([k, v]) => tile(v.name, v.text, t.size === k, () => { if (t.size !== k) t.paint = null; t.size = k; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Setting")),
        el("div", { class: "wz-tiles" }, ...TOWN_SETTINGS.map(([k, a, b, w, l]) => tile(a, b, townSetting(t) === k, () => { t.water = w; t.land = [...l]; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Climate")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_CLIMATES).map(([v, [a, b]]) => tile(a, b, t.climate === v, () => { t.climate = v; townReset(); })))),
      el("button", { type: "button", class: "wz-big", onclick: () => { t.seed = randomSeed(); townReset(); } }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.NewTown")}`),
      T.grand ? el("div", { class: "ddmb-hint" }, loc("Ui.WardsHousesBuildingsWithRooms", { wardsCount: T.wards.length, housesCount: T.houses.length, buildingsCount: T.buildings.length })) : el("div", { class: "ddmb-hint" }, `${T.buildings.length} buildings.`)];
    const count = k => T.buildings.filter(b => b.type === k).length, kinds = Object.entries(TOWN_TYPES).map(([k, v]) => [count(k), v]).filter(([n]) => n);
    return [
      wzHead(loc("Ui.LayOutTheTown")),
      el("div", { class: "wz-subheader" }, loc("Ui.ChooseItsSizeShapeWall")),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Size")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SIZES).map(([k, v]) => tile(v.name, v.text, t.size === k, () => { if (t.size !== k) t.paint = null; t.size = k; townReset(); })))),
      T.grand ? null : el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Shape")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SHAPES).map(([k, [a, b]]) => tile(a, b, t.shape === k, () => { t.shape = k; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.TownWall")),
        el("div", { class: "wz-tiles" }, ...[["auto", loc("Ui.AsFits"), loc("Ui.ATownOrCityHas")], [true, loc("Ui.Wall"), loc("Ui.WithGatesAndTowers")], [false, loc("Ui.NoWall"), null]].map(([v, a, b]) => tile(a, b, t.walls === v, () => { t.walls = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Water")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_WATERS).filter(([v]) => !(T.grand && (v === "lake" || v === "island"))).map(([v, [a, b]]) => T.grand && GRAND_WATER[v] ? [v, GRAND_WATER[v]] : [v, [a, b]]).map(([v, [a, b]]) => tile(a, b, t.water === v, () => { t.water = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Climate")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_CLIMATES).map(([v, [a, b]]) => tile(a, b, t.climate === v, () => { t.climate = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.TheLandRoundItAny")),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_LAND).map(([v, [a, b]]) => tile(a, b, t.land.includes(v), () => { t.land = t.land.includes(v) ? t.land.filter(k => k !== v) : [...t.land, v]; townReset(); })))),
      T.grand ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Streets")),
        el("div", { class: "wz-tiles" }, ...[["organic", loc("Ui.Winding"), loc("Ui.EveryStreetCurvesOldCities")], ["mixed", loc("Ui.Mixed"), loc("Ui.WindingWithTheTradesWards")], ["grid", loc("Ui.Planned"), loc("Ui.EveryWardRuledInA")]].map(([v, a, b]) => tile(a, b, t.streets === v, () => { t.streets = v; townReset(); })))) : null,
      T.grand ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.HowCrowded")),
        el("div", { class: "wz-tiles" }, ...[["roomy", loc("Ui.Roomy"), loc("Ui.GardensBehindTheHousesGaps")], ["usual", loc("Ui.Usual"), null], ["packed", loc("Ui.Packed"), loc("Ui.HousesWallToWallRows")]].map(([v, a, b]) => tile(a, b, t.crowd === v, () => { t.crowd = v; townReset(); })))) : null,
      townMustPanel(),
      el("label", { class: "ddmb-inline" }, el("input", { type: "checkbox", checked: t.labels !== false, onchange: e => { t.labels = e.target.checked; townSave(); draw(); } }), ` ${loc("Ui.ShowTheNamesOfPlaces")}`),
      el("button", { type: "button", class: "wz-big", onclick: () => { t.seed = randomSeed(); townReset(); } }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.NewTown")}`),
      T.grand ? el("div", { class: "ddmb-hint" }, loc("Ui.WardsList", { n: T.wards.length, names: T.wards.map(w => w.name).join(", ") })) : el("div", { class: "ddmb-hint" }, loc("Ui.BuildingsList", { n: T.buildings.length, list: kinds.map(([n, v]) => countOf(n, v)).join(", ") }))
    ];
  };
  // the buildings every town made here has, and how many of each: any kind of building, your own kinds too
  const townMustPanel = () => {
    const t = S.town, must = townMust(t), kits = townKits();
    const kinds = [...Object.entries(TOWN_MUST).map(([k, v]) => [k, v.name]), ...[...kits].map(([k, n]) => [k, loc("Ui.Yours", { n })])];
    const set = (k, n) => { const m = { ...townMust(t) }; if (n > 0) m[k] = Math.min(8, n); else delete m[k]; t.must = m; townMake(); drawLeft(); draw(); };
    const miss = {}; for (const k of t.T?.missing ?? []) miss[k] = (miss[k] ?? 0) + 1;
    const name = k => TOWN_MUST[k]?.name ?? kits.get(k) ?? k;
    return el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.AlwaysHas")),
      el("div", { class: "ddmb-hint" }, loc("Ui.TheImportantBuildingsEveryTown")),
      el("div", { class: "ddmb-mustlist" }, ...kinds.map(([k, n]) => { const v = must[k] | 0;
        return el("div", { class: "ddmb-mustrow" + (v ? " on" : "") }, el("span", { class: "ddmb-mustname" }, n),
          el("button", { type: "button", disabled: !v, title: loc("Ui.OneFewer"), onclick: () => set(k, v - 1) }, "−"),
          el("span", { class: "ddmb-mustn" }, String(v)),
          el("button", { type: "button", disabled: v >= 8, title: loc("Ui.OneMore"), onclick: () => set(k, v + 1) }, "+")); })),
      Object.keys(miss).length ? el("div", { class: "ddmb-hint ddmb-warn" }, loc("Ui.NoRoomFor", { list: Object.entries(miss).map(([k, n]) => `${n} ${lower(name(k))}`).join(", ") })) : null,
      t.must ? el("button", { type: "button", onclick: () => { t.must = null; townMake(); drawLeft(); draw(); } }, loc("Ui.BackToTheUsualFor")) : null);
  };
  const townStepChange = () => {
    const t = S.town, T = t.T, picked = T.buildings.filter(b => t.picked.has(b.id));
    const state = { pick: t.picked.size ? `${t.picked.size} picked` : loc("Ui.NonePicked"), paint: t.paint ? loc("Ui.SomePainted") : loc("Ui.NothingPainted"), part: t.part ? loc("Ui.SquaresMarked", { w: t.part.w, h: t.part.h }) : loc("Ui.NoneMarked") };
    return [
      wzHead(loc("Ui.ChangeItOnTheMap")),
      el("div", { class: "wz-subheader" }, loc("Ui.AllOfThisIsOptional")),
      el("div", { class: "wz-list ddmb-townlist" }, ...TOWN_TOOLS.filter(([k]) => townAdv() || k !== "paint").map(([k, a, icon]) => el("div", { class: "wz-row" + (t.mode === k ? " selected" : ""), onclick: () => { t.mode = k; t.cursor = null; drawLeft(); draw(); } },
        el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })),
        el("div", { class: "ddmb-townrow" }, el("div", { class: "wz-rname" }, a), el("small", {}, `${TOWN_TOOL_TEXT[k]} (${state[k]})`)))))
    ];
  };
  const townStepBuild = () => {
    const t = S.town, T = t.T, picked = T.buildings.filter(b => t.picked.has(b.id)), inside = t.part ? T.buildings.filter(b => inPart(b, t.part)) : [];
    const pin = inside.filter(b => t.picked.has(b.id)).length;
    return [
      wzHead(loc("Ui.Build")),
      el("label", { class: "wz-field" }, loc("Ui.SceneName"), el("input", { type: "text", value: t.name, placeholder: `${TOWN_SIZES[t.size].name} ${t.seed}`, onchange: e => { t.name = e.target.value; townSave(); } })),
      picked.length ? el("label", { class: "wz-field" }, loc("Ui.LookInsideThePickedBuildings"), el("select", { onchange: e => { t.look = e.target.value; townSave(); } },
        el("optgroup", { label: loc("Ui.BuiltInThemes") }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: t.look === "t:" + p.id }, p.name))),
        S.userPresets.length ? el("optgroup", { label: loc("Ui.MyThemes") }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: t.look === "u:" + p.name }, p.name))) : null)) : null,
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.HowTheMapLooks")),
        el("label", { class: "ddmb-check", title: loc("Ui.MarketDayHint") }, el("input", { type: "checkbox", checked: !!t.market, onchange: e => { t.market = e.target.checked; townSave(); draw(); } }), ` ${loc("Ui.MarketDay")}`),
        el("label", { class: "ddmb-check", title: loc("Ui.NightHint") }, el("input", { type: "checkbox", checked: !!t.night, onchange: e => { t.night = e.target.checked; townSave(); draw(); } }), ` ${loc("Ui.Night")}`),
        el("label", { class: "ddmb-check", title: loc("Ui.GroundHeightHint") }, el("input", { type: "checkbox", checked: t.ground !== false, onchange: e => { t.ground = e.target.checked; townSave(); } }), ` ${loc("Ui.GroundHeight")}`)),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.TheWholeTownFromAbove")),
        el("div", { class: "ddmb-hint ddmb-townhint" }, t.picked.size ? loc(t.picked.size === 1 ? "Ui.WholeTownPickedOne" : "Ui.WholeTownPickedMany", { n: t.picked.size }) : loc("Ui.OneSceneOfTheWhole")),
        el("button", { type: "button", class: "wz-big", onclick: () => townBuild(false) }, el("i", { class: "fa-solid fa-map" }), ` ${loc("Ui.BuildTheTownMap")}`)),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.APartToPlayIn")),
        t.part ? el("div", { class: "ddmb-hint ddmb-townhint" }, loc(inside.length === 1 ? "Ui.PartSizeOne" : "Ui.PartSizeMany", { w: t.part.w, h: t.part.h, fw: t.part.w * 5, fh: t.part.h * 5, n: inside.length }) + " " + (pin ? loc(pin === 1 ? "Ui.PartPinnedOne" : "Ui.PartPinnedMany", { n: pin }) : loc("Ui.PartPickSome")))
          : el("div", { class: "ddmb-hint ddmb-townhint" }, loc("Ui.NoPartIsMarkedYet")),
        t.part ? el("button", { type: "button", class: "wz-big", onclick: () => townBuild(true) }, el("i", { class: "fa-solid fa-person-walking" }), ` ${loc("Ui.BuildThePart")}`)
          : el("button", { type: "button", class: "wz-big", onclick: () => { t.mode = "part"; t.step = 1; drawLeft(); draw(); } }, el("i", { class: "fa-solid fa-vector-square" }), ` ${loc("Ui.MarkAPart")}`))
    ];
  };
  const townPanel = () => []; // (the town has its own window now)
  // ---- Make your own by hand: a starting point whose rooms you list yourself ----
  const HAND_ROOMS = () => Object.entries(PURPOSES).filter(([k]) => k !== "stairwell" && k !== "hall").map(([k, v]) => [k, v.name]).sort((a, b) => a[1].localeCompare(b[1]));
  const handNew = () => ({ name: "", text: "", kind: "house", size: "medium", floors: 1, look: S.preset || ("t:" + (THEMES[0]?.id ?? "")),
    ground: [["parlor", "front", 1], ["kitchen", "near:parlor"], ["pantry", "near:kitchen"], ["bedroom", "back"]],
    upper: [["bedroom", "back", 1], ["bedroom", "any"], ["storage", "any"]], fillers: ["bedroom", "storage"], editing: null });
  const handFrom = st => { const b = st.kit.building, sz = Object.entries(SIZES).find(([, v]) => v[1] === st.opts.rooms)?.[0] ?? "medium";
    return { name: st.name, text: st.text, kind: st.opts.layout === "building" ? "building" : "house", size: sz, floors: st.opts.floors ?? 1, look: st.preset ?? "",
      ground: b.ground.map(e => [...e]), upper: b.upper.map(e => [...e]), fillers: [...b.fillers], editing: st.id, kitId: st.kit.id }; };
  async function saveHand() {
    const H = S.hand, name = H.name.trim().slice(0, 60);
    if (!name) { S.handMsg = loc("Ui.GiveItANameFirst"); return drawLeft(); }
    if (!H.ground.length) { S.handMsg = loc("Ui.ListAtLeastOneRoom"); return drawLeft(); }
    const id = H.kitId ?? ("my" + (name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "own") + Math.floor(hash01(name + Date.now()) * 1e4));
    const names = new Set(H.ground.map(e => e[0])), up = new Set(H.upper.map(e => e[0]));
    const fixNear = (list, have) => list.map(([n, w, big]) => [n, w?.startsWith("near:") && !have.has(w.slice(5)) ? "any" : w, big]); // a "next to" room that was taken out
    const { kit, problems } = cleanKit({ id, name, hand: true, building: { ground: fixNear(H.ground, names), upper: fixNear(H.upper, up), fillers: H.fillers.length ? H.fillers : [...names], upfill: H.upper.length ? [...new Set([...H.fillers.filter(n => up.has(n)), ...up])] : [] } });
    if (!kit) { S.handMsg = problems.join("\n"); return drawLeft(); }
    registerKit(kit);
    const v = SIZES[H.size] ?? SIZES.medium, opts = { layout: H.kind, buildingType: kit.id, rooms: v[1], cols: v[2], rows: v[3], floors: H.floors, basements: 0, roof: false, windows: "some" };
    const label = n => (PURPOSES[n]?.name ?? n).split(" / ")[0];
    const has = [...new Set([...H.ground, ...H.upper].map(e => label(e[0])))].slice(0, 6);
    const st = { id: H.editing ?? ("u:" + name), name, text: H.text.trim().slice(0, 160) || loc("Ui.YourOwnBuilding", { list: lower(has.slice(0, 4).join(", ")) }), opts, preset: H.look, belowTheme: "dungeon", kit, has, hand: true };
    saveStarts([...loadStarts().filter(x => x.id !== st.id && x.name !== name), st]);
    if (S.recipe === st.id) S.recipe = null; // built again from the new list when picked
    S.pick = st.id; S.hand = null; S.handMsg = "";
    notify(loc("Ui.WasSavedAsAStarting", { name })); drawLeft();
  }
  const handPanel = () => {
    const H = S.hand, rooms = HAND_ROOMS(), redraw = () => drawLeft();
    const roomSel = (val, set) => el("select", { onchange: e => { set(e.target.value); redraw(); } }, ...rooms.map(([k, n]) => el("option", { value: k, selected: k === val }, n)));
    const progRows = (list, floorName) => [
      ...list.map((e, i) => { const others = [...new Set(list.filter((_, j) => j !== i).map(x => x[0]))].filter(n => n !== e[0]);
        const wh = [["front", i === 0 && floorName === "ground" ? loc("Ui.ByTheFrontDoor") : loc("Ui.AtTheFront")], ["back", loc("Ui.AtTheBack")], ["any", loc("Ui.Anywhere")], ...others.map(n => ["near:" + n, loc("Ui.NextToThe", { name: lower((PURPOSES[n]?.name ?? n).split(" / ")[0]) })])];
        return el("div", { class: "ddmb-row ddmb-handrow" },
          roomSel(e[0], v => { e[0] = v; }),
          el("select", { title: loc("Ui.WhereInTheBuildingThis"), onchange: ev => { e[1] = ev.target.value; } }, ...wh.map(([k, t]) => el("option", { value: k, selected: k === (e[1] ?? "any") }, t))),
          el("label", { class: "ddmb-check", title: loc("Ui.AMainRoomIsMade") }, el("input", { type: "checkbox", checked: !!e[2], onchange: ev => { e[2] = ev.target.checked ? 1 : 0; } }), " big"),
          el("a", { title: loc("Ui.MoveUp"), class: i ? "" : "off", onclick: () => { if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; redraw(); } } }, el("i", { class: "fa-solid fa-arrow-up" })),
          el("a", { title: loc("Ui.TakeThisRoomOut"), onclick: () => { list.splice(i, 1); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }))); }),
      el("button", { type: "button", class: "wz-small", disabled: list.length >= 20, onclick: () => { list.push(["bedroom", "any"]); redraw(); } }, el("i", { class: "fa-solid fa-plus" }), ` ${loc("Ui.AddARoom")}`)];
    return [
      el("div", { class: "ddmb-hint" }, loc("Ui.SayWhichRoomsTheBuilding")),
      el("label", { class: "wz-field" }, loc("Ui.Name"), el("input", { type: "text", value: H.name, placeholder: loc("Ui.ForExampleBakery"), oninput: e => { H.name = e.target.value; } })),
      el("label", { class: "wz-field" }, loc("Ui.DescriptionOptional"), el("input", { type: "text", value: H.text, oninput: e => { H.text = e.target.value; } })),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.KindOfBuilding")),
        el("div", { class: "wz-tiles" }, tile(loc("Ui.House"), loc("Ui.RoomsOffAHallway"), H.kind === "house", () => { H.kind = "house"; redraw(); }, "fa-house"), tile(loc("Ui.Block"), loc("Ui.RoomsSideBySide"), H.kind === "building", () => { H.kind = "building"; redraw(); }, "fa-building"))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Size")),
        el("div", { class: "wz-tiles" }, ...SIZE_TILES.map(([k, v]) => tile(v[0], loc("Ui.AboutRooms2", { n: v[1] }), H.size === k, () => { H.size = k; redraw(); })))),
      el("div", { class: "wz-attrs" }, stepper(loc("Ui.FloorsAboveGround"), H.floors, 1, 12, n => { H.floors = n; redraw(); })),
      el("div", { class: "wz-glabel" }, loc("Ui.GroundFloor")),
      el("div", { class: "ddmb-hint" }, loc("Ui.TheFirstRoomIsThe")),
      ...progRows(H.ground, "ground"),
      H.floors > 1 ? el("div", { class: "wz-glabel" }, loc("Ui.UpperFloors")) : null,
      H.floors > 1 ? el("div", { class: "ddmb-hint" }, loc("Ui.EveryFloorAboveTheGround")) : null,
      ...(H.floors > 1 ? progRows(H.upper, "upper") : []),
      el("div", { class: "wz-glabel" }, loc("Ui.ExtraRooms")),
      el("div", { class: "ddmb-hint" }, loc("Ui.ABiggerBuildingHasMore")),
      el("div", { class: "ddmb-handfill" }, ...rooms.map(([k, n]) => el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: H.fillers.includes(k), onchange: e => { H.fillers = e.target.checked ? [...H.fillers, k] : H.fillers.filter(x => x !== k); } }), " ", n.split(" / ")[0]))),
      el("label", { class: "wz-field" }, loc("Ui.Look"), el("select", { onchange: e => { H.look = e.target.value; } },
        el("optgroup", { label: loc("Ui.BuiltInThemes") }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: H.look === "t:" + p.id }, p.name))),
        S.userPresets.length ? el("optgroup", { label: loc("Ui.MyThemes") }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: H.look === "u:" + p.name }, p.name))) : null)),
      el("button", { type: "button", class: "ddmb-build", onclick: saveHand }, el("i", { class: "fa-solid fa-floppy-disk" }), H.editing ? ` ${loc("Ui.SaveChanges")}` : ` ${loc("Ui.SaveAsAStartingPoint")}`),
      S.handMsg ? el("pre", { class: "ddmb-report" }, S.handMsg) : null
    ];
  };
  // ---- Simple: a short guided wizard ----
  const STEPS = [loc("Ui.PickAStartingPoint"), loc("Ui.SizeAndLevels"), loc("Ui.Look"), loc("Ui.Build")];
  const loadStarts = () => { try { return JSON.parse(localStorage.getItem("ddmb.starts") ?? "[]"); } catch (e) { return []; } };
  const saveStarts = list => { try { localStorage.setItem("ddmb.starts", JSON.stringify(list)); } catch (e) {} };
  const allStarts = () => [...RECIPES, ...loadStarts().map(x => ({ ...x, icon: "fa-star", mine: true }))];
  const RESET_KEYS = Object.keys(RECIPE_RESET);
  /** Make a new building of this kind: its settings, its rooms (through the building type) and the look of every level. */
  async function applyRecipe(r) {
    S.opts = { ...S.opts, ...RECIPE_RESET, ...r.opts, levels: { ...(r.opts.levels ?? {}) } };
    S.levelState = {}; S.preset = ""; S.recipe = r.id; S.step = 1;
    const dflt = [loc("Ui.GeneratedDungeon"), ...RECIPES.map(x => x.name)]; if (dflt.includes(S.name)) S.name = r.opts?.layout === "ship" ? r.name : loc("Ui.GeneratedDungeon"); // a ship is named after its kind (a name the user typed stays)
    save();
    regenerate(false);
    if (r.theme && !r.mine) { S.preset = "t:" + r.theme; await applyPreset(); }
    else if (r.mine && r.preset) { S.preset = r.preset; await applyPreset(); }
    const ps0 = S.opts.purposeSet, below = S.opts.basements ?? 0;
    for (let f = -1; f >= -below; f--) { // every level underground gets its own look
      switchLevel(f, S.opts.floor ?? 0); S.preset = "t:" + (r.belowTheme ?? "dungeon"); await applyPreset();
    }
    if (below) { S.opts.purposeSet = ps0; switchLevel(0, S.opts.floor ?? 0); }
    S.preset = r.mine ? (r.preset ?? "") : "t:" + (r.theme ?? "");
    drawLeft();
  }
  /** Delete one of your own starting points, and the theme it uses if no other starting point needs it (asked separately). */
  async function deleteStart(r) {
    if (!(await ctx.confirm?.(loc("Ui.DeleteYourStartingPointThis", { name: r.name }), loc("Ui.DeleteStartingPoint")))) return;
    const rest = loadStarts().filter(x => x.id !== r.id); saveStarts(rest);
    if (S.pick === r.id) S.pick = null;
    const theme = r.preset?.startsWith("u:") ? r.preset.slice(2) : null;
    if (theme && S.userPresets.some(p => p.name === theme) && !rest.some(x => x.preset === r.preset)
      && await ctx.confirm?.(loc("Ui.AlsoDeleteTheThemeThat", { theme }), loc("Ui.DeleteItsThemeToo"))) {
      try { await dropTheme(theme); } catch (e) { notify(loc("Ui.TheStartingPointWasDeleted"), true); }
    }
    notify(loc("Ui.Deleted", { name: r.name })); drawLeft();
  }
  const delBtn = (title, fn) => el("a", { class: "wz-del", title, onclick: ev => { ev.stopPropagation(); fn(); } }, el("i", { class: "fa-solid fa-trash" }));
  async function saveStart() {
    const name = await ctx.askName?.(loc("Ui.SaveStartingPoint"), ""); if (!name) return;
    const opts = {}; for (const k of [...RESET_KEYS, "rooms", "cols", "rows", "buildingType"]) if (S.opts[k] !== undefined) opts[k] = JSON.parse(JSON.stringify(S.opts[k]));
    opts.floor = 0;
    saveStarts([...loadStarts().filter(x => x.name !== name), { id: "u:" + name, name, text: loc("Ui.YourOwnStartingPoint"), opts, preset: S.preset || "", belowTheme: "dungeon" }]);
    notify(loc("Ui.WasSavedAsAStarting2", { name })); drawLeft();
  }
  const SIZE_TILES = Object.entries(SIZES);
  const tile = (title, sub, on, onclick, icon, extra = "") => el("button", { type: "button", class: `wz-tile${on ? " on" : ""} ${extra}`, onclick }, icon ? el("i", { class: `fa-solid ${icon}` }) : null, el("b", {}, title), sub ? el("span", {}, sub) : null);
  const wzHead = t => el("div", { class: "wz-header" }, el("span", {}, t));
  const wzSub = t => el("div", { class: "wz-subheader" }, el("span", {}, t));
  const stepper = (label, value, min, max, set, note) => el("div", { class: "wz-attr" },
    el("div", { class: "wz-attr-name" }, el("label", {}, label)),
    el("div", { class: "wz-attr-value" }, String(value)),
    el("div", { class: "wz-attr-buttons" },
      el("a", { class: value <= min ? "off" : "", title: loc("Ui.Fewer"), onclick: () => value > min && set(value - 1) }, el("i", { class: "fa-solid fa-square-minus" })),
      el("a", { class: value >= max ? "off" : "", title: loc("Ui.More"), onclick: () => value < max && set(value + 1) }, el("i", { class: "fa-solid fa-square-plus" }))),
    note ? el("div", { class: "wz-attr-note" }, note) : null);
  const setFloors = n => { const cur = S.opts.floor ?? 0; S.opts.floors = n; switchLevel(Math.min(cur, n - 1), cur); };
  const setBelow = n => { const cur = S.opts.floor ?? 0; S.opts.basements = n; switchLevel(Math.max(cur, -n), cur); };

  const stepCards = () => {
    if (S.town) return [wzHead(loc("Ui.MakeATownOrCity")), el("button", { type: "button", class: "wz-small", onclick: townClose }, el("i", { class: "fa-solid fa-arrow-left" }), ` ${loc("Ui.BackToStartingPoints")}`), ...townPanel()];
    if (S.hand) return [wzHead(S.hand.editing ? loc("Ui.ChangeYourBuilding") : loc("Ui.MakeYourOwnByHand")), el("button", { type: "button", class: "wz-small", onclick: () => { S.hand = null; S.handMsg = ""; drawLeft(); } }, el("i", { class: "fa-solid fa-arrow-left" }), ` ${loc("Ui.BackToStartingPoints")}`), ...handPanel()];
    if (S.aiOpen) return [wzHead(loc("Ui.DesignWithAI")), el("button", { type: "button", class: "wz-small", onclick: () => { S.aiOpen = false; drawLeft(); } }, el("i", { class: "fa-solid fa-arrow-left" }), ` ${loc("Ui.BackToStartingPoints")}`), ...aiPanel()];
    const list = allStarts(), sel = list.find(x => x.id === (S.pick ?? S.recipe)) ?? null;
    return [
      wzHead(loc("Ui.PickAStartingPoint")),
      wzSub(loc("Ui.ItDecidesWhichRoomsThe")),
      el("div", { class: "wz-pick" },
        el("div", { class: "wz-list" }, el("div", { class: "wz-row", onclick: () => { S.aiOpen = true; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-wand-magic-sparkles" })), el("div", { class: "wz-rname" }, loc("Ui.DesignWithAI2"))), el("div", { class: "wz-row", onclick: () => { S.hand = handNew(); S.handMsg = ""; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-pen-ruler" })), el("div", { class: "wz-rname" }, loc("Ui.MakeYourOwnByHand2"))), el("div", { class: "wz-row", onclick: () => (ctx.openTown ? ctx.openTown() : townOpen()) }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-city" })), el("div", { class: "wz-rname" }, loc("Ui.MakeATownOrCity2"))), ...(() => { const row = r => el("div", { class: "wz-row" + (sel?.id === r.id ? " selected" : ""), onclick: () => { S.pick = r.id; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${r.icon ?? "fa-star"}` })), el("div", { class: "wz-rname" }, r.name), r.mine ? delBtn(loc("Ui.DeleteThisStartingPoint"), () => deleteStart(r)) : null);
          const own = list.filter(r => r.mine);
          return [...list.filter(r => !r.mine).map(row), own.length ? el("div", { class: "wz-glabel wz-listhead" }, loc("Ui.MyStartingPoints")) : null, ...own.map(row)]; })()),
        el("div", { class: "wz-detail" }, sel ? [
          el("div", { class: "wz-dhead" }, el("div", { class: "wz-ico big" }, el("i", { class: `fa-solid ${sel.icon ?? "fa-star"}` })), el("div", { class: "wz-dname" }, sel.name)),
          el("div", { class: "wz-dbody" },
            el("p", {}, sel.text),
            sel.has ? el("div", { class: "wz-chips" }, ...sel.has.map(h => el("span", { class: "wz-chip" }, h))) : null,
            el("div", { class: "wz-facts" }, ...(() => { const o = { ...RECIPE_RESET, ...sel.opts }, lay = o.layout === "dungeon" ? "dungeon" : "building";
              if (o.layout === "ship") return [loc("Ui.ShipDecks", { n: (o.floors ?? 1) + (o.basements ?? 0) })].map(x => el("span", {}, x));
              return [`${o.rooms} rooms`, lay === "building" ? loc(o.floors > 1 ? "Ui.FloorsMany" : "Ui.FloorsOne", { n: o.floors }) : null, o.basements ? loc(o.basements > 1 ? "Ui.LevelsUnderMany" : "Ui.LevelsUnderOne", { n: o.basements }) : null, o.roof ? loc("Ui.RoofTag") : null].filter(Boolean).map(x => el("span", {}, x)); })()),
            sel.mine && sel.hand && sel.kit ? el("button", { type: "button", class: "wz-small", onclick: () => { S.hand = handFrom(sel); S.handMsg = ""; drawLeft(); } }, el("i", { class: "fa-solid fa-pen" }), ` ${loc("Ui.ChangeItsRooms")}`) : null,
            sel.mine ? el("button", { type: "button", class: "wz-small", onclick: () => deleteStart(sel) }, el("i", { class: "fa-solid fa-trash" }), ` ${loc("Ui.DeleteThisStartingPoint")}`) : null)
        ] : el("div", { class: "wz-empty" }, loc("Ui.ChooseAStartingPointFrom"))))
    ];
  };
  /** a ship's own choices: its wheel steers it, and it is fitted out for battle */
  const shipChecks = cls => el("div", { class: "wz-group" },
    el("label", { class: cls, title: loc("Ui.ShipHelmHint") }, el("input", { type: "checkbox", checked: S.opts.shipHelm !== false, onchange: e => { S.opts.shipHelm = e.target.checked; save(); } }), ` ${loc("Ui.ShipHelm")}`),
    el("label", { class: cls, title: loc("Ui.ShipCombatHint") }, el("input", { type: "checkbox", checked: !!S.opts.shipCombat, onchange: e => { S.opts.shipCombat = e.target.checked; save(); regenerate(true); drawLeft(); } }), ` ${loc("Ui.ShipCombat")}`));
  const stepSize = () => {
    const lay = S.opts.layout, building = lay === "house" || lay === "building", under = S.opts.basements ?? 0;
    if (lay === "ship") { // a ship's size is its kind: the decks come with it
      const ships = RECIPES.filter(r => r.opts?.layout === "ship");
      return [wzHead(loc("Ui.SizeAndLevels")), wzSub(loc("Ui.ShipSize")), levelTabs(),
        el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Ship")),
          el("div", { class: "wz-tiles" }, ...ships.map(r => tile(r.name, loc("Ui.ShipDecks", { n: (r.opts.floors ?? 1) + (r.opts.basements ?? 0) }), S.opts.ship === r.opts.ship, async () => { if (S.opts.ship !== r.opts.ship) await applyRecipe(r); drawLeft(); }, r.icon)))),
        shipChecks("wz-check")];
    }
    return [
      wzHead(loc("Ui.SizeAndLevels")),
      wzSub(loc("Ui.HowBigIsItAnd")),
      levelTabs(),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Size")),
        el("div", { class: "wz-tiles" }, ...SIZE_TILES.map(([k, v]) => tile(v[0], loc("Ui.AboutRooms2", { n: v[1] }), sizeNow() === k, () => { S.opts.rooms = v[1]; S.opts.cols = v[2]; S.opts.rows = v[3]; save(); regenerate(true); drawLeft(); })),
          sizeNow() === "custom" ? tile(loc("Ui.Custom"), `${S.opts.rooms} rooms`, true, () => {}) : null)),
      el("div", { class: "wz-attrs" },
        building ? stepper(loc("Ui.FloorsAboveGround"), S.opts.floors ?? 1, 1, 12, setFloors, (S.opts.floors ?? 1) > 3 ? loc("Ui.ATower") : null) : null,
        stepper(building ? loc("Ui.LevelsUnderneath") : loc("Ui.LevelsBelowTheFirst"), under, 0, 10, setBelow, under >= 3 ? loc("Ui.ADungeon") : under ? loc("Ui.ACellar") : null)),
      under ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.UnderneathIs")),
        el("div", { class: "wz-tiles" }, tile(loc("Ui.RoomsAndHallways"), null, S.opts.basementType !== "cave", () => { S.opts.basementType = "dungeon"; save(); regenerate(true); drawLeft(); }, "fa-dungeon"), tile(loc("Ui.Caves"), null, S.opts.basementType === "cave", () => { S.opts.basementType = "cave"; save(); regenerate(true); drawLeft(); }, "fa-mountain"))) : null,
      building ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Roof")),
        el("div", { class: "wz-tiles" }, tile(loc("Ui.NoRoof"), null, !S.opts.roof, () => { S.opts.roof = false; save(); drawLeft(); }, "fa-ban"),
          ...Object.entries(ROOF_STYLES).map(([k, v]) => tile(v, null, !!S.opts.roof && (S.opts.roofStyle ?? "shingle") === k, () => { S.opts.roof = true; S.opts.roofStyle = k; save(); drawLeft(); }, "fa-house-chimney")),
          S.opts.roof ? tile(loc("Ui.Chimneys"), loc("Ui.OverFireplaces"), S.opts.chimneys !== false, () => { S.opts.chimneys = S.opts.chimneys === false; save(); drawLeft(); }, "fa-smog") : null)) : null,
      building ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.Windows")),
        el("div", { class: "wz-tiles" }, ...Object.entries(WINDOW_LEVELS).map(([k, v]) => tile(v, k === "none" ? null : k === "few" ? loc("Ui.OneOrTwoARoom") : k === "some" ? loc("Ui.EveryFewSquares") : loc("Ui.CloseTogether"), (S.opts.windows ?? "none") === k, () => { S.opts.windows = k; save(); regenerate(true); drawLeft(); }, k === "none" ? "fa-ban" : "fa-window-maximize")))) : null
    ];
  };
  const levelTabs = () => ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0) ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, loc("Ui.LevelShownInThePreview")),
    el("div", { class: "wz-tiles wz-levels" }, ...Array.from({ length: (S.opts.floors ?? 1) + (S.opts.basements ?? 0) }, (_, k) => { const f = k - (S.opts.basements ?? 0); return tile(levelName(f), null, (S.opts.floor ?? 0) === f, () => switchLevel(f), null, "sm"); }).reverse())) : null;
  const stepLook = () => {
    const mine = S.userPresets;
    return [
      wzHead(loc("Ui.Look")),
      levelTabs(),
      wzSub(loc("Ui.NotWhatYouPicturedNew")),
      el("button", { type: "button", class: "wz-big", onclick: () => regenerate(false) }, el("i", { class: "fa-solid fa-dice" }), ` ${loc("Ui.NewBuilding")}`),
      el("div", { class: "wz-glabel", style: "margin-top:8px" }, loc("Ui.ThemeOfThisLevel", { level: levelName(S.opts.floor ?? 0) })),
      el("div", { class: "wz-themes" }, ...THEMES.map(t => el("div", { class: "wz-row" + (S.preset === "t:" + t.id ? " selected" : ""), onclick: async () => { S.preset = "t:" + t.id; await applyPreset(); drawLeft(); } }, el("div", { class: "wz-rname" }, t.name))),
        ...mine.map(t => el("div", { class: "wz-row" + (S.preset === "u:" + t.name ? " selected" : ""), onclick: async () => { S.preset = "u:" + t.name; await applyPreset(); drawLeft(); } }, el("div", { class: "wz-rname" }, t.name, " ", el("i", { class: "fa-solid fa-star" })), delBtn(loc("Ui.DeleteThisTheme"), () => deletePreset(t.name)))))
    ];
  };
  const stepBuild = () => {
    const r = allStarts().find(x => x.id === S.recipe), fl = S.opts.floors ?? 1, bs = S.opts.basements ?? 0;
    const row = (icon, a, b) => el("div", { class: "wz-srow" }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("div", { class: "wz-stext" }, el("div", {}, a), el("small", {}, b)));
    return [
      wzHead(loc("Ui.Build")),
      wzSub(loc("Ui.CheckTheSummaryNameThe")),
      el("div", { class: "wz-summary" },
        row(r?.icon ?? "fa-house", r?.name ?? loc("Ui.YourBuilding"), loc("Ui.RoomsOnThisLevel", { roomsCount: S.L.rooms.length })),
        S.opts.layout === "ship" ? row("fa-layer-group", loc("Ui.ShipDecks", { n: fl + bs }), Array.from({ length: fl + bs }, (_, i) => levelName(fl - 1 - i)).join(", ")) : row("fa-layer-group", loc(fl > 1 ? "Ui.FloorsAboveMany" : "Ui.FloorsAboveOne", { n: fl }), bs ? loc(bs > 1 ? "Ui.LevelsUnderMany" : "Ui.LevelsUnderOne", { n: bs }) : loc("Ui.NoLevelsUnderneath")),
        S.opts.layout === "ship" ? null : row("fa-house-chimney", S.opts.roof ? `${ROOF_STYLES[S.opts.roofStyle ?? "shingle"]} roof` : loc("Ui.NoRoof"), S.opts.roof ? loc("Ui.AddedAsItsOwnLevel") : ""),
        S.opts.layout === "house" || S.opts.layout === "building" ? row("fa-window-maximize", (S.opts.windows ?? "none") === "none" ? loc("Ui.NoWindows") : `${WINDOW_LEVELS[S.opts.windows]} windows`, (S.opts.windows ?? "none") === "none" ? "" : loc("Ui.InTheOutsideWallsAbove")) : null),
      ...extras("wz-check"),
      el("label", { class: "wz-field" }, loc("Ui.SceneName"), el("input", { type: "text", value: S.name, onchange: e => { S.name = e.target.value || loc("Ui.GeneratedDungeon"); } })),
      el("label", { class: "wz-check", title: loc("Ui.NeedsBaileywikiMassEditLinks2") }, el("input", { type: "checkbox", checked: S.opts.linkBuilding !== false, onchange: e => { S.opts.linkBuilding = e.target.checked; save(); } }), ` ${loc("Ui.LinkTheBuildingAndAdd")}`),
      el("button", { type: "button", class: "wz-small", title: loc("Ui.OpenThisBuildingInThe"), onclick: () => { S.simple = false; try { localStorage.setItem("ddmb.simple", "0"); } catch (e) {} drawLeft(); } }, el("i", { class: "fa-solid fa-sliders" }), ` ${loc("Ui.FineTuneItInAdvanced")}`)
    ];
  };
  const WZ_STEPS = [["fa-flag", loc("Ui.Start")], ["fa-ruler-combined", loc("Ui.Size")], ["fa-palette", loc("Ui.Look")], ["fa-hammer", loc("Ui.Build")]];
  const secSimple = () => {
    S.step ??= 0; if (S.step < 0 || S.step >= STEPS.length) S.step = 0;
    if (S.town) S.step = 0; // (the town has its own buttons)
    const body = [stepCards, stepSize, stepLook, stepBuild][S.step](), last = S.step === STEPS.length - 1;
    const next = async () => { if (S.step === 0) { const id = S.pick ?? S.recipe, r = allStarts().find(x => x.id === id); if (!r) return; if (r.id !== S.recipe) { await applyRecipe(r); return; } } S.step++; drawLeft(); };
    return [el("div", { class: "wz" },
      el("header", { class: "wz-title" }, loc("Ui.BuildingWizard")),
      S.town ? null : el("div", { class: "wz-progress" }, ...WZ_STEPS.map(([icon, label], i) => el("div", { class: "wz-pstep" + (i === S.step ? " active" : i < S.step ? " done" : ""), title: STEPS[i], onclick: () => { if (i === 0 || S.recipe) { S.step = i; drawLeft(); } } }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("label", {}, label)))),
      el("div", { class: "wz-body" }, ...body.filter(Boolean)),
      S.town ? null : el("div", { class: "wz-foot" },
        el("button", { type: "button", disabled: S.step === 0, onclick: () => { S.step--; drawLeft(); } }, loc("Ui.Back")),
        last ? el("button", { type: "button", class: "wz-finish", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), ` ${loc("Ui.BuildScene")}`)
          : el("button", { type: "button", class: "wz-next", disabled: S.step === 0 && (!(S.pick ?? S.recipe) || !!S.town), onclick: next }, loc("Ui.Next"))))];
  };
  function drawLeft() {
    if (ctx.townOnly) return drawTownApp();
    if (!S.simple && S.town) { S.town = null; draw(); } // the town is made in Simple mode only
    const adv = !S.simple; if (!TABS.some(t => t[0] === S.tab)) S.tab = "layout";
    root.classList.toggle("ddmb-wiz", !!S.simple); root.classList.toggle("ddmb-town", !!S.town); drawHud();
    const sections = { layout: secLayout, levels: secLevels, doors: secDoors, look: secLook, fill: secFill, packs: aiPanel, build: secBuild };
    fill(left,
      el("div", { class: "ddmb-modes ddmb-simple" },
        el("button", { type: "button", class: S.simple ? "on" : "", title: loc("Ui.JustTheMainChoices"), onclick: () => { S.simple = true; try { localStorage.setItem("ddmb.simple", "1"); } catch (e) {} drawLeft(); } }, loc("Ui.Simple")),
        el("button", { type: "button", class: S.simple ? "" : "on", title: loc("Ui.EverySetting"), onclick: () => { S.simple = false; try { localStorage.setItem("ddmb.simple", "0"); } catch (e) {} drawLeft(); } }, loc("Ui.Advanced"))),
      adv ? el("div", { class: "ddmb-tabs" }, ...TABS.map(([k, v]) => el("button", { type: "button", class: S.tab === k ? "on" : "", onclick: () => { S.tab = k; drawLeft(); } }, v))) : null,
      ...(adv ? sections[S.tab](adv) : secSimple()));
  }

  drawLegend();
  regenerate(true);
  if (ctx.townOnly) townOpen();
  ctx.presets?.load().then(list => { S.userPresets = list ?? []; for (const p of S.userPresets) if (p.kit) registerKit(p.kit); drawLeft(); }).catch(() => {});
  loadProfiles();
  return { state: S, destroy() { thumbs.clear(); window.removeEventListener("keydown", onKey); } };
}
