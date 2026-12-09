/**
 * The Map Builder window, as plain DOM.
 * ctx = {
 *   pick(what, done)   open an asset picker; `what` is "floor" | "wall" | "prop"; call done(payload)
 *   thumbUrl(payload)  URL of a small picture for a picked asset
 *   build(state)       make the scene (returns a promise)
 *   storage            optional { get, set }
 * }
 */
import { ROOF_STYLES } from "./bake.js";
import { PURPOSES, PURPOSE_SETS, STAIR_TYPES } from "./rooms.js";
import { registerKit, cleanKit, makePlan, buildLayout, baseOf, doorKey, rollDoor, rollDoors, LEVEL_LAYOUTS, SLOT_KINDS, ROLE_KINDS, hash01, ROOM_SHAPES, HALL_STYLES, FOOTPRINTS, BUILDING_TYPES, CUSTOM_SHAPE, CUSTOM_HALL, WINDOW_LEVELS, ownBox, wallKey, moveWall } from "./layout.js";
import { slotFill, placeSlot, slotSize, setPackProfiles, pxPerSquareOf } from "./build.js";
import { buildBundle, parseAnswer, applyAnswer, reportText, PACK_DEFAULT, profileOf, BUNDLE_SIZES, guessGroups } from "./aipack.js";
import { shapePoly, boundsOf, selfIntersects, segDist, pointInPoly, r2 } from "./geom.js";
import { drawDoor, drawWindow } from "./bake.js";
import { RECIPES, RECIPE_RESET } from "./recipes.js";
import { paintCity, WARD_BRUSHES, WARD_KINDS } from "./city.js";
import { makeTown, TOWN_SIZES, TOWN_TYPES, TOWN_MUST, TOWN_SHAPES, TOWN_CLIMATES, TOWN_WATERS, TOWN_LAND, TOWN_PAL, townDefaults, buildingAt, townBuildingOpts } from "./town.js";
import { BUILTIN, THEMES, resolveBuiltin, resolveTheme } from "./presets.js";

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
const KIND_HELP = {
  ...Object.fromEntries(ROLE_KINDS.map(k => [k, "Furniture placed to suit what the room is for."])),
  wall: "Furniture and objects that stand against a wall.",
  stairs: "A spot kept for stairs, against a wall of one of the biggest rooms.",
  corner: "Objects tucked into the corners of a room.",
  centre: "One large object in the middle of a room, such as a table or an altar.",
  scatter: "Small things spread over the floor, such as bones or chairs.",
  corridor: "Things along the middle of a corridor, such as torches or rubble."
};
const SIDE = { N: "north", S: "south", W: "west", E: "east" };
const DOOR_NAMES = ["Door", "Locked door", "Secret door", "Open archway", "Opening"];
const DOOR_HELP = [
  "A normal wooden door. Players can open it.",
  "A locked door. Players cannot open it until a GM unlocks it.",
  "A secret door. It looks like wall and is hidden from players.",
  "An open archway. No door and no wall, so everyone can walk through.",
  "A plain opening in the wall, with no door and no frame. Everyone can walk through."
];
const DOOR_BRUSH = [
  [0, "fa-door-closed", "Door", "A normal door"], [1, "fa-lock", "Locked", "A locked door"], [2, "fa-user-secret", "Secret", "A secret door that looks like wall"],
  [3, "fa-archway", "Archway", "An open archway"], [4, "fa-door-open", "Opening", "A plain opening"], ["wall", "fa-trash", "Wall", "Wall a door you added back up"]
];
const BUILD_ONLY = new Set(["corridor", "stairs"]); // settings that change the build but not the plan

export function mountBuilder(root, ctx) {
  const store = ctx.storage ?? { get: () => null, set: () => {} };
  const S = {
    seed: randomSeed(),
    simple: (() => { try { return localStorage.getItem("ddmb.simple") !== "0"; } catch (e) { return true; } })(),
    opts: { cols: 40, rows: 30, rooms: 8, minRoom: 4, maxRoom: 9, corridor: 1, loops: 0.2, stairs: 2, shapes: "mixed", hall: "mixed", windows: "some" },
    wallShadow: 1.6, wallThick: 0.3, doorFx: { animated: true, type: "swing", duration: 500 },
    doorOpts: { locked: 15, secret: 5, hallSecret: null }, doorBrush: 0, ghost: null, hoverDoor: null, doorStates: [], doorOv: {}, userPresets: [], preset: "", items: null, packProfiles: {}, aiBrief: "", aiPacks: null, aiAnswer: "", aiReport: "", aiOpen: false,
    plan: null, L: null, hist: [],
    look: { room: null, corridor: null, wall: null }, over: { rooms: {}, corridors: {} }, basics: [],
    assigns: [], slotOv: {}, custom: [], scope: "*", name: "Generated Dungeon", cellPx: 100, selected: null,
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
      el("div", { class: "ddmb-hint" }, `You are on ${f < 0 ? "Basement" + (f < -1 ? " " + -f : "") : "Floor " + (f + 1)}. Choose what this level is. The theme you apply is kept for this level only; the settings further down belong to the ground floor.`),
      el("button", { type: "button", title: "Make a different arrangement of rooms for this level only. Other levels stay; a level based on this one follows it and the stairs are lined up again.", onclick: () => { pushHist(); S.opts.levelSalt = { ...(S.opts.levelSalt ?? {}), [f]: (S.opts.levelSalt?.[f] | 0) + 1 }; save(); regenerate(true); drawLeft(); } }, el("i", { class: "fa-solid fa-dice" }), " Reroll this level's layout"),
      el("label", { class: "ddmb-num" }, "This level is a", el("select", { onchange: e => setLevelCfg(f, { layout: e.target.value, type: undefined }) }, ...LEVEL_LAYOUTS.map(([k, v]) => el("option", { value: k, selected: kind === k }, v)))),
      el("label", { class: "ddmb-num" }, eff === "house" || eff === "building" ? "Kind of building" : "Kind of rooms", el("select", { onchange: e => setLevelCfg(f, { type: e.target.value }) }, ...types.map(([k, v]) => el("option", { value: k, selected: cur === k }, v)))),
      baseControls(f, c));
  }
  const levelName = k => (k < 0 ? (k === -1 ? "Basement" : `Basement ${-k}`) : k === 0 ? "Ground floor" : `Floor ${k + 1}`);
  /** Base this level on another one, so the two fit together: its outline, its rooms and walls, the place of its stairs. */
  function baseControls(f, c) {
    const others = []; for (let k = -(S.opts.basements ?? 0); k < (S.opts.floors ?? 1); k++) if (k !== f) others.push(k);
    const b = baseOf(S.opts, f), bc = c.base ?? {}, set = patch => setLevelCfg(f, { base: { ...bc, ...patch } });
    return el("div", { class: "ddmb-base" },
      el("div", { class: "ddmb-sub" }, "Base this level on another"),
      el("label", { class: "ddmb-num" }, "Based on", el("select", { title: "The level this one is made to fit. Stairs, outline and walls are matched to it.", onchange: e => set({ from: e.target.value === "none" ? "none" : Number(e.target.value) }) },
        el("option", { value: "none", selected: !b }, "Nothing (its own layout)"), ...others.map(k => el("option", { value: k, selected: b?.from === k }, levelName(k))))),
      b ? el("div", { class: "ddmb-checks" },
        el("label", { class: "ddmb-check", title: "Rooms stay inside the area the other level covers, like a basement under a house." }, el("input", { type: "checkbox", checked: b.outline, disabled: b.walls, onchange: e => set({ outline: e.target.checked }) }), " Fit inside its outline"),
        el("label", { class: "ddmb-check", title: "Use the same rooms and walls. Only what is inside the rooms is different." }, el("input", { type: "checkbox", checked: b.walls, onchange: e => set({ walls: e.target.checked }) }), " Copy its rooms and walls"),
        el("label", { class: "ddmb-check", title: "Stairs stand exactly where the stairs of the neighbouring level end. Only works for the level directly above or below." }, el("input", { type: "checkbox", checked: b.stairs && Math.abs(f - b.from) === 1, disabled: Math.abs(f - b.from) !== 1, onchange: e => set({ stairs: e.target.checked }) }), " Line up the stairs")) : null);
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
        return notify(`Room ${S.plan.rooms.length} added. Use the Corridors tool to connect it.`);
      }
    }
    notify("There is no space for a room there. Rooms need a free square around them.", true);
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
    if (i >= 0) { removeLink(i); return notify(`Removed the corridor between room ${a + 1} and room ${b + 1}.`); }
    const A = S.plan.rooms[a], B = S.plan.rooms[b], k = `${S.seed}:link:${a}-${b}:${S.plan.links.length}`;
    const inn = (r, ax, len, u) => r[ax] + 1 + Math.floor(hash01(k + u) * Math.max(1, len - 2));
    pushHist();
    S.plan.links.push({ a, b, h: hash01(k + "h") < 0.5, p: { x: inn(A, "x", A.w, "px"), y: inn(A, "y", A.h, "py") }, q: { x: inn(B, "x", B.w, "qx"), y: inn(B, "y", B.h, "qy") } });
    rebuild();
    notify(`Connected room ${a + 1} and room ${b + 1}.`);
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
    status.textContent = `${L.rooms.length} rooms, ${L.doors.length} doors, ${L.walls.length} wall runs, ${L.slots.length + S.custom.length} object points. Seed: ${S.seed}.`;
  }

  function drawLegend() {
    legend.replaceChildren(
      ...Object.keys(SLOT_KINDS).filter(k => !ROLE_KINDS.includes(k)).map(k => el("span", { class: "ddmb-lg", title: KIND_HELP[k] }, el("i", { style: `background:${KIND_COLOR[k]}` }), SLOT_KINDS[k])),
      el("span", { class: "ddmb-lg", title: KIND_HELP.bed }, el("i", { style: "background:#ff9d4a" }), "Room furniture"),
      el("span", { class: "ddmb-lg", title: "An object point you changed yourself" }, el("i", { class: "ring" }), "Changed by you"),
      el("span", { class: "ddmb-lg", title: "Hover a point or door for details. Click a point to change it." }, "Hover for details"));
  }

  // ---------------------------------------------------------------- tools
  const MODES = [
    ["inspect", "fa-hand-pointer", "Fill & edit points", "Click a room or corridor to pick it. Hover a point or door to see what it is. Click a point to change its object. Doors have their own tool."],
    ["rooms", "fa-vector-square", "Rooms", "Drag a room to move it. Drag its yellow handles (or edges) to resize it. Use Add room, then click an empty spot, to add one."],
    ["links", "fa-diagram-project", "Corridors", "Click one room, then another, to connect them (or to remove the corridor between them). Click a corridor to flip its bend or remove it."],
    ["doors", "fa-door-closed", "Doors", "Choose a kind of door below, then click a doorway to change it, or click a wall between two spaces to add one. Shift-click a doorway to step through the kinds."],
    ["add", "fa-location-dot", "Add object", "Click anywhere on a floor to choose an object and put it there. Hold Shift for fine placement."]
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
        el("button", { type: "button", class: S.addArmed ? "on" : "", onclick: () => { S.addArmed = !S.addArmed; drawTools(); } }, el("i", { class: "fa-solid fa-plus" }), S.addArmed ? " Click an empty spot…" : " Add room"),
        el("button", { type: "button", disabled: typeof S.scope !== "number", onclick: () => deleteRoom(S.scope) }, el("i", { class: "fa-solid fa-trash" }), " Delete room"),
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("select", { title: "Shape of the selected room", onchange: e => { pushHist(); S.plan.rooms[S.scope].shape = e.target.value; rebuild(); } },
          ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: (S.plan.rooms[S.scope].shape || "rect") === k }, v)),
          S.plan.rooms[S.scope].shape === CUSTOM_SHAPE ? el("option", { value: CUSTOM_SHAPE, selected: true }, "Drawn by hand") : null) : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("button", { type: "button", title: "Drag points to draw the room's own shape", onclick: () => startEdit(S.scope) }, el("i", { class: "fa-solid fa-draw-polygon" }), " Draw shape") : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] ? el("button", { type: "button", title: "Zoom in on this room and move, turn, add or remove its objects", onclick: () => startOEdit(S.scope) }, el("i", { class: "fa-solid fa-arrows-up-down-left-right" }), " Edit objects") : null,
        typeof S.scope === "number" && S.plan.rooms[S.scope] && (S.plan.rooms[S.scope].shape || "rect") !== "rect" ? el("button", { type: "button", title: "Turn or re-roll the shape", onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.sd = ((r.sd | 0) + 1) % 4; rebuild(); } }, el("i", { class: "fa-solid fa-rotate-right" }), " Turn shape") : null) : null,
      (S.mode === "inspect" || S.mode === "rooms") && typeof S.scope === "number" && S.plan.rooms[S.scope] && S.mode === "inspect" ? el("div", { class: "ddmb-modes" },
        el("button", { type: "button", title: "Zoom in on this room and move, turn, add or remove its objects", onclick: () => startOEdit(S.scope) }, el("i", { class: "fa-solid fa-arrows-up-down-left-right" }), ` Edit the objects in room ${S.scope + 1}`),
        el("label", { class: "ddmb-inline" }, "Room type ", roomTypeSelect()), roomShuffleButton()) : null,
      S.mode === "doors" ? el("div", { class: "ddmb-modes" },
        ...DOOR_BRUSH.map(([k, icon, label, tip]) => el("button", { type: "button", title: tip, class: "ddmb-mode" + (S.doorBrush === k ? " on" : ""), onclick: () => { S.doorBrush = k; drawTools(); } }, el("i", { class: `fa-solid ${icon}` }), " ", label))) : null,
      S.mode === "links" ? el("div", { class: "ddmb-modes" },
        el("span", { class: "ddmb-hint" }, "Click a corridor, then \"Edit its shape\", to draw it by hand.")) : null,
      el("div", { class: "ddmb-modes" },
        el("button", { type: "button", disabled: !S.hist.length, onclick: undo, title: "Undo the last layout change" }, el("i", { class: "fa-solid fa-rotate-left" }), " Undo"),
        el("button", { type: "button", onclick: removeAllDoors, title: "Turn every door into a plain opening" }, el("i", { class: "fa-solid fa-door-open" }), " No doors"),
        !focusing() ? el("button", { type: "button", title: "Zoom out", onclick: () => { S.zoom = Math.max(0.5, S.zoom / 1.25); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-minus" })) : null,
        !focusing() ? el("button", { type: "button", title: "Show the whole map", onclick: () => { S.zoom = 1; draw(); } }, "Fit") : null,
        !focusing() ? el("button", { type: "button", title: "Zoom in (scroll to move around)", onclick: () => { S.zoom = Math.min(4, S.zoom * 1.25); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-plus" })) : null,
        S.custom.length || Object.keys(S.slotOv).length ? el("button", { type: "button", title: "Put every object point back the way it was generated", onclick: () => { S.slotOv = {}; S.custom = []; closePop(); draw(); } }, el("i", { class: "fa-solid fa-broom" }), " Reset points") : null),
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
  const where = s => (s.room >= 0 ? `Room ${s.room + 1}${s.side ? `, ${SIDE[s.side]} wall` : ""}` : "a corridor");
  function describe(h) {
    if (h.type === "door") {
      const d = S.L.doors[h.i], st = S.doorStates[h.i] ?? 0;
      const rooms = (d.rooms ?? []).filter(r => r >= 0).map(r => r + 1);
      return [DOOR_NAMES[st] + (rooms.length ? ` (room ${rooms.join(" ↔ ")})` : ""), DOOR_HELP[st], S.mode === "inspect" ? "Click it to open the Doors tool." : ""];
    }
    if (h.type === "custom") {
      const c = S.custom[h.i];
      return ["Object you added", `${c.asset?.name ?? "Object"}, placed by hand. It is not part of a group.`, "Click to change, turn or remove it."];
    }
    const s = h.s, f = slotFill(S.L, S.assigns, S.slotOv, s);
    const head = `${SLOT_KINDS[s.kind]} · ${where(s)}`;
    let line;
    if (f.state === "removed") line = "Removed. Nothing will be placed here. Click to bring it back.";
    else if (f.state === "override") line = `You chose: ${f.asset.name}.`;
    else if (f.state === "empty") line = "You chose to leave this one empty.";
    else if (f.state === "fill") line = `Will get: ${f.asset.name}${(f.entry?.assets?.length ?? 0) > 1 ? ` (one of ${f.entry.assets.length} you picked)` : ""}.`;
    else if (f.state === "skipped") line = `Empty this time: only ${Math.round((f.entry?.chance ?? 1) * 100)}% of these points get an object.`;
    else line = `No object chosen for "${SLOT_KINDS[s.kind]}" yet. Add one in "3. Fill the rooms", or click here to pick one for just this point.`;
    return [head, KIND_HELP[s.kind], line, "Click to change this point."];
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
      ["Bring this point back", "fa-rotate-left", () => setOv(null)]
    ] : [
      ["Choose an object for this point…", "fa-cubes", () => ctx.pick("prop", p => setOv({ asset: p }))],
      f.state !== "empty" ? ["Leave this point empty", "fa-ban", () => setOv({ asset: null })] : null,
      ov && !ov.removed ? ["Use the normal choice again", "fa-rotate-left", () => setOv(null)] : null,
      ["Remove this point", "fa-trash", () => setOv({ removed: true })]
    ]);
  }
  function customPopup(ev, i) {
    const c = S.custom[i];
    openPop(ev, "Object you added", `${c.asset?.name ?? ""} at ${c.x}, ${c.y}`, [
      ["Choose another object…", "fa-cubes", () => ctx.pick("prop", p => { c.asset = p; draw(); })],
      ["Turn 90°", "fa-rotate-right", () => { c.rot = ((c.rot || 0) + 90) % 360; draw(); }],
      ["Remove", "fa-trash", () => { S.custom.splice(i, 1); drawTools(); draw(); }]
    ]);
  }
  function removeAllDoors() { pushHist(); S.doorOv = Object.fromEntries(S.L.doors.map(d => [doorKey(d), 4])); refreshDoors(); drawTools(); draw(); }
  function restoreDoors() { pushHist(); S.doorOv = {}; refreshDoors(); drawTools(); draw(); }
  const setDoor = (i, st) => { pushHist(); S.doorOv[doorKey(S.L.doors[i])] = st; refreshDoors(); drawTools(); draw(); };
  function doorPopup(ev, i) {
    const d = S.L.doors[i], key = doorKey(d), st = S.doorStates[i] ?? 0, mine = (S.plan.extraDoors ?? []).includes(key);
    openPop(ev, DOOR_NAMES[st], DOOR_HELP[st], [
      ...[[0, "fa-door-closed", "Make it a door"], [1, "fa-lock", "Make it a locked door"], [2, "fa-user-secret", "Make it a secret door"], [3, "fa-archway", "Make it an open archway"], [4, "fa-door-open", "Remove the door (plain opening)"]]
        .filter(([k]) => k !== st).map(([k, icon, label]) => [label, icon, () => setDoor(i, k)]),
      mine ? ["Delete this door (wall again)", "fa-trash", () => { pushHist(); S.plan.extraDoors = S.plan.extraDoors.filter(k => k !== key); delete S.doorOv[key]; rebuild(true); }] : null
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
    const b = S.doorBrush, brushName = b === "wall" ? "wall" : DOOR_NAMES[b].toLowerCase();
    if (g.door !== undefined) {
      const st = S.doorStates[g.door] ?? 0, mine = (S.plan.extraDoors ?? []).includes(doorKey(S.L.doors[g.door]));
      return [DOOR_NAMES[st], DOOR_HELP[st], b === "wall" ? (mine ? "Click to wall it up." : "Click to remove this connection (if every room stays reachable).") : b === st ? "Already this kind. Shift-click to step through the kinds." : `Click to make it a ${brushName}.`];
    }
    return ["Wall", "No way through here yet.", b === "wall" ? "" : `Click to add a ${brushName} here.`];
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
          if (li < 0 || !S.plan.links[li]) return notify("That doorway can't be walled up. Make it an opening instead.", true);
          const rest = S.plan.links.filter((_, k) => k !== li), seen = new Set([0]);
          for (let ch = true; ch;) { ch = false; for (const l of rest) if (seen.has(l.a) !== seen.has(l.b)) { seen.add(l.a); seen.add(l.b); ch = true; } }
          if (seen.size < S.plan.rooms.length) return notify("Walling that up would cut some rooms off from the rest. Make it an opening instead, or connect them another way first.", true);
          const l = S.plan.links[li];
          notify(`Removed the connection between ${S.plan.rooms[l.a]?.hall ? "the hall" : "room " + (l.a + 1)} and ${S.plan.rooms[l.b]?.hall ? "the hall" : "room " + (l.b + 1)}${l.style === "direct" ? "" : " (the whole corridor, with its doors)"}.`);
          removeLink(li); return;
        }
        pushHist(); S.plan.extraDoors = S.plan.extraDoors.filter(k => k !== key); delete S.doorOv[key]; S.ghost = null; rebuild();
        return;
      } else setDoor(i, S.doorBrush);
      drawLeft();
    } else if (S.doorBrush !== "wall") {
      const cave = [g.wall.a, g.wall.b].some(r => r >= 0 && S.plan.rooms[r]?.shape === "cave");
      if (cave && S.doorBrush < 3) return notify("Caves have no doors. Choose an archway or an opening here.", true);
      S.ghost = null; addDoorAt(g.wall, S.doorBrush);
    }
  }
  /** Every door in a list, so one can be changed without finding it on the map. Hovering a row lights it up on the map. */
  function doorList() {
    if (!S.L.doors.length) return null;
    const nm = d => { const rs = (d.rooms ?? []).filter(r => r >= 0).map(r => `Room ${r + 1}`); return rs.length === 2 ? rs.join(" ↔ ") : rs.length ? `Hall ↔ ${rs[0]}` : "Door"; };
    return el("details", { class: "ddmb-doorlist", open: S.mode === "doors" },
      el("summary", {}, `All doors (${S.L.doors.length})`),
      ...S.L.doors.map((d, i) => el("div", { class: "ddmb-doorrow", onmouseenter: () => { S.hoverDoor = i; draw(); }, onmouseleave: () => { S.hoverDoor = null; draw(); } },
        el("span", {}, nm(d)),
        el("select", { onchange: e => { setDoor(i, Number(e.target.value)); drawLeft(); } }, ...DOOR_NAMES.map((n, k) => el("option", { value: k, selected: (S.doorStates[i] ?? 0) === k }, n))))));
  }
  function corridorPopup(ev, i) {
    const l = S.plan.links[i];
    openPop(ev, `Corridor ${i + 1}`, `Connects room ${l.a + 1} and room ${l.b + 1}.`, [
      ["Edit its shape", "fa-draw-polygon", () => startCEdit(i)],
      l.style !== CUSTOM_HALL ? ["Flip the bend", "fa-arrows-turn-right", () => flipLink(i)] : null,
      ...Object.entries(HALL_STYLES).filter(([k]) => k !== (l.style ?? "bend")).map(([k, v]) => [`Make it: ${v}`, "fa-route", () => { pushHist(); l.style = k; delete l.wp; rebuild(); }]),
      ["Move its ends in the rooms", "fa-shuffle", () => rerollLink(i)],
      ["Make it wider", "fa-left-right", () => { pushHist(); l.cw = Math.min(4, (l.cw ?? 1) + 1); rebuild(); }],
      (l.cw ?? 1) > 1 ? ["Make it narrower", "fa-arrows-left-right-to-line", () => { pushHist(); l.cw = Math.max(1, (l.cw ?? 1) - 1); rebuild(); }] : null,
      ["Remove this corridor", "fa-trash", () => removeLink(i)]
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
    if (!commitAbs(abs)) notify("That would make the shape cross itself.", true);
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
      el("b", {}, `Draw the shape of room ${S.edit.id + 1}`),
      el("div", { class: "ddmb-sub" }, "Drag a point to move it. Click a line to add a point. Select a point and press Delete (or the button) to remove it. Hold Shift for fine movement."),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", disabled: S.edit.sel === null || n <= 3, onclick: removeSelectedPoint }, el("i", { class: "fa-solid fa-trash" }), " Remove point"),
        el("button", { type: "button", onclick: resetShape }, el("i", { class: "fa-solid fa-square" }), " Back to a rectangle"),
        el("button", { type: "button", class: "on", onclick: stopEdit }, el("i", { class: "fa-solid fa-check" }), " Done")));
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
      el("b", {}, `Draw the path of corridor ${S.cedit.i + 1}`),
      el("div", { class: "ddmb-sub" }, "Drag a yellow dot to move a bend. Click the corridor to add a bend. Drag a blue square to move where it enters a room. Select a dot and press Delete to remove it."),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", disabled: sel?.kind !== "wp", onclick: cRemovePoint }, el("i", { class: "fa-solid fa-trash" }), " Remove bend"),
        el("button", { type: "button", onclick: cAuto }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), " Back to automatic"),
        el("button", { type: "button", class: "on", onclick: stopCEdit }, el("i", { class: "fa-solid fa-check" }), " Done")));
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
    const pr = S.plan.rooms[o.id], building = isBuilding(), shapeSel = !building && pr ? el("select", { title: "Shape of the room", onchange: e => { pushHist(); pr.shape = e.target.value; if (e.target.value !== CUSTOM_SHAPE) delete pr.pts; rebuild(true); drawHud(); } },
      ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: (pr.shape || "rect") === k }, v)),
      pr.shape === CUSTOM_SHAPE ? el("option", { value: CUSTOM_SHAPE, selected: true }, "Drawn by hand") : null) : null;
    hud.replaceChildren(
      el("b", {}, `Room ${o.id + 1}`),
      el("div", { class: "ddmb-sub" }, building
        ? "Drag a yellow handle to move that wall: the room on the other side gives up or takes the space, and an outside wall moves the building's edge. Drag an object to move it; click one to turn, change or remove it (the mouse wheel turns it). Hold Shift for fine movement."
        + (multiLevel() ? " A wall moves on every floor of the building, so the floors stay lined up." : "")
        : "Drag a yellow handle to move that wall, or pick a shape. Drag an object to move it; click one to turn, change or remove it (the mouse wheel turns it). Hold Shift for fine movement."),
      el("div", { class: "ddmb-hudrow" },
        el("label", { class: "ddmb-inline" }, "Type ", roomTypeSelect()), shapeSel,
        !building ? el("button", { type: "button", title: "Drag points to draw the room's own shape", onclick: () => startEdit(o.id, true) }, el("i", { class: "fa-solid fa-draw-polygon" }), " Draw shape") : null,
        ...roomShuffleButton()),
      el("div", { class: "ddmb-hudrow" },
        el("button", { type: "button", class: o.adding ? "on" : "", onclick: () => { o.adding = !o.adding; drawHud(); } }, el("i", { class: "fa-solid fa-plus" }), o.adding ? " Click a spot in the room…" : " Add object"),
        it && !removed ? el("button", { type: "button", onclick: oChoose }, el("i", { class: "fa-solid fa-cubes" }), " Choose object…") : null,
        it && !removed && it.asset ? el("button", { type: "button", onclick: () => oTurn(-90) }, el("i", { class: "fa-solid fa-rotate-left" }), " Turn left") : null,
        it && !removed && it.asset ? el("button", { type: "button", onclick: () => oTurn(90) }, el("i", { class: "fa-solid fa-rotate-right" }), " Turn right") : null,
        it && !removed ? el("button", { type: "button", onclick: oRemove }, el("i", { class: "fa-solid fa-trash" }), " Remove") : null,
        it && removed ? el("button", { type: "button", onclick: oRestore }, el("i", { class: "fa-solid fa-rotate-left" }), " Bring it back") : null,
        el("button", { type: "button", class: "on", onclick: stopOEdit }, el("i", { class: "fa-solid fa-check" }), " Done")));
  }
  function oDown(ev) {
    const o = S.oedit, { fx, fy } = cellAt(ev), st = ev.shiftKey ? 10 : 2;
    const hd = !o.adding && wallHandles().find(h => Math.abs(h.x - fx) * S.cell < 12 && Math.abs(h.y - fy) * S.cell < 12);
    if (hd) { o.sel = null; o.wall = { side: hd.side, fx, fy, d: 0, base: JSON.parse(JSON.stringify(S.plan)), snap: snapshot(), fb: o.fb, moved: false }; canvas.setPointerCapture(ev.pointerId); drawHud(); draw(); return; }
    if (o.adding) {
      o.adding = false; const px = Math.round(fx * st) / st, py = Math.round(fy * st) / st;
      if (oRoomOf(px, py) !== o.id) { notify("Click on the floor of this room.", true); return drawHud(); }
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
  function oUp() { const o = S.oedit; if (o?.wall) { const w = o.wall; o.wall = null; if (w.moved) { pushHist(w.snap); if (isBuilding() && w.mv) { S.opts.wallMoves = { key: wallKey(S.seed, S.opts), list: [...wallMovesNow(), w.mv] }; save(); } drawTools(); } else notify(w.why ?? "Drag the handle to move the wall.", !!w.why); drawHud(); draw(); return; } if (!o?.drag) return; if (o.drag.moved) { pushHist(o.drag.snap); drawTools(); drawHud(); } o.drag = null; }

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
        if (!p || p.wallMiss) { S.oedit.wall.why = `That wall cannot move that far on ${f < 0 ? "the basement" : f === 0 ? "the ground floor" : "floor " + (f + 1)} (a room there would get too small or run into another), and the floors must stay lined up.`; return null; }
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
      showTip(ev, [`Room ${rl.id + 1}: ${pu ? pu.name : "no special purpose"}`, `${rl.w}×${rl.h} squares, ${ROOM_SHAPES[rl.shape || "rect"]?.toLowerCase() ?? "custom shape"}. ${chosen ? "Type chosen by you." : "Type picked automatically."}`, "Pick the room (Fill & edit points) to change its type."]);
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
      if (dn !== null) { setMode("doors"); S.ghost = { door: dn }; draw(); return notify("Doors have their own tool now. Pick a kind of door and click it."); }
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
      if (S.linkFrom === null) { S.linkFrom = rid; S.scope = rid; drawLeft(); draw(); notify(`Room ${rid + 1} picked. Click the room to connect it to.`); }
      else if (S.linkFrom === rid) { S.linkFrom = null; draw(); }
      else { const a = S.linkFrom; S.linkFrom = null; toggleLink(a, rid); }
    } else if (S.mode === "add") {
      if (!inGrid || !S.L.type[i]) return notify("Click on a floor to place an object.", true);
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
  const scopeLabel = () => (S.scope === "*" ? "all rooms and corridors" : typeof S.scope === "number" ? `Room ${S.scope + 1}` : `Corridor ${Number(S.scope.slice(1)) + 1}`);
  const overOf = (create = false) => {
    if (S.scope === "*") return null;
    const grp = typeof S.scope === "number" ? S.over.rooms : S.over.corridors, id = typeof S.scope === "number" ? S.scope : Number(S.scope.slice(1));
    if (create) return (grp[id] ??= { floor: null, wall: null });
    return grp[id] ?? null;
  };
  function pickBtn(what, label, get, set, fallbackText) {
    const cur = get();
    return el("div", { class: "ddmb-pick" },
      el("button", { type: "button", class: "ddmb-thumb", title: `Choose ${label.toLowerCase()}`, onclick: () => ctx.pick(what, p => { set(p); draw(); drawLeft(); }) },
        cur ? el("img", { src: ctx.thumbUrl(cur) }) : el("i", { class: "fa-solid fa-plus" })),
      el("div", {}, el("b", {}, label), el("div", { class: "ddmb-sub" }, cur ? cur.name : fallbackText)),
      cur ? el("button", { type: "button", class: "ddmb-x", title: S.scope === "*" ? "Clear" : "Go back to the default", onclick: () => { set(null); draw(); drawLeft(); } }, "×") : null);
  }
  function lookSection() {
    const sel = el("select", { onchange: e => { const v = e.target.value; S.scope = v === "*" ? "*" : v[0] === "c" ? v : Number(v); S.selected = typeof S.scope === "number" ? S.scope : null; drawLeft(); draw(); } },
      el("option", { value: "*", selected: S.scope === "*" }, "Everything (defaults)"),
      el("optgroup", { label: "One room" }, ...S.L.rooms.map(r => el("option", { value: r.id, selected: S.scope === r.id }, `Room ${r.id + 1} (${r.w}×${r.h})`))),
      el("optgroup", { label: "One corridor" }, ...[...new Set(Array.from(S.L.corrAt).filter(c => c >= 0))].sort((a, b) => a - b).map(c => {
        const [ra, rb] = S.L.links[c] ?? [0, 0];
        return el("option", { value: "c" + c, selected: S.scope === "c" + c }, `Corridor ${c + 1} (room ${ra + 1} ↔ ${rb + 1})`);
      })));
    const rows = [el("label", { class: "ddmb-num" }, "Edit", sel)];
    if (S.scope === "*") rows.push(
      pickBtn("floor", "Room floor", () => S.look.room, p => { S.look.room = p; }, "Plain colour"),
      pickBtn("floor", "Corridor floor", () => S.look.corridor, p => { S.look.corridor = p; }, "Plain colour"),
      pickBtn("wall", "Walls", () => S.look.wall, p => { S.look.wall = p; }, "Plain colour"),
      el("div", { class: "ddmb-hint" }, "These are the defaults. To make one room or corridor different, pick it above (or click it in the preview) and choose its own floor or walls. Each can come from a different pack."));
    else {
      const isRoom = typeof S.scope === "number", dflt = n => `Default${S.look[n] ? `: ${S.look[n].name}` : ""}`;
      rows.push(
        pickBtn("floor", isRoom ? "This room's floor" : "This corridor's floor", () => overOf()?.floor ?? null, p => { overOf(true).floor = p; }, dflt(isRoom ? "room" : "corridor")),
        pickBtn("wall", isRoom ? "This room's walls" : "This corridor's walls", () => overOf()?.wall ?? null, p => { overOf(true).wall = p; }, dflt("wall")),
        el("div", { class: "ddmb-hint" }, isRoom ? "A room's walls are drawn around the whole room, including the doorways." : "Corridor walls are only the sides of the corridor itself. Where a corridor meets a room, the room's walls are used."));
    }
    return rows;
  }

  const roleKinds = () => ROLE_KINDS.filter(k => S.L.slots.some(q => q.kind === k && (S.scope === "*" || q.room === S.scope)));

  /** What each room is for: the whole map follows a mix of purposes, or one room can be set by hand. */
  function purposeRow() {
    if (S.scope === "*") {
      const names = { mixed: "A mix of everything", dungeon: "Dungeon", crypt: "Crypt", tavern: "Tavern", library: "Library", barracks: "Barracks", storage: "Storage", temple: "Temple", prison: "Prison" };
      return el("div", {},
        el("label", { class: "ddmb-num" }, "What the rooms are for",
          el("select", { onchange: e => { S.opts.purposeSet = e.target.value; rebuild(); } },
            ...Object.entries(names).map(([k, v]) => el("option", { value: k, selected: (S.opts.purposeSet ?? "mixed") === k }, v)))),
        el("div", { class: "ddmb-hint" }, "Each room gets a purpose (barracks, library, crypt...) with furniture laid out to suit it. Picking a theme sets this too. To choose for one room, pick it under Edit."));
    }
    if (typeof S.scope !== "number" || !S.plan.rooms[S.scope]) return null;
    return el("div", {},
      el("label", { class: "ddmb-num" }, "This room is a", roomTypeSelect()),
      el("div", { class: "ddmb-modes" }, roomShuffleButton()),
      el("div", { class: "ddmb-hint" }, "Changing the type lays the room out again, with objects to suit it. Shuffle keeps the type and tries another arrangement. Purposes need a roomy rectangular room; round and odd-shaped rooms use the ordinary spots."));
  }
  /** The room type picker: changing it re-furnishes just that room. */
  function roomTypeSelect() {
    const r = S.plan.rooms[S.scope], lr = S.L.rooms[S.scope], used = lr?.purposeUsed ?? "general";
    return el("select", { title: "What this room is for. Changing it lays the room out again.", onchange: e => { pushHist(); r.purpose = e.target.value; r.shuffle = 0; rebuild(); typeNote(); } },
      el("option", { value: "auto", selected: !r.purpose || r.purpose === "auto" }, `Automatic (${PURPOSES[used]?.name ?? "nothing special"})`),
      ...Object.entries(PURPOSES).map(([k, v]) => el("option", { value: k, selected: r.purpose === k }, v.name)),
      el("option", { value: "general", selected: r.purpose === "general" }, "Nothing special (spread things out)"));
  }
  const typeNote = () => {
    const r = S.plan.rooms[S.scope], lr = S.L.rooms[S.scope];
    if (r?.purpose && r.purpose !== "auto" && r.purpose !== "general" && lr?.purposeUsed !== r.purpose) notify(`Room ${S.scope + 1} is too small or the wrong shape for a ${PURPOSES[r.purpose]?.name.toLowerCase()}, so it keeps the ordinary spots. Make the room bigger (Rooms tool) or pick another type.`, true);
  };
  const roomShuffleButton = () => [
    el("button", { type: "button", title: "Keep the room type but arrange the furniture differently", onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.shuffle = (r.shuffle | 0) + 1; rebuild(); typeNote(); } }, el("i", { class: "fa-solid fa-shuffle" }), " Rearrange furniture"),
    el("button", { type: "button", title: "A locked room keeps its furniture when you reroll everything else", onclick: () => { pushHist(); const r = S.plan.rooms[S.scope]; r.locked = !r.locked; rebuild(); } }, el("i", { class: `fa-solid ${S.plan.rooms[S.scope]?.locked ? "fa-lock" : "fa-lock-open"}` }), S.plan.rooms[S.scope]?.locked ? " Locked" : " Lock")
  ];
  /** Reroll the furniture (and, where nothing fixes it, what each room is for) of every room that is not locked. Walls, doors and the locked rooms stay. */
  function rerollUnlocked(withPurpose) {
    pushHist(); let n = 0;
    for (const r of S.plan.rooms) { if (r.locked) continue; r.shuffle = (r.shuffle | 0) + 1; if (withPurpose && !r.hint && (!r.purpose || r.purpose === "auto")) r.repick = (r.repick | 0) + 1; n++; }
    rebuild(); notify(`${n} room${n === 1 ? "" : "s"} rearranged${S.plan.rooms.some(r => r.locked) ? "; locked rooms were kept" : ""}.`);
  }
  const unlockAll = () => { pushHist(); for (const r of S.plan.rooms) delete r.locked; rebuild(); };
  const rerollBar = () => el("div", { class: "ddmb-reroll" },
    el("div", { class: "ddmb-sub" }, "Reroll"),
    el("div", { class: "ddmb-modes" },
      el("button", { type: "button", title: "New furniture in every room that is not locked. Walls, doors and locked rooms stay.", onclick: () => rerollUnlocked(false) }, el("i", { class: "fa-solid fa-shuffle" }), " Furniture in unlocked rooms"),
      S.opts.layout === "house" || S.opts.layout === "building" ? null : el("button", { type: "button", title: "Also pick again what each unlocked room is for", onclick: () => rerollUnlocked(true) }, el("i", { class: "fa-solid fa-dice" }), " Furniture and room types"),
      S.plan.rooms.some(r => r.locked) ? el("button", { type: "button", onclick: unlockAll }, el("i", { class: "fa-solid fa-lock-open" }), " Unlock all") : null),
    el("div", { class: "ddmb-hint" }, "Select a room and press Lock to keep it as it is. Locked rooms show a padlock on the preview."));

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
      type: "button", class: "ddmb-mini" + (inherited ? " dim" : ""), title: inherited ? `${as.name} (set for all rooms)` : `${as.name}\nClick to remove`,
      onclick: () => { if (!a) return; a.assets.splice(i, 1); if (!a.assets.length) S.assigns = S.assigns.filter(x => x !== a); drawLeft(); draw(); }
    }, el("img", { src: ctx.thumbUrl(as) })));
    return el("div", { class: "ddmb-kind" + (count ? "" : " none") },
      el("div", { class: "ddmb-khead" }, el("b", {}, SLOT_KINDS[kind]), el("span", { class: "ddmb-sub" }, `${count} spots${inherited ? " (all rooms)" : ""}`)),
      el("div", { class: "ddmb-kstrip" },
        ...minis,
        el("button", { type: "button", class: "ddmb-mini add", disabled: !count, title: "Add an object. Add several and each spot gets one of them.", onclick: add }, el("i", { class: "fa-solid fa-plus" })),
        a ? el("label", { class: "ddmb-chance", title: "How many of the spots get an object" }, el("input", { type: "range", min: 10, max: 100, step: 5, value: Math.round(a.chance * 100), oninput: e => { a.chance = e.target.value / 100; e.target.nextSibling.textContent = `${e.target.value}%`; } }), el("span", {}, `${Math.round(a.chance * 100)}%`)) : null));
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
      if (!entries.length) return notify(`None of your imported packs have objects that match "${p.name}".`, true);
      if (r.missing.length) notify(`${p.name}: no objects named ${[...new Set(r.missing)].slice(0, 8).join(", ")}${r.missing.length > 8 ? "…" : ""} in your packs. The rest was filled in.`);
    } else {
      const p = S.userPresets.find(x => x.name === key); if (!p) return;
      if (p.kit) registerKit(p.kit);
      const have = await availableSrcs();
      let skipped = 0;
      entries = p.assigns.map(a => ({ room: "*", kind: a.kind, chance: a.chance, assets: a.assets.filter(x => have.has(x.src) || (skipped++, false)) })).filter(a => a.assets.length);
      if (p.look) { look = {}; for (const k of ["room", "corridor", "wall"]) look[k] = p.look[k] && have.has(p.look[k].src) ? p.look[k] : null; }
      doorOpts = p.doorOpts ?? null;
      if (skipped) notify(`${p.name}: ${skipped} saved object${skipped > 1 ? "s were" : " was"} skipped because that pack is not imported.`, true);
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
    notify(`Applied to ${scopeLabel()}.`);
    if (relayout) return rebuild();
    drawLeft(); draw();
  }

  async function savePreset() {
    const mine = S.assigns.filter(a => a.room === "*" && a.assets.length);
    if (!mine.length && !Object.values(S.look).some(Boolean)) return notify("Choose floors, walls or objects first, then save them as a theme.", true);
    const name = await ctx.askName?.("Save theme", S.userPresets.find(p => "u:" + p.name === S.preset)?.name ?? "");
    if (!name) return;
    const preset = {
      name, assigns: mine.map(a => ({ kind: a.kind, chance: a.chance, assets: a.assets })),
      look: { ...S.look }, doorOpts: { ...S.doorOpts }
    };
    S.userPresets = [...S.userPresets.filter(p => p.name !== name), preset].sort((a, b) => a.name.localeCompare(b.name));
    await ctx.presets.save(S.userPresets);
    S.preset = "u:" + name; drawLeft();
    notify(`Saved theme "${name}". It is available in every world.`);
  }

  async function deletePreset(name = S.preset.startsWith("u:") ? S.preset.slice(2) : null) {
    if (!name) return notify("Built-in themes cannot be deleted.", true);
    if (!(await ctx.confirm?.(`Delete the theme "${name}"? Levels that use it keep their look until you change it.`))) return;
    await dropTheme(name); drawLeft();
  }
  async function dropTheme(name) {
    S.userPresets = S.userPresets.filter(p => p.name !== name);
    await ctx.presets.save(S.userPresets);
    if (S.preset === "u:" + name) S.preset = "";
  }

  function presetBar() {
    const sel = el("select", { class: "ddmb-preset", onchange: e => { S.preset = e.target.value; drawLeft(); } },
      el("option", { value: "" }, "Choose a theme…"),
      el("optgroup", { label: "Built-in themes (made from the included art)" }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: S.preset === "t:" + p.id }, p.name))),
      S.userPresets.length ? el("optgroup", { label: "My themes (made from your own packs)" }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: S.preset === "u:" + p.name }, p.name))) : null);
    return el("div", { class: "ddmb-presets" }, sel,
      el("div", { class: "ddmb-row" },
        el("button", { type: "button", disabled: !S.preset, title: "Apply this preset to what is selected under Edit", onclick: () => applyPreset() }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), " Apply"),
        el("button", { type: "button", title: "Save the current floors, walls, doors and objects as your own theme, to reuse in any world", onclick: () => savePreset() }, el("i", { class: "fa-solid fa-floppy-disk" }), " Save as my theme…"),
        el("button", { type: "button", disabled: !S.preset.startsWith("u:"), title: "Delete this saved theme", onclick: () => deletePreset() }, el("i", { class: "fa-solid fa-trash" }))));
  }

  const SIZES = { small: ["Small", 4, 30, 24], medium: ["Medium", 8, 40, 30], large: ["Large", 12, 55, 40], huge: ["Huge", 18, 70, 55] };
  const sizeNow = () => Object.entries(SIZES).find(([, v]) => v[1] === S.opts.rooms)?.[0] ?? "custom";
  function sizePicker() {
    return el("label", { class: "ddmb-num" }, "Size", el("select", { title: "How many rooms, and how much space. Use Advanced for exact numbers.", onchange: e => { const v = SIZES[e.target.value]; if (!v) return; S.opts.rooms = v[1]; S.opts.cols = v[2]; S.opts.rows = v[3]; save(); regenerate(true); drawLeft(); } },
      ...Object.entries(SIZES).map(([k, v]) => el("option", { value: k, selected: sizeNow() === k }, `${v[0]} (about ${v[1]} rooms)`)),
      sizeNow() === "custom" ? el("option", { value: "custom", selected: true }, `Custom (${S.opts.rooms} rooms)`) : null));
  }
  const TABS = [["layout", "Layout"], ["levels", "Levels"], ["doors", "Doors"], ["look", "Look"], ["fill", "Fill"], ["packs", "Packs & AI"], ["build", "Build"]];
  const secLayout = adv => [
      el("div", { class: "ddmb-row" },
        el("input", { type: "text", class: "ddmb-seed", value: S.seed, title: "Seed. The same seed and settings give the same dungeon.", onchange: e => { S.seed = e.target.value || randomSeed(); regenerate(true); } }),
        el("button", { type: "button", title: "Make a new random layout (this replaces any rooms you changed)", onclick: () => regenerate(false) }, el("i", { class: "fa-solid fa-dice" }), " New")),
      adv ? el("div", { class: "ddmb-grid2" }, num("Width", "cols", 12, 90), num("Height", "rows", 12, 90), num("Rooms", "rooms", 1, 40), num("Loops", "loops", 0, 1, 0.1),
        num("Min room", "minRoom", 3, 12), num("Max room", "maxRoom", 3, 16),
        el("label", { class: "ddmb-num" }, "Stairs", el("input", { type: "number", min: 0, max: 6, value: S.opts.stairs, onchange: e => { S.opts.stairs = Math.max(0, Math.min(6, Number(e.target.value) || 0)); e.target.value = S.opts.stairs; save(); rebuild(); } }))) : sizePicker(),
      el("label", { class: "ddmb-num" }, "Layout", el("select", { title: "A dungeon has rooms joined by hallways. A house has a hallway with rooms off it, an entrance from outside and rooms that suit each other. A block is rooms sharing walls with no hallway.", onchange: e => { S.opts.layout = e.target.value; save(); regenerate(true); drawLeft(); } },
        el("option", { value: "dungeon", selected: !["building", "house"].includes(S.opts.layout) }, "Dungeon (rooms and hallways)"),
        el("option", { value: "house", selected: S.opts.layout === "house" }, "House (hallways, entrance, rooms that fit together)"),
        el("option", { value: "building", selected: S.opts.layout === "building" }, "Block (rooms share walls, no hallways)"))),
      S.opts.layout === "house" ? el("label", { class: "ddmb-num" }, "Building type", el("select", { title: "What the building is for decides which rooms it has and where they go: the kitchen beside the dining room, bedrooms at the back, a guard post by the door.", onchange: e => { S.opts.buildingType = e.target.value; save(); regenerate(true); drawLeft(); } },
        ...Object.entries(BUILDING_TYPES).map(([k, v]) => el("option", { value: k, selected: (S.opts.buildingType ?? "auto") === k }, v)))) : null,
      S.opts.layout === "house" ? el("label", { class: "ddmb-num" }, "Shape", el("select", { onchange: e => { S.opts.footprint = e.target.value; save(); regenerate(true); drawLeft(); } },
        ...Object.entries(FOOTPRINTS).map(([k, v]) => el("option", { value: k, selected: (S.opts.footprint ?? "auto") === k }, v)))) : null,
      !adv || ["building", "house"].includes(S.opts.layout) ? null : el("label", { class: "ddmb-num" }, "Corridor shapes", el("select", { title: "Applies to every corridor right away, without changing the layout", onchange: e => applyHall(e.target.value) },
        el("option", { value: "mixed", selected: S.opts.hall === "mixed" }, "Mixed bends"),
        el("option", { value: "match", selected: S.opts.hall === "match" }, "Match the rooms (caves get cave passages)"),
        ...Object.entries(HALL_STYLES).map(([k, v]) => el("option", { value: k, selected: S.opts.hall === k }, k === "bend" ? "One bend" : v)))),
      !adv || ["building", "house"].includes(S.opts.layout) ? null : el("label", { class: "ddmb-num" }, "Room shapes", el("select", { onchange: e => { S.opts.shapes = e.target.value; if (S.opts.shapes === "cave") S.opts.hall = "cave"; else if (S.opts.hall === "cave") S.opts.hall = "mixed"; save(); regenerate(true); drawLeft(); } },
        el("option", { value: "mixed", selected: S.opts.shapes === "mixed" }, "Mixed shapes"),
        ...Object.entries(ROOM_SHAPES).map(([k, v]) => el("option", { value: k, selected: S.opts.shapes === k }, k === "rect" ? "Squares only" : `${v} only`)))),
      !adv ? null : el("div", { class: "ddmb-hint" }, "Changing width, height, rooms, loops or room sizes makes a new layout. To change the layout by hand, use the Rooms and Corridors tools above the preview. Click a corridor in the Corridors tool to reshape it."),

  ];
  const secLevels = adv => [
      el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, "Floors above ground", el("input", { type: "number", min: 1, max: 12, value: S.opts.floors ?? 1, title: "Every floor has the same walls and halls with a stairwell in the same place. Building makes one scene per floor, with stairs that carry tokens between them.", onchange: e => { const cur = S.opts.floor ?? 0; S.opts.floors = Math.max(1, Math.min(12, Number(e.target.value) || 1)); e.target.value = S.opts.floors; switchLevel(Math.min(cur, S.opts.floors - 1), cur); } })),
        el("label", { class: "ddmb-num" }, "Basements", el("input", { type: "number", min: 0, max: 10, value: S.opts.basements ?? 0, title: "Levels under the building. They are a dungeon (or cave) as big as the building, joined to the stairwell.", onchange: e => { const cur = S.opts.floor ?? 0; S.opts.basements = Math.max(0, Math.min(10, Number(e.target.value) || 0)); e.target.value = S.opts.basements; switchLevel(Math.max(cur, -S.opts.basements), cur); } }))),
      ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0) ? el("div", { class: "ddmb-row ddmb-levels" }, ...Array.from({ length: (S.opts.floors ?? 1) + (S.opts.basements ?? 0) }, (_, k) => { const f = k - (S.opts.basements ?? 0); return el("button", { type: "button", class: (S.opts.floor ?? 0) === f ? "active" : "", title: "Show this level. Changes you made by hand are kept only for the level you were on.", onclick: () => switchLevel(f) }, f < 0 ? (f === -1 ? "Basement" : `Basement ${-f}`) : f === 0 ? "Ground" : `Floor ${f + 1}`); })) : null,
      el("div", { class: "ddmb-row ddmb-levels" },
        el("label", { class: "ddmb-inline", title: "Adds a roof as its own level above the building. It fades away when someone walks under it." }, el("input", { type: "checkbox", checked: !!S.opts.roof, onchange: e => { S.opts.roof = e.target.checked; drawLeft(); } }), " Roof level"),
        S.opts.layout === "house" || S.opts.layout === "building" ? el("label", { class: "ddmb-inline", title: "Windows in the outside walls of the floors above ground (never in basements, dungeons or caves). They stop movement and sound; sight and light pass through when someone stands within two squares, as with Foundry's own Window walls." }, "Windows ", el("select", { onchange: e => { S.opts.windows = e.target.value; save(); regenerate(true); drawLeft(); } }, ...Object.entries(WINDOW_LEVELS).map(([k, v]) => el("option", { value: k, selected: (S.opts.windows ?? "none") === k }, v)))) : null,
        (S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0 ? el("label", { class: "ddmb-inline", title: "What the stairs between the levels are: a ladder through a hatch (cottages, lofts, cellars), a straight flight along a wall (most buildings), an L-shaped stair turning on a landing in a corner (inns), a U-shaped dog-leg stair (a manor's back stairs), a grand stair (a manor's hall) or a spiral stair (towers and keeps). Every flight has a landing at the top and bottom, kept clear and out of doorways. 'Suit the building' picks by the building type." }, "Stairs ", el("select", { onchange: e => { S.opts.stairType = e.target.value; save(); regenerate(true); drawLeft(); } }, ...Object.entries(STAIR_TYPES).map(([k, v]) => el("option", { value: k, selected: (S.opts.stairType ?? "auto") === k }, v)))) : null,
        S.opts.roof ? el("select", { title: "What the roof is made of", onchange: e => { S.opts.roofStyle = e.target.value; } }, ...Object.entries(ROOF_STYLES).map(([k, v]) => el("option", { value: k, selected: (S.opts.roofStyle ?? "shingle") === k }, v))) : null,
        S.opts.roof ? el("label", { class: "ddmb-check", title: "A chimney on the roof above every fireplace, forge, stove and oven" }, el("input", { type: "checkbox", checked: S.opts.chimneys !== false, onchange: e => { S.opts.chimneys = e.target.checked; save(); } }), " Chimneys over fireplaces") : null,
        adv && ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0 || S.opts.roof) ? el("label", { class: "ddmb-inline", title: "Off (recommended): one scene with Foundry's own levels. On: one scene per level, joined by stair regions." }, el("input", { type: "checkbox", checked: !!S.opts.separateScenes, onchange: e => { S.opts.separateScenes = e.target.checked; } }), " One scene per level") : null),
      el("label", { class: "ddmb-inline", title: "Needs Baileywiki Mass Edit. Links the building so moving it moves everything, while moving or deleting a prop leaves it alone, and adds it to Mass Edit's preset browser." }, el("input", { type: "checkbox", checked: S.opts.linkBuilding !== false, onchange: e => { S.opts.linkBuilding = e.target.checked; } }), " Link the building and add it to Mass Edit presets"),
      levelPanel(),

  ];
  const secDoors = adv => [
      el("h3", {}, "Doors"),
      el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, "Locked %", el("input", { type: "number", min: 0, max: 100, value: S.doorOpts.locked, onchange: e => { S.doorOpts.locked = Math.max(0, Math.min(100, Number(e.target.value) || 0)); S.doorOv = {}; refreshDoors(); draw(); } })),
        el("label", { class: "ddmb-num" }, "Secret %", el("input", { type: "number", min: 0, max: 100, value: S.doorOpts.secret, onchange: e => { S.doorOpts.secret = Math.max(0, Math.min(100, Number(e.target.value) || 0)); S.doorOv = {}; refreshDoors(); drawLeft(); draw(); } }))),
      el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.doorOpts.hallSecret ?? S.doorOpts.secret > 15, onchange: e => { S.doorOpts.hallSecret = e.target.checked; S.doorOv = {}; refreshDoors(); drawLeft(); draw(); } }), " Secret doors in hallways too (and off a house hall)"),
      el("div", { class: "ddmb-hint" }, (() => {
        const direct = S.L.doors.filter(d => d.rooms && d.rooms.length === 2 && d.rooms[0] >= 0 && d.rooms[1] >= 0 && d.rooms[0] !== d.rooms[1] && !d.hall).length;
        return (S.doorOpts.hallSecret ?? S.doorOpts.secret > 15) ? "Any door can be secret. A hallway may end at a blank wall, which gives it away." : direct ? `Random secret doors only go between rooms that share a wall (${direct} in this layout). Set Layout to Block for a map with no hallways, where every door can be secret.` : "No rooms share a wall in this layout, so there is nowhere for a random secret door. Tick the box above, or use the Doors tool to make one by hand.";
      })()),
      !adv ? null : el("div", { class: "ddmb-grid2" },
        el("button", { type: "button", onclick: removeAllDoors, title: "Turn every door into a plain opening" }, el("i", { class: "fa-solid fa-door-open" }), " Remove all doors"),
        el("button", { type: "button", onclick: restoreDoors, title: "Go back to the normal mix of doors" }, el("i", { class: "fa-solid fa-door-closed" }), " Bring doors back")),
      el("label", { class: "ddmb-num" }, "Wall thickness (squares; thinner pack walls are drawn this thick)", el("input", { type: "range", min: 0.1, max: 0.4, step: 0.02, value: S.wallThick, oninput: e => { S.wallThick = Number(e.target.value); } })),
      el("label", { class: "ddmb-num" }, "Wall shadows (0 = off)", el("input", { type: "range", min: 0, max: 2, step: 0.1, value: S.wallShadow, oninput: e => { S.wallShadow = Number(e.target.value); } })),
      el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.doorFx.animated, onchange: e => { S.doorFx.animated = e.target.checked; drawLeft(); } }), " Animated doors with sound (Foundry's door animation)"),
      S.doorFx.animated ? el("div", { class: "ddmb-grid2" },
        el("label", { class: "ddmb-num" }, "Opens by", el("select", { onchange: e => { S.doorFx.type = e.target.value; } },
          ...(ctx.doorTypes?.() ?? [["swing", "Swing"], ["slide", "Slide"], ["swivel", "Swivel"], ["ascend", "Ascend"], ["descend", "Descend"]]).map(([k, v]) => el("option", { value: k, selected: S.doorFx.type === k }, v)))),
        el("label", { class: "ddmb-num" }, "Speed (ms)", el("input", { type: "number", min: 100, max: 3000, step: 50, value: S.doorFx.duration, onchange: e => { S.doorFx.duration = Math.max(100, Math.min(3000, Number(e.target.value) || 500)); e.target.value = S.doorFx.duration; } }))) : document.createDocumentFragment(),
      doorList(),
      el("button", { type: "button", onclick: () => setMode("doors") }, el("i", { class: "fa-solid fa-door-closed" }), " Edit doors on the map"),
      el("div", { class: "ddmb-hint" }, "Use the Doors tool above the preview: choose a kind of door, then click a doorway to change it, or a wall to add one. Cave passages have no doors by default. Secret doors look like wall and are hidden from players. Random ones only appear between two rooms that share a wall."),
  ];
  const secLook = () => [
      el("h3", {}, "2. Look"),
      presetBar(),
      ...lookSection(),
  ];
  const secFill = () => [
      el("h3", {}, "3. Fill the rooms"),
      el("div", { class: "ddmb-hint" }, S.scope === "*" ? "Showing every room. Pick a room under Edit (or click it in the preview) to fill only that room." : typeof S.scope === "number" ? `Objects for Room ${S.scope + 1} only. They beat the "everything" choices.` : "Corridor objects are set with Edit on Everything."),
      rerollBar(),
      purposeRow(),
      ...Object.keys(SLOT_KINDS).filter(k => !ROLE_KINDS.includes(k)).map(kindRow).filter(Boolean),
      ...(roleKinds().length ? [el("div", { class: "ddmb-sub", style: "margin:.6em 0 .2em" }, "Furniture from each room's purpose")] : []),
      ...roleKinds().map(kindRow).filter(Boolean),
      el("div", { class: "ddmb-hint" }, "Add one or more objects to each kind of spot. With several, each spot gets one of them at random. To change a single point, hover it in the preview and click it."),
  ];
  /** switches that decide what else is made with the scene */
  const extras = cls => [
    el("label", { class: cls, title: "Torches, lamps, braziers and fires become real lights, and the scene is made dark so they matter." }, el("input", { type: "checkbox", checked: S.opts.lights !== false, onchange: e => { S.opts.lights = e.target.checked; save(); } }), " Add lights (torches, lamps, fires)"),
    el("label", { class: cls, title: "A Journal with a page for every room (what it is for, what is in it) and a map pin on each room. Only the GM sees them." }, el("input", { type: "checkbox", checked: S.opts.notes !== false, onchange: e => { S.opts.notes = e.target.checked; save(); } }), " Add GM notes: a journal and a pin on each room")
  ];
  const secBuild = () => [
    el("button", { type: "button", title: "Keep these settings and looks as a card on the first screen of Simple mode", onclick: saveStart }, el("i", { class: "fa-solid fa-star" }), " Save as my starting point…"),
      ...extras("ddmb-check"),
      el("label", { class: "ddmb-num" }, "Scene name", el("input", { type: "text", value: S.name, onchange: e => { S.name = e.target.value || "Generated Dungeon"; } })),
      el("label", { class: "ddmb-num" }, "Pixels per square", el("input", { type: "number", min: 50, max: 200, step: 10, value: S.cellPx, onchange: e => { S.cellPx = Math.max(50, Math.min(200, Number(e.target.value) || 100)); e.target.value = S.cellPx; } })),
      el("button", { type: "button", class: "ddmb-build", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), " Build scene"),
  ];
  const buildBtn = () => el("button", { type: "button", class: "ddmb-build", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), " Build scene");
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
    try { if (ctx.saveFile) { ctx.saveFile(name, text); return notify(`Saving ${name}. Look in your Downloads folder. If nothing appears, press "Show text" and copy it from there.`); } } catch (e) { console.warn("Map Builder: saveFile failed", e); }
    try { const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "text/plain" })), download: name }); document.body.append(a); a.click(); a.remove(); } catch (e) { notify("The file could not be saved. Press \"Show text\" and copy it from there.", true); }
  };
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const t = el("textarea", { style: "position:fixed;opacity:0" }); t.value = text; document.body.append(t); t.select();
      try { return document.execCommand("copy"); } catch (e2) { return false; } finally { t.remove(); }
    }
  }
  async function importAnswer() {
    let r;
    if (!S.aiAnswer.trim()) { S.aiReport = "Paste the AI's answer into the box first."; return drawLeft(); }
    try { r = applyAnswer(parseAnswer(S.aiAnswer), S.items ?? [], S.packProfiles); } catch (e) { S.aiReport = e.message; return drawLeft(); }
    S.aiReport = reportText(r.report);
    if (!r.theme.assigns.length && !r.theme.look.room && !r.theme.look.wall) return drawLeft();
    S.userPresets = [...S.userPresets.filter(p => p.name !== r.theme.name), r.theme].sort((a, b) => a.name.localeCompare(b.name));
    try { await ctx.presets.save(S.userPresets); } catch (e) { notify("The theme was made but could not be saved to the data folder.", true); }
    saveStarts([...loadStarts().filter(x => x.id !== r.start.id), r.start]);
    S.pick = r.start.id; S.aiOpen = false; S.aiAnswer = "";
    notify(`"${r.theme.name}" is ready. You will find it as a starting point${S.simple ? " on the first screen" : " in Simple mode"} and under My themes.`);
    drawLeft();
  }
  const aiPanel = () => {
    if (!S.items) { ctx.getItems().then(i => { S.items = i; drawLeft(); }).catch(() => {}); return [el("div", { class: "ddmb-hint" }, "Loading your asset packs…")]; }
    const packs = myPacks(); S.aiPacks ??= new Set(packs);
    const sel = (slug, key, opts) => el("select", { onchange: e => setProfile(slug, key, typeof PACK_DEFAULT[key] === "number" ? Number(e.target.value) : e.target.value) }, ...opts.map(([v, t]) => el("option", { value: v, selected: String(profileOf(S.packProfiles, slug)[key]) === String(v) }, t)));
    return [
      el("h3", {}, "Design from your own packs with AI"),
      el("div", { class: "ddmb-hint" }, "1. Describe the building. 2. Copy the bundle and paste it into any AI chat. 3. Paste the AI's answer below. Only the names of your assets are sent, never the pictures."),
      el("label", { class: "ddmb-num", style: "display:block" }, "What do you want?", el("textarea", { rows: 3, style: "width:100%", placeholder: "for example: a sci-fi horror hospital with a flooded basement", oninput: e => { S.aiBrief = e.target.value; } }, S.aiBrief)),
      el("div", { class: "ddmb-sub" }, "Your packs"),
      packs.length ? null : el("div", { class: "ddmb-hint" }, "No packs are imported yet. Import a Dungeondraft pack first."),
      ...packs.map(slug => el("div", { class: "ddmb-pack" },
        el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: S.aiPacks.has(slug), onchange: e => { e.target.checked ? S.aiPacks.add(slug) : S.aiPacks.delete(slug); } }), " ", el("b", {}, slug)),
        el("div", { class: "ddmb-packrow" },
          el("label", { title: "How good this pack looks. The AI is asked to use the best-looking packs, and a mix never takes the best with the worst." }, "Quality ", sel(slug, "rank", [[1, "1 (rough)"], [2, "2"], [3, "3 (ok)"], [4, "4"], [5, "5 (best)"]])),
          el("label", {}, "View ", sel(slug, "view", [["top-down", "Top-down"], ["angled", "Angled"]])),
          el("label", { title: "Whether the pictures have shadows drawn into them" }, "Shadows ", sel(slug, "shadows", [["none", "None"], ["baked", "Drawn in"]])),
          el("label", { title: "Packs with the same name here are meant to be mixed. Left empty, packs whose names start the same (TC..., WFW...) are put together." }, "Style ", el("input", { type: "text", size: 8, value: profileOf(S.packProfiles, slug).group, placeholder: guessGroups(packs)[slug] ? `${guessGroups(packs)[slug]} (guessed)` : "e.g. scifi", onchange: e => setProfile(slug, "group", e.target.value.trim()) })),
          el("label", { title: "Automatic: a stair picture drawn the other way round from the spot (tall where the spot is wide) gets a quarter turn. Pick a turn if every stair in this pack is drawn another way." }, "Stairs turn ", sel(slug, "stairRot", [[0, "Automatic"], [90, "90°"], [180, "180°"], [270, "270°"]]))))),
      el("label", { class: "ddmb-num", style: "display:block", title: "A big set of packs makes a very long bundle. Short shows a few of every kind of furniture from each pack, enough for a good design, and fits in one message of a free AI chat." }, "Bundle size ",
        el("select", { onchange: e => { S.aiSize = e.target.value; try { localStorage.setItem("ddmb.aiSize", S.aiSize); } catch (er) {} } }, ...Object.entries(BUNDLE_SIZES).map(([k, v]) => el("option", { value: k, selected: (S.aiSize ?? localStorage.getItem("ddmb.aiSize") ?? "short") === k }, v.label)))),
      el("div", { class: "ddmb-row" },
        el("button", { type: "button", disabled: !packs.length, onclick: async () => notify((await copyText(bundleText())) ? "Bundle copied. Paste it into your AI chat." : "Could not copy. Use Download instead.", false) }, el("i", { class: "fa-solid fa-copy" }), " Copy bundle"),
        el("button", { type: "button", disabled: !packs.length, onclick: () => download("map-builder-bundle.txt", bundleText()) }, el("i", { class: "fa-solid fa-download" }), " Download .txt"),
        el("button", { type: "button", disabled: !packs.length, title: "Show the whole bundle in a box so you can select it and copy it yourself", onclick: () => { S.aiShow = !S.aiShow; drawLeft(); } }, el("i", { class: "fa-solid fa-eye" }), S.aiShow ? " Hide text" : " Show text")),
      S.aiShow && packs.length ? el("textarea", { rows: 8, style: "width:100%", readonly: true, onfocus: e => e.target.select() }, bundleText()) : null,
      el("div", { class: "ddmb-hint" }, "If the AI chat will not take a long paste, download the file and attach it instead."),
      el("div", { class: "ddmb-sub" }, "The AI's answer"),
      el("textarea", { rows: 6, style: "width:100%", placeholder: "Paste the answer here", oninput: e => { S.aiAnswer = e.target.value; } }, S.aiAnswer),
      el("button", { type: "button", class: "ddmb-build", onclick: importAnswer }, el("i", { class: "fa-solid fa-wand-magic-sparkles" }), " Check and import"),
      S.aiReport ? el("pre", { class: "ddmb-report" }, S.aiReport) : null,
      ...(S.userPresets.some(p => p.kit) ? [el("div", { class: "ddmb-sub" }, "Your own room types"), ...S.userPresets.filter(p => p.kit).map(p => el("div", { class: "ddmb-hint" }, el("b", {}, p.kit.name), ": ", Object.values(p.kit.rooms).map(r => r.name).join(", "), " (part of the theme \"", p.name, "\")")) ] : [])
    ];
  };
  // ---- Towns and cities: a whole settlement from above; pick buildings to build with their rooms, and a part to play at full size ----
  const townLoad = () => { try { return JSON.parse(store.get("town") || "null"); } catch (e) { return null; } };
  // quarters painted by hand: one number a square, kept as runs ("value:count,...")
  const paintPack = a => { if (!a) return null; const out = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; out.push(`${a[i]}:${j - i}`); i = j; } return out.join(","); };
  const paintUnpack = (str, n) => { if (!str) return null; const a = new Uint8Array(n); let i = 0; for (const r of str.split(",")) { const [v, k] = r.split(":").map(Number); a.fill(v, i, Math.min(n, i + k)); i += k; } return a; };
  const TOWN_BRUSHES = [[1, "Market", "a cobbled square", "#c9c3b4"], [2, "Rich quarter", "manors, big houses, room between them", "#e8c35a"], [3, "Poor quarter", "small houses in tight rows", "#b06a3c"], [4, "Park", "lawn and trees, no houses", "#8fd060"], [0, "Rub out", null, null]];
  const townSave = () => { const t = S.town; if (t) store.set("town", JSON.stringify({ size: t.size, walls: t.walls, water: t.water, shape: t.shape, climate: t.climate, land: t.land, must: t.must, labels: t.labels, seed: t.seed, look: t.look, picked: [...t.picked], part: t.part, name: t.name, streets: t.streets, crowd: t.crowd, paint: t.paint ? { size: t.size, cols: TOWN_SIZES[t.size].cols, runs: paintPack(t.paint) } : null })); };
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
      paint: o.paint?.size === size && o.paint.cols === Z.cols ? paintUnpack(o.paint.runs, Z.cols * Z.rows) : null, brush: 2, brushR: 6, streets: o.streets ?? "mixed", crowd: o.crowd ?? "usual" };
    townMake(); drawLeft(); draw();
  }
  function townClose() { S.town = null; drawLeft(); draw(); }
  const townReset = () => { const t = S.town; t.picked = new Set(); t.part = null; townMake(); drawLeft(); draw(); };
  const inPart = (b, R) => !!R && b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y;
  const ROOF_PREVIEW = { shingle: "#5c6474", tile: "#a8523a", thatch: "#b8995a", shake: "#705438" };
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
    if (T.grand) { paintCity(g, T, P, { labels: t.labels !== false, px });
      if (t.paint) { g.globalAlpha = t.mode === "paint" ? 0.45 : 0.15;
        for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols;) { const v = t.paint[y * T.cols + x]; let e = x + 1; while (e < T.cols && t.paint[y * T.cols + e] === v) e++;
          if (v) { g.fillStyle = WARD_BRUSHES.find(b => b[0] === v)?.[2] ?? "#fff"; g.fillRect(x, y, e - x, 1.02); } x = e; }
        g.globalAlpha = 1; }
      if (t.mode === "paint" && t.cursor) { g.strokeStyle = "#fff"; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(t.cursor.x, t.cursor.y, t.brushR, 0, 6.3); g.stroke(); }
      for (const b of T.buildings) { const on = t.picked.has(b.id); if (!on && b.id !== t.hover) continue;
        if (on) { g.fillStyle = "#e8c35a"; for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x]) g.fillRect(b.x + x, b.y + y, 1.02, 1.02); }
        g.strokeStyle = on ? "#fff3c0" : "rgba(255,255,255,.9)"; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h); }
      status.textContent = `Grand city: ${T.wards.length} wards, ${T.houses.length} houses, ${T.buildings.length} buildings you can build with their rooms, ${T.cols * 5}×${T.rows * 5} feet. ${t.mode === "part" ? "Drag to mark a part to play." : "Click a named building to build its rooms."}`;
      if (t.part) { const Q = t.part; g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(Q.x, Q.y, Q.w, Q.h); g.setLineDash([6 * px, 4 * px]); g.strokeStyle = "#ffe9a0"; g.lineWidth = 2 * px; g.strokeRect(Q.x, Q.y, Q.w, Q.h); g.setLineDash([]);
        g.fillStyle = "#ffe9a0"; g.font = `${12 * px}px sans-serif`; g.fillText(`${Q.w}×${Q.h} squares (${Q.w * 5}×${Q.h * 5} ft)`, Q.x + 4 * px, Q.y - 4 * px < 1 ? Q.y + 14 * px : Q.y - 4 * px); }
      return; }
    g.fillStyle = P.prev; g.fillRect(0, 0, T.cols, T.rows);
    for (const m of T.mounds ?? []) { const gr = g.createRadialGradient(m.x - m.r * 0.3, m.y - m.r * 0.3, 0, m.x, m.y, m.r); gr.addColorStop(0, "rgba(255,240,190,.2)"); gr.addColorStop(0.6, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.2)"); g.fillStyle = gr; g.beginPath(); g.arc(m.x, m.y, m.r, 0, 6.3); g.fill(); }
    for (const f of T.fields) { g.fillStyle = P.crops[f.crop][1]; g.fillRect(f.x, f.y, f.w, f.h); }
    if (T.isle) { g.beginPath(); g.rect(0, 0, T.cols, T.rows); T.isle.pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fillStyle = "#3f6a80"; g.fill("evenodd"); }
    for (const p of T.ponds ?? []) { g.beginPath(); p.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.fillStyle = p.kind === "marsh" ? "#4d6a5e" : P.snow ? "#b5cdd9" : "#3f6a80"; g.fill(); }
    for (const st of T.streams ?? []) { g.beginPath(); st.pts.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.strokeStyle = "#3f6a80"; g.lineWidth = st.w; g.lineJoin = "round"; g.stroke(); }
    if (T.cliff) { g.fillStyle = "#6e6a62"; for (let x = 0; x < T.cols; x++) { const y = T.cliff.ys[x]; g.fillRect(x, y - 1.2, 1.02, 2.4); } }
    for (const k of T.rocks ?? []) { g.fillStyle = "#8a867c"; g.beginPath(); g.arc(k.x, k.y, k.r, 0, 6.3); g.fill(); }
    for (const e of T.extras ?? []) { g.fillStyle = e.kind === "windmill" ? "#d9cdb4" : "#5a3e24"; g.beginPath(); g.arc(e.x, e.y, e.kind === "windmill" ? 1.8 : 1, 0, 6.3); g.fill(); }
    for (const y of T.yards) { g.fillStyle = y.kind === "graves" ? "#9a9a8a" : y.kind === "garden" ? P.garden : P.yard; g.fillRect(y.x, y.y, y.w, y.h); g.strokeStyle = "rgba(60,45,30,.6)"; g.lineWidth = px; g.strokeRect(y.x, y.y, y.w, y.h); }
    g.fillStyle = P.lawn; for (let i = 0; i < T.cols * T.rows; i++) if (T.grid[i] === 10) g.fillRect(i % T.cols, (i / T.cols) | 0, 1.02, 1.02); // parks
    if (T.river) { g.fillStyle = "#3f6a80"; g.beginPath(); T.river.rows.forEach(([a], y) => (y ? g.lineTo(a, y) : g.moveTo(a, 0))); g.lineTo(T.river.rows[T.rows - 1][0], T.rows);
      g.lineTo(T.river.rows[T.rows - 1][1], T.rows); for (let y = T.rows - 1; y >= 0; y--) g.lineTo(T.river.rows[y][1], y); g.closePath(); g.fill(); }
    if (T.sea) { const fy = T.sea.side > 0 ? T.rows : 0; g.fillStyle = "#3f6a80"; g.beginPath(); T.sea.edge.forEach((e, x) => (x ? g.lineTo(x, e) : g.moveTo(0, e))); g.lineTo(T.cols, fy); g.lineTo(0, fy); g.closePath(); g.fill(); }
    if (T.hill) { const gr = g.createRadialGradient(T.hill.x - T.hill.r * 0.25, T.hill.y - T.hill.r * 0.25, 0, T.hill.x, T.hill.y, T.hill.r); // the hill: lit from the top left
      gr.addColorStop(0, "rgba(255,240,190,.22)"); gr.addColorStop(0.7, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,.18)"); g.fillStyle = gr; g.beginPath(); g.arc(T.hill.x, T.hill.y, T.hill.r, 0, 6.3); g.fill(); }
    if (T.castle) { g.fillStyle = "#8a7858"; g.fillRect(T.castle.x, T.castle.y, T.castle.w, T.castle.h); }
    for (const r of T.roads) { g.fillStyle = r.kind === "quay" ? "#9a958a" : r.kind === "pier" ? "#8a6a44" : P.road; g.fillRect(r.x, r.y, r.w, r.h); }
    g.fillStyle = "#8d877c"; for (const b of T.spans ?? []) g.fillRect(b.x, b.y, b.w, b.h);
    for (const b of T.sea?.boats ?? []) { g.fillStyle = "#7a5230"; g.beginPath(); g.ellipse(b.x, b.y, b.len / 2, b.w / 2, b.a, 0, 6.3); g.fill(); }
    for (const s of T.squares) { g.fillStyle = s.kind === "green" ? P.green : "#8f8a80"; g.fillRect(s.x, s.y, s.w, s.h); }
    for (const tr of T.trees) { g.fillStyle = tr.kind === "palm" ? "#5f9440" : tr.kind === "pine" ? "#2f4a2c" : tr.kind === "willow" ? "#56703a" : tr.fruit ? "#4c7334" : "#3a5e2e"; g.beginPath(); g.arc(tr.x, tr.y, tr.r, 0, 6.3); g.fill(); }
    if (T.wall || T.castle || T.monastery) { g.fillStyle = "#86827a"; for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols; x++) if (T.grid[y * T.cols + x] === 3) g.fillRect(x, y, 1.02, 1.02);
      g.fillStyle = "#4f5462"; for (const gt of T.wall?.gates ?? []) if (gt.roof) g.fillRect(gt.roof.x, gt.roof.y, gt.roof.w, gt.roof.h);
      for (const tw of [...(T.wall?.towers ?? []), ...(T.wall?.gates ?? []).flatMap(gt => gt.towers ?? []), ...(T.castle?.towers ?? [])]) { g.fillStyle = "#4a5060"; g.beginPath(); g.arc(tw.x, tw.y, tw.r, 0, 6.3); g.fill(); } }
    for (const b of T.buildings) {
      const on = t.picked.has(b.id);
      g.fillStyle = on ? "#e8c35a" : T.climate === "snow" ? "#d9dee2" : ROOF_PREVIEW[b.roofStyle] ?? "#8a5a40";
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x]) g.fillRect(b.x + x, b.y + y, 1.02, 1.02);
      if (on || b.id === t.hover) { g.strokeStyle = on ? "#fff3c0" : "rgba(255,255,255,.8)"; g.lineWidth = 2 * px; g.strokeRect(b.x, b.y, b.w, b.h); }
    }
    if (t.labels !== false) for (const pl of T.places ?? []) { // the names of the places that matter, as tags over the map
      const fs = 11 * px; g.font = `600 ${fs}px sans-serif`; const w = g.measureText(pl.text).width + 8 * px, h = fs + 6 * px;
      g.fillStyle = pl.kind === "gate" ? "rgba(40,44,56,.85)" : "rgba(20,20,20,.78)"; g.fillRect(pl.x - w / 2, pl.y - h / 2, w, h);
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(pl.text, pl.x, pl.y + px);
    }
    if (t.paint) { // the quarters painted, over the preview (faint when another tool is in use)
      g.globalAlpha = t.mode === "paint" ? 0.45 : 0.18;
      for (let y = 0; y < T.rows; y++) for (let x = 0; x < T.cols;) { const v = t.paint[y * T.cols + x]; let e = x + 1; while (e < T.cols && t.paint[y * T.cols + e] === v) e++;
        if (v) { g.fillStyle = TOWN_BRUSHES.find(b => b[0] === v)[3]; g.fillRect(x, y, e - x, 1.02); } x = e; }
      g.globalAlpha = 1;
    }
    if (t.mode === "paint" && t.cursor) { g.strokeStyle = "#fff"; g.lineWidth = 1.5 * px; g.beginPath(); g.arc(t.cursor.x, t.cursor.y, t.brushR, 0, 6.3); g.stroke(); }
    status.textContent = `${TOWN_SIZES[t.size].name}: ${T.buildings.length} buildings, ${T.cols * 5}×${T.rows * 5} feet. ${t.mode === "part" ? "Drag to mark a part to play." : t.mode === "paint" ? "Paint over the preview; the town is laid out again when you let go." : "Click a building to build its rooms inside."} Seed: ${t.seed}.`;
    if (t.part) { const P = t.part; g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(P.x, P.y, P.w, P.h); g.setLineDash([6 * px, 4 * px]); g.strokeStyle = "#ffe9a0"; g.lineWidth = 2 * px; g.strokeRect(P.x, P.y, P.w, P.h); g.setLineDash([]);
      g.fillStyle = "#ffe9a0"; g.font = `${12 * px}px sans-serif`; g.fillText(`${P.w}×${P.h} squares (${P.w * 5}×${P.h * 5} ft)`, P.x + 4 * px, P.y - 4 * px < 1 ? P.y + 14 * px : P.y - 4 * px); }
  }
  const TOWN_MAX_PART = 120;
  function townDown(ev) {
    const t = S.town, { fx, fy } = cellAt(ev);
    if (t.mode === "part") { t.drag = { x: Math.floor(fx), y: Math.floor(fy) }; canvas.setPointerCapture(ev.pointerId); return; }
    if (t.mode === "paint") { t.painting = true; canvas.setPointerCapture(ev.pointerId); townDab(fx, fy); draw(); return; }
    const b = buildingAt(t.T, fx, fy); if (!b) return;
    t.picked.has(b.id) ? t.picked.delete(b.id) : t.picked.add(b.id); townSave(); drawLeft(); draw();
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
    const b = buildingAt(T, fx, fy);
    if ((b?.id ?? null) !== (t.hover ?? null)) { t.hover = b?.id ?? null; draw(); }
    if (b) showTip(ev, [`${b.label}: ${b.rooms} rooms, ${b.floors} floor${b.floors > 1 ? "s" : ""}`, t.picked.has(b.id) ? "Built with its rooms inside. Click to leave it a roof only." : "Click to build it with its rooms inside."]); else hideTip();
  }
  function townUp() { const t = S.town;
    if (t.painting) { t.painting = false; if (t.paint && !t.paint.some(Boolean)) t.paint = null; t.picked = new Set(); townMake(); drawLeft(); draw(); return; }
    if (!t.drag) return; t.drag = null; if (t.part && (t.part.w < 8 || t.part.h < 8)) t.part = null; townSave(); drawLeft(); draw(); }
  /** Build the town map, or the part marked at full size. On the map the buildings picked are built first, each as a scene of its own with
   *  all its floors, and pinned. In a part they are built in place: their floors become levels of the part's scene, and you walk in at the door. */
  async function townBuild(full) {
    const t = S.town, T = t.T, name = (t.name || `${TOWN_SIZES[t.size].name} ${t.seed}`).trim(), R = full ? t.part : null;
    const list = T.buildings.filter(b => t.picked.has(b.id) && (!full || inPart(b, R)));
    const each = async fn => { // set the builder up for each building in turn, then put it back as it was
      const keep = { ...S, opts: JSON.parse(JSON.stringify(S.opts)) }, town = S.town;
      S.town = null;
      try {
        for (const [i, b] of list.entries()) {
          notify(`Building ${b.label.toLowerCase()} ${i + 1} of ${list.length} with its rooms…`);
          S.opts = { ...S.opts, ...townBuildingOpts(b) }; S.seed = b.seed; S.levelState = {}; S.name = `${name} - ${b.label} ${b.id + 1}`;
          regenerate(true); S.preset = town.look; await applyPreset();
          await fn(b);
        }
      } finally { Object.assign(S, keep); S.town = town; }
    };
    if (full) {
      const h = await ctx.buildTown?.({ T, name: `${name} - ${R.w}x${R.h} at ${R.x},${R.y}`, R, links: [], cellPx: S.cellPx, full, inPlace: list.map(b => b.id) });
      if (h?.place) { await each(async b => { try { await h.place(S, b); } catch (e) { console.error(e); notify(`${b.label} ${b.id + 1} could not be built in place: ${e.message}`, true); } }); await h.finish(); }
    } else {
      const links = [];
      if (list.length) await each(async b => { await ctx.build(S); links.push({ id: b.id, name: S.name, label: T.places?.find(p => p.id === b.id)?.text ?? `${b.label} ${b.id + 1}`, x: b.x + b.w / 2, y: b.y + b.h / 2 }); });
      await ctx.buildTown?.({ T, name, R, links, cellPx: S.cellPx, full });
    }
    drawLeft(); draw();
  }
  /** The toolbar over the town's map, in the style of the room view: the three tools, what to do with the one in use, and its buttons. */
  const TOWN_TOOLS = [["pick", "Pick buildings", "fa-hand-pointer"], ["paint", "Paint quarters", "fa-paintbrush"], ["part", "Mark a part to play", "fa-vector-square"]];
  function drawTownHud() {
    const t = S.town, T = t.T, redraw = () => { drawLeft(); draw(); };
    const picked = T.buildings.filter(b => t.picked.has(b.id)), inside = t.part ? T.buildings.filter(b => inPart(b, t.part)) : [];
    const steps = (...l) => el("ol", { class: "ddmb-steplist" }, ...l.map(x => el("li", {}, x)));
    const zoom = el("span", { class: "ddmb-hudzoom" },
      el("button", { type: "button", title: "Zoom out", onclick: () => { S.zoom = Math.max(1, (S.zoom ?? 1) / 1.5); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-minus" })),
      el("button", { type: "button", title: "Show the whole town", onclick: () => { S.zoom = 1; draw(); } }, "Fit"),
      el("button", { type: "button", title: "Zoom in (scroll to move around)", onclick: () => { S.zoom = Math.min(6, (S.zoom ?? 1) * 1.5); draw(); } }, el("i", { class: "fa-solid fa-magnifying-glass-plus" })));
    if (!townAdv() && t.mode === "paint") t.mode = "pick"; // (painting is in Advanced)
    const brushes = T.grand ? [...WARD_BRUSHES.map(([v, k, col]) => [v, (k === "homes" ? "Houses" : WARD_KINDS[k].name.replace(/ Ward$/, "")), WARD_KINDS[k].name, col]), [0, "Rub out", null, null]] : TOWN_BRUSHES;
    if (T.grand && t.brush < 11 && t.brush !== 0) t.brush = 18;
    if (!T.grand && t.brush > 10) t.brush = 2;
    const body = {
      pick: () => [
        steps("Click a building on the map to build it with its rooms inside (it turns gold). Click it again to leave it a roof only.",
          "Choose the look of their insides below.",
          "Build the town map (each picked building becomes a scene of its own, with a pin on the map), or mark a part to play and build that: there they are built in place, and you walk in at the door."),
        el("div", { class: "ddmb-hudrow" },
          el("span", { class: "ddmb-hudnote" }, picked.length ? `${picked.length} picked` : "None picked yet"),
          picked.length ? el("button", { type: "button", onclick: () => { t.picked = new Set(); townSave(); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }), " Let them all go") : null,
          el("label", { class: "ddmb-inline" }, "Look inside ", el("select", { onchange: e => { t.look = e.target.value; townSave(); } },
            el("optgroup", { label: "Built-in themes" }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: t.look === "t:" + p.id }, p.name))),
            S.userPresets.length ? el("optgroup", { label: "My themes" }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: t.look === "u:" + p.name }, p.name))) : null)))],
      paint: () => [
        T.grand ? steps("Pick a brush: the kind of ward you want there.", "Drag over the wards you want to change. A ward takes the kind painted over a quarter of it or more.", "Let go: the city is laid out again with your wards (the castle, the market, the docks, a cemetery...).")
          : steps("Pick a brush: what that part of the town should be.", "Drag over the map. The colour shows where you painted.", "Let go: the town is laid out again with your quarters. Paint a market over a street so it can be reached."),
        el("div", { class: "ddmb-hudrow" }, ...brushes.map(([v, a, sub, col]) => el("button", { type: "button", class: t.brush === v ? "on" : "", title: sub ?? "Takes the painting away", onclick: () => { t.brush = v; drawHud(); } },
          col ? el("i", { class: "ddmb-swatch", style: `background:${col}` }) : el("i", { class: "fa-solid fa-eraser" }), " " + a))),
        el("div", { class: "ddmb-hudrow" },
          el("label", { class: "ddmb-inline" }, "Brush size ", el("input", { type: "range", min: 2, max: T.grand ? 40 : 20, step: 1, value: t.brushR, oninput: e => { t.brushR = Number(e.target.value); draw(); } })),
          t.paint ? el("button", { type: "button", onclick: () => { t.paint = null; t.picked = new Set(); townMake(); redraw(); } }, el("i", { class: "fa-solid fa-trash" }), " Clear the painting") : null),
        el("div", { class: "ddmb-sub" }, "Painting lays the town out again, so the buildings picked are let go.")],
      part: () => [
        steps(`Drag a box over the map round the streets you want to play in (up to ${TOWN_MAX_PART}×${TOWN_MAX_PART} squares, one square is 5 feet). Drag again to change it.`,
          "Switch to Pick buildings and click the ones in the box you want to walk into.",
          "Press Build this part: a scene at full size with walls and doors, the picked buildings built in place with their floors as levels."),
        el("div", { class: "ddmb-hudrow" },
          el("span", { class: "ddmb-hudnote" }, t.part ? `${t.part.w}×${t.part.h} squares (${t.part.w * 5}×${t.part.h * 5} ft), ${inside.length} building${inside.length === 1 ? "" : "s"}, ${inside.filter(b => t.picked.has(b.id)).length} picked` : "No part marked yet"),
          t.part ? el("button", { type: "button", onclick: () => { t.part = null; townSave(); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }), " Clear") : null,
          t.part ? el("button", { type: "button", class: "on", onclick: () => townBuild(true) }, el("i", { class: "fa-solid fa-person-walking" }), " Build this part") : null)]
    }[t.mode]();
    hud.replaceChildren(
      el("div", { class: "ddmb-hudrow ddmb-hudtools" }, ...TOWN_TOOLS.filter(([k]) => townAdv() || k !== "paint").map(([k, a, icon]) => el("button", { type: "button", class: t.mode === k ? "on" : "", onclick: () => { t.mode = k; t.cursor = null; redraw(); } }, el("i", { class: `fa-solid ${icon}` }), " " + (T.grand && k === "paint" ? "Paint wards" : a))), zoom),
      ...body);
  }
  /** The town window's own left side: three steps (lay out the town, change it on the map, build), in the style of the building wizard. */
  // Simple or Advanced, as in the building maker (remembered)
  const townAdv = () => { try { return localStorage.getItem("ddmb.townAdv") === "1"; } catch (e) { return false; } };
  const setTownAdv = on => { try { localStorage.setItem("ddmb.townAdv", on ? "1" : "0"); } catch (e) {} const t = S.town; if (t && !on && t.mode === "paint") t.mode = "pick"; drawLeft(); draw(); };
  // Simple mode's settings: the water and the land together
  const TOWN_SETTINGS = [["inland", "Inland", "fields and roads all round", "none", []], ["river", "On a river", "a river through it, with bridges", "river", []], ["coast", "On the coast", "the sea along one side, a harbour", "coast", []],
    ["bay", "Round a bay", "the town round a harbour bay", "bay", []], ["cliffs", "Sea and cliffs", "squeezed between the sea and a cliff", "coast", ["cliffs"]], ["mountain", "Under a cliff", "high ground above it (a castle there in a big city)", "none", ["cliffs"]]];
  const townSetting = t => TOWN_SETTINGS.find(([, , , w, l]) => w === t.water && l.length === t.land.length && l.every(k => t.land.includes(k)))?.[0] ?? null;
  const TOWN_STEPS = [["fa-map", "Lay out"], ["fa-paintbrush", "Change"], ["fa-hammer", "Build"]];
  const TOWN_TOOL_TEXT = { pick: "Click buildings on the map to build them with their rooms inside. Picked ones turn gold.", paint: "Brush a market, a rich or poor quarter, or a park over the map. The town is laid out again round it.", part: "Drag a box round the streets you want to play in at full size, with walls and doors." };
  function drawTownApp() {
    const t = S.town; if (!t) return;
    root.classList.add("ddmb-wiz", "ddmb-town", "ddmb-townapp");
    drawHud();
    t.step ??= 0;
    const go = i => { t.step = i; drawLeft(); };
    const body = [townStepLayout, townStepChange, townStepBuild][t.step]();
    fill(left, el("div", { class: "wz" },
      el("header", { class: "wz-title" }, "Town and City Builder"),
      el("div", { class: "ddmb-modes ddmb-simple" },
        el("button", { type: "button", class: townAdv() ? "" : "on", title: "Just the main choices: size, setting, climate", onclick: () => setTownAdv(false) }, "Simple"),
        el("button", { type: "button", class: townAdv() ? "on" : "", title: "Every setting: shape, wall, water, land, what it always has, street style, how crowded, painting wards", onclick: () => setTownAdv(true) }, "Advanced")),
      el("div", { class: "wz-progress" }, ...TOWN_STEPS.map(([icon, label], i) => el("div", { class: "wz-pstep" + (i === t.step ? " active" : i < t.step ? " done" : ""), onclick: () => go(i) }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("label", {}, `${i + 1}. ${label}`)))),
      el("div", { class: "wz-body" }, ...body.filter(Boolean)),
      el("div", { class: "wz-foot" },
        el("button", { type: "button", disabled: t.step === 0, onclick: () => go(t.step - 1) }, "Back"),
        t.step < 2 ? el("button", { type: "button", class: "wz-next", onclick: () => go(t.step + 1) }, "Next") : null)));
  }
  // (what the water means in a grand city: a harbour on the coast or the bay)
  const GRAND_WATER = { coast: ["Coast", "a harbour: docks, piers, ships, a lighthouse"], bay: ["Bay", "the city round a harbour bay, a lighthouse"] };
  const townStepLayout = () => {
    const t = S.town, T = t.T;
    if (!townAdv()) return [
      wzHead("Lay out the town"),
      el("div", { class: "wz-subheader" }, "Choose its size, setting and climate. Press New town until you like the map on the right. Advanced (above) has every other setting."),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Size"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SIZES).map(([k, v]) => tile(v.name, v.text, t.size === k, () => { if (t.size !== k) t.paint = null; t.size = k; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Setting"),
        el("div", { class: "wz-tiles" }, ...TOWN_SETTINGS.map(([k, a, b, w, l]) => tile(a, b, townSetting(t) === k, () => { t.water = w; t.land = [...l]; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Climate"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_CLIMATES).map(([v, [a, b]]) => tile(a, b, t.climate === v, () => { t.climate = v; townReset(); })))),
      el("button", { type: "button", class: "wz-big", onclick: () => { t.seed = randomSeed(); townReset(); } }, el("i", { class: "fa-solid fa-dice" }), " New town"),
      T.grand ? el("div", { class: "ddmb-hint" }, `${T.wards.length} wards, ${T.houses.length} houses, ${T.buildings.length} buildings with rooms.`) : el("div", { class: "ddmb-hint" }, `${T.buildings.length} buildings.`)];
    const count = k => T.buildings.filter(b => b.type === k).length, kinds = Object.entries(TOWN_TYPES).map(([k, v]) => [count(k), v]).filter(([n]) => n);
    return [
      wzHead("Lay out the town"),
      el("div", { class: "wz-subheader" }, "Choose its size, shape, wall, water, climate and land. Press New town until you like the map on the right."),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Size"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SIZES).map(([k, v]) => tile(v.name, v.text, t.size === k, () => { if (t.size !== k) t.paint = null; t.size = k; townReset(); })))),
      T.grand ? null : el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Shape"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_SHAPES).map(([k, [a, b]]) => tile(a, b, t.shape === k, () => { t.shape = k; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Town wall"),
        el("div", { class: "wz-tiles" }, ...[["auto", "As fits", "a town or city has one"], [true, "Wall", "with gates and towers"], [false, "No wall", null]].map(([v, a, b]) => tile(a, b, t.walls === v, () => { t.walls = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Water"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_WATERS).filter(([v]) => !(T.grand && (v === "lake" || v === "island"))).map(([v, [a, b]]) => T.grand && GRAND_WATER[v] ? [v, GRAND_WATER[v]] : [v, [a, b]]).map(([v, [a, b]]) => tile(a, b, t.water === v, () => { t.water = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Climate"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_CLIMATES).map(([v, [a, b]]) => tile(a, b, t.climate === v, () => { t.climate = v; townReset(); })))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "The land round it (any of them)"),
        el("div", { class: "wz-tiles" }, ...Object.entries(TOWN_LAND).map(([v, [a, b]]) => tile(a, b, t.land.includes(v), () => { t.land = t.land.includes(v) ? t.land.filter(k => k !== v) : [...t.land, v]; townReset(); })))),
      T.grand ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Streets"),
        el("div", { class: "wz-tiles" }, ...[["organic", "Winding", "every street curves; old cities grew so"], ["mixed", "Mixed", "winding, with the trades wards ruled"], ["grid", "Planned", "every ward ruled in a grid"]].map(([v, a, b]) => tile(a, b, t.streets === v, () => { t.streets = v; townReset(); })))) : null,
      T.grand ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "How crowded"),
        el("div", { class: "wz-tiles" }, ...[["roomy", "Roomy", "gardens behind the houses, gaps between them"], ["usual", "Usual", null], ["packed", "Packed", "houses wall to wall, rows deep, bigger blocks"]].map(([v, a, b]) => tile(a, b, t.crowd === v, () => { t.crowd = v; townReset(); })))) : null,
      townMustPanel(),
      el("label", { class: "ddmb-inline" }, el("input", { type: "checkbox", checked: t.labels !== false, onchange: e => { t.labels = e.target.checked; townSave(); draw(); } }), " Show the names of places on the map"),
      el("button", { type: "button", class: "wz-big", onclick: () => { t.seed = randomSeed(); townReset(); } }, el("i", { class: "fa-solid fa-dice" }), " New town"),
      T.grand ? el("div", { class: "ddmb-hint" }, `${T.wards.length} wards: ${T.wards.map(w => w.name).join(", ")}.`) : el("div", { class: "ddmb-hint" }, `${T.buildings.length} buildings: ${kinds.map(([n, v]) => `${n} ${v.toLowerCase()}${n > 1 && !/s$/.test(v) ? "s" : ""}`).join(", ")}.`)
    ];
  };
  // the buildings every town made here has, and how many of each: any kind of building, your own kinds too
  const townMustPanel = () => {
    const t = S.town, must = townMust(t), kits = townKits();
    const kinds = [...Object.entries(TOWN_MUST).map(([k, v]) => [k, v.name]), ...[...kits].map(([k, n]) => [k, `${n} (yours)`])];
    const set = (k, n) => { const m = { ...townMust(t) }; if (n > 0) m[k] = Math.min(8, n); else delete m[k]; t.must = m; townMake(); drawLeft(); draw(); };
    const miss = {}; for (const k of t.T?.missing ?? []) miss[k] = (miss[k] ?? 0) + 1;
    const name = k => TOWN_MUST[k]?.name ?? kits.get(k) ?? k;
    return el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Always has"),
      el("div", { class: "ddmb-hint" }, "The important buildings every town made here gets, and how many of each. Ordinary houses fill the rest. Each one is named on the map (\"Inn 2\"), to rename later."),
      el("div", { class: "ddmb-mustlist" }, ...kinds.map(([k, n]) => { const v = must[k] | 0;
        return el("div", { class: "ddmb-mustrow" + (v ? " on" : "") }, el("span", { class: "ddmb-mustname" }, n),
          el("button", { type: "button", disabled: !v, title: "One fewer", onclick: () => set(k, v - 1) }, "−"),
          el("span", { class: "ddmb-mustn" }, String(v)),
          el("button", { type: "button", disabled: v >= 8, title: "One more", onclick: () => set(k, v + 1) }, "+")); })),
      Object.keys(miss).length ? el("div", { class: "ddmb-hint ddmb-warn" }, `No room for: ${Object.entries(miss).map(([k, n]) => `${n} ${name(k).toLowerCase()}`).join(", ")}. Try a bigger size or press New town.`) : null,
      t.must ? el("button", { type: "button", onclick: () => { t.must = null; townMake(); drawLeft(); draw(); } }, "Back to the usual for this size") : null);
  };
  const townStepChange = () => {
    const t = S.town, T = t.T, picked = T.buildings.filter(b => t.picked.has(b.id));
    const state = { pick: picked.length ? `${picked.length} picked` : "none picked", paint: t.paint ? "some painted" : "nothing painted", part: t.part ? `${t.part.w}×${t.part.h} squares marked` : "none marked" };
    return [
      wzHead("Change it on the map"),
      el("div", { class: "wz-subheader" }, "All of this is optional. Choose a tool, then use it on the map. Its steps and buttons show above the map."),
      el("div", { class: "wz-list ddmb-townlist" }, ...TOWN_TOOLS.filter(([k]) => townAdv() || k !== "paint").map(([k, a, icon]) => el("div", { class: "wz-row" + (t.mode === k ? " selected" : ""), onclick: () => { t.mode = k; t.cursor = null; drawLeft(); draw(); } },
        el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })),
        el("div", { class: "ddmb-townrow" }, el("div", { class: "wz-rname" }, a), el("small", {}, `${TOWN_TOOL_TEXT[k]} (${state[k]})`)))))
    ];
  };
  const townStepBuild = () => {
    const t = S.town, T = t.T, picked = T.buildings.filter(b => t.picked.has(b.id)), inside = t.part ? T.buildings.filter(b => inPart(b, t.part)) : [];
    const pin = inside.filter(b => t.picked.has(b.id)).length;
    return [
      wzHead("Build"),
      el("label", { class: "wz-field" }, "Scene name", el("input", { type: "text", value: t.name, placeholder: `${TOWN_SIZES[t.size].name} ${t.seed}`, onchange: e => { t.name = e.target.value; townSave(); } })),
      picked.length ? el("label", { class: "wz-field" }, "Look inside the picked buildings", el("select", { onchange: e => { t.look = e.target.value; townSave(); } },
        el("optgroup", { label: "Built-in themes" }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: t.look === "t:" + p.id }, p.name))),
        S.userPresets.length ? el("optgroup", { label: "My themes" }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: t.look === "u:" + p.name }, p.name))) : null)) : null,
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "The whole town, from above"),
        el("div", { class: "ddmb-hint ddmb-townhint" }, picked.length ? `One scene of the whole town to look at, with the ${picked.length} picked building${picked.length === 1 ? "" : "s"} built as scenes of their own and pinned on it.` : "One scene of the whole town to look at. No buildings are picked, so none get their rooms."),
        el("button", { type: "button", class: "wz-big", onclick: () => townBuild(false) }, el("i", { class: "fa-solid fa-map" }), " Build the town map")),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "A part to play in, at full size"),
        t.part ? el("div", { class: "ddmb-hint ddmb-townhint" }, `${t.part.w}×${t.part.h} squares (${t.part.w * 5}×${t.part.h * 5} feet) with ${inside.length} building${inside.length === 1 ? "" : "s"}. Walls and doors on every building; ${pin ? `the ${pin} picked one${pin === 1 ? " is" : "s are"} built in place, to walk in at the door.` : "pick buildings in it to walk into them."}`)
          : el("div", { class: "ddmb-hint ddmb-townhint" }, "No part is marked yet. Mark one first."),
        t.part ? el("button", { type: "button", class: "wz-big", onclick: () => townBuild(true) }, el("i", { class: "fa-solid fa-person-walking" }), " Build the part")
          : el("button", { type: "button", class: "wz-big", onclick: () => { t.mode = "part"; t.step = 1; drawLeft(); draw(); } }, el("i", { class: "fa-solid fa-vector-square" }), " Mark a part"))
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
    if (!name) { S.handMsg = "Give it a name first."; return drawLeft(); }
    if (!H.ground.length) { S.handMsg = "List at least one room on the ground floor."; return drawLeft(); }
    const id = H.kitId ?? ("my" + (name.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "own") + Math.floor(hash01(name + Date.now()) * 1e4));
    const names = new Set(H.ground.map(e => e[0])), up = new Set(H.upper.map(e => e[0]));
    const fixNear = (list, have) => list.map(([n, w, big]) => [n, w?.startsWith("near:") && !have.has(w.slice(5)) ? "any" : w, big]); // a "next to" room that was taken out
    const { kit, problems } = cleanKit({ id, name, hand: true, building: { ground: fixNear(H.ground, names), upper: fixNear(H.upper, up), fillers: H.fillers.length ? H.fillers : [...names], upfill: H.upper.length ? [...new Set([...H.fillers.filter(n => up.has(n)), ...up])] : [] } });
    if (!kit) { S.handMsg = problems.join("\n"); return drawLeft(); }
    registerKit(kit);
    const v = SIZES[H.size] ?? SIZES.medium, opts = { layout: H.kind, buildingType: kit.id, rooms: v[1], cols: v[2], rows: v[3], floors: H.floors, basements: 0, roof: false, windows: "some" };
    const label = n => (PURPOSES[n]?.name ?? n).split(" / ")[0];
    const has = [...new Set([...H.ground, ...H.upper].map(e => label(e[0])))].slice(0, 6);
    const st = { id: H.editing ?? ("u:" + name), name, text: H.text.trim().slice(0, 160) || `Your own building: ${has.slice(0, 4).join(", ").toLowerCase()}.`, opts, preset: H.look, belowTheme: "dungeon", kit, has, hand: true };
    saveStarts([...loadStarts().filter(x => x.id !== st.id && x.name !== name), st]);
    if (S.recipe === st.id) S.recipe = null; // built again from the new list when picked
    S.pick = st.id; S.hand = null; S.handMsg = "";
    notify(`"${name}" was saved as a starting point. Pick it and press Next to see it.`); drawLeft();
  }
  const handPanel = () => {
    const H = S.hand, rooms = HAND_ROOMS(), redraw = () => drawLeft();
    const roomSel = (val, set) => el("select", { onchange: e => { set(e.target.value); redraw(); } }, ...rooms.map(([k, n]) => el("option", { value: k, selected: k === val }, n)));
    const progRows = (list, floorName) => [
      ...list.map((e, i) => { const others = [...new Set(list.filter((_, j) => j !== i).map(x => x[0]))].filter(n => n !== e[0]);
        const wh = [["front", i === 0 && floorName === "ground" ? "By the front door" : "At the front"], ["back", "At the back"], ["any", "Anywhere"], ...others.map(n => ["near:" + n, `Next to the ${(PURPOSES[n]?.name ?? n).split(" / ")[0].toLowerCase()}`])];
        return el("div", { class: "ddmb-row ddmb-handrow" },
          roomSel(e[0], v => { e[0] = v; }),
          el("select", { title: "Where in the building this room goes", onchange: ev => { e[1] = ev.target.value; } }, ...wh.map(([k, t]) => el("option", { value: k, selected: k === (e[1] ?? "any") }, t))),
          el("label", { class: "ddmb-check", title: "A main room is made bigger than the others" }, el("input", { type: "checkbox", checked: !!e[2], onchange: ev => { e[2] = ev.target.checked ? 1 : 0; } }), " big"),
          el("a", { title: "Move up", class: i ? "" : "off", onclick: () => { if (i) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; redraw(); } } }, el("i", { class: "fa-solid fa-arrow-up" })),
          el("a", { title: "Take this room out", onclick: () => { list.splice(i, 1); redraw(); } }, el("i", { class: "fa-solid fa-xmark" }))); }),
      el("button", { type: "button", class: "wz-small", disabled: list.length >= 20, onclick: () => { list.push(["bedroom", "any"]); redraw(); } }, el("i", { class: "fa-solid fa-plus" }), " Add a room")];
    return [
      el("div", { class: "ddmb-hint" }, "Say which rooms the building has and where they go. The map builder lays them out, adds hallways, doors and stairs, and furnishes every room."),
      el("label", { class: "wz-field" }, "Name", el("input", { type: "text", value: H.name, placeholder: "for example: Bakery", oninput: e => { H.name = e.target.value; } })),
      el("label", { class: "wz-field" }, "Description (optional)", el("input", { type: "text", value: H.text, oninput: e => { H.text = e.target.value; } })),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Kind of building"),
        el("div", { class: "wz-tiles" }, tile("House", "rooms off a hallway", H.kind === "house", () => { H.kind = "house"; redraw(); }, "fa-house"), tile("Block", "rooms side by side", H.kind === "building", () => { H.kind = "building"; redraw(); }, "fa-building"))),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Size"),
        el("div", { class: "wz-tiles" }, ...SIZE_TILES.map(([k, v]) => tile(v[0], `about ${v[1]} rooms`, H.size === k, () => { H.size = k; redraw(); })))),
      el("div", { class: "wz-attrs" }, stepper("Floors above ground", H.floors, 1, 12, n => { H.floors = n; redraw(); })),
      el("div", { class: "wz-glabel" }, "Ground floor"),
      el("div", { class: "ddmb-hint" }, "The first room is the one the front door opens into, when it is “by the front door”. Rooms are made in this order, so put the ones that matter most at the top."),
      ...progRows(H.ground, "ground"),
      H.floors > 1 ? el("div", { class: "wz-glabel" }, "Upper floors") : null,
      H.floors > 1 ? el("div", { class: "ddmb-hint" }, "Every floor above the ground gets these rooms. Leave the list empty to use the ground floor's list.") : null,
      ...(H.floors > 1 ? progRows(H.upper, "upper") : []),
      el("div", { class: "wz-glabel" }, "Extra rooms"),
      el("div", { class: "ddmb-hint" }, "A bigger building has more rooms than the lists above. The rest are picked from these."),
      el("div", { class: "ddmb-handfill" }, ...rooms.map(([k, n]) => el("label", { class: "ddmb-check" }, el("input", { type: "checkbox", checked: H.fillers.includes(k), onchange: e => { H.fillers = e.target.checked ? [...H.fillers, k] : H.fillers.filter(x => x !== k); } }), " ", n.split(" / ")[0]))),
      el("label", { class: "wz-field" }, "Look", el("select", { onchange: e => { H.look = e.target.value; } },
        el("optgroup", { label: "Built-in themes" }, ...THEMES.map(p => el("option", { value: "t:" + p.id, selected: H.look === "t:" + p.id }, p.name))),
        S.userPresets.length ? el("optgroup", { label: "My themes" }, ...S.userPresets.map(p => el("option", { value: "u:" + p.name, selected: H.look === "u:" + p.name }, p.name))) : null)),
      el("button", { type: "button", class: "ddmb-build", onclick: saveHand }, el("i", { class: "fa-solid fa-floppy-disk" }), H.editing ? " Save changes" : " Save as a starting point"),
      S.handMsg ? el("pre", { class: "ddmb-report" }, S.handMsg) : null
    ];
  };
  // ---- Simple: a short guided wizard ----
  const STEPS = ["Pick a starting point", "Size and levels", "Look", "Build"];
  const loadStarts = () => { try { return JSON.parse(localStorage.getItem("ddmb.starts") ?? "[]"); } catch (e) { return []; } };
  const saveStarts = list => { try { localStorage.setItem("ddmb.starts", JSON.stringify(list)); } catch (e) {} };
  const allStarts = () => [...RECIPES, ...loadStarts().map(x => ({ ...x, icon: "fa-star", mine: true }))];
  const RESET_KEYS = Object.keys(RECIPE_RESET);
  /** Make a new building of this kind: its settings, its rooms (through the building type) and the look of every level. */
  async function applyRecipe(r) {
    S.opts = { ...S.opts, ...RECIPE_RESET, ...r.opts, levels: { ...(r.opts.levels ?? {}) } };
    S.levelState = {}; S.preset = ""; S.recipe = r.id; S.step = 1; save();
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
    if (!(await ctx.confirm?.(`Delete your starting point "${r.name}"? This cannot be undone.`, "Delete starting point"))) return;
    const rest = loadStarts().filter(x => x.id !== r.id); saveStarts(rest);
    if (S.pick === r.id) S.pick = null;
    const theme = r.preset?.startsWith("u:") ? r.preset.slice(2) : null;
    if (theme && S.userPresets.some(p => p.name === theme) && !rest.some(x => x.preset === r.preset)
      && await ctx.confirm?.(`Also delete the theme "${theme}" that this starting point used? Keep it if you use it on its own.`, "Delete its theme too?")) {
      try { await dropTheme(theme); } catch (e) { notify("The starting point was deleted, but its theme could not be removed from the data folder.", true); }
    }
    notify(`Deleted "${r.name}".`); drawLeft();
  }
  const delBtn = (title, fn) => el("a", { class: "wz-del", title, onclick: ev => { ev.stopPropagation(); fn(); } }, el("i", { class: "fa-solid fa-trash" }));
  async function saveStart() {
    const name = await ctx.askName?.("Save starting point", ""); if (!name) return;
    const opts = {}; for (const k of [...RESET_KEYS, "rooms", "cols", "rows", "buildingType"]) if (S.opts[k] !== undefined) opts[k] = JSON.parse(JSON.stringify(S.opts[k]));
    opts.floor = 0;
    saveStarts([...loadStarts().filter(x => x.name !== name), { id: "u:" + name, name, text: "Your own starting point.", opts, preset: S.preset || "", belowTheme: "dungeon" }]);
    notify(`"${name}" was saved as a starting point. You will find it on the first screen of Simple mode.`); drawLeft();
  }
  const SIZE_TILES = Object.entries(SIZES);
  const tile = (title, sub, on, onclick, icon, extra = "") => el("button", { type: "button", class: `wz-tile${on ? " on" : ""} ${extra}`, onclick }, icon ? el("i", { class: `fa-solid ${icon}` }) : null, el("b", {}, title), sub ? el("span", {}, sub) : null);
  const wzHead = t => el("div", { class: "wz-header" }, el("span", {}, t));
  const wzSub = t => el("div", { class: "wz-subheader" }, el("span", {}, t));
  const stepper = (label, value, min, max, set, note) => el("div", { class: "wz-attr" },
    el("div", { class: "wz-attr-name" }, el("label", {}, label)),
    el("div", { class: "wz-attr-value" }, String(value)),
    el("div", { class: "wz-attr-buttons" },
      el("a", { class: value <= min ? "off" : "", title: "Fewer", onclick: () => value > min && set(value - 1) }, el("i", { class: "fa-solid fa-square-minus" })),
      el("a", { class: value >= max ? "off" : "", title: "More", onclick: () => value < max && set(value + 1) }, el("i", { class: "fa-solid fa-square-plus" }))),
    note ? el("div", { class: "wz-attr-note" }, note) : null);
  const setFloors = n => { const cur = S.opts.floor ?? 0; S.opts.floors = n; switchLevel(Math.min(cur, n - 1), cur); };
  const setBelow = n => { const cur = S.opts.floor ?? 0; S.opts.basements = n; switchLevel(Math.max(cur, -n), cur); };

  const stepCards = () => {
    if (S.town) return [wzHead("Make a town or city"), el("button", { type: "button", class: "wz-small", onclick: townClose }, el("i", { class: "fa-solid fa-arrow-left" }), " Back to starting points"), ...townPanel()];
    if (S.hand) return [wzHead(S.hand.editing ? "Change your building" : "Make your own by hand"), el("button", { type: "button", class: "wz-small", onclick: () => { S.hand = null; S.handMsg = ""; drawLeft(); } }, el("i", { class: "fa-solid fa-arrow-left" }), " Back to starting points"), ...handPanel()];
    if (S.aiOpen) return [wzHead("Design with AI"), el("button", { type: "button", class: "wz-small", onclick: () => { S.aiOpen = false; drawLeft(); } }, el("i", { class: "fa-solid fa-arrow-left" }), " Back to starting points"), ...aiPanel()];
    const list = allStarts(), sel = list.find(x => x.id === (S.pick ?? S.recipe)) ?? null;
    return [
      wzHead("Pick a starting point"),
      wzSub("It decides which rooms the building has. You can change the size, floors and look next."),
      el("div", { class: "wz-pick" },
        el("div", { class: "wz-list" }, el("div", { class: "wz-row", onclick: () => { S.aiOpen = true; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-wand-magic-sparkles" })), el("div", { class: "wz-rname" }, "Design with AI…")), el("div", { class: "wz-row", onclick: () => { S.hand = handNew(); S.handMsg = ""; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-pen-ruler" })), el("div", { class: "wz-rname" }, "Make your own by hand…")), el("div", { class: "wz-row", onclick: () => (ctx.openTown ? ctx.openTown() : townOpen()) }, el("div", { class: "wz-ico" }, el("i", { class: "fa-solid fa-city" })), el("div", { class: "wz-rname" }, "Make a town or city…")), ...(() => { const row = r => el("div", { class: "wz-row" + (sel?.id === r.id ? " selected" : ""), onclick: () => { S.pick = r.id; drawLeft(); } }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${r.icon ?? "fa-star"}` })), el("div", { class: "wz-rname" }, r.name), r.mine ? delBtn("Delete this starting point", () => deleteStart(r)) : null);
          const own = list.filter(r => r.mine);
          return [...list.filter(r => !r.mine).map(row), own.length ? el("div", { class: "wz-glabel wz-listhead" }, "My starting points") : null, ...own.map(row)]; })()),
        el("div", { class: "wz-detail" }, sel ? [
          el("div", { class: "wz-dhead" }, el("div", { class: "wz-ico big" }, el("i", { class: `fa-solid ${sel.icon ?? "fa-star"}` })), el("div", { class: "wz-dname" }, sel.name)),
          el("div", { class: "wz-dbody" },
            el("p", {}, sel.text),
            sel.has ? el("div", { class: "wz-chips" }, ...sel.has.map(h => el("span", { class: "wz-chip" }, h))) : null,
            el("div", { class: "wz-facts" }, ...(() => { const o = { ...RECIPE_RESET, ...sel.opts }, lay = o.layout === "dungeon" ? "dungeon" : "building";
              return [`${o.rooms} rooms`, lay === "building" ? `${o.floors} floor${o.floors > 1 ? "s" : ""}` : null, o.basements ? `${o.basements} level${o.basements > 1 ? "s" : ""} underneath` : null, o.roof ? "roof" : null].filter(Boolean).map(t => el("span", {}, t)); })()),
            sel.mine && sel.hand && sel.kit ? el("button", { type: "button", class: "wz-small", onclick: () => { S.hand = handFrom(sel); S.handMsg = ""; drawLeft(); } }, el("i", { class: "fa-solid fa-pen" }), " Change its rooms") : null,
            sel.mine ? el("button", { type: "button", class: "wz-small", onclick: () => deleteStart(sel) }, el("i", { class: "fa-solid fa-trash" }), " Delete this starting point") : null)
        ] : el("div", { class: "wz-empty" }, "Choose a starting point from the list.")))
    ];
  };
  const stepSize = () => {
    const lay = S.opts.layout, building = lay === "house" || lay === "building", under = S.opts.basements ?? 0;
    return [
      wzHead("Size and levels"),
      wzSub("How big is it, and how many levels? The preview shows the level you pick below."),
      levelTabs(),
      el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Size"),
        el("div", { class: "wz-tiles" }, ...SIZE_TILES.map(([k, v]) => tile(v[0], `about ${v[1]} rooms`, sizeNow() === k, () => { S.opts.rooms = v[1]; S.opts.cols = v[2]; S.opts.rows = v[3]; save(); regenerate(true); drawLeft(); })),
          sizeNow() === "custom" ? tile("Custom", `${S.opts.rooms} rooms`, true, () => {}) : null)),
      el("div", { class: "wz-attrs" },
        building ? stepper("Floors above ground", S.opts.floors ?? 1, 1, 12, setFloors, (S.opts.floors ?? 1) > 3 ? "A tower" : null) : null,
        stepper(building ? "Levels underneath" : "Levels below the first", under, 0, 10, setBelow, under >= 3 ? "A dungeon" : under ? "A cellar" : null)),
      under ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Underneath is"),
        el("div", { class: "wz-tiles" }, tile("Rooms and hallways", null, S.opts.basementType !== "cave", () => { S.opts.basementType = "dungeon"; save(); regenerate(true); drawLeft(); }, "fa-dungeon"), tile("Caves", null, S.opts.basementType === "cave", () => { S.opts.basementType = "cave"; save(); regenerate(true); drawLeft(); }, "fa-mountain"))) : null,
      building ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Roof"),
        el("div", { class: "wz-tiles" }, tile("No roof", null, !S.opts.roof, () => { S.opts.roof = false; save(); drawLeft(); }, "fa-ban"),
          ...Object.entries(ROOF_STYLES).map(([k, v]) => tile(v, null, !!S.opts.roof && (S.opts.roofStyle ?? "shingle") === k, () => { S.opts.roof = true; S.opts.roofStyle = k; save(); drawLeft(); }, "fa-house-chimney")),
          S.opts.roof ? tile("Chimneys", "over fireplaces", S.opts.chimneys !== false, () => { S.opts.chimneys = S.opts.chimneys === false; save(); drawLeft(); }, "fa-smog") : null)) : null,
      building ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Windows"),
        el("div", { class: "wz-tiles" }, ...Object.entries(WINDOW_LEVELS).map(([k, v]) => tile(v, k === "none" ? null : k === "few" ? "one or two a room" : k === "some" ? "every few squares" : "close together", (S.opts.windows ?? "none") === k, () => { S.opts.windows = k; save(); regenerate(true); drawLeft(); }, k === "none" ? "fa-ban" : "fa-window-maximize")))) : null
    ];
  };
  const levelTabs = () => ((S.opts.floors ?? 1) > 1 || (S.opts.basements ?? 0) > 0) ? el("div", { class: "wz-group" }, el("div", { class: "wz-glabel" }, "Level shown in the preview"),
    el("div", { class: "wz-tiles wz-levels" }, ...Array.from({ length: (S.opts.floors ?? 1) + (S.opts.basements ?? 0) }, (_, k) => { const f = k - (S.opts.basements ?? 0); return tile(levelName(f), null, (S.opts.floor ?? 0) === f, () => switchLevel(f), null, "sm"); }).reverse())) : null;
  const stepLook = () => {
    const mine = S.userPresets;
    return [
      wzHead("Look"),
      levelTabs(),
      wzSub("Not what you pictured? New building keeps the same kind of building and makes a different layout."),
      el("button", { type: "button", class: "wz-big", onclick: () => regenerate(false) }, el("i", { class: "fa-solid fa-dice" }), " New building"),
      el("div", { class: "wz-glabel", style: "margin-top:8px" }, `Theme of this level (${levelName(S.opts.floor ?? 0)})`),
      el("div", { class: "wz-themes" }, ...THEMES.map(t => el("div", { class: "wz-row" + (S.preset === "t:" + t.id ? " selected" : ""), onclick: async () => { S.preset = "t:" + t.id; await applyPreset(); drawLeft(); } }, el("div", { class: "wz-rname" }, t.name))),
        ...mine.map(t => el("div", { class: "wz-row" + (S.preset === "u:" + t.name ? " selected" : ""), onclick: async () => { S.preset = "u:" + t.name; await applyPreset(); drawLeft(); } }, el("div", { class: "wz-rname" }, t.name, " ", el("i", { class: "fa-solid fa-star" })), delBtn("Delete this theme", () => deletePreset(t.name)))))
    ];
  };
  const stepBuild = () => {
    const r = allStarts().find(x => x.id === S.recipe), fl = S.opts.floors ?? 1, bs = S.opts.basements ?? 0;
    const row = (icon, a, b) => el("div", { class: "wz-srow" }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("div", { class: "wz-stext" }, el("div", {}, a), el("small", {}, b)));
    return [
      wzHead("Build"),
      wzSub("Check the summary, name the scene, and build."),
      el("div", { class: "wz-summary" },
        row(r?.icon ?? "fa-house", r?.name ?? "Your building", `${S.L.rooms.length} rooms on this level`),
        row("fa-layer-group", `${fl} floor${fl > 1 ? "s" : ""} above ground`, bs ? `${bs} level${bs > 1 ? "s" : ""} underneath` : "No levels underneath"),
        row("fa-house-chimney", S.opts.roof ? `${ROOF_STYLES[S.opts.roofStyle ?? "shingle"]} roof` : "No roof", S.opts.roof ? "Added as its own level above the building" : ""),
        S.opts.layout === "house" || S.opts.layout === "building" ? row("fa-window-maximize", (S.opts.windows ?? "none") === "none" ? "No windows" : `${WINDOW_LEVELS[S.opts.windows]} windows`, (S.opts.windows ?? "none") === "none" ? "" : "In the outside walls above ground") : null),
      ...extras("wz-check"),
      el("label", { class: "wz-field" }, "Scene name", el("input", { type: "text", value: S.name, onchange: e => { S.name = e.target.value || "Generated Dungeon"; } })),
      el("label", { class: "wz-check", title: "Needs Baileywiki Mass Edit. Links the building so moving it moves everything, and adds it to Mass Edit's preset browser." }, el("input", { type: "checkbox", checked: S.opts.linkBuilding !== false, onchange: e => { S.opts.linkBuilding = e.target.checked; save(); } }), " Link the building and add it to Mass Edit presets"),
      el("button", { type: "button", class: "wz-small", title: "Open this building in the full editor. Nothing is lost.", onclick: () => { S.simple = false; try { localStorage.setItem("ddmb.simple", "0"); } catch (e) {} drawLeft(); } }, el("i", { class: "fa-solid fa-sliders" }), " Fine-tune it in Advanced instead")
    ];
  };
  const WZ_STEPS = [["fa-flag", "Start"], ["fa-ruler-combined", "Size"], ["fa-palette", "Look"], ["fa-hammer", "Build"]];
  const secSimple = () => {
    S.step ??= 0; if (S.step < 0 || S.step >= STEPS.length) S.step = 0;
    if (S.town) S.step = 0; // (the town has its own buttons)
    const body = [stepCards, stepSize, stepLook, stepBuild][S.step](), last = S.step === STEPS.length - 1;
    const next = async () => { if (S.step === 0) { const id = S.pick ?? S.recipe, r = allStarts().find(x => x.id === id); if (!r) return; if (r.id !== S.recipe) { await applyRecipe(r); return; } } S.step++; drawLeft(); };
    return [el("div", { class: "wz" },
      el("header", { class: "wz-title" }, "Building Wizard"),
      S.town ? null : el("div", { class: "wz-progress" }, ...WZ_STEPS.map(([icon, label], i) => el("div", { class: "wz-pstep" + (i === S.step ? " active" : i < S.step ? " done" : ""), title: STEPS[i], onclick: () => { if (i === 0 || S.recipe) { S.step = i; drawLeft(); } } }, el("div", { class: "wz-ico" }, el("i", { class: `fa-solid ${icon}` })), el("label", {}, label)))),
      el("div", { class: "wz-body" }, ...body.filter(Boolean)),
      S.town ? null : el("div", { class: "wz-foot" },
        el("button", { type: "button", disabled: S.step === 0, onclick: () => { S.step--; drawLeft(); } }, "Back"),
        last ? el("button", { type: "button", class: "wz-finish", onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await ctx.build(S); } finally { b.disabled = false; } } }, el("i", { class: "fa-solid fa-hammer" }), " Build scene")
          : el("button", { type: "button", class: "wz-next", disabled: S.step === 0 && (!(S.pick ?? S.recipe) || !!S.town), onclick: next }, "Next")))];
  };
  function drawLeft() {
    if (ctx.townOnly) return drawTownApp();
    if (!S.simple && S.town) { S.town = null; draw(); } // the town is made in Simple mode only
    const adv = !S.simple; if (!TABS.some(t => t[0] === S.tab)) S.tab = "layout";
    root.classList.toggle("ddmb-wiz", !!S.simple); root.classList.toggle("ddmb-town", !!S.town); drawHud();
    const sections = { layout: secLayout, levels: secLevels, doors: secDoors, look: secLook, fill: secFill, packs: aiPanel, build: secBuild };
    fill(left,
      el("div", { class: "ddmb-modes ddmb-simple" },
        el("button", { type: "button", class: S.simple ? "on" : "", title: "Just the main choices", onclick: () => { S.simple = true; try { localStorage.setItem("ddmb.simple", "1"); } catch (e) {} drawLeft(); } }, "Simple"),
        el("button", { type: "button", class: S.simple ? "" : "on", title: "Every setting", onclick: () => { S.simple = false; try { localStorage.setItem("ddmb.simple", "0"); } catch (e) {} drawLeft(); } }, "Advanced")),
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
