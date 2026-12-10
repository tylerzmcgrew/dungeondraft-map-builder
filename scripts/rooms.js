/**
 * Room purposes: each room can be a barracks, a library, a crypt... and gets a furniture layout that fits that purpose
 * (beds in rows, tables with chairs, coffins in a line, pillars either side of a rug...).
 * A layout is a list of spots. Every spot has a role (bed, table, seat...), a centre, a turn and the size of box its object must fit into.
 * Which object fills a role is decided later by the theme, so the layouts work with any art.
 */

/** role -> label shown in the "Fill the rooms" list, and the words used to find matching objects */
export const ROLES = {
  bed: { name: "Beds", words: ["bed", "cot", "bunk"] },
  table: { name: "Tables", words: ["table rectangle", "table round", "table"] },
  seat: { name: "Chairs & stools", words: ["chair", "stool"] },
  bench: { name: "Benches", words: ["bench", "stool"] },
  shelf: { name: "Shelves & cabinets", words: ["bookshelf", "cabinet", "bookcase", "shelf"] },
  store: { name: "Crates & barrels", words: ["crate", "barrel", "sack"] },
  chest: { name: "Chests", words: ["chest"] },
  tomb: { name: "Coffins & tombs", words: ["sarcophagus", "coffin"] },
  pillar: { name: "Pillars", words: ["pillar", "column"] },
  altar: { name: "Altars", words: ["altar"] },
  rug: { name: "Rugs", words: ["rug", "carpet"] },
  rack: { name: "Weapon racks & lockers", words: ["weapon rack", "rack", "locker"] },
  light: { name: "Wall lights", words: ["torch", "sconce"] },
  decor: { name: "Decoration", words: ["urn", "candle", "bucket"] },
  debris: { name: "Bones & rubble", words: ["bones", "skull", "rubble"] },
  treasure: { name: "Treasure", words: ["treasure", "chest"] },
  brew: { name: "Cauldrons", words: ["cauldron"] },
  alchemy: { name: "Alchemy tables", words: ["alchemy table"] },
  forge: { name: "Forges", words: ["forge"] },
  anvil: { name: "Anvils", words: ["anvil"] },
  workbench: { name: "Workbenches", words: ["workbench"] },
  brazier: { name: "Braziers", words: ["brazier"] },
  water: { name: "Wells & fountains", words: ["fountain", "well"] },
  statue: { name: "Statues", words: ["statue"] },
  cage: { name: "Cages", words: ["cage"] },
  torture: { name: "Torture tables", words: ["torture table"] },
  seatOfPower: { name: "Thrones", words: ["throne"] },
  hearth: { name: "Fireplaces", words: ["fireplace"] },
  longtable: { name: "Long tables", words: ["long table"] },
  dummy: { name: "Training dummies", words: ["training dummy"] },
  lectern: { name: "Lecterns", words: ["lectern"] },
  globe: { name: "Globes", words: ["globe"] },
  ritual: { name: "Ritual circles", words: ["ritual circle"] },
  candelabra: { name: "Candelabras", words: ["candelabra"] },
  armorstand: { name: "Armor stands", words: ["armor stand"] },
  desk: { name: "Desks", words: ["writing desk", "desk"] },
  sofa: { name: "Sofas", words: ["sofa"] },
  wardrobe: { name: "Wardrobes", words: ["wardrobe"] },
  bath: { name: "Bath tubs", words: ["bath tub"] },
  bar: { name: "Bar counters", words: ["bar counter"] },
  stove: { name: "Stoves", words: ["stove"] },
  butcher: { name: "Butcher blocks", words: ["butcher block"] },
  loom: { name: "Looms", words: ["loom"] },
  maptable: { name: "Map tables", words: ["map table"] },
  chess: { name: "Game tables", words: ["chess table"] },
  winerack: { name: "Wine racks", words: ["wine rack"] },
  basin: { name: "Wash basins", words: ["wash basin"] },
  runner: { name: "Runners", words: ["runner"] },
  keg: { name: "Barrels", words: ["barrel"] },
  crate: { name: "Crates", words: ["crate"] },
  sack: { name: "Sacks", words: ["sack"] },
  tabletop: { name: "Things on tables", words: ["mug", "bottles", "fruit bowl", "book stack", "bread basket", "cheese wheel", "meat pie", "cutting board", "plates"] },
  oven: { name: "Bread ovens", words: ["brick oven"] },
  spit: { name: "Roasting spits", words: ["spit roast"] },
  herbs: { name: "Herb racks", words: ["herb rack"] },
  foodcrate: { name: "Food crates", words: ["apple crate"] },
  household: { name: "Household clutter", words: ["rope coil", "broom", "cooking pot", "hay pile", "floor lantern"] },
  feeder: { name: "Hay feeders & mangers", words: ["hay feeder", "manger"] },
  trough: { name: "Water troughs", words: ["water trough"] },
  hay: { name: "Hay bales", words: ["hay bale", "hay pile"] },
  tack: { name: "Saddles & tack", words: ["saddle stand", "horse saddle", "horse harness"] },
  mast: { name: "Masts", words: ["ship mast", "mast base"], not: ["wrecked"] }, // (a mast standing through the deck, not one lying wrecked)
  cannon: { name: "Cannons", words: ["cannon"], not: ["cannonball", "equipment", "circus", "arcane", "mana", "lr car", "st car", "fire hose"] },
  hammock: { name: "Hammocks", words: ["hammock"], not: ["lr car", "st car"] },
  helm: { name: "Ship's wheels", words: ["ship wheel", "ships wheel", "ship's wheel", "steeringwheel"] },
  capstan: { name: "Capstans", words: ["capstan"] },
  grating: { name: "Hatch gratings", words: ["hatch grating", "cargo hatch", "cargo hold hatch"] },
  rope: { name: "Rope coils", words: ["rope coil"] },
  boat: { name: "Ship's boats", words: ["ship's boat", "ships boat", "rowboat", "row boat", "dinghy"], not: ["wreck", "broken"] },
  ballista: { name: "Ballistae", words: ["ballista"], not: ["bolt", "ammo"] },
  thwart: { name: "Thwarts (boat seats)", words: ["thwart"] },
  net: { name: "Fishing nets", words: ["fishing net", "fish net", "net pile", "pile of net"], not: ["cabinet", "hair"] },
  fishbasket: { name: "Baskets of fish", words: ["fish basket", "basket of fish", "fish crate", "crate of fish"] }
};

/** Things you walk up to: nothing tall may be put in front of them. */
const CLEAR = { chest: 0.9, shelf: 0.9, rack: 0.9, cage: 0.8, hearth: 1, alchemy: 0.8, workbench: 0.8, forge: 1, altar: 1, anvil: 0.6, seatOfPower: 1, stove: 0.9, wardrobe: 0.8, winerack: 0.8, loom: 0.7, bath: 0.6 };
const LOW = new Set(["rug", "debris", "ritual", "runner"]); // lying on the floor: may go anywhere
import { STAIRS, stairGeometry } from "./stairs.js";
import { SHIP_KINDS, halfWidth, MARGIN as SHIP_MARGIN } from "./ship.js";

const OPP = { N: "S", S: "N", W: "E", E: "W" };
const RSIDE = { N: 0, S: 180, W: 270, E: 90 };

export { STAIR_TYPES, stairTypeFor } from "./stairs.js";
const M = 0.1; // how far furniture stands from the wall line
/** how far (degrees) each kind of thing is knocked off square: chairs are pushed back, crates are stacked by hand, loose things lie at any angle */
const JIT = { foodcrate: 5, seat: 12, crate: 5, bench: 2, table: 1.5, keg: 0, sack: 360, decor: 360, tabletop: 360, household: 360, debris: 360 };

/** A board to lay furniture on: remembers what is already placed and refuses spots that overlap or block a door. */
function board(r, blocked, R, emit, opts = {}) {
  const placed = [], clear = [];
  const hit = (x0, y0, x1, y1) => placed.some(p => x0 < p.x1 - 0.04 && x1 > p.x0 + 0.04 && y0 < p.y1 - 0.04 && y1 > p.y0 + 0.04);
  const b = {
    r, R, opts,
    fits(cx, cy, fw, fh, low = false) {
      const x0 = cx - fw / 2, x1 = cx + fw / 2, y0 = cy - fh / 2, y1 = cy + fh / 2;
      if (x0 < r.x + 0.02 || y0 < r.y + 0.02 || x1 > r.x + r.w - 0.02 || y1 > r.y + r.h - 0.02) return false;
      if (hit(x0, y0, x1, y1)) return false;
      if (!low && clear.some(p => x0 < p.x1 - 0.04 && x1 > p.x0 + 0.04 && y0 < p.y1 - 0.04 && y1 > p.y0 + 0.04)) return false;
      for (let y = Math.floor(y0 + 0.05); y <= Math.floor(y1 - 0.05); y++) for (let x = Math.floor(x0 + 0.05); x <= Math.floor(x1 - 0.05); x++) if (blocked(x, y)) return false;
      return true;
    },
    /** is this area inside the room, and not in a doorway? (a stair landing: people walk across it, so it may be near a door, never in one) */
    open(x0, y0, x1, y1) {
      if (x0 < r.x - 0.05 || y0 < r.y - 0.05 || x1 > r.x + r.w + 0.05 || y1 > r.y + r.h + 0.05) return false;
      const door = opts.doorAt ?? blocked;
      for (let y = Math.floor(y0 + 0.05); y <= Math.floor(y1 - 0.05); y++) for (let x = Math.floor(x0 + 0.05); x <= Math.floor(x1 - 0.05); x++) if (door(x, y)) return false;
      return true;
    },
    /** keep an area free of furniture (rugs and other low things may still go there) */
    keepClear(x0, y0, x1, y1) { clear.push({ x0, y0, x1, y1 }); },
    /** put an object (iw x ih before turning) at a centre; returns false if it does not fit */
    put(role, cx, cy, iw, ih, rot = 0, o = {}) {
      const square = rot % 90 === 0, sw = !square ? (iw + ih) / 2 * (o.shrink ?? 1) : (rot % 180 === 0 ? iw : ih) * (o.shrink ?? 1), sh = !square ? sw : (rot % 180 === 0 ? ih : iw) * (o.shrink ?? 1);
      if (!o.free && !b.fits(cx, cy, sw, sh, LOW.has(role) || o.overClear)) return false; // (overClear: up out of the way, as a boat on its skids, so a walkway may pass under it)
      // a thing lying at any angle sticks out further than its tidy box: keep its drawn corners off the walls
      if (!o.free && !square && !LOW.has(role)) { const hd = Math.hypot(iw, ih) / 2 * 0.92 + 0.03; if (cx - hd < r.x || cx + hd > r.x + r.w || cy - hd < r.y || cy + hd > r.y + r.h) return false; }
      if (!o.free) placed.push({ x0: cx - sw / 2, y0: cy - sh / 2, x1: cx + sw / 2, y1: cy + sh / 2, low: LOW.has(role) || role === "tabletop" });
      const amp = o.jitter ?? JIT[role] ?? 0, turn = amp ? (b.R() * 2 - 1) * amp : 0;
      emit({ kind: role, mode: "free", ax: Math.round(cx * 100) / 100, ay: Math.round(cy * 100) / 100, nx: 0, ny: 0, rot: Math.round((rot + turn) * 10) / 10, fit: { w: iw, h: ih }, key: `${role}:${Math.round(cx * 100) / 100},${Math.round(cy * 100) / 100}`, ...(o.extra ?? {}) });
      return true;
    },
    /** a loose heap of small things (sacks, hay, bones) around a point: overlapping, each at its own angle, thinning out toward the edge */
    heapAt(role, iw, ih, cx, cy, n, o = {}) {
      const rad = o.radius ?? 0.9; let k = 0;
      for (let t = 0; t < n * 14 && k < n; t++) {
        const a = b.R() * Math.PI * 2, d = Math.sqrt(b.R()) * rad;
        if (b.put(role, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85, iw, ih, Math.floor(b.R() * 360), { shrink: o.shrink ?? 0.62 })) k++;
      }
      return k;
    },
    /** a heap pushed into a corner: 0 NW, 1 NE, 2 SW, 3 SE */
    heap(role, iw, ih, corner, n, o = {}) {
      const rad = o.radius ?? 0.9, e = M + rad * 0.75;
      return b.heapAt(role, iw, ih, corner % 2 === 0 ? r.x + e : r.x + r.w - e, corner < 2 ? r.y + e : r.y + r.h - e, n, { radius: rad, shrink: o.shrink });
    },
    /** a few small things lying on a table, each at its own angle */
    onTable(cx, cy, tw, th, o = {}) {
      const n = Math.min(3, 1 + Math.floor(b.R() * 3 * (o.density ?? 1)));
      for (let k = 0; k < n; k++) b.put("tabletop", cx + (b.R() - 0.5) * (tw - 0.5), cy + (b.R() - 0.5) * (th - 0.4), 0.35, 0.35, 0, { free: true });
    },
    /** objects standing against one wall, left to right */
    along(side, role, iw, ih, o = {}) {
      const horiz = side === "N" || side === "S", rot = RSIDE[side], fw = horiz ? iw : ih, fh = horiz ? ih : iw, span = horiz ? fw : fh;
      const L = horiz ? r.w : r.h, gap = o.gap ?? 0.25; let n = 0;
      for (let pos = (o.from ?? M + 0.3); pos + span <= L - (o.to ?? M + 0.3) + 1e-6 && n < (o.max ?? 99); pos += span + gap) {
        if (o.prob != null && R() > o.prob) continue;
        const c = pos + span / 2;
        const cx = horiz ? r.x + c : side === "W" ? r.x + M + fw / 2 : r.x + r.w - M - fw / 2;
        const cy = !horiz ? r.y + c : side === "N" ? r.y + M + fh / 2 : r.y + r.h - M - fh / 2;
        if (b.put(role, cx, cy, iw, ih, rot)) {
          n++;
          const d = CLEAR[role];
          if (d) clear.push(side === "N" ? { x0: cx - fw / 2, x1: cx + fw / 2, y0: cy + fh / 2, y1: cy + fh / 2 + d } : side === "S" ? { x0: cx - fw / 2, x1: cx + fw / 2, y0: cy - fh / 2 - d, y1: cy - fh / 2 } : side === "W" ? { x0: cx + fw / 2, x1: cx + fw / 2 + d, y0: cy - fh / 2, y1: cy + fh / 2 } : { x0: cx - fw / 2 - d, x1: cx - fw / 2, y0: cy - fh / 2, y1: cy + fh / 2 });
        }
      }
      return n;
    },
    /** a table (turned 0 or 90) with chairs or benches round it */
    tableSet(cx, cy, tw, th, o = {}) {
      const rot = o.rot ?? 0, sw = rot ? th : tw, sh = rot ? tw : th, seat = o.bench ? "bench" : "seat";
      const sw2 = sw + 1.2, sh2 = sh + 1.2; // a table with its seats must fit as a whole
      if (!b.fits(cx, cy, sw2, sh2) && !b.fits(cx, cy, sw, sh)) return false;
      const long = rot ? "y" : "x";
      b.put(o.role ?? "table", cx, cy, tw, th, rot);
      if (!o.bare && b.R() < 0.7) b.onTable(cx, cy, sw, sh);
      const len = rot ? sh : sw, per = o.bench ? 1 : Math.max(1, Math.floor(len / 0.95));
      for (const s of o.sides ?? ["N", "S"]) {
        for (let k = 0; k < per; k++) {
          const off = o.bench ? 0 : (k - (per - 1) / 2) * (len / per);
          const horizSide = s === "N" || s === "S", sign = s === "N" || s === "W" ? -1 : 1;
          const x = horizSide ? cx + off : cx + sign * (sw / 2 + 0.3), y = horizSide ? cy + sign * (sh / 2 + 0.3) : cy + off;
          const sz = o.bench ? [horizSide ? len - 0.2 : 0.5, 0.5] : [0.55, 0.55];
          b.put(seat, x, y, o.bench ? (horizSide ? len - 0.2 : sh - 0.2) : 0.55, o.bench ? 0.5 : 0.55, RSIDE[s]);
        }
      }
      return true;
    },
    /** an object that runs parallel to a wall, `dist` cells from it (centre to wall), e.g. a bar counter; `at` is how far along the wall (0..1) */
    parallel(side, role, iw, ih, dist, o = {}) {
      const horiz = side === "N" || side === "S", L = horiz ? r.w : r.h, c = (o.at ?? 0.5) * L;
      const cx = horiz ? r.x + c : side === "W" ? r.x + dist : r.x + r.w - dist, cy = !horiz ? r.y + c : side === "N" ? r.y + dist : r.y + r.h - dist;
      return b.put(role, cx, cy, iw, ih, RSIDE[side]) ? { cx, cy } : null; // (its back to the wall)
    },
    /** a tight block of the same thing (crates, barrels, sacks) built out from a corner: 0 NW, 1 NE, 2 SW, 3 SE */
    pile(role, iw, ih, corner, nx, ny, o = {}) {
      const sx = iw + (o.gap ?? 0.04), sy = ih + (o.gap ?? 0.04); let n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const fx = corner % 2 === 0 ? r.x + M + iw / 2 + i * sx : r.x + r.w - M - iw / 2 - i * sx, fy = corner < 2 ? r.y + M + ih / 2 + j * sy : r.y + r.h - M - ih / 2 - j * sy;
        if (b.put(role, fx, fy, iw, ih, o.rot ?? 0)) n++;
      }
      return n;
    },
    /** the same kind of block, but centred on a point (stacks standing in the middle of a room) */
    block(role, iw, ih, cx, cy, nx, ny, o = {}) {
      const sx = iw + (o.gap ?? 0.04), sy = ih + (o.gap ?? 0.04); let n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (b.put(role, cx + (i - (nx - 1) / 2) * sx, cy + (j - (ny - 1) / 2) * sy, iw, ih, o.rot ?? 0)) n++;
      return n;
    },
    /** n objects scattered in the middle of the room, kept `margin` cells off the walls */
    spread(role, iw, ih, n, o = {}) {
      const m = o.margin ?? 1.6; let k = 0;
      for (let t = 0; t < n * 40 && k < n; t++) {
        const rot = o.rot ?? (o.turn ? Math.floor(b.R() * 4) * 90 : 0), sw = rot % 180 ? ih : iw, sh = rot % 180 ? iw : ih;
        const lx = r.x + m + sw / 2, hx = r.x + r.w - m - sw / 2, ly = r.y + m + sh / 2, hy = r.y + r.h - m - sh / 2;
        if (hx < lx || hy < ly) break;
        if (b.put(role, lx + b.R() * (hx - lx), ly + b.R() * (hy - ly), iw, ih, rot)) k++;
      }
      return k;
    },
    /** a regular grid of objects across the room (pillars, dummies...) */
    grid(role, iw, ih, o = {}) {
      const ins = o.inset ?? 1.8, sx = o.every ?? 3.4, nx = Math.max(1, Math.floor((r.w - 2 * ins) / sx) + 1), ny = Math.max(1, Math.floor((r.h - 2 * ins) / sx) + 1); let n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        if (o.skip?.(i, j, nx, ny) || (o.prob != null && b.R() > o.prob)) continue;
        const cx = nx === 1 ? r.x + r.w / 2 : r.x + ins + i * (r.w - 2 * ins) / (nx - 1), cy = ny === 1 ? r.y + r.h / 2 : r.y + ins + j * (r.h - 2 * ins) / (ny - 1);
        if (b.put(role, cx, cy, iw, ih, o.rot ?? 0)) n++;
      }
      return n;
    },
    /** wall lights every few cells */
    lights(every = 3.2) {
      if (opts.lights === false) { // a room with a shaped outline has no straight wall to hang them on: on a ship, a lantern stands on the deck instead
        if (opts.ship) { const cx = r.x + r.w / 2, cy = r.y + r.h / 2; [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6], [0, 0], [1.2, 0], [-1.2, 0]].some(([dx, dy]) => b.put("light", cx + dx * r.w / 3, cy + dy * r.h / 3, 0.5, 0.5, 0)); }
        return; }
      for (const [side, len] of [["N", r.w], ["S", r.w], ["W", r.h], ["E", r.h]]) {
        for (let p = 1.6; p < len - 1; p += every) {
          if (R() > 0.7) continue;
          const horiz = side === "N" || side === "S", x = horiz ? r.x + p : side === "W" ? r.x : r.x + r.w, y = !horiz ? r.y + p : side === "N" ? r.y : r.y + r.h;
          const nx = side === "W" ? 1 : side === "E" ? -1 : 0, ny = side === "N" ? 1 : side === "S" ? -1 : 0;
          if (blocked(Math.floor(x + nx * 0.5), Math.floor(y + ny * 0.5))) continue;
          // never hang a flame over something that burns or stands against the wall right there (a bookcase, a bed, a shelf)
          const bx0 = horiz ? x - 0.5 : side === "W" ? x : x - 0.9, bx1 = horiz ? x + 0.5 : side === "W" ? x + 0.9 : x;
          const by0 = !horiz ? y - 0.5 : side === "N" ? y : y - 0.9, by1 = !horiz ? y + 0.5 : side === "N" ? y + 0.9 : y;
          if (placed.some(q => !q.low && bx0 < q.x1 && bx1 > q.x0 && by0 < q.y1 && by1 > q.y0)) continue;
          placed.push({ x0: bx0, y0: by0, x1: bx1, y1: by1, low: false, light: true });
          emit({ kind: "light", mode: "wall", ax: x, ay: y, nx, ny, rot: RSIDE[side], fit: { w: 0.4, h: 0.5 }, key: `light:${Math.round(x * 100) / 100},${Math.round(y * 100) / 100}` });
        }
      }
    }
  };
  return b;
}


// ---- a ship's decks (see ship.js): the masts and ladders stand where the ship puts them, the same on every deck they pass ----
/** the masts and the ladders of this deck that stand in this room, before anything else is put in it */
function shipFixtures(b) {
  const fx = b.opts?.ship, r = b.opts?.shipRoom ?? b.r; if (!fx) return; // (the whole room: in a room on the curve of the hull the board is only the biggest rectangle inside it, and a ladder may stand outside that)
  const inR = (x, y) => x > r.x - 0.01 && x < r.x + r.w + 0.01 && y > r.y - 0.01 && y < r.y + r.h + 0.01;
  for (const l of fx.ladders) {
    let cx = Math.floor(l.x) + 0.5; const cy = Math.floor(l.y) + 0.5; if (!inR(cx, cy)) continue;
    if ((l.dir === "up" ? l.floor - 1 : l.floor) === 0) {
      // up from the main deck to the quarterdeck or the forecastle: a steep flight of stairs, climbed from the waist side, its top toward the castle's end
      const aft = l.x < fx.len / 2 + 2, W = 2.5, H = 1.1;
      cx = Math.max(r.x + W / 2 + 0.05, Math.min(r.x + r.w - W / 2 - 0.05, l.x));
      const extra = { extra: { dir: l.dir, floor: l.floor, along: true, stairType: "straight" } }, rot = aft ? 180 : 0;
      if (!b.put("stairs", cx, cy, W, H, rot, extra)) b.put("stairs", cx, cy, W, H, rot, { ...extra, free: true });
      // the stair itself, and the square it is climbed from: below, at its foot (toward the waist); above, at its head
      const footRight = aft, atFoot = l.dir === "up", right = atFoot ? footRight : !footRight;
      b.keepClear(right ? cx - W / 2 : cx - W / 2 - 1, cy - 0.55, right ? cx + W / 2 + 1 : cx + W / 2, cy + 0.55);
      continue;
    }
    const extra = { extra: { dir: l.dir, floor: l.floor, along: true, stairType: "ladder" } };
    if (!b.put("stairs", cx, cy, 1, 1, 0, extra)) b.put("stairs", cx, cy, 1, 1, 0, { ...extra, free: true });
    b.keepClear(cx - 0.5, cy - 0.5, cx + 0.5, cy + 1.5); // the hatch and the square in front of it, where the ladder is climbed
  }
  for (const m of fx.masts) { if (!inR(m.x, m.y)) continue; b.put("mast", m.x, m.y, 1.1, 1.1, 0, { free: true }); b.keepClear(m.x - 0.8, m.y - 0.8, m.x + 0.8, m.y + 0.8); }
}
/** put something at the first of several spots that is free (a ladder or a mast may be in the way of the best one) */
const putFirst = (b, role, iw, ih, rot, spots) => spots.some(([x, y]) => b.put(role, x, y, iw, ih, rot));
/** a hatch grating and the capstan either side of the mast, or wherever along the middle of the deck they fit */
const hatchAndCapstan = (b, m, d) => {
  const r = b.r, cy = r.y + r.h / 2, mx = m ? m.x : r.x + r.w / 2, xs = [0, 1, -1, 2, -2, 3, -3, 4, -4], ys = [0.5, -0.5, 1.5, -1.5, 0, 1, -1];
  putFirst(b, "grating", 2, 2, 0, [...xs, 5, -5, 6, -6, 7, 8].flatMap(k => ys.map(dy => [mx - d - k, cy + dy])));
  putFirst(b, "capstan", 1.4, 1.4, 0, [...xs, 5, -5].flatMap(k => [0, 1, -1, 1.5, -1.5].flatMap(dy => [[mx + d + k, cy + dy], [mx - d - 2.5 - k, cy + dy]])));
};
/** guns along both sides, run out through their ports (their muzzles to the bulwark), in pairs: a gun to port has its twin to starboard, as a ship is built */
const broadside = (b, every = 2.6, o = {}) => pairsAlong(b, "cannon", 0.9, 1.8, every, o);
/** things standing in pairs against both sides of the hull, one to port and its twin to starboard (guns, the rowers' sea chests) */
const pairsAlong = (b, role, iw, ih, every, o = {}) => {
  const r = b.r; let n = 0;
  for (let pos = o.from ?? 1; pos + iw <= r.w - (o.to ?? 1) + 1e-6 && n < (o.max ?? 99); pos += 0.25) {
    const cx = r.x + pos + iw / 2, yN = r.y + M + ih / 2, yS = r.y + r.h - M - ih / 2;
    if (!b.fits(cx, yN, iw, ih) || !b.fits(cx, yS, iw, ih)) continue; // (a ladder, a mast or the gangway on one side: no pair here, try a little further on)
    b.put(role, cx, yN, iw, ih, RSIDE.N); b.put(role, cx, yS, iw, ih, RSIDE.S); n++; pos += every - 0.25;
  }
  return n;
};
/** the ship's boat, carried on the skids in the waist, its bow forward: on the centre line wherever it fits clear of the hatches and the mast */
const shipsBoat = (b) => { const r = b.r, cy = r.y + r.h / 2; if (!["carrack", "galleon"].includes(b.opts?.ship?.kind) || r.w < 6) return; // (a cog or a longship towed hers)
  const spots = []; for (let x = r.x + 2.2; x <= r.x + r.w - 2.2; x += 0.25) for (const dy of [0, -0.5, 0.5, -1, 1]) spots.push([x, cy + dy]);
  const mid = r.x + r.w * 0.6; spots.sort((p, q) => Math.abs(p[1] - cy) - Math.abs(q[1] - cy) || Math.abs(p[0] - mid) - Math.abs(q[0] - mid)); // (on the centre line if it can, a little forward of the middle)
  const fx = b.opts?.ship, near = (x, y) => (fx?.masts ?? []).some(m => Math.abs(m.x - x) < 2.6 && Math.abs(m.y - y) < 1.6) || (fx?.ladders ?? []).some(l => { const lx = Math.floor(l.x), ly = Math.floor(l.y); return lx - 0.2 < x + 1.8 && lx + 1.2 > x - 1.8 && ly - 0.2 < y + 0.75 && ly + 2.2 > y - 0.75; }); // (a hatch and the square in front of it)
  spots.some(([x, y]) => !near(x, y) && b.put("boat", x, y, 1.5, 3.6, 90, { overClear: true })); }; // (not on a mast or a hatch, which only keep their ground clear)
/** a ballista on a castle deck of a ship fitted for battle (one with no guns), pointing out over the bow or the stern */
const ballistaOn = (b, aft) => { if (!b.opts?.ship?.armed) return; const r = b.r, cy = r.y + r.h / 2;
  putFirst(b, "ballista", 1.4, 1.6, aft ? 270 : 90, [1.2, 1.6, 2, 2.4].flatMap(k => [aft ? r.x + k : r.x + r.w - k - 0.4].flatMap(x => [[x, cy], [x, cy - 1], [x, cy + 1], [x, cy + 1.5], [x, cy - 1.5]]))); }; // (a small castle deck also has the stair's head and the wheel on it)
/** the thwarts across a small boat, each spanning the hull from side to side where it stands (fractions of the length from the stern) */
const thwarts = (b, fracs) => { const fx = b.opts?.ship, K = SHIP_KINDS[fx?.kind]; if (!K) return; const cy = SHIP_MARGIN + K.beam / 2;
  for (const f of fracs) { const x = SHIP_MARGIN + K.len * f, hw = halfWidth(K, K.len * f); b.put("thwart", x, cy, 0.38, 2 * hw - 0.12, 0, { free: true }); b.keepClear(x - 0.22, cy - hw, x + 0.22, cy + hw); (b.boat ??= []).push({ x0: x - 0.22, x1: x + 0.22, y0: cy - hw, y1: cy + hw }); } };
/** put something on a small boat at a fraction f of its length from the stern, dy squares off the centre line, if the hull is wide enough there and it is clear of the mast and what is already there */
const boatPut = (b, role, f, dy, iw, ih, rot = 0) => {
  const fx = b.opts?.ship, K = SHIP_KINDS[fx?.kind]; if (!K) return false;
  const x = SHIP_MARGIN + K.len * f, y = SHIP_MARGIN + K.beam / 2 + dy, turned = rot % 180 === 90, w = turned ? ih : iw, h = turned ? iw : ih;
  const hw = Math.min(...[-w / 2, 0, w / 2].map(d => halfWidth(K, K.len * f + d))); if (Math.abs(dy) + h / 2 > hw - 0.08) return false;
  const room = b.opts?.shipRoom ?? b.r; if (x - w / 2 < room.x - 0.01 || x + w / 2 > room.x + room.w + 0.01) return false; // (in its own room)
  if ((fx.masts ?? []).some(m => Math.abs(m.x - x) < w / 2 + 0.45 && Math.abs(m.y - y) < h / 2 + 0.45)) return false;
  const P = (b.boat ??= []); if (P.some(p => x - w / 2 < p.x1 && x + w / 2 > p.x0 && y - h / 2 < p.y1 && y + h / 2 > p.y0)) return false;
  P.push({ x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 }); return b.put(role, x, y, iw, ih, rot, { free: true });
};
const shipRoom = (name, min, story, fn, o = {}) => ({ name, min, story, ship: true, dress: o.dress, fn(b) { shipFixtures(b); fn(b); } });
const SHIP_PURPOSES = {
  longdeck: shipRoom("Longship deck", [3, 3], "One open deck: the rowers' sea chests along both sides, the mast amidships, the steering oar at the stern.", b => {
    const r = b.r; pairsAlong(b, "chest", 0.9, 0.6, 1.4, { from: 0.8, to: 0.8 }); // (a rower sits on his sea chest at each oar, both sides alike)
    b.heapAt("store", 0.7, 0.7, r.x + 1.2, r.y + r.h / 2, 2, { radius: 0.6 }); b.heapAt("rope", 0.7, 0.7, r.x + r.w - 1.4, r.y + r.h / 2, 1, { radius: 0.4 });
  }, { dress: false }),
  waist: shipRoom("Waist", [4, 4], "The open deck amidships: the mainmast, the cargo hatch, the capstan to raise the anchor, barrels and coils of rope along the bulwarks.", b => {
    const r = b.r, cy = r.y + r.h / 2, m = (b.opts?.ship?.masts ?? []).find(q => q.x > r.x && q.x < r.x + r.w);
    shipsBoat(b); hatchAndCapstan(b, m, 2.4);
    for (const s of ["N", "S"]) { b.along(s, "keg", 0.8, 0.8, { gap: 0.1, max: 3, from: 0.6 }); b.along(s, "rope", 0.8, 0.8, { max: 1, from: r.w - 2.2 }); }
    b.spread("crate", 0.9, 0.9, 2, { margin: 1.4 });
  }, { dress: false }),
  gunwaist: shipRoom("Gun deck (open)", [4, 4], "The open waist of a warship: guns run out on both sides, the mainmast and the capstan, gratings over the hatches.", b => {
    const r = b.r, cy = r.y + r.h / 2, m = (b.opts?.ship?.masts ?? []).find(q => q.x > r.x && q.x < r.x + r.w);
    broadside(b); shipsBoat(b); hatchAndCapstan(b, m, 2.6);
    b.spread("rope", 0.8, 0.8, 2, { margin: 1.8 }); b.spread("keg", 0.8, 0.8, 1, { margin: 1.8 });
  }, { dress: false }),
  quarterdeck: shipRoom("Quarterdeck", [3, 3], "The raised deck aft, the officers' place: the ship's wheel, the mizzen mast, a gun on each side, a lantern at the stern.", b => {
    const r = b.r, cy = r.y + r.h / 2; putFirst(b, "helm", 0.7, 1.6, 90, [2, 2.5, 3, 1.5, 3.5, 4, 4.5, 5].flatMap(k => [[r.x + r.w - k, cy], [r.x + r.w - k, cy + 1], [r.x + r.w - k, cy - 1]]));
    broadside(b, 3, { max: 1, from: 1.4 });
  }, { dress: false }),
  poop: shipRoom("Sterncastle", [3, 3], "The raised deck over the master's cabin, where the helmsman stands at the tiller with a view over the cargo.", b => {
    const r = b.r, cy = r.y + r.h / 2; putFirst(b, "helm", 0.7, 1.6, 90, [1.4, 2, 2.5, 3].flatMap(k => [[r.x + k, cy], [r.x + k, cy + 1], [r.x + k, cy - 1]])); ballistaOn(b, true); b.heap("store", 0.7, 0.7, 3, 2, { radius: 0.6 });
  }, { dress: false }),
  foretop: shipRoom("Forecastle deck", [3, 3], "The raised deck at the bow: the lookout's place, the foremast, coils of rope for the anchor.", b => {
    if (b.opts?.ship?.kind === "cog") ballistaOn(b, false); else broadside(b, 3, { max: 1 }); // (a cog is from before the guns: a ballista, if she is fitted for battle) b.spread("rope", 0.8, 0.8, 2, { margin: 1 });
  }, { dress: false }),
  greatcabin: shipRoom("Great cabin", [4, 4], "The captain's cabin across the stern, under the quarterdeck: a table for his officers, his desk and charts, his cot and sea chest.", b => {
    const r = b.r; b.along("W", "bed", 1, 2, { max: 1, from: 0.4 }); b.along("W", "chest", 0.9, 0.6, { max: 1, from: r.h - 1.4 });
    b.tableSet(r.x + r.w / 2 + 0.4, r.y + r.h / 2, 2.2, 1.2, { rot: 90, sides: ["W", "E"] }); b.along("N", "desk", 1.4, 0.8, { max: 1, from: r.w - 2.2 });
    b.along("S", "wardrobe", 1.2, 0.7, { max: 1, from: r.w - 2 }); b.put("rug", r.x + r.w / 2 + 0.4, r.y + r.h / 2, 3, 2, 0, { free: true }); b.lights(2.6);
  }),
  mastercabin: shipRoom("Master's cabin", [3, 3], "The master's cabin in the sterncastle: a cot, a sea chest, a table with his charts, a lamp.", b => {
    const r = b.r; b.along("W", "bed", 1, 2, { max: 1, from: 0.4 }); b.along("N", "maptable", 1.4, 1, { max: 1, from: r.w - 2 }); b.along("S", "chest", 0.9, 0.6, { max: 1, from: 1.6 }); b.lights(2.6);
  }),
  steerage: shipRoom("Steerage", [3, 3], "Under the quarterdeck, forward of the great cabin: the chart table, the compass, the ladder up to the quarterdeck.", b => {
    const r = b.r; b.put("maptable", r.x + r.w / 2, r.y + r.h / 2 + 0.6, 1.4, 1, 0); b.along("S", "chest", 0.9, 0.6, { max: 1 }); b.lights(3);
  }),
  cabins: shipRoom("Officer's cabin", [3, 3], "A small cabin for an officer, partitioned off the deck: a cot, a sea chest, a stool and a lamp.", b => {
    const r = b.r; b.along("W", "bed", 1, 2, { max: 1, from: 0.3 }); b.along(r.y < 4.5 ? "N" : "S", "chest", 0.9, 0.6, { max: 1, from: r.w - 1.6 }); b.spread("seat", 0.55, 0.55, 1, { margin: 0.9 }); b.lights(4);
  }),
  wardroom: shipRoom("Wardroom", [4, 4], "The officers' mess aft on the gun deck: a long table, their chairs, a cabinet of plate and bottles.", b => {
    const r = b.r; b.tableSet(r.x + r.w / 2, r.y + r.h / 2, 2.6, 1.1, { rot: 90, sides: ["W", "E"] }); b.along("W", "shelf", 1.4, 0.6, { max: 2, gap: 0.6 }); b.lights(2.8);
  }),
  forepeak: shipRoom("Forecastle", [3, 3], "Under the forecastle at the bow: the bosun's stores, spare sails and rope, where the crew shelter in foul weather.", b => {
    b.heap("sack", 0.7, 0.7, 0, 3, { radius: 0.7 }); b.heap("rope", 0.8, 0.8, 2, 2, { radius: 0.6 }); b.spread("keg", 0.8, 0.8, 1, { margin: 0.9 });
  }),
  galley: shipRoom("Galley", [3, 3], "The ship's kitchen under the forecastle: the cook's brick firehearth and kettle, a chopping block, water casks and the day's food.", b => {
    const r = b.r; b.along("W", "stove", 1.5, 1.25, { max: 1, from: 0.8 }); b.along("N", "keg", 0.8, 0.8, { max: 2, gap: 0.1 }); b.along("S", "butcher", 1, 1, { max: 1 });
    b.spread("foodcrate", 0.9, 0.7, 1, { margin: 1 });
  }),
  berth: shipRoom("Crew berth", [4, 4], "Where the crew sleep, in hammocks slung from the beams in rows, their sea chests below, a mess table between the watches.", b => {
    const r = b.r;
    for (let x = r.x + 1.2; x < r.x + r.w - 1; x += 1.3) for (const y of [r.y + 1.4, r.y + r.h - 1.4]) b.put("hammock", x, y, 0.7, 2, 0);
    for (const s of ["N", "S"]) b.along(s, "chest", 0.8, 0.55, { gap: 0.55, prob: 0.6 });
    b.tableSet(r.x + r.w / 2, r.y + r.h / 2, 2.4, 0.9, { bench: true, bare: true }); b.lights(4);
  }, { dress: false }),
  gundeck: shipRoom("Gun deck", [4, 4], "The guns run out on both sides, their crews slinging hammocks between them and eating at tables hung between the guns.", b => {
    const r = b.r; broadside(b, 2.8);
    for (let x = r.x + 2; x < r.x + r.w - 2; x += 1.4) if (b.R() < 0.8) b.put("hammock", x, r.y + r.h / 2 + (b.R() < 0.5 ? -0.9 : 0.9), 0.7, 2, 0);
    b.spread("keg", 0.8, 0.8, 2, { margin: 2.2 }); b.lights(4);
  }, { dress: false }),
  bosun: shipRoom("Bosun's store", [3, 3], "Rope, canvas, tar and tools for mending the rigging and the sails.", b => {
    b.heap("rope", 0.8, 0.8, 0, 2, { radius: 0.6 }); b.heap("sack", 0.7, 0.7, 2, 3, { radius: 0.7 }); b.along("W", "workbench", 1.6, 0.8, { max: 1 }); b.spread("crate", 0.9, 0.9, 1, { margin: 0.9 });
  }),
  hold: shipRoom("Hold", [4, 4], "The cargo, stowed tight on both sides of a gangway down the middle: crates, casks of water and wine, sacks of grain.", b => {
    const r = b.r;
    for (const s of ["N", "S"]) { b.along(s, "crate", 0.9, 0.9, { gap: 0.05, prob: 0.8 }); }
    b.pile("keg", 0.8, 0.8, 0, 2, 2); b.pile("sack", 0.7, 0.7, 3, 2, 2); b.pile("keg", 0.8, 0.8, 1, 2, 2); b.pile("crate", 0.9, 0.9, 2, 2, 1);
  }, { dress: false }),
  breadroom: shipRoom("Bread room", [3, 3], "Ship's biscuit kept dry in sacks and bins, and the other stores the purser keeps under lock.", b => {
    b.pile("sack", 0.7, 0.7, 0, 2, 2); b.pile("foodcrate", 0.9, 0.7, 2, 2, 1); b.along("E", "keg", 0.8, 0.8, { max: 2 });
  }, { dress: false }),
  cabletier: shipRoom("Cable tier", [3, 3], "Forward in the hold, where the great anchor cables lie coiled down, with spare rope and the bosun's stores.", b => {
    const r = b.r; b.put("rope", r.x + r.w / 2 - 0.6, r.y + r.h / 2, 2.2, 2.2, 0); b.heap("rope", 0.8, 0.8, 0, 2, { radius: 0.5 }); b.heap("sack", 0.7, 0.7, 2, 2, { radius: 0.5 });
  }, { dress: false }),
  magazine: shipRoom("Powder room", [3, 3], "The magazine, low and aft, below the waterline: kegs of powder in racks, no flame allowed (it is lit through a window from the next room).", b => {
    b.pile("keg", 0.8, 0.8, 0, 3, 2); b.pile("keg", 0.8, 0.8, 2, 3, 2); b.along("E", "chest", 0.9, 0.6, { max: 1 });
  }, { dress: false }),
  // the small boats: too narrow for the walkways a bigger deck keeps, so each thing is put where the hull has room for it (boatPut)
  rowboat: shipRoom("Rowboat", [1, 1], "A small open boat: two thwarts for the rowers, a pair of oars out on each side, a coil of rope in the bow, a water keg in the stern.", b => {
    thwarts(b, [0.3, 0.58]); boatPut(b, "rope", 0.84, 0, 0.5, 0.5); boatPut(b, "keg", 0.1, 0, 0.45, 0.45);
  }, { dress: false }),
  fishdeck: shipRoom("Fishing deck", [1, 1], "The open deck aft of the cuddy: the nets heaped up, baskets of the catch, a keg of salt, a thwart by the mast and the tiller at the stern.", b => {
    thwarts(b, [0.42]); boatPut(b, "net", 0.25, -0.4, 1.3, 1.2); boatPut(b, "fishbasket", 0.25, 0.8, 0.8, 0.8); boatPut(b, "fishbasket", 0.15, 0.75, 0.75, 0.75);
    boatPut(b, "keg", 0.08, -0.35, 0.6, 0.6); boatPut(b, "fishbasket", 0.34, 0.85, 0.7, 0.7);
  }, { dress: false }),
  cuddy: shipRoom("Cuddy", [1, 1], "A little cabin in the bow, under the foredeck: a bunk, a sea chest, a lamp, the spare sail.", b => {
    boatPut(b, "bed", 0.76, -0.45, 0.8, 1.7, 90); boatPut(b, "chest", 0.69, 0.65, 0.7, 0.5); boatPut(b, "light", 0.86, 0.25, 0.45, 0.45);
  }, { dress: false }),
  keelaft: shipRoom("Steering deck", [1, 1], "The after deck of a keelboat, where the steersman works the long sweep over the stern: a water cask, a coil of rope, the crew's cooking fire in its sand box.", b => {
    boatPut(b, "brazier", 0.15, 0.6, 0.65, 0.65); boatPut(b, "keg", 0.19, -0.65, 0.6, 0.6); boatPut(b, "rope", 0.09, 0.8, 0.5, 0.5);
  }, { dress: false }),
  cargobox: shipRoom("Cargo box", [1, 1], "The long cabin amidships, roofed against the weather: bales, barrels and crates of cargo on both sides of a gangway, two bunks for the crew at the after end.", b => {
    for (const dy of [-0.8, 0.8]) boatPut(b, "bed", 0.33, dy, 0.85, 1.75, 90); boatPut(b, "light", 0.33, 0, 0.45, 0.45);
    const roles = ["crate", "keg", "sack", "crate", "crate", "keg"], sz = { crate: 0.85, keg: 0.7, sack: 0.65 };
    const len = b.opts?.ship?.len ?? 12; let i = 0; for (let x = 5.35; x <= len - 3.4; x += 0.9) for (const dy of [-0.95, 0.95]) { const f = x / len; const k = roles[(i++ * 7 + 3) % roles.length]; if (b.R() < 0.85) boatPut(b, k, f, dy * (sz[k] > 0.8 ? 1 : 1.05), sz[k], sz[k]); }
  }, { dress: false }),
  keelbow: shipRoom("Foredeck", [1, 1], "The foredeck of a keelboat: the mast, the setting poles laid along the side, the anchor rope coiled down.", b => {
    boatPut(b, "rope", 0.86, 0.4, 0.6, 0.6); boatPut(b, "crate", 0.86, -0.5, 0.7, 0.7);
  }, { dress: false }),
  brig: shipRoom("Brig", [3, 3], "Where prisoners are kept in irons: a cage, a bench, a bucket.", b => {
    b.along("W", "cage", 1.8, 1.8, { max: 1 }); b.along("E", "bench", 1.6, 0.5, { max: 1 }); b.spread("decor", 0.5, 0.5, 1, { margin: 0.8 });
  }, { dress: false })
};

const cornersOf = r => [[r.x + 0.8, r.y + 0.8], [r.x + r.w - 0.8, r.y + 0.8], [r.x + 0.8, r.y + r.h - 0.8], [r.x + r.w - 0.8, r.y + r.h - 0.8]];
const centreOf = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const horizOf = r => r.w >= r.h;

export const PURPOSES = {
  ...SHIP_PURPOSES,
  tavern: { name: "Tavern / common room", min: [5, 5], story: "Where the building meets the public: a bar with the barrels and bottles behind it, tables out on the floor, a fire on the far wall.", fn(b) {
    // The bar faces the way in, so whoever keeps it sees who comes through the door: on the wall opposite the front door, or on a side
    // wall when that one is too short or has a door in the way. A room without an outside door keeps the bar on its north or west wall.
    const r = b.r, h = horizOf(r), c = centreOf(r), e = b.opts?.entry, lenOf = s => (s === "N" || s === "S" ? r.w : r.h), depOf = s => (s === "N" || s === "S" ? r.h : r.w);
    const across = s => (s === "N" || s === "S" ? ["W", "E"] : ["N", "S"]);
    const walls = e ? [OPP[e], ...across(e).sort((u, v) => lenOf(v) - lenOf(u))].filter(s => lenOf(s) >= 5 && depOf(s) >= 6) : depOf(h ? "N" : "W") >= 7 ? [h ? "N" : "W"] : [];
    let a = e ? OPP[e] : h ? "N" : "W", cc = null;
    if (walls.length && (e || b.R() < 0.6)) for (const w of walls) { // the counter stands out from the wall, with stools on the customers' side
      const L = lenOf(w), len = Math.min(4.2, L - 2.6), end = (1.4 + len / 2) / L;
      for (const t of [end, 1 - end, 0.5]) if ((cc = b.parallel(w, "bar", len, Math.max(0.8, len / 4), 1.55, { at: t }))) { // (clear of a door in that wall)
        a = w; const inward = { N: [0, 1], S: [0, -1], W: [1, 0], E: [-1, 0] }[w], along = w === "N" || w === "S";
        b.along(w, "keg", 0.8, 0.8, { gap: 0.1, max: 4, from: t * L - len / 2, to: L - t * L - len / 2 }); // behind it barrels and a wine rack against the wall
        b.along(w, "winerack", 1.8, 0.77, { max: 1, prob: 0.9 });
        for (let k = 0; k < Math.floor(len / 1.1); k++) { const off = -len / 2 + 0.55 + k * 1.1; b.put("seat", cc.cx + (along ? off : inward[0]), cc.cy + (along ? inward[1] : off), 0.55, 0.55, RSIDE[w]); }
        break;
      }
      if (cc) break;
    }
    const bar = !!cc;
    if (!bar) b.along(a, "shelf", 1.6, 0.6, { gap: 0.6, prob: 0.55 });
    const fires = e ? [OPP[a], ...across(a)].filter(s => s !== e && s !== a) : [OPP[a]]; // the fire: never on the bar's wall nor the door's
    if (b.R() < (e ? 0.9 : 0.7)) for (const o of fires) if (b.along(o, "hearth", 3, 0.9, { max: 1, from: 1.5, to: 1.5 })) break; // (the next wall if a door is in the way)
    if (r.w >= 9 && r.h >= 8 && b.R() < 0.5) for (const f of [1 / 3, 2 / 3]) b.put("pillar", r.x + r.w * f, c.y, 0.9, 0.9, 0); // roof posts in the middle of the room
    const reg = { x: r.x + 1.2, y: r.y + 1.2, w: r.w - 2.4, h: r.h - 2.4 };
    if (bar) { if (a === "N" || a === "S") { reg.h -= 2.6; if (a === "N") reg.y += 2.6; } else { reg.w -= 2.6; if (a === "W") reg.x += 2.6; } }
    const nx = Math.max(1, Math.floor((reg.w + 0.4) / 2.8)), ny = Math.max(1, Math.floor(reg.h / 2.8)); // (as many tables as fit, with room to pass between)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      if (b.R() > 0.9) continue;
      const stag = (j % 2 ? 0.45 : -0.45) * (nx > 1 ? 1 : 0), turn = b.R() < 0.25 && reg.h >= 4.5;
      b.tableSet(reg.x + (i + 0.5) * (reg.w / nx) + stag, reg.y + (j + 0.5) * (reg.h / ny), turn ? 0.85 : 1.6, turn ? 1.6 : 0.85, { rot: turn ? 90 : 0, sides: turn ? ["W", "E"] : ["N", "S"] });
    }
    b.lights();
  } },
  stairwell: { name: "Stairwell", min: [3, 3], story: "The way between floors: a flight up against one wall and a flight down against another, with a landing to stand on and a lamp to see by.", fn(b) {
    const r = b.r, h = horizOf(r), opt = b.opts ?? {}, floor = opt.floor ?? 0, floors = opt.floors ?? 1, below = opt.basements ?? 0;
    const A = h ? "N" : "W", B = h ? "S" : "E", T1 = h ? "W" : "N", T2 = h ? "E" : "S";
    const used = new Set(), stairsHere = []; // stairsHere: the stairs already put here, which the other flight's landings must keep off
    // Stairs run ALONG a wall, the way houses are built, their top step toward a corner (see stairs.js for each kind). They go only
    // where both landings fit: the floor in front of the bottom step and the floor at the top step, inside the room and clear of
    // doorways. The same footprint is the opening in the floor above.
    const HEAD = { N: [1, 0], E: [0, 1], S: [-1, 0], W: [0, -1] };
    const stair = (dir, prefer) => {
      const types = []; for (let t = (opt.stairOf ?? (() => "straight"))(dir === "up" ? floor : floor - 1); t && !types.includes(t); t = STAIRS[t]?.fallback) types.push(t);
      for (const type of types) { // too little room for an L, a U, a grand or a spiral stair: a plain flight
        const spec = STAIRS[type] ?? STAIRS.straight, H = spec.depth;
        for (const side of prefer) {
          if (used.has(side)) continue;
          const horiz = side === "N" || side === "S", span = horiz ? r.w : r.h, across = horiz ? r.h : r.w;
          if (across < H + 1) continue;
          const head = HEAD[side][0] + HEAD[side][1]; // +1: the top step is toward the east or south end of the wall, -1: toward the west or north end
          const dc = H / 2 + M, depthC = side === "N" ? r.y + dc : side === "S" ? r.y + r.h - dc : side === "W" ? r.x + dc : r.x + r.w - dc;
          const lo = horiz ? r.x : r.y, hi = lo + span;
          for (const W of spec.lens) {
            if (W + 1 + 2 * M > span + 0.01) continue;
            for (const slide of spec.corner ? [0] : [0, 0.5, 1, 1.5, 2]) { // start with the top step in the corner, then slide toward the bottom step if something is in the way
              const along = head > 0 ? hi - M - W / 2 - slide : lo + M + W / 2 + slide;
              const cx = horiz ? along : depthC, cy = horiz ? depthC : along, geo = stairGeometry(type, W, H, cx, cy, RSIDE[side]);
              if (!b.open(...geo.landLow) || !b.open(...geo.landHigh)) continue;
              if ([geo.landLow, geo.landHigh].some(p => stairsHere.some(q => p[0] < q[2] - 0.05 && p[2] > q[0] + 0.05 && p[1] < q[3] - 0.05 && p[3] > q[1] + 0.05))) continue;
              if (b.put("stairs", cx, cy, W, H, RSIDE[side], { extra: { dir, floor: floor + (dir === "up" ? 1 : -1), along: true, stairType: type } })) {
                b.keepClear(...geo.landLow); b.keepClear(...geo.landHigh); stairsHere.push(...geo.shapes);
                used.add(side); return true;
              }
            }
          }
        }
      }
      return false;
    };
    // the flight between two floors stands in the same place on both: even floors send theirs up from one wall, odd floors from the opposite one
    const sideOf = k => (((k % 2) + 2) % 2 ? B : A), other = sd => (sd === A ? B : A);
    const flights = [];
    if (floor < floors - 1) flights.push(["up", sideOf(floor), [T1, T2]]);
    if (floor > -below) flights.push(["down", sideOf(floor - 1), [T2, T1]]);
    flights.sort((p, q) => (p[1] === A ? 0 : 1) - (q[1] === A ? 0 : 1)); // always the same wall first, so a flight lands in the same spot on every floor
    for (const [dir, sd, rest] of flights) stair(dir, [sd, ...rest, other(sd)]);
    for (const side of [T1, T2, A, B]) if (!used.has(side) && b.R() < 0.5) b.along(side, "chest", 0.8, 0.6, { max: 1, prob: 0.5 });
    b.lights(3);
  } },
  kitchen: { name: "Kitchen", min: [4, 4], story: "Where the food gets made: the heat on one wall (hearth, stove, oven, a roasting spit), herbs drying above the work, a butcher block, a table in the middle laid with food, and the day's stores by the door.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", o = h ? "S" : "E", c = centreOf(r), big = r.w >= 6 && r.h >= 6;
    if (b.R() < 0.45) { b.along(a, "hearth", 3, 0.9, { max: 1, from: 1.2, to: 1.2 }); b.along(a, "oven", 1.5, 1.25, { max: 1, from: 1.0, prob: 0.8 }); }
    else { b.along(a, "stove", 1.5, 1.25, { max: 1, from: 1.2, to: 1.2 }); b.along(a, "oven", 1.5, 1.25, { max: 1, from: 1.0, prob: 0.7 }); b.along(a, "shelf", 1.4, 0.6, { gap: 0.3, prob: 0.8 }); }
    b.along(a, "herbs", 1.6, 0.6, { max: 1, gap: 0.3, prob: 0.8 });
    b.along(o, "butcher", 1, 1, { max: 1, from: 1.2 });
    b.along(o, "shelf", 1.4, 0.6, { gap: 0.3, prob: 0.8, from: 3 });
    b.heap("sack", 0.75, 0.75, h ? 1 : 2, 4); b.pile("keg", 0.8, 0.8, 3, 1, 2); b.pile("foodcrate", 0.9, 0.9, h ? 0 : 1, 1, 1);
    if (big && b.R() < 0.5) b.put("spit", c.x, c.y + (h ? 1.8 : 0), 2.2, 1.2, h ? 0 : 90);
    if (r.w >= 5 && r.h >= 5) b.tableSet(c.x, c.y - (big && h ? 0.6 : 0), 2, 0.9, { role: "workbench", sides: [], rot: h ? 0 : 90 });
    if (r.w >= 7 && r.h >= 6) b.tableSet(r.x + r.w - 2.4, r.y + r.h - 2, 1.8, 0.85, { rot: 0, bench: true });
    b.lights(4);
  } },
  storage: { name: "Storage", min: [4, 4], story: "Goods kept in order: crates stacked in blocks, barrels in rows, sacks piled by the door, shelves on one wall and a clear aisle down the middle.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", o = h ? "S" : "E", L = h ? r.w : r.h;
    if (r.w >= 8 && r.h >= 8 && b.R() < 0.5) b.grid("pillar", 0.9, 0.9, { every: 4.4, inset: 2.6, prob: 0.8 });
    b.along(a, "keg", 0.8, 0.8, { gap: 0.05, max: Math.max(3, Math.floor(L / 1.6)) }); // a row of barrels along one wall
    if (r.h >= 6 && r.w >= 6) { b.pile("crate", 0.8, 0.8, 2, 2, 2); b.pile("crate", 0.8, 0.8, 3, 2, 3); } // blocks of crates in the far corners
    else b.pile("crate", 0.8, 0.8, 3, 2, 1);
    b.heap("sack", 0.75, 0.75, h ? 2 : 1, 6);
    if (r.w >= 6 && r.h >= 6) b.along(o, "shelf", 1.4, 0.6, { gap: 0.3, prob: 0.85, from: 1.6, to: 1.6 });
    if (r.w >= 7 && r.h >= 6) { // stacks standing out in the room, with aisles between them
      const nxs = r.w >= 10 ? 2 : 1, ys = [r.y + r.h * 0.38, r.y + r.h * 0.68];
      for (let i = 0; i < nxs; i++) for (const y of ys) if (b.R() < 0.8) b.block(b.R() < 0.7 ? "crate" : "keg", 0.8, 0.8, r.x + r.w * ((i + 0.5) / nxs) + (nxs === 1 ? 0.4 : 0), y, 2 + (b.R() < 0.5 ? 1 : 0), 2);
    }
    if (r.w >= 7 && r.h >= 7 && b.R() < 0.6) b.tableSet(r.x + 1.7, r.y + r.h / 2, 1.2, 0.9, { role: "desk", sides: ["E"], rot: 90 }); // a tally desk, where the goods are counted
    b.lights(4);
  } },
  pantry: { name: "Pantry / larder", min: [3, 3], story: "A small store of food and drink for the kitchen: shelves, wine, barrels and sacks, packed in tight.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", o = h ? "S" : "E";
    b.along(a, "shelf", 1.4, 0.6, { gap: 0.1, prob: 0.95 });
    b.along(o, b.R() < 0.5 ? "winerack" : "shelf", 1.8, 0.77, { gap: 0.15, prob: 0.9 });
    b.along(a === "N" ? "W" : "N", "herbs", 1.6, 0.6, { max: 1, prob: 0.7, from: 0.8 });
    b.heap("sack", 0.75, 0.75, 2, 4); b.pile("keg", 0.8, 0.8, 3, 1, 2); b.pile("foodcrate", 0.9, 0.9, 1, 2, 1);
    b.lights(5);
  } },
  stable: { name: "Stable", min: [4, 4], story: "Stalls for the guests' horses: a manger at the head of each stall along the back wall, a water trough at the end, hay stacked in a corner and saddles on their stands by the door.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", o = h ? "S" : "E", e1 = h ? "W" : "N", e2 = h ? "E" : "S";
    // a stall is about a square and a half wide: one manger to each, along the wall the horses face
    // (the long wall first; a wall with a door in the way gives way to the next)
    const used = new Set(); let mangers = 0;
    for (const sd of [a, o, e1, e2]) { if (mangers >= 2) break; const k = b.along(sd, "feeder", 1.9, 0.9, { gap: 0.55, from: 0.5, to: 0.5 }); if (k) { mangers += k; used.add(sd); } }
    const tr = [e1, e2, o, a].sort((u, v) => used.has(u) - used.has(v)).find(sd => b.along(sd, "trough", 1.9, 0.9, { max: 1, from: 0.6 })); if (tr) used.add(tr);
    b.heap("hay", 0.95, 0.95, h ? 3 : 1, 4, { radius: 1 }); // hay in a corner
    for (const sd of [o, e2, e1, a]) if (!used.has(sd) && b.along(sd, "tack", 0.9, 0.9, { gap: 1.2, max: 2, prob: 0.85, from: 1.2 })) break;
    b.lights(5);
  } },
  hall: { name: "Hallway", min: [2, 2], story: "The spine of the building: every door off it leads somewhere. A runner on the floor, a bench or two, and a lamp on the wall.", fn(b, foyer = false) {
    const r = b.r, h = r.w >= r.h, len = h ? r.w : r.h, wid = h ? r.h : r.w, s1 = h ? "N" : "W", s2 = h ? "S" : "E";
    if (len >= 5) b.put("runner", r.x + r.w / 2, r.y + r.h / 2, Math.min(1.2, wid - 0.6), len - 1.2, h ? 90 : 0, { free: true });
    for (const s of [s1, s2]) {
      if (wid >= 3) { b.along(s, "armorstand", 0.9, 0.9, { gap: foyer ? 2.2 : 4, prob: foyer ? 0.7 : 0.35, from: 1 }); b.along(s, "shelf", 1.4, 0.6, { gap: 2.5, prob: 0.4, from: 2 }); }
      b.along(s, "bench", 1.6, 0.5, { gap: 3.2, prob: foyer ? 0.6 : 0.4, from: 1.2 });
      b.along(s, "decor", 0.5, 0.5, { gap: 3.4, prob: 0.5, from: 0.8 });
    }
    b.lights(3);
  } },
  foyer: { name: "Entrance hall", min: [2, 2], story: "The way in from outside: somewhere to wait, to hang a coat or leave weapons, with a runner leading toward the rest of the building.", fn(b) { PURPOSES.hall.fn(b, true); } },
  parlor: { name: "Parlor / sitting room", min: [4, 4], story: "A room for guests and family: a fire, a sofa and chairs round a low table, a shelf of books and a game on the side.", fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), a = h ? "N" : "W", o = h ? "S" : "E";
    b.along(a, "hearth", 3, 0.9, { max: 1, from: ((h ? r.w : r.h) - 3) / 2, to: ((h ? r.w : r.h) - 3) / 2 });
    if (r.w >= 5 && r.h >= 5) b.put("rug", c.x, c.y + (h ? 0.4 : 0), Math.min(r.w - 2.4, 3.6), Math.min(r.h - 2.4, 2.6), 0, { free: true });
    b.parallel(a, "sofa", 2.6, 1.17, h ? 3.3 : 3.3, { at: 0.5 });
    b.tableSet(c.x + (h ? 0 : (a === "W" ? -0.3 : 0.3)), c.y + (h ? (a === "N" ? -0.3 : 0.3) : 0), 1.1, 0.9, { role: "table", sides: h ? ["W", "E"] : ["N", "S"], rot: 0 });
    b.along(o, "shelf", 1.4, 0.6, { max: 2, gap: 0.3, from: 1 });
    if (r.w >= 6 && r.h >= 6) b.spread("chess", 1, 1, 1, { margin: 1.2 });
    b.spread("decor", 0.5, 0.5, 2, { margin: 0.8 });
    b.lights(4);
  } },
  study: { name: "Study / office", min: [4, 4], story: "Where the owner does the paperwork: a desk with a chair, shelves of ledgers, and a globe or map for planning.", fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), a = h ? "N" : "W", o = h ? "S" : "E";
    b.along(a, "shelf", 1.4, 0.6, { gap: 0.1, prob: 0.9 });
    b.along(h ? "W" : "N", "shelf", 1.4, 0.6, { max: 2, gap: 0.1, prob: 0.8 });
    b.tableSet(c.x, c.y + (h ? 0.3 : 0), 1.8, 1.0, { role: "desk", sides: h ? ["S"] : ["E"], rot: h ? 0 : 90 });
    if (r.w >= 5 && r.h >= 5) b.spread("globe", 0.9, 0.9, 1, { margin: 0.8 });
    if (r.w >= 5 && r.h >= 5 && b.R() < 0.5) b.spread("chest", 0.95, 0.7, 1, { margin: 0.8, turn: true });
    b.lights(4);
  } },
  dorm: { name: "Shared bedroom", min: [4, 4], story: "Beds for several: two to six in a row with a chest at the foot of each, and a wardrobe by the door.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", o = h ? "S" : "E";
    b.along(a, "bed", 1, 2, { gap: 0.9, prob: 0.95 }); b.along(o, "bed", 1, 2, { gap: 0.9, prob: 0.85 });
    b.along(h ? "E" : "S", "wardrobe", 1.75, 0.88, { max: 1, from: 1.2 });
    b.along(h ? "W" : "N", "chest", 0.95, 0.7, { max: 2, gap: 0.5, from: 1.2 });
    if (r.w >= 7 && r.h >= 7) b.tableSet(r.x + r.w / 2, r.y + r.h / 2, 1.2, 0.9, { sides: ["N", "S"], rot: 0 });
    b.lights(4);
  } },
  bathroom: { name: "Washroom / bath", min: [3, 3], story: "Somewhere to wash: a tub by the wall, a basin on a stand, a stove to heat the water and a bench for clothes.", fn(b) {
    const r = b.r, h = horizOf(r), sides = h ? ["N", "S", "W", "E"] : ["W", "E", "N", "S"];
    // the tub first, on a long wall if it can (a door may be in the way: then the other walls, then tighter to the corner)
    const tubAt = [0.6, 0.35, 0.2].flatMap(from => sides.map(sd => [sd, from])).find(([sd, from]) => b.along(sd, "bath", 2.2, 1.24, { max: 1, from }))?.[0] ?? sides[0];
    const rest = sides.filter(sd => sd !== tubAt);
    b.along(rest[0], "basin", 0.75, 0.75, { max: 2, gap: 0.8, from: 0.8 });
    b.along(rest[1], "stove", 1.5, 1.25, { max: 1, from: 0.8 });
    b.along(rest[2], "bench", 1.6, 0.5, { max: 1, from: 0.6 });
    b.lights(4);
  } },
  warroom: { name: "War room / planning", min: [5, 4], story: "Where the commanders plan: a big table with a map, a few chairs, racks of weapons on the wall and a chest of orders.", fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r);
    b.tableSet(c.x, c.y, 2.8, 2.1, { role: "maptable", sides: h ? ["N", "S"] : ["W", "E"], rot: 0 });
    b.along(h ? "N" : "W", "rack", 1.4, 0.55, { gap: 0.4, prob: 0.8 }); b.along(h ? "S" : "E", "shelf", 1.4, 0.6, { gap: 0.4, prob: 0.6, max: 2 });
    b.spread("chest", 0.95, 0.7, 1, { margin: 1.0, turn: true }); b.spread("armorstand", 0.9, 0.9, 1, { margin: 1.0 });
    b.lights(4);
  } },
  weaver: { name: "Weaver's workshop", min: [5, 5], story: "Cloth is made here: looms by the light, a work table for cutting, shelves of thread and bundles ready to sell.", fn(b) {
    const r = b.r, h = horizOf(r), a = h ? "N" : "W", c = centreOf(r);
    b.along(a, "loom", 1.9, 1.63, { gap: 0.6, max: 3, from: 0.8 });
    b.along(h ? "S" : "E", "shelf", 1.4, 0.6, { gap: 0.3, prob: 0.8 });
    b.tableSet(c.x, c.y + (h ? 0.8 : 0), 2, 0.9, { role: "workbench", sides: ["S"], rot: h ? 0 : 90 });
    b.heap("sack", 0.75, 0.75, 3, 4);
    b.lights(4);
  } },
  dininghall: { name: "Dining hall / banquet", min: [7, 6], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), len = h ? r.w : r.h, wid = h ? r.h : r.w;
    b.along(h ? "E" : "S", "hearth", 3, 0.9, { max: 1, from: (wid - 3) / 2, to: (wid - 3) / 2 });
    const n = wid >= 10 ? 3 : wid >= 8 ? 2 : 1, tw = Math.min(4.4, len - 4.4), segs = len >= 11 ? 2 : 1;
    for (let k = 0; k < n; k++) for (let s = 0; s < segs; s++) {
      const across = (k - (n - 1) / 2) * Math.min(3.2, (wid - 1.6) / n), along = (s - (segs - 1) / 2) * (tw + 0.6) - 0.8;
      const x = h ? c.x + along : c.x + across, y = h ? c.y + across : c.y + along;
      for (const [dx, dy] of [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7], [1.2, 0.5], [-1.2, -0.5], [1.2, -0.5], [-1.2, 0.5]]) // a door or stairs may be in the way: slide it aside
        if (b.tableSet(x + dx, y + dy, tw, tw / 3.67, { role: "longtable", rot: h ? 0 : 90, sides: h ? ["N", "S"] : ["W", "E"] })) break;
    }
    if (b.R() < 0.6) b.along(h ? "W" : "N", "table", 3.2, 0.8, { max: 1, from: (wid - 3.2) / 2, to: (wid - 3.2) / 2 }); // a high table at the near end
    b.along(h ? "N" : "W", "shelf", 1.6, 0.6, { gap: 0.8, prob: 0.4, max: 2 });
    for (const s of ["N", "S", "W", "E"]) b.along(s, "candelabra", 0.6, 0.6, { max: 1, prob: 0.5, from: 1 });
    b.lights(3.4);
  } },
  barracks: { name: "Barracks", min: [5, 5], fn(b) {
    const r = b.r, h = horizOf(r), s1 = h ? "N" : "W", s2 = h ? "S" : "E", short = h ? "E" : "S", c = centreOf(r), wid = h ? r.h : r.w, len = h ? r.w : r.h;
    b.along(s1, "bed", 1, 2, { gap: 0.5, prob: 0.9 }); b.along(s2, "bed", 1, 2, { gap: 0.5, prob: 0.9 });
    b.along(short, "rack", 1.4, 0.55, { gap: 0.3, max: 2, from: 2.4, to: 2.4 });
    if (wid >= 9 && len >= 7) { // a middle row of beds, back to back, with an aisle either side
      for (let t = 1.2; t + 1 <= len - 1.2; t += 1.5) for (const sg of [-1, 1]) if (b.R() < 0.85) b.put("bed", h ? r.x + t + 0.5 : c.x + sg * 1.05, h ? c.y + sg * 1.05 : r.y + t + 0.5, 1, 2, h ? (sg < 0 ? 0 : 180) : (sg < 0 ? 270 : 90));
    } else if (wid >= 6) b.tableSet(c.x, c.y, 1.8, 0.85, { rot: h ? 0 : 90, bench: true });
    if (wid >= 7) b.spread("store", 0.75, 0.75, 1, { margin: 1.2 });
    b.lights();
  } },
  training: { name: "Training hall", min: [6, 6], fn(b) {
    const r = b.r, h = horizOf(r);
    b.along(h ? "N" : "W", "rack", 1.4, 0.55, { gap: 0.4, prob: 0.8 });
    b.along(h ? "S" : "E", "armorstand", 0.9, 0.9, { gap: 1.4, prob: 0.6 });
    b.grid("dummy", 1, 1, { every: 2.9, inset: 2, prob: 0.8 });
    b.spread("bench", 1.6, 0.5, 1, { margin: 1.4 });
    b.lights(3.6);
  } },
  library: { name: "Library / study", min: [5, 4], fn(b) {
    const r = b.r, c = centreOf(r);
    const stacks = r.w >= 7 && r.h >= 7 && b.R() < 0.45; // free-standing stacks with aisles between them
    if (stacks) {
      for (const s of ["N", "S"]) b.along(s, "shelf", 1.0, 0.6, { gap: 0.05, prob: 0.9 });
      for (let y = r.y + 2.6; y < r.y + r.h - 2.4; y += 2.5) for (let x = r.x + 1.6; x + 2.4 <= r.x + r.w - 1.4; x += 3) b.put("shelf", x + 1.2, y, 2.2, 0.6, 0);
      b.tableSet(r.x + 1.8, r.y + r.h - 2.6, 1.6, 0.9, { rot: 0 });
      b.put("lectern", r.x + r.w - 1.4, r.y + r.h - 1.4, 0.9, 0.9, 0);
      b.lights(4); return;
    }
    for (const s of ["N", "W", "E", "S"]) b.along(s, "shelf", 1.0, 0.6, { gap: 0.05, prob: 0.75 });
    if (r.w >= 6 && r.h >= 6) { b.put("rug", c.x, c.y, Math.min(r.w - 3, 3.6), Math.min(r.h - 3, 2.6), 0, { free: true }); }
    b.tableSet(c.x - (r.w >= 8 ? 1.6 : 0), c.y, 1.7, 0.9, { rot: 0 });
    if (r.w >= 8) b.tableSet(c.x + 1.8, c.y, 1.7, 0.9, { rot: 0 });
    if (r.w >= 6 && r.h >= 6) { b.spread("globe", 0.9, 0.9, 1, { margin: 1.2 }); b.spread("lectern", 0.9, 0.9, 1, { margin: 1.2 }); }
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.4) b.put("decor", x, y, 0.6, 0.6, 0);
    b.lights(4);
  } },
  crypt: { name: "Crypt / tomb", min: [6, 5], fn(b) {
    const r = b.r, h = horizOf(r), rot = h ? 0 : 90, c = centreOf(r);
    const rows = (h ? r.h : r.w) >= 9 ? 2 : 1, len = h ? r.w : r.h, n = Math.max(1, Math.floor((len - 3) / 1.9));
    for (let row = 0; row < rows; row++) for (let i = 0; i < n; i++) {
      const t = 1.5 + (i + 0.5) * ((len - 3) / n), off = rows === 1 ? 0 : (row ? 1 : -1) * ((h ? r.h : r.w) / 4);
      if (b.R() < 0.9) b.put("tomb", h ? r.x + t : c.x + off, h ? c.y + off : r.y + t, 1, 2, rot);
    }
    const far = h ? "E" : "S", mid = ((h ? r.h : r.w) - 2) / 2;
    b.along(far, "altar", 2, 1.1, { max: 1, from: mid, to: mid });
    for (const sg of [-1, 1]) { const x = h ? r.x + r.w - 0.9 : c.x + sg * 1.9, y = h ? c.y + sg * 1.9 : r.y + r.h - 0.9; b.put("candelabra", x, y, 0.6, 0.6, 0); }
    for (const [x, y] of cornersOf(r)) if (r.w >= 7 && r.h >= 6) b.put("pillar", x + 0.4, y + 0.4, 0.9, 0.9, 0);
    for (let i = 0; i < 4; i++) b.put("debris", r.x + 1 + b.R() * (r.w - 2), r.y + 1 + b.R() * (r.h - 2), 0.7, 0.5, Math.floor(b.R() * 360));
    b.lights(4);
  } },
  throne: { name: "Great hall / throne room", min: [7, 6], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), len = h ? r.w : r.h, wid = h ? r.h : r.w;
    b.put("rug", c.x, c.y, h ? len - 3 : 1.8, h ? 1.8 : len - 3, 0, { free: true });
    for (let t = 2.2; t < len - 2; t += 2.6) for (const sg of [-1, 1]) b.put("pillar", h ? r.x + t : c.x + sg * 2.1, h ? c.y + sg * 2.1 : r.y + t, 0.9, 0.9, 0);
    b.along(h ? "E" : "S", "seatOfPower", 1.2, 1.2, { max: 1, from: (wid - 1.2) / 2, to: (wid - 1.2) / 2 });
    for (const sg of [-1, 1]) b.put("brazier", h ? r.x + r.w - 1.2 : c.x + sg * 1.8, h ? c.y + sg * 1.8 : r.y + r.h - 1.2, 0.75, 0.75, 0);
    for (const sg of [-1, 1]) b.along(sg < 0 ? (h ? "N" : "W") : (h ? "S" : "E"), "statue", 1, 1, { max: 2, from: 1.5, gap: len / 2 });
    b.lights(3);
  } },
  shrine: { name: "Shrine / temple", min: [5, 5], fn(b) {
    // the altar stands at the far end from the door, the benches face it down the room's length
    const r = b.r, h = horizOf(r), c = centreOf(r), e = b.opts?.entry, far = e ? OPP[e] : h ? "E" : "S", ew = far === "E" || far === "W";
    const wid = ew ? r.h : r.w, len = ew ? r.w : r.h;
    const at = (t, s) => (ew ? [far === "E" ? r.x + t : r.x + r.w - t, c.y + s] : [c.x + s, far === "S" ? r.y + t : r.y + r.h - t]); // t from the door's end, s across
    if (!b.along(far, "altar", 2, 1.1, { max: 1, from: (wid - 2) / 2, to: (wid - 2) / 2 }) && !b.along(far, "altar", 2, 1.1, { max: 1, gap: 0.2 })) // (off the middle if a door is there,
      for (const t of [len - 2.4, len - 3]) if (b.put("altar", ...at(t, 0), ew ? 1.1 : 2, ew ? 2 : 1.1, 0)) break; // or standing free a little out from that wall)
    b.put("rug", c.x, c.y, ew ? len - 3 : 1.2, ew ? 1.2 : len - 3, 0, { free: true });
    for (let t = 1.4; t < len - 3.4; t += 1.3) for (const sg of [-1, 1]) {
      const off = sg * (wid >= 8 ? Math.min(2.2, wid / 2 - 2.6) : 0.6 + (wid - 3 > 4 ? 1.6 : 1.1)); // (inside the row of pillars, when there is one)
      b.put("bench", ...at(t, off), 1.8, 0.5, ew ? 90 : 0);
    }
    for (const sg of [-1, 1]) b.put("candelabra", ...at(len - 1.2, sg * 1.6), 0.6, 0.6, 0);
    if (wid >= 8) for (let t = 2.4; t < len - 4; t += 3.2) for (const sg of [-1, 1]) b.put("pillar", ...at(t, sg * (wid / 2 - 1.2)), 0.9, 0.9, 0);
    b.lights(3.4);
  } },
  ritual: { name: "Ritual chamber", min: [6, 6], fn(b) {
    const r = b.r, c = centreOf(r), h = horizOf(r), sz = Math.min(5.2, Math.min(r.w, r.h) - 2.4);
    b.put("ritual", c.x, c.y, sz, sz, 0, { free: true });
    const n = 6 + (sz > 4 ? 2 : 0);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + 0.3; if (b.R() < 0.85) b.put("candelabra", c.x + Math.cos(a) * (sz / 2 + 0.55), c.y + Math.sin(a) * (sz / 2 + 0.55), 0.6, 0.6, 0); }
    b.put(b.R() < 0.5 ? "altar" : "tomb", c.x, c.y, b.R() < 2 ? 2 : 1, 1.1, 0); // the centre of the circle
    b.along(h ? "E" : "S", "lectern", 0.9, 0.9, { max: 1, from: ((h ? r.h : r.w) - 1) / 2, to: ((h ? r.h : r.w) - 1) / 2 });
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.7) b.put("brazier", x + 0.2, y + 0.2, 0.75, 0.75, 0);
    b.along(h ? "N" : "W", "shelf", 1.4, 0.6, { max: 2, gap: 0.6, prob: 0.6 });
    b.lights(4);
  } },
  armory: { name: "Armory", min: [4, 4], fn(b) {
    const r = b.r, c = centreOf(r);
    for (const s of ["N", "W", "E"]) b.along(s, "rack", 1.4, 0.55, { gap: 0.4, prob: 0.7 });
    if (r.w >= 6 && r.h >= 6) { b.tableSet(c.x, c.y, 1.8, 0.85, { rot: 0, sides: ["N"] }); b.spread("armorstand", 0.9, 0.9, 2 + (r.w >= 8 ? 2 : 0), { margin: 1.6 }); }
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.4) b.put("store", x, y + 0.2, 0.8, 0.8, 0);
    b.lights(4);
  } },
  treasure: { name: "Treasury", min: [4, 4], fn(b) {
    const r = b.r, c = centreOf(r);
    b.put("treasure", c.x, c.y, 1.9, 1.7, 0);
    if (r.w >= 6 && r.h >= 6) { b.spread("statue", 1, 1, 2, { margin: 1.5 }); b.spread("armorstand", 0.9, 0.9, 1, { margin: 1.5 }); b.spread("chest", 0.95, 0.7, 2, { margin: 1.5, turn: true }); }
    for (const s of ["N", "W", "E", "S"]) b.along(s, "chest", 0.95, 0.7, { gap: 1.1, prob: 0.55 });
    for (const [x, y] of cornersOf(r)) if (r.w >= 6 && r.h >= 6) b.put("pillar", x + 0.5, y + 0.5, 0.9, 0.9, 0);
    b.lights(4);
  } },
  bedroom: { name: "Bedroom / quarters", min: [4, 4], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r);
    const side = h ? "N" : "W";
    b.along(side, "bed", 1, 2, { max: 1, from: 0.4, to: r.w + r.h });
    b.along(side, "chest", 0.95, 0.7, { max: 1, from: 2.2, to: 0.2 });
    b.along(h ? "S" : "E", "shelf", 1.3, 0.6, { max: 2, gap: 0.4, from: 1 });
    b.put("rug", c.x, c.y + 0.3, 2.6, 1.8, 0, { free: true });
    if (r.w >= 5 && r.h >= 5) b.tableSet(c.x + 0.4, c.y + 0.4, 1.2, 0.9, { sides: ["N", "S"], rot: 0 });
    b.lights(4);
  } },
  prison: { name: "Prison / cells", min: [5, 5], fn(b) {
    const r = b.r, h = horizOf(r);
    if (r.w >= 8 && r.h >= 8) b.grid("pillar", 0.9, 0.9, { every: 4.2, inset: 2.6, prob: 0.6 });
    b.along(h ? "N" : "W", "cage", 1.4, 1.4, { gap: 0.6, prob: 0.7 });
    b.along(h ? "S" : "E", "bed", 1, 2, { gap: 1.2, prob: 0.5 });
    if (r.w >= 6 && r.h >= 6) b.tableSet(r.x + r.w / 2, r.y + r.h / 2, 1.4, 0.85, { rot: 0, sides: ["N"] }); // the guards' table
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.5) b.put("decor", x, y, 0.6, 0.6, 0);
    for (let i = 0; i < 5; i++) b.put("debris", r.x + 1 + b.R() * (r.w - 2), r.y + 1 + b.R() * (r.h - 2), 0.7, 0.5, Math.floor(b.R() * 360));
    b.lights(4);
  } },
  alchemist: { name: "Alchemist's lab", min: [5, 5], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), big = r.w >= 7 && r.h >= 6, e = b.opts?.entry;
    // a shop: a counter across the front part of the room, to one side of the door, where customers are served; the work goes on behind it
    if (e) { const L = e === "N" || e === "S" ? r.w : r.h, first = b.R() < 0.5; // (clear of the doorway: two squares in, to one side)
      for (const at of first ? [0.25, 0.75] : [0.75, 0.25]) if (b.parallel(e, "bar", Math.min(2.4, L * 0.4), 0.6, 2.6, { at })) break; }
    b.along(e ? OPP[e] : h ? "N" : "W", "alchemy", 2, 1, { gap: 0.4, max: big ? 2 : 9, prob: 0.9 });
    b.along(e ? (e === "N" || e === "S" ? "W" : "N") : h ? "S" : "E", "shelf", 1.4, 0.6, { gap: 0.5, prob: 0.7 });
    b.put("brew", c.x - (big ? 1.6 : 0), c.y, 1.5, 1.5, 0);
    if (big) b.tableSet(c.x + 1.6, c.y, 2, 1, { role: "alchemy", sides: ["S"], rot: 0 }); // a bench to work at in the middle of the room
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.5) b.put("brazier", x + 0.2, y + 0.2, 0.75, 0.75, 0);
    for (let i = 0; i < 3; i++) b.spread("decor", 0.5, 0.5, 1, { margin: 1.2 });
    b.lights(4);
  } },
  smithy: { name: "Smithy / workshop", min: [5, 5], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), big = r.w >= 7 && r.h >= 7;
    if (big) { b.put("forge", c.x, c.y - 1, 1.8, 1.8, 0); b.put("anvil", c.x + 1.6, c.y - 0.9, 0.75, 1.4, 90); b.tableSet(c.x, c.y + 1.6, 2, 1, { role: "workbench", sides: [], rot: 0 }); }
    else { b.along(h ? "N" : "W", "forge", 1.8, 1.8, { max: 1, from: 1.2, to: 1.2 }); b.put("anvil", h ? r.x + 2.2 + b.R() * 1.5 : c.x, h ? c.y : r.y + 2.2 + b.R() * 1.5, 0.75, 1.4, h ? 90 : 0); }
    b.along(h ? "S" : "E", "workbench", 2, 1, { gap: 0.4, prob: 0.8, max: 2 });
    b.along(h ? "W" : "N", "rack", 1.4, 0.55, { max: 1 });
    b.spread("store", 0.75, 0.75, 3, { margin: 1.3 });
    b.put("brazier", r.x + r.w - 1.2, r.y + r.h - 1.2, 0.75, 0.75, 0);
    b.lights(4);
  } },
  fountain: { name: "Fountain / well court", min: [6, 6], fn(b) {
    const r = b.r, c = centreOf(r);
    b.put("water", c.x, c.y, 2.2, 2.2, 0);
    for (const [x, y] of cornersOf(r)) { if (b.R() < 0.7) b.put("statue", x + 0.3, y + 0.3, 1, 1, 0); else b.put("decor", x, y, 0.6, 0.6, 0); }
    for (const s of ["N", "S"]) b.along(s, "bench", 1.8, 0.5, { max: 2, from: (r.w - 4) / 2, gap: 0.3 });
    if (r.w >= 8 && r.h >= 8) b.grid("pillar", 0.9, 0.9, { every: 4.6, inset: 2.4, prob: 0.9, skip: (i, j, nx, ny) => nx % 2 && ny % 2 && i === (nx - 1) / 2 && j === (ny - 1) / 2 });
    b.lights(4);
  } },
  torture: { name: "Torture chamber", min: [5, 5], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r);
    b.put("torture", c.x, c.y, 1, 2, h ? 90 : 0);
    b.along(h ? "N" : "W", "cage", 1.4, 1.4, { gap: 0.4, prob: 0.8 });
    for (const [x, y] of cornersOf(r)) if (b.R() < 0.7) b.put("brazier", x + 0.2, y + 0.2, 0.75, 0.75, 0);
    b.along(h ? "S" : "E", "rack", 1.4, 0.55, { max: 2, gap: 0.5, from: 1 });
    if (r.w >= 7 && r.h >= 7) b.spread("torture", 1, 2, 1, { margin: 1.6, turn: true });
    for (let i = 0; i < 5; i++) b.put("debris", r.x + 1 + b.R() * (r.w - 2), r.y + 1 + b.R() * (r.h - 2), 0.7, 0.5, Math.floor(b.R() * 360));
    b.lights(4);
  } },
  guardpost: { name: "Guard post", min: [4, 4], fn(b) {
    // at a gate: the guards' table between the door and the room, the racks on the far wall, a cot and a chest on the sides
    const r = b.r, c = centreOf(r), e = b.opts?.entry, far = e ? OPP[e] : "N", sides = far === "N" || far === "S" ? ["W", "E"] : ["N", "S"];
    if (!b.along(far, "rack", 1.4, 0.55, { gap: 0.3, prob: 0.9 })) b.along(sides[1], "rack", 1.4, 0.55, { gap: 0.3, max: 2 });
    b.along(sides[0], "bed", 1, 2, { max: 1, from: 1.4 });
    b.along(sides[1], "chest", 0.95, 0.7, { max: 1, from: 1.4 });
    b.tableSet(c.x + 0.3, c.y + 0.6, 1.6, 0.9, { rot: 0 });
    const [bx, by] = { N: [r.x + r.w - 1.1, r.y + r.h - 1.1], S: [r.x + 1.1, r.y + 1.1], W: [r.x + r.w - 1.1, r.y + 1.1], E: [r.x + 1.1, r.y + r.h - 1.1] }[far];
    b.put("brazier", bx, by, 0.75, 0.75, 0);
    b.lights(4);
  } },
  gallery: { name: "Statue hall", min: [6, 5], fn(b) {
    const r = b.r, h = horizOf(r), c = centreOf(r), len = h ? r.w : r.h, wid = h ? r.h : r.w;
    b.put("rug", c.x, c.y, h ? len - 4 : 1.6, h ? 1.6 : len - 4, 0, { free: true });
    for (let t = 2; t < len - 1.5; t += 2.8) {
      if (wid >= 6) for (const sg of [-1, 1]) b.put("pillar", h ? r.x + t : c.x + sg * (wid * 0.2 + 0.6), h ? c.y + sg * (wid * 0.2 + 0.6) : r.y + t, 0.9, 0.9, 0);
      if (b.R() < 0.7) b.put("candelabra", h ? r.x + t + 1.4 : c.x, h ? c.y : r.y + t + 1.4, 0.6, 0.6, 0);
    }
    for (const s of ["N", "S", "W", "E"]) b.along(s, "statue", 1, 1, { gap: 2.2, prob: 0.8, from: 1.2 });
    if (wid >= 8) b.put("statue", c.x, c.y, 1.2, 1.2, 0); // one in the middle of the hall
    b.lights(3);
  } }
};

/** which purposes each built-in theme likes (weights); "mixed" is used before a theme is picked */
export const PURPOSE_SETS = {
  mixed: { alchemist: 0.8, smithy: 0.8, fountain: 0.5, torture: 0.4, guardpost: 0.8, gallery: 0.5, barracks: 1, storage: 1, library: 1, crypt: 1, tavern: 1, shrine: 1, armory: 1, treasure: 1, bedroom: 1, kitchen: 1, prison: 1, throne: 0.5, dininghall: 0.8, training: 0.6, ritual: 0.4, parlor: 0.6, study: 0.6, pantry: 0.5, dorm: 0.6, bathroom: 0.3, warroom: 0.4, weaver: 0.3 },
  dungeon: { torture: 1, guardpost: 1.5, smithy: 0.5, barracks: 2, storage: 2, armory: 1, prison: 2, crypt: 1, treasure: 1, shrine: 0.5, training: 0.6, ritual: 0.5 },
  crypt: { crypt: 3, gallery: 1, alchemist: 0.5, shrine: 1, treasure: 1, storage: 0.5, ritual: 1.2 },
  tavern: { tavern: 3, smithy: 0.3, kitchen: 1.5, bedroom: 2, storage: 1, dininghall: 1.5, pantry: 1, dorm: 1, parlor: 0.5, bathroom: 0.3 },
  library: { library: 3, alchemist: 1, bedroom: 1, storage: 1, shrine: 0.5, ritual: 0.4, study: 2, parlor: 1 },
  barracks: { barracks: 3, smithy: 1, guardpost: 1.5, torture: 0.4, armory: 1.5, storage: 1, kitchen: 1, training: 1.8, dininghall: 0.8 },
  storage: { storage: 4, kitchen: 1 },
  temple: { fountain: 1, gallery: 1, shrine: 2, throne: 1, library: 1, treasure: 0.5, ritual: 0.8 },
  prison: { prison: 3, torture: 1.5, guardpost: 1.5, storage: 0.5 },
  cave: {}
};

/** Fill a rectangular room for a purpose. Returns the spots. */
/**
 * Does a room of w x h suit purpose p? Either way round (a 5 x 7 room suits a purpose that needs 7 x 5). A room type an AI invented
 * may be a square smaller each way than it asked for: AIs ask for big rooms, and a room that is never built is worse than a snug one.
 */
export function roomFits(w, h, p) {
  const P = PURPOSES[p]; if (!P) return false;
  const give = CUSTOM.rooms.has(p) ? 1 : 0, lo = P.ship ? 1 : 3, need = [Math.max(lo, P.min[0] - give), Math.max(lo, P.min[1] - give)]; // (a small boat's rooms are smaller than any house's)
  return Math.max(w, h) >= Math.max(...need) && Math.min(w, h) >= Math.min(...need);
}

export function furnishRoom(kind, r, blocked, R, opts = {}) {
  const P = PURPOSES[kind]; if (!P) return [];
  const out = [], b = board(r, blocked, R, s => out.push({ room: r.id, ...s }), opts);
  P.fn(b);
  if (opts.dress !== false && P.dress !== false && kind !== "hall" && kind !== "foyer") { // a lived-in room is never bare: small touches until it has enough in it
    const need = Math.floor((r.w * r.h) / 7) - out.filter(o => o.kind !== "light").length;
    const homely = !["crypt", "shrine", "ritual", "prison", "torture", "throne", "fountain", "gallery"].includes(kind);
    for (let i = 0, n = Math.min(Math.max(need, 0), 7); i < n; i++) {
      if (homely && b.R() < 0.55) b.spread("household", 0.5, 0.5, 1, { margin: 0.7 });
      else b.spread("decor", 0.5, 0.5, 1, { margin: 0.8 });
    }
    if (homely && b.R() < 0.5) b.heap("household", 0.5, 0.5, Math.floor(b.R() * 4), 2, { radius: 0.5 }); // a few odds and ends swept into a corner
  }
  return out;
}

/** The purpose a room gets when the person has not picked one. */
export function autoPurpose(r, set, R, made = new Map()) {
  const weights = PURPOSE_SETS[set] ?? PURPOSE_SETS.mixed;
  const ok = Object.entries(weights).map(([k, w]) => [k, w * 0.25 ** (made.get(k) ?? 0)]).filter(([k, w]) => w > 0 && roomFits(r.w, r.h, k) && !(k === "throne" && Math.max(r.w, r.h) < 8));
  if (!ok.length) return "general";
  let t = R() * ok.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of ok) { t -= w; if (t <= 0) return k; }
  return ok[0][0];
}

// ---------------------------------------------------------------------------------------------------------------------
// Room types that are DATA (made by an AI, or by hand) instead of code. A room type is a short list of steps ("ops").
//   { "along": "long", "role": "bed", "w": 1, "h": 2, "gap": 0.5, "max": 6 }      objects standing against a wall
//   { "spread": ..., "grid": ..., "pile": ..., "heap": ..., "tables": ..., "centre": ..., "lights": true }
// Any step can carry "chance" (0..1), "minW" and "minH" (only when the room is at least that big).
// ---------------------------------------------------------------------------------------------------------------------
const clampN = (v, lo, hi, d) => { const n = Number(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
const ROLE_KEY = /^[a-z][a-zA-Z0-9]{1,19}$/;
export const CUSTOM = { roles: new Set(), rooms: new Set() };

/** Check one room type definition. Returns { room, problems } with a cleaned copy (steps that make no sense are dropped). */
export function cleanRoom(id, def, knownRoles = {}) {
  const problems = [], ops = [];
  if (!ROLE_KEY.test(id)) return { room: null, problems: [`room id "${id}" must be letters and digits`] };
  const sides = ["N", "S", "E", "W", "long", "short", "all", "any"];
  for (const o of Array.isArray(def?.ops) ? def.ops.slice(0, 24) : []) {
    const kind = ["along", "spread", "grid", "pile", "heap", "tables", "centre", "lights"].find(k => k in (o ?? {}));
    if (!kind) { problems.push(`${id}: a step with no known action was skipped`); continue; }
    const c = { [kind]: kind === "along" ? (sides.includes(o.along) ? o.along : "long") : o[kind] };
    if (kind !== "lights") {
      if (!ROLE_KEY.test(o.role ?? "")) { problems.push(`${id}: a "${kind}" step has no usable role`); continue; }
      c.role = o.role; c.w = clampN(o.w, 0.3, 6, 1); c.h = clampN(o.h, 0.3, 6, 1);
    } else if (typeof o.lights === "number") c.lights = clampN(o.lights, 2, 6, 3.2);
    for (const [k, lo, hi] of [["gap", 0, 3], ["max", 1, 30], ["prob", 0, 1], ["n", 1, 40], ["margin", 0, 4], ["every", 1.5, 8], ["inset", 0.5, 4], ["nx", 1, 8], ["ny", 1, 8], ["chance", 0, 1], ["minW", 0, 30], ["minH", 0, 30], ["from", 0, 30], ["to", 0, 30], ["radius", 0.3, 3]]) if (o[k] !== undefined) c[k] = clampN(o[k], lo, hi, lo);
    if (o.corner !== undefined) c.corner = o.corner === "any" ? "any" : Math.max(0, Math.min(3, Math.round(Number(o.corner)) || 0));
    if (o.turn !== undefined) c.turn = !!o.turn;
    if (o.seats !== undefined) c.seats = !!o.seats;
    if (o.bench !== undefined) c.bench = !!o.bench;
    ops.push(c);
  }
  if (!ops.length) return { room: null, problems: [...problems, `${id}: no usable steps`] };
  const min = Array.isArray(def.min) ? [clampN(def.min[0], 3, 14, 5), clampN(def.min[1], 3, 14, 5)] : [5, 5];
  return { room: { name: String(def.name ?? id).slice(0, 40), min, story: String(def.story ?? "").slice(0, 300), dress: def.dress === true, ops }, problems };
}

/** Turn a list of steps into a furnishing function in the same shape as the built-in rooms. */
function opsFn(ops) {
  return b => {
    const r = b.r, h = horizOf(r), c = centreOf(r), side = s => s === "long" ? (h ? (b.R() < 0.5 ? "N" : "S") : (b.R() < 0.5 ? "W" : "E")) : s === "short" ? (h ? (b.R() < 0.5 ? "W" : "E") : (b.R() < 0.5 ? "N" : "S")) : s === "any" ? ["N", "S", "E", "W"][Math.floor(b.R() * 4)] : s;
    for (const o of ops) {
      if ((o.minW && r.w < o.minW) || (o.minH && r.h < o.minH) || (o.chance != null && b.R() > o.chance)) continue;
      if (o.lights !== undefined) { b.lights(typeof o.lights === "number" ? o.lights : 3.2); continue; }
      if (o.along) { for (const s of o.along === "all" ? ["N", "S", "E", "W"] : [side(o.along)]) b.along(s, o.role, o.w, o.h, { gap: o.gap, max: o.max, prob: o.prob, from: o.from, to: o.to }); }
      else if (o.spread) b.spread(o.role, o.w, o.h, o.n ?? 3, { margin: o.margin, turn: o.turn });
      else if (o.grid) b.grid(o.role, o.w, o.h, { every: o.every, inset: o.inset, prob: o.prob });
      else if (o.pile) b.pile(o.role, o.w, o.h, o.corner === "any" || o.corner === undefined ? Math.floor(b.R() * 4) : o.corner, o.nx ?? 2, o.ny ?? 2);
      else if (o.heap) b.heap(o.role, o.w, o.h, o.corner === "any" || o.corner === undefined ? Math.floor(b.R() * 4) : o.corner, o.n ?? 3, { radius: o.radius });
      else if (o.centre) b.put(o.role, c.x, c.y, o.w, o.h, 0);
      else if (o.tables) {
        const reg = { x: r.x + 1.2, y: r.y + 1.2, w: r.w - 2.4, h: r.h - 2.4 }, nx = Math.max(1, Math.floor(reg.w / (o.w + 1.8))), ny = Math.max(1, Math.floor(reg.h / (o.h + 1.8)));
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const cx = reg.x + (i + 0.5) * reg.w / nx, cy = reg.y + (j + 0.5) * reg.h / ny;
          if (o.seats === false) b.put(o.role, cx, cy, o.w, o.h, 0); else b.tableSet(cx, cy, o.w, o.h, { role: o.role === "table" ? undefined : o.role, bench: !!o.bench });
        }
      }
    }
  };
}

/** Add (or replace) custom roles and rooms. roles: { key: { name, words, clear? } }, rooms: { id: cleaned def }. */
export function registerRooms(roles = {}, rooms = {}) {
  for (const [k, d] of Object.entries(roles)) {
    if (ROLES[k] && !CUSTOM.roles.has(k)) continue; // built-in roles cannot be redefined
    ROLES[k] = { name: String(d.name ?? k).slice(0, 40), words: (Array.isArray(d.words) && d.words.length ? d.words : [k]).map(String).slice(0, 6) };
    if (d.clear) CLEAR[k] = clampN(d.clear, 0, 2, 0.8);
    CUSTOM.roles.add(k);
  }
  for (const [id, d] of Object.entries(rooms)) {
    if (PURPOSES[id] && !CUSTOM.rooms.has(id)) continue; // built-in rooms cannot be replaced
    PURPOSES[id] = { name: d.name, min: d.min, story: d.story, fn: opsFn(d.ops), custom: true, dress: d.dress ? undefined : false };
    CUSTOM.rooms.add(id);
  }
}
