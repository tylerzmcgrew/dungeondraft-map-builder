#!/usr/bin/env node
/**
 * Offline checks for the generators: dungeons, buildings and towns. Runs in plain Node (no Foundry, no canvas).
 *
 *     node tools/check.mjs            all of it
 *     node tools/check.mjs towns      one part: dungeons | buildings | ships | towns | grand | land | traps | encounters
 *
 * Prints what it found and exits 1 if anything is past its limit. GitHub runs it on every push (.github/workflows/check.yml).
 */
import { generate, makePlan, buildLayout, strayWalls, floodProblems, BUILDING_TYPES } from "../scripts/layout.js";
import { makeTown, townBuildingLayouts, townDefaults, townWalls, groundOf, TOWN_SIZES, TOWN_SHAPES, TOWN_CLIMATES } from "../scripts/town.js";
import { makeCity } from "../scripts/city.js";
import { RECIPES } from "../scripts/recipes.js";
import { SHIP_KINDS } from "../scripts/ship.js";
import { makeEncounter, ENC_SITES, ENC_CLIMATES, ENC_SIZES } from "../scripts/encounter.js";
import { pickTraps } from "../scripts/traps.js";

const only = process.argv[2];
const fails = [];
const limit = (name, value, max, unit = "") => { const ok = value <= max; console.log(`  ${ok ? "ok  " : "FAIL"} ${name}: ${value}${unit} (limit ${max}${unit})`); if (!ok) fails.push(name); };
const pct = (n, of) => Math.round((1000 * n) / Math.max(1, of)) / 10;

// ---- dungeons: stray walls and sealed rooms, for each shape of room ----
if (!only || only === "dungeons") {
  console.log("Dungeons");
  for (const [shapes, N, maxStray, maxSealed] of [["mixed", 100, 1, 1], ["round", 100, 1, 1], ["octagon", 60, 1, 1], ["cross", 60, 1, 1], ["L", 60, 1, 1], ["cave", 60, 1, 1]]) {
    let errs = 0, stray = 0, sealed = 0;
    for (let i = 0; i < N; i++) {
      try { const L = generate(`chk-${shapes}-${i}`, { shapes }); if (strayWalls(L).length) stray++; const f = floodProblems(L); if (f.leak || f.lost.length) sealed++; }
      catch (e) { errs++; if (errs === 1) console.log(`  error (${shapes} ${i}): ${e.message}`); }
    }
    limit(`${shapes}: errors`, errs, 0); limit(`${shapes}: with a stray wall`, pct(stray, N), maxStray, "%"); limit(`${shapes}: with a sealed room or a leak`, pct(sealed, N), maxSealed, "%");
  }

  { // cave levels under a building: the whole level one cave, its passages must not pinch shut
    let errs = 0, bad = 0; const N = 150;
    for (let i = 0; i < N; i++) {
      try { const L = generate(`chk-cavelevel-${i}`, { layout: "house", floors: 1, basements: 1, basementType: "cave", floor: -1 }); const f = floodProblems(L); if (f.leak || f.lost.length || strayWalls(L).length) bad++; }
      catch (e) { errs++; if (errs === 1) console.log(`  error (cave level ${i}): ${e.message}`); }
    }
    limit("cave levels: errors", errs, 0); limit("cave levels: with a room cut off", pct(bad, N), 1, "%");
  }
}

// ---- buildings: every kind, small to big, with upper floors ----
if (!only || only === "buildings") {
  console.log("Buildings");
  let n = 0, errs = 0, stray = 0;
  for (const type of Object.keys(BUILDING_TYPES).filter(t => t !== "auto")) for (const rooms of [3, 5, 8]) for (let i = 0; i < 3; i++) {
    for (let f = 0; f < 2; f++) {
      n++;
      try { const o = { layout: "house", buildingType: type, rooms, floors: 2, floor: f, roof: true }, L = buildLayout(makePlan(`chk-${type}-${rooms}-${i}`, o), o, `chk-${type}-${rooms}-${i}`); if (strayWalls(L).length) stray++; }
      catch (e) { errs++; if (errs <= 3) console.log(`  error (${type} ${rooms} rooms, floor ${f + 1}): ${e.message}`); }
    }
  }
  limit(`errors in ${n} floors`, errs, 0); limit("floors with a stray wall", pct(stray, n), 2, "%");
}

// ---- towns: every size, shape and water, and the climates and land ----
// ---- ships: every deck, its rooms furnished and joined, the hatches one above another ----
if (!only || only === "ships") {
  console.log("Ships");
  for (const r of RECIPES.filter(x => x.opts?.layout === "ship")) {
    const N = 20, fl = r.opts.floors ?? 1, bs = r.opts.basements ?? 0; let errs = 0, stray = 0, sealed = 0, bare = 0, unmatched = 0, missing = 0, onMast = 0, boatOn = 0, unpaired = 0, noBallista = 0;
    for (let i = 0; i < N; i++) {
      try {
        const seed = `chk-${r.id}-${i}`, decks = {}, armed = i % 2 === 1; // (every other one fitted for battle)
        for (let f = -bs; f < fl; f++) { const o = { ...r.opts, floor: f, shipCombat: armed }; decks[f] = buildLayout(makePlan(seed, o), o, seed); }
        for (let f = -bs; f < fl; f++) {
          const L = decks[f]; if (strayWalls(L).length) stray++;
          if (f <= 0 && floodProblems(L).lost.length) sealed++; // (the castles above the main deck are apart, joined by their ladders)
          bare += L.rooms.filter(q => q.purposeUsed === "general").length;
          const at = (D, dir) => (D?.slots ?? []).filter(q => q.kind === "stairs" && q.dir === dir).map(q => `${Math.round(q.ax ?? q.x)},${Math.round(q.ay ?? q.y)}`);
          for (const k of at(L, "up")) if (!at(decks[f + 1], "down").includes(k)) unmatched++;
          const roles = new Set(L.slots.map(q => q.kind));
          if (f === 0 && r.id !== "longship" && !SHIP_KINDS[r.opts.ship]?.small && !roles.has("grating")) missing++;
          if (f === fl - 1 && fl > 1 && !roles.has("helm")) missing++;
          const of = k => L.slots.filter(q => q.kind === k), masts = of("mast");
          onMast += of("stairs").filter(q => masts.some(m => Math.abs(m.ax - q.ax) < 1 && Math.abs(m.ay - q.ay) < 1)).length; // a ladder up the foremast
          for (const b of of("boat")) if ([...masts, ...of("stairs")].some(m => Math.abs(m.ax - b.ax) < 2.2 && Math.abs(m.ay - b.ay) < 1.2)) boatOn++; // the boat on a mast or a hatch
          const guns = of("cannon"), cy = r.opts && L.rows / 2; // a gun to port has its twin to starboard
          for (const g of guns) if (!guns.some(h => h !== g && Math.abs(h.ax - g.ax) < 0.05 && Math.abs((h.ay - cy) + (g.ay - cy)) < 0.6)) unpaired++;
          if (armed && r.id === "cog" && f === fl - 1 && !roles.has("ballista")) noBallista++;
        }
      } catch (e) { errs++; if (errs === 1) console.log("   ", e.stack?.split("\n").slice(0, 3).join(" | ")); }
    }
    console.log(`  ${r.name}`);
    limit(`${r.id}: errors`, errs, 0); limit(`${r.id}: decks with a stray wall`, stray, 0); limit(`${r.id}: decks with a sealed room`, sealed, 0);
    limit(`${r.id}: rooms left unfurnished`, bare, 0); limit(`${r.id}: ladders with no hatch above`, unmatched, 0); limit(`${r.id}: decks missing the wheel or the cargo hatch`, missing, 0);
    limit(`${r.id}: ladders on a mast`, onMast, 0); limit(`${r.id}: boats on a mast or a hatch`, boatOn, 0); limit(`${r.id}: guns with no twin on the other side`, unpaired, 0);
    if (r.id === "cog") limit(`${r.id}: armed cogs with no ballista`, noBallista, 0);
  }
}

if (!only || only === "towns") {
  console.log("Towns");
  const ROAD = 1, SQUARE = 2, HOUSE = 4, BAILEY = 7;
  const cases = [];
  for (const size of Object.keys(TOWN_SIZES).filter(k => !TOWN_SIZES[k].grand)) for (const shape of Object.keys(TOWN_SHAPES).filter(s => s !== "auto")) for (const water of ["none", "river", "coast"]) cases.push({ size, shape, water });
  for (const climate of Object.keys(TOWN_CLIMATES)) cases.push({ size: "town", climate, water: ["lake", "bay", "island", "river", "none", "coast"][cases.length % 6], land: ["woods", "hills", "cliffs", "marsh"] });
  let towns = 0, errs = 0, buildings = 0, noDoor = 0, offGround = 0, missing = 0, wanted = 0;
  for (const c of cases) {
    let T;
    try { T = makeTown(`chk-${c.size}-${c.shape}-${c.water}-${c.climate}`, c); } catch (e) { errs++; console.log(`  error (${JSON.stringify(c)}): ${e.message}`); continue; }
    towns++; buildings += T.buildings.length; missing += T.missing.length;
    const at = (x, y) => (x < 0 || y < 0 || x >= T.cols || y >= T.rows ? 6 : T.grid[y * T.cols + x]);
    for (const b of T.buildings) {
      // every square of it is a house square (nothing built on water, a road or the wall)
      for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x] && at(b.x + x, b.y + y) !== HOUSE) { offGround++; y = b.h; break; }
      // a door out onto a street, a square or a castle's or monastery's yard
      const own = (x, y) => x >= b.x && y >= b.y && x < b.x + b.w && y < b.y + b.h && b.cells[(y - b.y) * b.w + x - b.x];
      let ok = false, any = false;
      for (const d of townBuildingLayouts(b)[0].doors ?? []) if (d.exit) { any = true;
        const x1 = d.x1 + b.ox, y1 = d.y1 + b.oy, x2 = d.x2 + b.ox, y2 = d.y2 + b.oy;
        const cells = y1 === y2 ? [[Math.floor(Math.min(x1, x2)), y1], [Math.floor(Math.min(x1, x2)), y1 - 1]] : [[x1, Math.floor(Math.min(y1, y2))], [x1 - 1, Math.floor(Math.min(y1, y2))]];
        for (const [x, y] of cells) if (!own(x, y) && [ROAD, SQUARE, BAILEY].includes(at(x, y))) ok = true; }
      if (any && !ok) noDoor++;
    }
    wanted += T.buildings.filter(b => b.type !== "cottage").length + T.missing.length;
    if (T.walled && !T.wall?.gates?.length) { errs++; console.log(`  a walled town with no gate: ${JSON.stringify(c)}`); }
  }
  console.log(`  ${towns} towns, ${buildings} buildings`);
  limit("errors", errs, 0); limit("buildings not on their own ground", offGround, 0); limit("buildings with no door onto a street", pct(noDoor, buildings), 1, "%");
  limit("important buildings that did not fit", pct(missing, wanted), 5, "%");
}

// ---- grand cities: every ward has blocks (or is a close of its own), names told apart, gates in the wall ----
if (!only || only === "towns" || only === "grand") {
  console.log("Grand cities");
  let n = 0, errs = 0, empty = 0, same = 0, noGate = 0, noMarket = 0, few = 0, missing = 0, over = 0, noDoor = 0, wetH = 0, highH = 0, noPier = 0, shipHit = 0, shipKind = 0;
  const LANDS = [[], ["cliffs"], ["woods", "hills"], ["marsh"]], CLIMS = ["temperate", "desert", "mountain", "snow", "swamp", "tropical"];
  for (const water of ["none", "river", "coast", "bay"]) for (let i = 0; i < 15; i++) { n++;
    const land = LANDS[i % 4], climate = CLIMS[i % 6], streets = ["organic", "mixed", "grid"][i % 3], crowd = ["roomy", "usual", "packed"][(i >> 1) % 3];
    try { const C = i % 3 ? makeCity(`chk-grand-${water}-${i}`, { water, land, climate, streets, crowd }) : makeTown(`chk-grand-${water}-${i}`, { size: "grand", water, land, climate, streets, crowd, must: townDefaults("grand", true) }), names = C.wards.map(w => w.name);
      // stage 3: no house in the sea or up above the cliff; a harbour has piers
      const pip = (P, x, y) => { let c = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const p = P[b], q = P[a]; if ((p.y > y) !== (q.y > y) && x < ((q.x - p.x) * (y - p.y)) / (q.y - p.y) + p.x) c = !c; } return c; };
      for (const h of C.houses) { if (C.sea?.poly && pip(C.sea.poly, h.x, h.y)) wetH++; if (C.cliff && C.cliff.ux * h.x + C.cliff.uy * h.y < C.cliff.c) highH++; }
      if ((water === "coast" || water === "bay") && !C.piers.length) noPier++;
      // the harbour's ships: each a kind the ship builder builds, at that kind's size, none on another or on a pier
      const hit = (p, q, m) => [p.a, p.a + Math.PI / 2, q.a, q.a + Math.PI / 2].every(ax => { const h = b => Math.abs(Math.cos(ax - b.a)) * b.len / 2 + Math.abs(Math.sin(ax - b.a)) * b.w / 2; return Math.abs((q.x - p.x) * Math.cos(ax) + (q.y - p.y) * Math.sin(ax)) < h(p) + h(q) + m; });
      const pb = (C.piers ?? []).map(q => ({ x: (q.x1 + q.x2) / 2, y: (q.y1 + q.y2) / 2, a: Math.atan2(q.y2 - q.y1, q.x2 - q.x1), len: Math.hypot(q.x2 - q.x1, q.y2 - q.y1), w: q.w }));
      for (const [k, sh] of (C.ships ?? []).entries()) { if (!SHIP_KINDS[sh.kind] || SHIP_KINDS[sh.kind].len !== sh.len) shipKind++;
        if ((C.ships ?? []).some((q, j) => j > k && hit(q, sh, 0.2)) || pb.some(q => hit(q, sh, 0.2))) shipHit++; }
      // stage 2: the houses, the important buildings (none on another, no house on one), the walls of a part
      if (C.houses.length < 250) few++; missing += C.missing.length;
      const inB = (b, x, y) => x > b.x + 0.2 && y > b.y + 0.2 && x < b.x + b.w - 0.2 && y < b.y + b.h - 0.2;
      for (const b of C.buildings) { townBuildingLayouts(b);
        if (C.buildings.some(o => o !== b && o.x < b.x + b.w && o.x + o.w > b.x && o.y < b.y + b.h && o.y + o.h > b.y)) over++;
        if (C.houses.some(h => inB(b, h.x, h.y) || [[-1, -1], [1, -1], [1, 1], [-1, 1]].some(([p, q]) => inB(b, h.x + h.ux * p * h.w / 2 - h.uy * q * h.d / 2, h.y + h.uy * p * h.w / 2 + h.ux * q * h.d / 2)))) over++; }
      if (i === 0) { const W = townWalls(C, { x: 200, y: 150, w: 120, h: 120 }); if (!W.some(w => w.door)) noDoor++; }
      if (new Set(names).size !== names.length) same++;
      for (const w of C.wards) if (w.kind !== "dead" && !C.blocks.some(b => w.cells.includes(b.ward)) && !C.closes.some(c => w.cells.includes(c.ward))) empty++;
      if (C.walled && !C.wall.gates.length) noGate++;
      if (!C.wards.some(w => w.kind === "market")) noMarket++; }
    catch (e) { errs++; if (errs === 1) console.log(`  error (${water} ${i}): ${e.message}`); } }
  console.log(`  ${n} cities`);
  limit("errors", errs, 0); limit("wards with nothing in them", empty, 0); limit("cities with two wards of one name", same, 0); limit("walled cities with no gate", noGate, 0); limit("cities with no market", noMarket, 0);
  limit("cities with few houses", few, 0); limit("important buildings with no room", missing, 2); limit("buildings on another building or a house", over, 0); limit("parts with no doors", noDoor, 0);
  limit("houses in the sea", wetH, 0); limit("houses above the cliff", highH, 0); limit("harbours with no piers", noPier, 0); limit("harbour ships on another ship or a pier", shipHit, 0); limit("harbour ships the ship builder cannot build", shipKind, 0);
}

// ---- the land painted by hand: water, woods, mountains and marsh, in towns and grand cities ----
if (!only || only === "towns" || only === "land") {
  console.log("Painted land");
  let errs = 0, wetHouses = 0, bareWoods = 0, cityErrs = 0, noLand = 0;
  for (let i = 0; i < 20; i++) {
    for (const size of ["village", "town", "city"]) try {
      const Z = makeTown(`land-${i}`, { size }), paint = new Uint8Array(Z.cols * Z.rows), band = (v, x0, x1) => { for (let y = 0; y < Z.rows; y++) for (let x = Math.floor(Z.cols * x0); x < Math.floor(Z.cols * x1); x++) paint[y * Z.cols + x] = v; };
      band(25, 0, 0.2); band(21, 0.2, 0.35); band(24, 0.8, 0.9); band(26, 0.9, 1);
      const T = makeTown(`land-${i}`, { size, paint });
      for (const b of T.buildings) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.cells[y * b.w + x] && paint[(b.y + y) * T.cols + b.x + x] === 25) { wetHouses++; y = b.h; break; }
      if (!T.trees.some(t => T.landPaint?.[Math.floor(t.y) * T.cols + Math.floor(t.x)] === 21)) bareWoods++;
    } catch (e) { errs++; if (errs === 1) console.log(`  error (${size} ${i}): ${e.message}`); }
    try { const Z = makeTown(`land-${i}`, { size: "grand" }), paint = new Uint8Array(Z.cols * Z.rows); for (let k = 0; k < paint.length; k += 7) paint[k] = 21 + (k % 6);
      const C = makeTown(`land-${i}`, { size: "grand", paint }); if (!C.landPaint) noLand++; } catch (e) { cityErrs++; if (cityErrs === 1) console.log(`  error (grand ${i}): ${e.message}`); }
  }
  limit("towns with painted land: errors", errs, 0); limit("houses standing in painted water", wetHouses, 0); limit("painted woods with no trees", bareWoods, 0);
  limit("grand cities with painted land: errors", cityErrs, 0); limit("grand cities that lost the land painted", noLand, 0);
  // the height of the ground, for tokens: the town at 0, hills round it
  let gErrs = 0, raised = 0, flatMtn = 0;
  for (let i = 0; i < 12; i++) for (const climate of ["mountain", "temperate"]) try {
    const T = makeTown(`ground-${i}`, { size: ["village", "town", "city"][i % 3], climate, land: ["hills"] }), G = groundOf(T);
    for (const b of T.buildings) if (G.ft[(b.y + (b.h >> 1)) * G.w + b.x + (b.w >> 1)] > 0) raised++;
    if (climate === "mountain" && Math.max(...G.ft) < 20) flatMtn++;
  } catch (e) { gErrs++; if (gErrs === 1) console.log(`  error (ground ${i}): ${e.message}`); }
  limit("ground heights: errors", gErrs, 0); limit("buildings off the ground (not at 0)", raised, 0); limit("mountain towns with no heights round them", flatMtn, 0);
}

if (!only || only === "traps") {
  console.log("\nTraps");
  let errs = 0, inDoor = 0, underThings = 0, onLanding = 0, none = 0, n = 0;
  for (const id of ["dungeon", "deep-dungeon", "caves", "keep", "temple"]) for (let i = 0; i < 12; i++) try {
    const r = RECIPES.find(x => x.id === id), o = { ...r.opts, floor: r.opts.basements ? -1 : 0 }, L = buildLayout(makePlan(`tr-${i}`, o), o, `tr-${i}`), T = pickTraps(L, i % 2 ? "many" : "few", `tr-${i}`);
    n += T.length; if (!T.length) none++;
    for (const t of T) {
      if (L.doors.some(d => Math.abs((d.x1 + d.x2) / 2 - (t.x + 0.5)) < 1.01 && Math.abs((d.y1 + d.y2) / 2 - (t.y + 0.5)) < 1.01)) inDoor++;
      if (L.slots.some(q => q.mode === "free" && q.fit && q.kind !== "rug" && q.kind !== "runner" && Math.abs(q.ax - (t.x + 0.5)) < 0.5 && Math.abs(q.ay - (t.y + 0.5)) < 0.5)) underThings++;
      if (T.some(o2 => o2.dest && Math.abs(o2.dest.x - t.x) <= 1 && Math.abs(o2.dest.y - t.y) <= 1)) onLanding++;
    }
  } catch (e) { errs++; if (errs === 1) console.log(`  error (${id} ${i}): ${e.message}`); }
  console.log(`  ${n} traps`);
  limit("traps: errors", errs, 0); limit("traps in or beside a doorway", inDoor, 0); limit("traps under furniture", underThings, 0); limit("traps on a teleport's landing", onLanding, 0); limit("levels with no trap", none, 6);
}

if (!only || only === "encounters") {
  console.log("\nEncounter maps");
  let errs = 0, offMap = 0, treeOnRoad = 0, treeInCamp = 0, propUnderTree = 0, tentOnTree = 0, bare = 0, treeInPond = 0, noFeature = 0, onRoadWall = 0, n = 0;
  for (const site of Object.keys(ENC_SITES)) for (const climate of ENC_CLIMATES) for (const size of Object.keys(ENC_SIZES)) for (let i = 0; i < 3; i++) try {
    const E = makeEncounter(`enc-${i}`, { site, climate, size }); n++;
    const inMap = (x, y) => x >= 0 && y >= 0 && x <= E.cols && y <= E.rows;
    for (const p of E.props) if (!inMap(p.x, p.y)) offMap++;
    for (const w of E.walls) if (w.kind !== "trunk" && (!inMap(w.x1, w.y1) || !inMap(w.x2, w.y2))) offMap++;
    const segD = (pts, x, y) => { let d = Infinity; for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)); d = Math.min(d, Math.hypot(a.x + dx * t - x, a.y + dy * t - y)); } return d; };
    for (const t of E.trees) if (segD(E.road, t.x, t.y) < E.roadW / 2 + 0.3) treeOnRoad++;
    const main = E.glades.find(g => !g.small); if (main) for (const t of E.trees) if (Math.hypot(t.x - main.x, t.y - main.y) < main.r - 0.5) treeInCamp++;
    for (const p of E.props) if (E.trees.some(t => t.trunk && Math.hypot(t.x - p.x, t.y - p.y) < 0.6)) propUnderTree++;
    for (const tt of E.tents) if (E.trees.some(t => Math.hypot(t.x - tt.x, t.y - tt.y) < 1.2)) tentOnTree++;
    if (climate !== "desert" && E.trees.length < E.cols * E.rows / 40) bare++;
    if (E.pond) for (const t of E.trees) { const dx = t.x - E.pond.x, dy = t.y - E.pond.y, c = Math.cos(E.pond.a), s = Math.sin(E.pond.a); if (((dx * c + dy * s) / E.pond.rx) ** 2 + ((-dx * s + dy * c) / E.pond.ry) ** 2 < 1) treeInPond++; }
    for (const p of E.props) if (E.pond && Math.hypot(p.x - E.pond.x, p.y - E.pond.y) < Math.min(E.pond.rx, E.pond.ry)) treeInPond++;
    if (E.chapel) for (const gr of E.chapel.graves) if (E.trees.some(t => Math.hypot(t.x - gr.x, t.y - gr.y) < t.r)) treeInCamp++;
    for (const w of E.walls) if (!["trunk", "parapet", "wagon"].includes(w.kind) && segD(E.road, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2) < E.roadW / 2) onRoadWall++;
    for (const t of E.tents) if (segD(E.road, t.x, t.y) < E.roadW / 2 + 1) onRoadWall++;
    if (E.chapel) for (const gr of E.chapel.graves) if (segD(E.road, gr.x, gr.y) < E.roadW / 2 + 0.5) onRoadWall++;
    if (E.bridge && !E.walls.some(w => w.kind === "parapet")) noFeature++;
    if (site === "ambush" && (!E.wagon || !E.logs.some(l => l.roots))) noFeature++;
    if (site === "stones" && (E.circle?.stones.length ?? 0) < 8) noFeature++;
  } catch (e) { errs++; if (errs === 1) console.log(`  error (${site} ${climate} ${size} ${i}): ${e.message}`); }
  console.log(`  ${n} maps`);
  limit("encounter maps: errors", errs, 0); limit("props or walls off the map", offMap, 0); limit("trees on the road", treeOnRoad, 0); limit("trees in the camp, the stone circle, the chapel or under the tower", treeInCamp, 0);
  limit("props on a tree trunk", propUnderTree, 0); limit("tents on a tree", tentOnTree, 0); limit("woods with hardly a tree", bare, 0);
  limit("trees or props in a pond", treeInPond, 0); limit("walls, tents or graves on the road", onRoadWall, 0); limit("sites missing their bridge, wagon, fallen tree or stones", noFeature, 0);
}

console.log(fails.length ? `\n${fails.length} check(s) failed: ${fails.join(", ")}` : "\nAll checks passed.");
process.exit(fails.length ? 1 : 0);
