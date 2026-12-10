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
  longship: { len: 18, beam: 4, stern: 0, bowLen: 5, sternLen: 5, masts: [0.5], rig: ["square"],
    decks: { 0: [[0, 18, "longdeck"]] }, ladders: [] },
  cog: { len: 20, beam: 7, stern: 0.72, bowLen: 6, sternLen: 4, masts: [0.56], rig: ["square"],
    decks: {
      1: [[0, 5, "poop"], [15, 20, "foretop"]],
      0: [[0, 5, "mastercabin"], [5, 15, "waist"], [15, 20, "forepeak"]],
      [-1]: [[0, 15, "hold"], [15, 20, "galley"]] },
    ladders: [[3.5, 0, 2.5], [17.3, 0, 3], [8, -1]] },
  carrack: { len: 26, beam: 8, stern: 0.66, bowLen: 7, sternLen: 6, masts: [0.2, 0.5, 0.84], rig: ["lateen", "square", "square"], sprit: true,
    decks: {
      1: [[0, 8, "quarterdeck"], [20, 26, "foretop"]],
      0: [[0, 5, "greatcabin"], [5, 8, "steerage"], [8, 20, "waist"], [20, 26, "galley"]],
      [-1]: [[0, 6, "cabins", "split"], [6, 20, "berth"], [20, 26, "bosun"]],
      [-2]: [[0, 4, "breadroom"], [4, 21, "hold"], [21, 26, "cabletier"]] },
    ladders: [[6.5, 0, 2], [22.3, 0, 1], [10, -1], [18, -1], [15, -2]] },
  galleon: { len: 32, beam: 9, stern: 0.62, bowLen: 9, sternLen: 7, masts: [0.2, 0.5, 0.84], rig: ["lateen", "square", "square"], sprit: true, beak: 2.2,
    decks: {
      1: [[0, 10, "quarterdeck"], [26, 32, "foretop"]],
      0: [[0, 6, "greatcabin"], [6, 10, "steerage"], [10, 26, "gunwaist"], [26, 32, "galley"]],
      [-1]: [[0, 6, "wardroom"], [6, 26, "gundeck"], [26, 32, "bosun"]],
      [-2]: [[0, 5, "magazine"], [5, 9, "brig"], [9, 27, "hold"], [27, 32, "cabletier"]] },
    ladders: [[8.5, 0, 2], [28.3, 0, 2.5], [12, -1], [23, -1], [17, -2]] }, // (the forecastle ladder to port of the foremast, not on it)
  // small boats (small: no channels, anchors catted at the bow, topsails or pennant): open boats of one deck
  rowboat: { len: 4, beam: 2, stern: 0.55, bowLen: 2, sternLen: 1, masts: [], rig: [], small: true, oars: [0.4, 0.68],
    decks: { 0: [[0, 4, "rowboat"]] }, ladders: [] },
  fishing: { len: 8, beam: 3, stern: 0.6, bowLen: 3, sternLen: 2, masts: [0.5], rig: ["lateen"], small: true,
    decks: { 0: [[0, 5, "fishdeck"], [5, 8, "cuddy"]] }, ladders: [] },
  keelboat: { len: 12, beam: 3, stern: 0.8, bowLen: 3, sternLen: 1.5, masts: [0.83], rig: ["square"], small: true, sweep: true,
    decks: { 0: [[0, 3, "keelaft"], [3, 9, "cargobox"], [9, 12, "keelbow"]] }, ladders: [] }
};
export const SHIP_IDS = Object.keys(SHIP_KINDS);

/** The name of a deck: the weather deck, the castles above it, the decks below down to the hold. */
export function shipDeckName(o, f) {
  const below = Math.max(0, o.basements | 0);
  if (f === 0) return o.ship === "longship" || SHIP_KINDS[o.ship]?.small ? tl("Map.Ship.Deck", "Deck") : tl("Map.Ship.MainDeck", "Main deck");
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

/**
 * The ship in the water, on a clear picture of its own (a tile under the decks that sails with the ship): its shadow, white water along its
 * sides heaped up at the bow, and what shows of the hull outside the bulwarks: the planking of its sides bulging out below the rail with the
 * wales along them, the channels at each mast where the shrouds come down, the anchors catted at the bow, the rudder and the stern lanterns,
 * a galleon's beakhead, a longship's shields along its sides and its carved stem and stern.
 */
export function paintHullWater(w, h, cellPx, hull, kind = "cog") {
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"), c = cellPx, k = SHIP_KINDS[kind] ?? SHIP_KINDS.cog;
  const path = (dx = 0, dy = 0) => { g.beginPath(); hull.forEach((p, i) => g[i ? "lineTo" : "moveTo"]((p.x + dx) * c, (p.y + dy) * c)); g.closePath(); };
  const xs = hull.map(p => p.x), bow = Math.max(...xs), stern = Math.min(...xs), ys = hull.map(p => p.y), cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const half = x => halfWidth(k, x - MARGIN), long = kind === "longship", sm = k.small ? 0.5 : 1, wave = Math.min(2.6, k.len * 0.35);
  g.save(); g.filter = `blur(${Math.round(c * 0.35)}px)`; g.fillStyle = "rgba(5,20,30,.55)"; path(0.12, 0.25); g.fill(); g.restore();
  g.save(); g.filter = `blur(${Math.max(1, Math.round(c * 0.12))}px)`; g.lineJoin = "round";
  g.strokeStyle = "rgba(230,245,250,.45)"; g.lineWidth = c * 0.5 * sm; path(); g.stroke();
  g.strokeStyle = "rgba(240,250,252,.55)"; g.lineWidth = c * 0.22 * sm; // the bow wave: two curls of white water peeling back from the stem
  for (const sy of [-1, 1]) { g.beginPath(); g.moveTo((bow + 0.15 + (k.beak ?? 0) * 0.3) * c, cy * c); g.quadraticCurveTo((bow - 0.4) * c, (cy + sy * (half(bow - 0.8) + 0.55)) * c, (bow - wave) * c, (cy + sy * (half(bow - wave) + 0.65 * sm)) * c); g.stroke(); }
  g.restore();
  g.lineJoin = "round"; g.lineCap = "round";
  const line = (pts, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x * c, y * c)); g.stroke(); };
  // the galleon's beakhead: a pointed platform run out forward of the stem under the bowsprit, a grating floor, the figurehead at its tip
  if (k.beak) {
    const L = k.beak, bw = half(bow - 0.6) * 0.55; g.save(); g.beginPath(); g.moveTo((bow - 0.6) * c, (cy - bw) * c); g.quadraticCurveTo((bow + L * 0.5) * c, (cy - bw * 0.7) * c, (bow + L) * c, cy * c); g.quadraticCurveTo((bow + L * 0.5) * c, (cy + bw * 0.7) * c, (bow - 0.6) * c, (cy + bw) * c); g.closePath();
    g.fillStyle = "#6b4526"; g.fill(); g.strokeStyle = "#2e1c0e"; g.lineWidth = c * 0.06; g.stroke(); g.clip();
    g.strokeStyle = "rgba(30,18,8,.55)"; g.lineWidth = c * 0.03; for (let x = bow - 0.6; x < bow + L; x += 0.22) line([[x, cy - bw], [x, cy + bw]], "rgba(30,18,8,.5)", c * 0.03); for (let y = cy - bw; y < cy + bw; y += 0.22) line([[bow - 0.6, y], [bow + L, y]], "rgba(30,18,8,.4)", c * 0.025);
    g.restore(); g.fillStyle = "#c9a04a"; g.strokeStyle = "#5a4010"; g.lineWidth = c * 0.03; g.beginPath(); g.ellipse((bow + L - 0.15) * c, cy * c, c * 0.28, c * 0.14, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  // the sides of the hull: dark planking showing outside the rail (the ship is wider below than at the rail), two wales along it
  g.strokeStyle = "#2b1a0d"; g.lineWidth = c * 0.62 * sm; path(); g.stroke();
  g.strokeStyle = "#5c3b20"; g.lineWidth = c * 0.5 * sm; path(); g.stroke();
  g.strokeStyle = "#3a2414"; g.lineWidth = c * 0.36 * sm; path(); g.stroke(); // the wales
  g.strokeStyle = "#6e4a2a"; g.lineWidth = c * 0.26 * sm; path(); g.stroke();
  if (long) { // a longship: its shields along both sides, overlapping, and the carved heads on the stem and the sternpost
    const cols = ["#b8312f", "#e3d6ac", "#2f4f6b", "#d9a72e", "#3d6b3a"];
    for (const sy of [-1, 1]) { let i = 0; for (let x = stern + k.sternLen * 0.55; x <= bow - k.bowLen * 0.55; x += 0.55, i++) {
      const y = cy + sy * (half(x) + 0.12); g.fillStyle = cols[(i + (sy > 0 ? 2 : 0)) % cols.length]; g.strokeStyle = "#2b1a0d"; g.lineWidth = c * 0.04;
      g.beginPath(); g.arc(x * c, y * c, c * 0.3, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = "#6d6d72"; g.beginPath(); g.arc(x * c, y * c, c * 0.08, 0, Math.PI * 2); g.fill(); } }
    for (const [x0, dir] of [[bow, 1], [stern, -1]]) { g.strokeStyle = "#3a2414"; g.lineWidth = c * 0.2; g.beginPath(); g.moveTo((x0 - dir * 0.2) * c, cy * c);
      g.bezierCurveTo((x0 + dir * 0.6) * c, cy * c, (x0 + dir * 0.75) * c, (cy - 0.45) * c, (x0 + dir * 0.35) * c, (cy - 0.4) * c); g.stroke(); }
    line([[stern + 1.2, cy + half(stern + 1.2) + 0.1], [stern - 0.6, cy + half(stern + 1.2) + 0.5]], "#5a3d22", c * 0.12); // the steering oar on the starboard quarter
    g.fillStyle = "#6e4a2a"; g.beginPath(); g.ellipse((stern - 0.55) * c, (cy + half(stern + 1.2) + 0.5) * c, c * 0.35, c * 0.13, -0.2, 0, Math.PI * 2); g.fill();
    return cv;
  }
  if (k.small) { // a small boat: the oars run out over the gunwales, a keelboat's long steering sweep over the stern, else a little rudder
    for (const f of k.oars ?? []) { const x = MARGIN + k.len * f; for (const sy of [-1, 1]) { const y0 = cy + sy * (half(x) - 0.15), y1 = cy + sy * (half(x) + 1.7), bx = x - 0.35;
      line([[x, y0], [bx, y1]], "#3a2414", c * 0.12); line([[x, y0], [bx, y1]], "#c8a874", c * 0.08);
      g.save(); g.translate(bx * c, y1 * c); g.rotate(Math.atan2(y1 - y0, bx - x)); g.fillStyle = "#c8a874"; g.strokeStyle = "#3a2414"; g.lineWidth = c * 0.03; g.beginPath(); g.ellipse(0, 0, c * 0.38, c * 0.11, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); } }
    if (k.sweep) { line([[stern + 1.0, cy], [stern - 2.2, cy + 0.25]], "#2b1a0d", c * 0.16); line([[stern + 1.0, cy], [stern - 2.2, cy + 0.25]], "#8a6038", c * 0.1);
      g.fillStyle = "#8a6038"; g.strokeStyle = "#2b1a0d"; g.lineWidth = c * 0.03; g.beginPath(); g.ellipse((stern - 2.0) * c, (cy + 0.24) * c, c * 0.45, c * 0.14, 0.08, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else if (!k.oars) { line([[stern + 0.05, cy], [stern - 0.35, cy]], "#2b1a0d", c * 0.2); line([[stern + 0.05, cy], [stern - 0.32, cy]], "#5c3b20", c * 0.13); }
    return cv;
  }
  // the channels: a ledge outside the hull at each mast where the shrouds come down to their deadeyes
  for (const f of k.masts) { const mx = MARGIN + Math.round(k.len * f) + 0.5;
    for (const sy of [-1, 1]) { const x0 = mx - 1.5, x1 = mx + 0.4, y = cy + sy * (half(mx - 0.5) + 0.3);
      line([[x0, y], [x1, y]], "#2b1a0d", c * 0.3); line([[x0, y], [x1, y]], "#8a6038", c * 0.2);
      for (let x = x0 + 0.15; x <= x1 - 0.1; x += 0.35) { g.fillStyle = "#2b1a0d"; g.beginPath(); g.arc(x * c, (y + sy * 0.03) * c, c * 0.07, 0, Math.PI * 2); g.fill(); } } }
  // the anchors, catted at the bow: the cathead out over the side, the anchor hanging along the hull below it
  const cat = bow - Math.min(2.2, k.bowLen * 0.4);
  for (const sy of [-1, 1]) {
    const y0 = cy + sy * half(cat), y1 = y0 + sy * 0.55; line([[cat, y0], [cat + 0.05, y1]], "#3a2414", c * 0.2); line([[cat, y0], [cat + 0.05, y1]], "#7a5432", c * 0.12);
    const ay = y1 + sy * 0.08, ax0 = cat + 0.1, ax1 = cat - 1.4, iron = "#38383d";
    line([[ax0, ay], [ax1, ay]], iron, c * 0.09); line([[ax0 - 0.12, ay - 0.35], [ax0 - 0.12, ay + 0.35]], "#5a3d22", c * 0.1); // shank and stock
    g.strokeStyle = iron; g.lineWidth = c * 0.08; g.beginPath(); g.arc((ax0 + 0.1) * c, ay * c, c * 0.08, 0, Math.PI * 2); g.stroke(); // the ring
    g.beginPath(); g.moveTo(ax1 * c, (ay - 0.4) * c); g.quadraticCurveTo((ax1 - 0.35) * c, ay * c, ax1 * c, (ay + 0.4) * c); g.stroke(); // the arms
    for (const d of [-1, 1]) { g.fillStyle = iron; g.beginPath(); g.moveTo(ax1 * c, (ay + d * 0.4) * c); g.lineTo((ax1 + 0.22) * c, (ay + d * 0.32) * c); g.lineTo((ax1 + 0.05) * c, (ay + d * 0.52) * c); g.closePath(); g.fill(); } // the flukes
  }
  // the rudder hung on the sternpost, and the stern lanterns on the taffrail of a big ship
  line([[stern + 0.05, cy], [stern - 0.45, cy]], "#2b1a0d", c * 0.3); line([[stern + 0.05, cy], [stern - 0.42, cy]], "#5c3b20", c * 0.2);
  if (kind === "carrack" || kind === "galleon") for (const dy of [-0.32, 0, 0.32].map(v => v * k.beam * k.stern)) {
    const x = stern - 0.1, y = cy + dy; const rg = g.createRadialGradient(x * c, y * c, 0, x * c, y * c, c * 0.7); rg.addColorStop(0, "rgba(255,210,120,.55)"); rg.addColorStop(1, "rgba(255,190,90,0)");
    g.fillStyle = rg; g.fillRect((x - 0.7) * c, (y - 0.7) * c, 1.4 * c, 1.4 * c); g.fillStyle = "#e9c46a"; g.strokeStyle = "#3a2a10"; g.lineWidth = c * 0.04; g.beginPath(); g.arc(x * c, y * c, c * 0.17, 0, Math.PI * 2); g.fill(); g.stroke(); }
  return cv;
}
/**
 * The ship from above its decks, for its top level (as a house has its roof). As a ship under sail is seen from a masthead: on each square-rigged
 * mast the course on its yard with the topsail above it, smaller, all braced round to the same wind and bellied forward; on the mizzen of a
 * carrack or galleon a lateen sail on its long slanting yard; a spritsail under the bowsprit; a fighting top on the fore and main of a big
 * ship; the shrouds down to the channels outside the hull, the stays from mast to mast, and a long pennant streaming from the main truck.
 * A longship has one square sail in red and white stripes. Clear everywhere else, so the decks show between the sails.
 */
export function paintSails(w, h, cellPx, kind, seed = 1) {
  const k = SHIP_KINDS[kind] ?? SHIP_KINDS.cog, cv = document.createElement("canvas"); cv.width = w; cv.height = h; const g = cv.getContext("2d"), c = cellPx;
  let s = seed >>> 0 || 1; const R = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const cy = (MARGIN + k.beam / 2) * c, masts = k.masts.map(f => (MARGIN + Math.round(k.len * f) + 0.5) * c), bow = (MARGIN + k.len) * c, mainI = Math.floor(masts.length / 2), main = masts[mainI];
  const rig = i => (k.rig ?? [])[i] ?? "square", big = kind === "carrack" || kind === "galleon", long = kind === "longship", small = !!k.small;
  const side = R() < 0.5 ? -1 : 1, brace = side * (0.16 + R() * 0.16); // the wind on one quarter: every yard braced round the same way
  g.lineCap = "round"; g.lineJoin = "round";
  const line = (pts, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"](x, y)); g.stroke(); };
  const hw = x => halfWidth(k, x / c - MARGIN) * c;
  // the bowsprit and the stays (thin dark lines, under the sails)
  const tip = bow + Math.min(MARGIN - 0.6, k.len * 0.12 + (k.beak ?? 0) * 0.5) * c;
  if (!long && !k.sweep) line([[bow - Math.min(1.2, k.bowLen * 0.4) * c, cy], [small ? bow + 0.8 * c : tip, cy]], "#4a3320", c * (small ? 0.1 : 0.18)); // (a longship has none: its stem rises at the bow)
  for (let i = 0; i < masts.length; i++) line([[masts[i], cy], [i + 1 < masts.length ? masts[i + 1] : long || k.sweep ? bow - 0.3 * c : small ? bow + 0.8 * c : tip, cy]], "rgba(40,30,20,.75)", c * 0.035);
  // the shrouds: from each mast down to its channels, outside the hull a little aft of the mast, in a fan
  for (const mx of masts) for (const sy of [-1, 1]) for (const d of small ? [0.2, 0.7] : [-0.2, 0.25, 0.7, 1.15]) { const x = mx - d * c; line([[mx, cy], [x, cy + sy * (hw(x) + (small ? 0.05 : 0.3) * c)]], "rgba(40,30,20,.6)", c * 0.03); }
  /** a sail bent to a yard, in the yard's own frame: u forward, v along the yard (from -span/2 to +span/2), bellied forward by `belly` */
  const sailCloth = (span, belly, foot, o = {}) => {
    const y0 = -span / 2, y1 = span / 2, fy0 = -foot / 2, fy1 = foot / 2;
    const path = () => { g.beginPath(); g.moveTo(0, y0); g.bezierCurveTo(belly * 0.35, y0 + span * 0.05, belly * 0.9, fy0 + foot * 0.1, belly, fy0 * 0.2); g.bezierCurveTo(belly * 0.9, fy1 - foot * 0.1, belly * 0.35, y1 - span * 0.05, 0, y1); g.closePath(); };
    g.save(); path(); g.clip();
    const sg = g.createLinearGradient(0, 0, belly * 1.05, 0); sg.addColorStop(0, o.c0 ?? "#f1e7cc"); sg.addColorStop(0.55, o.c1 ?? "#e4d5b0"); sg.addColorStop(1, o.c2 ?? "#c8b68c");
    g.fillStyle = sg; g.fillRect(-2, y0 - 2, belly + 4, span + 4);
    if (o.stripes) { g.fillStyle = "rgba(168,38,34,.88)"; for (let b = 0; b < 7; b += 2) g.fillRect(-2, y0 + span * b / 7, belly + 4, span / 7); }
    g.strokeStyle = "rgba(120,100,70,.3)"; g.lineWidth = Math.max(1, c * 0.022); // the seams of the cloths, running down from the yard
    const n = Math.max(5, Math.round(span / c * 1.6)); for (let i = 1; i < n; i++) { const v = y0 + span * i / n; g.beginPath(); g.moveTo(0, v); g.lineTo(belly * 1.1, v * 0.85 + (R() - 0.5) * c * 0.04); g.stroke(); }
    if (o.reef !== false) { g.strokeStyle = "rgba(110,90,60,.35)"; for (const f of [0.18, 0.3]) { g.beginPath(); g.moveTo(belly * f, y0 + span * 0.04); g.quadraticCurveTo(belly * (f + 0.12), 0, belly * f, y1 - span * 0.04); g.stroke(); } } // the reef bands
    const sh = g.createLinearGradient(0, y0, 0, y1); sh.addColorStop(0, "rgba(0,0,0,.2)"); sh.addColorStop(0.45, "rgba(255,255,255,.1)"); sh.addColorStop(1, "rgba(0,0,0,.28)");
    g.fillStyle = sh; g.fillRect(-2, y0 - 2, belly + 4, span + 4); g.restore();
    g.strokeStyle = "rgba(105,85,55,.85)"; g.lineWidth = c * 0.04; path(); g.stroke(); // the bolt rope round its edge
  };
  const yard = (span, wd = 0.16) => { line([[0, -span / 2 - c * 0.15], [0, span / 2 + c * 0.15]], "#5a3d22", c * wd); for (const v of [-span / 2 - c * 0.15, span / 2 + c * 0.15]) line([[0, v], [-c * 0.9, v * 0.92]], "rgba(40,30,20,.7)", c * 0.03); }; // with its braces led aft
  const top = (r) => { g.fillStyle = "#6b4a2b"; g.strokeStyle = "#3a2716"; g.lineWidth = c * 0.05; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = "rgba(30,20,10,.5)"; g.lineWidth = c * 0.03; for (let a = 0; a < 8; a++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a * Math.PI / 4) * r, Math.sin(a * Math.PI / 4) * r); g.stroke(); }
    g.strokeStyle = "#4a3320"; g.lineWidth = c * 0.06; g.beginPath(); g.arc(0, 0, r * 0.98, 0, Math.PI * 2); g.stroke(); };
  // the spritsail, on its yard across the bowsprit, the first thing the wind meets
  if (k.sprit) { const sx = bow + (tip - bow) * 0.55; g.save(); g.translate(sx, cy); g.rotate(brace * 0.8); const sp = k.beam * 0.6 * c; sailCloth(sp, c * 0.9, sp * 0.8, { reef: false }); yard(sp, 0.12); g.restore(); }
  masts.forEach((mx, i) => {
    const isMain = i === mainI, w = long ? 1.2 : small ? 1.5 : isMain ? 1.15 : 0.95, span = k.beam * w * c + (long ? 0.6 * c : 0);
    g.save(); g.translate(mx, cy);
    if (rig(i) === "lateen") { // a lateen yard slants fore and aft across the mast, the sail hanging off its lee side
      const L = (small ? k.len * 0.62 : k.beam * 1.15) * c, ang = -side * 0.22; g.save(); g.rotate(ang);
      const A = [-L * 0.5, 0], B = [L * 0.5, 0], C = [-L * 0.38, -side * (small ? k.len * 0.2 : k.beam * 0.36) * c];
      g.save(); g.beginPath(); g.moveTo(...A); g.quadraticCurveTo((A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - side * c * 0.1, ...B); g.quadraticCurveTo((B[0] + C[0]) / 2 + c * 0.3, (B[1] + C[1]) / 2 - side * c * 0.6, ...C); g.quadraticCurveTo((C[0] + A[0]) / 2 - c * 0.1, (C[1] + A[1]) / 2, ...A); g.closePath(); g.clip();
      const sg = g.createLinearGradient(0, 0, 0, C[1]); sg.addColorStop(0, "#efe4c8"); sg.addColorStop(1, "#c9b78e"); g.fillStyle = sg; g.fillRect(-L, -k.beam * c, 2 * L, 2 * k.beam * c);
      g.strokeStyle = "rgba(120,100,70,.3)"; g.lineWidth = Math.max(1, c * 0.022); for (let j = 1; j < 9; j++) { const x = A[0] + (B[0] - A[0]) * j / 9; g.beginPath(); g.moveTo(x, 0); g.lineTo(C[0] + (x - C[0]) * 0.2, C[1] * (1 - j / 10)); g.stroke(); }
      g.restore();
      g.strokeStyle = "rgba(105,85,55,.85)"; g.lineWidth = c * 0.04; g.beginPath(); g.moveTo(...B); g.lineTo(...C); g.lineTo(...A); g.stroke();
      line([A, B], "#5a3d22", c * 0.13); g.restore();
    } else {
      g.rotate(brace);
      sailCloth(span, c * (small ? 1.3 : isMain ? 2.0 : 1.7) * (long ? 1.15 : 1), span * 0.9, { stripes: long, reef: !small }); yard(span, small ? 0.11 : 0.16); // the course
      if (big || kind === "cog") { g.save(); g.rotate(-brace); top(c * (isMain ? 0.75 : 0.62)); g.restore(); } // the top, under the topsail
      if (!long && !small) { const ts = span * 0.72; g.translate(c * 0.15, 0); sailCloth(ts, c * (isMain ? 1.5 : 1.25), ts * 0.95, { c0: "#f6eed8", c1: "#e8dbba" }); yard(ts, 0.13); } // the topsail
    }
    g.restore();
    g.fillStyle = "#4a3320"; g.beginPath(); g.arc(mx, cy, c * 0.2, 0, Math.PI * 2); g.fill(); // the masthead
  });
  // the pennant from the main truck, streaming away downwind
  if (!long && !small) { const L = k.beam * 0.9 * c; g.save(); g.translate(main, cy); g.rotate(Math.PI + side * 0.9); g.fillStyle = "#a82a24"; g.beginPath(); g.moveTo(0, -c * 0.08);
    for (let t = 0; t <= 1.0001; t += 0.1) g.lineTo(t * L, Math.sin(t * 7) * c * 0.12 - c * 0.08 * (1 - t)); for (let t = 1; t >= -0.0001; t -= 0.1) g.lineTo(t * L, Math.sin(t * 7) * c * 0.12 + c * 0.08 * (1 - t)); g.closePath(); g.fill(); g.restore(); }
  return cv;
}

export const MARGIN = 3;
import { tl } from "./text.js"; // open water round the hull

/**
 * The hull's half-width at x squares from the stern (0..len). As a real hull is drawn: no corners anywhere, the widest part a little forward
 * of the middle, full shoulders at the bow running in to the stem, the stern drawn in round the quarters to a transom narrower than the beam
 * (a longship is the same at both ends, pointed). Each end meets the straight middle with no kink.
 */
export function halfWidth(k, x) {
  const H = k.beam / 2, b0 = k.len - k.bowLen, bow = t => Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, Math.max(0, t)), 2.2)), 0.6);
  if (x >= b0) return H * bow((x - b0) / k.bowLen); // the bow: full shoulders, then in to the stem
  if (x <= k.sternLen) {
    if (!k.stern) return H * bow(1 - x / k.sternLen); // a double-ended hull
    return H * (k.stern + (1 - k.stern) * Math.pow(Math.sin(Math.PI / 2 * Math.max(0, x / k.sternLen)), 0.7)); // round the quarters to the transom
  }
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
export function clipRect(P, x0, y0, x1, y1) {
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
export function shipFixtures(kind, floor, floors, basements, armed = false) {
  const k = SHIP_KINDS[kind] ?? SHIP_KINDS.cog, cy = MARGIN + k.beam / 2;
  const masts = k.masts.map(f => ({ x: MARGIN + Math.round(k.len * f) + 0.5, y: cy }));
  const ladders = [];
  for (const [x, lo, y] of k.ladders) {
    if (lo + 1 > floors - 1 || lo < -basements) continue;
    const at = { x: MARGIN + x, y: y != null ? MARGIN + y : cy - 1.5 };
    if (floor === lo) ladders.push({ ...at, dir: "up", floor: lo + 1 });
    else if (floor === lo + 1) ladders.push({ ...at, dir: "down", floor: lo });
  }
  return { masts, ladders, kind, len: k.len, beam: k.beam, armed };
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
  const fx = shipFixtures(kind, fl, floors, basements, !!o.shipCombat);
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
  if (fl === 0 && !k.small) { const w = rooms.find(r => r.hint === "waist" || r.hint === "gunwaist" || r.hint === "longdeck") ?? rooms[0]; const x = Math.floor(w.x + w.w / 2); exits.push({ x, y: M, dir: "N" }); }
  return { cols, rows, rooms, links, exits, house: "ship", floor: fl, floors, ship: kind, hull, noWindows: true };
}
