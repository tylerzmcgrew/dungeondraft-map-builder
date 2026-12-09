/**
 * Ships: a hull seen from above, its bow to the east, with every deck a level of the building. Laid out as real ships were (see the
 * Wikipedia pages on the cog, carrack, galleon, longship, and on decks): the captain's great cabin aft under the quarterdeck, the
 * steerage forward of it, the open waist amidships between the masts, the galley under the forecastle, the crew slung in hammocks on
 * the deck below, and the hold at the bottom with the cable tier forward and the powder room aft. Masts stand on the centre line and
 * run down through every deck to the keel; ladders go down through hatches, in the same place on the decks they join.
 *
 * A deck is a row of rooms across the whole beam, from the stern (west) to the bow (east). A room clear of the curve of the hull is a
 * plain rectangle; one at the bow or stern takes the outline of the hull (a custom shape), so its walls follow the curve.
 */

/**
 * The kinds of ship. len and beam in squares (5 ft); stern: how full the stern is (1 = as wide as amidships, 0 = a point);
 * masts: where each stands, as a fraction of the length from the stern. decks: floor -> rooms aft to fore as [from, to, purpose]
 * in squares from the stern ("split": two rooms side by side, port and starboard). ladders: [x, floor of the lower deck], on the
 * centre line unless y is given (squares from the port side).
 */
export const SHIP_KINDS = {
  longship: { len: 18, beam: 4, stern: 0, bowLen: 4, sternLen: 4, masts: [0.5],
    decks: { 0: [[0, 18, "longdeck"]] }, ladders: [] },
  cog: { len: 20, beam: 7, stern: 0.7, bowLen: 5, sternLen: 3, masts: [0.56],
    decks: {
      1: [[0, 5, "poop"], [15, 20, "foretop"]],
      0: [[0, 5, "mastercabin"], [5, 15, "waist"], [15, 20, "forepeak"]],
      [-1]: [[0, 15, "hold"], [15, 20, "galley"]] },
    ladders: [[3.5, 0, 1.5], [17, 0, 3], [8, -1]] },
  carrack: { len: 26, beam: 8, stern: 0.75, bowLen: 6, sternLen: 3, masts: [0.2, 0.5, 0.84],
    decks: {
      1: [[0, 8, "quarterdeck"], [20, 26, "foretop"]],
      0: [[0, 5, "greatcabin"], [5, 8, "steerage"], [8, 20, "waist"], [20, 26, "galley"]],
      [-1]: [[0, 6, "cabins", "split"], [6, 20, "berth"], [20, 26, "bosun"]],
      [-2]: [[0, 4, "breadroom"], [4, 21, "hold"], [21, 26, "cabletier"]] },
    ladders: [[6.5, 0, 1], [21, 0, 3], [10, -1], [18, -1], [15, -2]] },
  galleon: { len: 32, beam: 9, stern: 0.8, bowLen: 7, sternLen: 3, masts: [0.2, 0.5, 0.84],
    decks: {
      1: [[0, 10, "quarterdeck"], [26, 32, "foretop"]],
      0: [[0, 6, "greatcabin"], [6, 10, "steerage"], [10, 26, "gunwaist"], [26, 32, "galley"]],
      [-1]: [[0, 6, "wardroom"], [6, 26, "gundeck"], [26, 32, "bosun"]],
      [-2]: [[0, 5, "magazine"], [5, 9, "brig"], [9, 27, "hold"], [27, 32, "cabletier"]] },
    ladders: [[8.5, 0, 1], [27, 0, 4], [12, -1], [23, -1], [17, -2]] }
};
export const SHIP_IDS = Object.keys(SHIP_KINDS);

/** The name of a deck: the weather deck, the castles above it, the decks below down to the hold. */
export function shipDeckName(o, f) {
  const below = Math.max(0, o.basements | 0);
  if (f === 0) return o.ship === "longship" ? tl("Map.Ship.Deck", "Deck") : tl("Map.Ship.MainDeck", "Main deck");
  if (f > 0) return o.ship === "cog" ? tl("Map.Ship.Castles", "Castle decks") : tl("Map.Ship.Quarterdeck", "Quarterdeck and forecastle");
  if (f === -below) return tl("Map.Ship.Hold", "Hold");
  return o.ship === "galleon" ? tl("Map.Ship.GunDeck", "Gun deck") : tl("Map.Ship.LowerDeck", "Lower deck");
}

/** Open water round the ship, for the scene's background: deep blue-green with the light catching the ripples (in the browser only). */
export function paintWater(w, h, cellPx, seed = 1) {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d");
  let s = seed >>> 0 || 1; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, "#2d5f78"); gr.addColorStop(1, "#24506a"); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let k = 0; k < (w * h) / (cellPx * cellPx) * 3; k++) { // patches of lighter and darker water
    const x = R() * w, y = R() * h, r = cellPx * (0.8 + R() * 2.5);
    const rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, R() < 0.5 ? "rgba(70,130,150,.18)" : "rgba(15,40,60,.18)"); rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  g.lineCap = "round";
  for (let k = 0; k < (w * h) / (cellPx * cellPx) * 2.2; k++) { // ripples: short bright arcs across the swell
    const x = R() * w, y = R() * h, L = cellPx * (0.3 + R() * 0.6);
    g.strokeStyle = `rgba(210,235,240,${0.12 + R() * 0.25})`; g.lineWidth = Math.max(1, cellPx * 0.03);
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + L / 2, y - L * 0.18, x + L, y); g.stroke();
  }
  return cv;
}
export const MARGIN = 3;
import { tl } from "./text.js"; // open water round the hull

/** The hull's half-width at x squares from the stern (0..len). */
function halfWidth(k, x) {
  const H = k.beam / 2, b0 = k.len - k.bowLen;
  if (x >= b0) { const t = Math.min(1, (x - b0) / k.bowLen); return H * Math.pow(Math.max(0, 1 - t * t), 0.75); } // the bow: a fair curve to the stem
  if (x <= k.sternLen) { const t = 1 - x / k.sternLen; return H * (k.stern + (1 - k.stern) * Math.pow(Math.max(0, 1 - t * t), 0.6)); } // the stern: in to the transom (or a point)
  return H;
}

/** The hull outline in the plan's squares (the water margin included), stern to bow along the top, back along the bottom. */
export function hullPoly(kind) {
  const k = SHIP_KINDS[kind] ?? SHIP_KINDS.cog, cy = MARGIN + k.beam / 2, top = [], bot = [];
  const xs = []; for (let x = 0; x <= k.len + 1e-9; x += 0.25) xs.push(x);
  for (const x of xs) { const h = halfWidth(k, x); top.push({ x: MARGIN + x, y: cy - h }); }
  for (const x of [...xs].reverse()) { const h = halfWidth(k, x); bot.push({ x: MARGIN + x, y: cy + h }); }
  const pts = [...top, ...bot];
  return pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return Math.hypot(p.x - q.x, p.y - q.y) > 1e-6; });
}

/** The part of a polygon inside a rectangle (Sutherland-Hodgman). */
function clipRect(P, x0, y0, x1, y1) {
  let out = P;
  for (const [inside, cut] of [
    [p => p.x >= x0, (a, b) => ({ x: x0, y: a.y + (b.y - a.y) * (x0 - a.x) / (b.x - a.x) })],
    [p => p.x <= x1, (a, b) => ({ x: x1, y: a.y + (b.y - a.y) * (x1 - a.x) / (b.x - a.x) })],
    [p => p.y >= y0, (a, b) => ({ x: a.x + (b.x - a.x) * (y0 - a.y) / (b.y - a.y), y: y0 })],
    [p => p.y <= y1, (a, b) => ({ x: a.x + (b.x - a.x) * (y1 - a.y) / (b.y - a.y), y: y1 })]]) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[(i + inp.length - 1) % inp.length], b = inp[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}

/** Where the masts and ladders of a ship stand on a deck, in the plan's squares (the same on every deck, so they line up). */
export function shipFixtures(kind, floor, floors, basements) {
  const k = SHIP_KINDS[kind] ?? SHIP_KINDS.cog, cy = MARGIN + k.beam / 2;
  const masts = k.masts.map(f => ({ x: MARGIN + Math.round(k.len * f) + 0.5, y: cy }));
  const ladders = [];
  for (const [x, lo, y] of k.ladders) {
    if (lo + 1 > floors - 1 || lo < -basements) continue;
    const at = { x: MARGIN + x, y: y != null ? MARGIN + y : cy - 1.5 };
    if (floor === lo) ladders.push({ ...at, dir: "up", floor: lo + 1 });
    else if (floor === lo + 1) ladders.push({ ...at, dir: "down", floor: lo });
  }
  return { masts, ladders, kind, len: k.len, beam: k.beam };
}

/**
 * The plan of one deck (floor) of a ship: its rooms across the hull from stern to bow, a door through every bulkhead, and on the
 * weather deck the open waist with the way out (where a gangplank would come aboard).
 */
export function makeShipPlan(seed, o) {
  const kind = SHIP_KINDS[o.ship] ? o.ship : "cog", k = SHIP_KINDS[kind];
  const floors = Math.max(1, o.floors | 0 || 1), basements = Math.max(0, o.basements | 0);
  const fl = Math.min(Math.max(-basements, o.floor | 0), floors - 1);
  const deck = k.decks[fl] ?? k.decks[fl > 0 ? 1 : -1] ?? k.decks[0];
  const hull = hullPoly(kind), cols = k.len + 2 * MARGIN, rows = k.beam + 2 * MARGIN, M = MARGIN;
  const fx = shipFixtures(kind, fl, floors, basements);
  const rooms = [];
  const room = (x0, x1, y0, y1, hint) => {
    const r = { id: rooms.length, x: M + x0, y: M + y0, w: x1 - x0, h: y1 - y0, shape: "rect", sd: 0, hint, ship: fx };
    const inner = [M + x0, M + x1].every(x => halfWidth(k, x - M) >= k.beam / 2 - 1e-6) && halfWidth(k, (x0 + x1) / 2) >= k.beam / 2 - 1e-6;
    if (!inner) {
      const P = clipRect(hull, r.x, r.y, r.x + r.w, r.y + r.h);
      if (P.length >= 3) { r.shape = "custom"; r.pts = P.map(p => ({ x: Math.round((p.x - r.x) * 1000) / 1000, y: Math.round((p.y - r.y) * 1000) / 1000 })); }
    }
    rooms.push(r); return r;
  };
  for (const [x0, x1, hint, split] of deck) {
    if (split === "split") { const h = Math.floor(k.beam / 2); room(x0, x1, 0, h, hint); room(x0, x1, h, k.beam, hint); }
    else room(x0, x1, 0, k.beam, hint);
  }
  // a door through each bulkhead between rooms that touch (aft to fore), and between the two halves of a split pair
  const links = [];
  const touch = (a, b) => (a.x + a.w === b.x || b.x + b.w === a.x) ? Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) >= 1 : (a.y + a.h === b.y || b.y + b.h === a.y) && Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) >= 1;
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) {
    const a = rooms[i], b = rooms[j]; if (!touch(a, b)) continue;
    if (a.hint === b.hint && a.x === b.x && a.w === b.w) continue; // two cabins side by side: each opens onto the room beside them, not into each other
    links.push({ a: i, b: j, h: true, p: { x: a.x + 1, y: a.y + 1 }, q: { x: b.x + 1, y: b.y + 1 }, style: "direct" });
  }
  // the way aboard: a gap in the bulwark of the waist on the port side (on the weather deck only)
  const exits = [];
  if (fl === 0) { const w = rooms.find(r => r.hint === "waist" || r.hint === "gunwaist" || r.hint === "longdeck") ?? rooms[0]; const x = Math.floor(w.x + w.w / 2); exits.push({ x, y: M, dir: "N" }); }
  return { cols, rows, rooms, links, exits, house: "ship", floor: fl, floors, ship: kind, hull, noWindows: true };
}
