/**
 * Paints the floors, walls and doors of a layout into one canvas, which becomes the scene background.
 * Needs a browser canvas. `images` maps "room" | "corridor" | "wall" to { img, category } (img = ImageBitmap/Image).
 */
export const DEFAULT_COLORS = { room: "#6e6250", corridor: "#5d5345", wall: "#34322f", door: "#7a5230" };

function patternFor(ctx, img, scale) {
  const w = Math.max(1, Math.round(img.width * scale)), h = Math.max(1, Math.round(img.height * scale));
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(img, 0, 0, w, h);
  return { pat: ctx.createPattern(c, "repeat"), w, h };
}

/** How thick walls are by default, in squares. Pack wall strips thinner than this are drawn thicker (widened in step, so the stone is not stretched). */
export const WALL_FRAC = 0.3;

/** Wall thickness in pixels for a given wall choice. `frac` is the least thickness in squares. */
export function wallThickness(wall, cellPx, ppsq, frac = WALL_FRAC) {
  const least = cellPx * frac;
  return wall?.img && wall.category === "walls" ? Math.max(4, Math.round(Math.max(least, wall.img.height * cellPx / ppsq))) : Math.max(4, Math.round(least));
}
/** How long one repeat of a wall strip is when the strip is drawn `t` pixels thick (keeps the picture's own shape). */
const stripRepeat = (img, t) => Math.max(1, Math.round(img.width * t / Math.max(1, img.height)));

/**
 * images: default looks { room, corridor, wall } (each { img, category }).
 * overrides: { rooms: {id: {floor, wall}}, corridors: {id: {floor, wall}} } with the same item shape; anything missing uses the default.
 */
export function bakeMap(L, { cellPx = 100, ppsq = 256, images = {}, overrides = {}, colors = {}, wallFrac = WALL_FRAC, doorStates = [], animatedDoors = false, wallShadow = 1.3 } = {}) {
  const col = { ...DEFAULT_COLORS, ...colors };
  const W = L.cols * cellPx, H = L.rows * cellPx;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  let ctx = cv.getContext("2d");
  const scale = cellPx / ppsq;
  const R = (seedless => () => (seedless = (seedless * 1664525 + 1013904223) % 4294967296) / 4294967296)(12345);
  const ovR = overrides.rooms ?? {}, ovC = overrides.corridors ?? {};

  const patCache = new Map();
  const patOf = it => {
    if (!it?.img) return null;
    if (!patCache.has(it.img)) patCache.set(it.img, patternFor(ctx, it.img, scale).pat);
    return patCache.get(it.img);
  };
  const floorItem = (t, id) => (t === 1 ? ovR[id]?.floor : ovC[id]?.floor) ?? (t === 1 ? images.room : images.corridor);

  // floors: one fill per row span; each room/corridor gets its own pattern offset (applied by moving the origin, so the shared pattern is never changed)
  const offsets = new Map();
  // whole squares, so floor lines continue from room to hallway
  const offsetOf = key => { if (!offsets.has(key)) offsets.set(key, [Math.floor(R() * 8) * cellPx, Math.floor(R() * 8) * cellPx]); return offsets.get(key); };
  for (let y = 0; y < L.rows; y++) {
    let x = 0;
    while (x < L.cols) {
      let t = L.type[y * L.cols + x];
      if (t === 1 && L.rooms[L.roomAt[y * L.cols + x]]?.poly) t = 0; // shaped rooms are painted from their outline below
      if (L.caveCell?.[y * L.cols + x]) t = 0; // so are cave passages
      if (!t) { x++; continue; }
      const idAt = i => (t === 1 ? L.roomAt[i] : L.corrAt?.[i] ?? -1);
      const id = idAt(y * L.cols + x);
      let x2 = x;
      while (x2 < L.cols && !L.caveCell?.[y * L.cols + x2] && L.type[y * L.cols + x2] === t && idAt(y * L.cols + x2) === id && !(t === 1 && L.rooms[L.roomAt[y * L.cols + x2]]?.poly)) x2++;
      const [ox, oy] = offsetOf(`${t}:${id}`);
      ctx.save();
      ctx.translate(-ox, -oy);
      ctx.fillStyle = patOf(floorItem(t, id)) ?? (t === 1 ? col.room : col.corridor);
      ctx.fillRect(x * cellPx + ox, y * cellPx + oy, (x2 - x) * cellPx, cellPx);
      ctx.restore();
      x = x2;
    }
  }

  // shaped rooms and the bits of floor where a corridor runs up to their outline
  const fillPoly = (pts, t, id) => {
    const [ox, oy] = offsetOf(`${t}:${id}`);
    ctx.save();
    ctx.translate(-ox, -oy);
    ctx.fillStyle = patOf(floorItem(t, id)) ?? (t === 1 ? col.room : col.corridor);
    ctx.beginPath();
    for (const loop of Array.isArray(pts[0]) ? pts : [pts]) { loop.forEach((p, i) => (i ? ctx.lineTo(p.x * cellPx + ox, p.y * cellPx + oy) : ctx.moveTo(p.x * cellPx + ox, p.y * cellPx + oy))); ctx.closePath(); }
    ctx.fill("evenodd");
    ctx.restore();
  };
  for (const e of L.floorExt ?? []) { const id = Number(e.owner.slice(1)); fillPoly(e.loops ?? e.pts, e.owner[0] === "r" ? 1 : 2, id); }
  if (L.union) {
    ctx.save(); ctx.beginPath();
    for (const lp of L.floorExt[0].loops) { lp.forEach((p, i) => (i ? ctx.lineTo(p.x * cellPx, p.y * cellPx) : ctx.moveTo(p.x * cellPx, p.y * cellPx))); ctx.closePath(); }
    ctx.clip("evenodd");
  }
  for (const r of L.rooms) if (r.poly) fillPoly(r.poly, 1, r.id);
  if (L.union) ctx.restore();

  // walls: each run uses the wall of whatever owns it (a room's perimeter, or a corridor), else the default
  const wallItemOf = r => {
    const o = r.owner;
    if (!o) return images.wall;
    const id = Number(o.slice(1));
    return (o[0] === "r" ? ovR[id]?.wall : ovC[id]?.wall) ?? images.wall;
  };
  const thOf = it => wallThickness(it, cellPx, ppsq, wallFrac);
  const th = thOf(images.wall);
  const avgCache = new Map();
  const avgRgb = img => { if (!img) return null; if (!avgCache.has(img)) { const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.drawImage(img, 0, 0, 1, 1); avgCache.set(img, Array.from(g.getImageData(0, 0, 1, 1).data)); } return avgCache.get(img); };
  const avgOf = (img, f = 1) => { const c = avgRgb(img); return c ? `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})` : null; };
  const drawRun = (r, wall = wallItemOf(r)) => {
    const strip = wall?.img && wall.category === "walls";
    const t = thOf(wall);
    const x1 = r.x1 * cellPx, y1 = r.y1 * cellPx, x2 = r.x2 * cellPx, y2 = r.y2 * cellPx;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const ang = Math.atan2(y2 - y1, x2 - x1), diag = Math.abs(Math.sin(2 * ang)) > 0.02;
    ctx.save();
    if (diag) { // curved and slanted walls: a continuous rounded body underneath keeps the joins between short pieces clean
      ctx.lineCap = "round"; ctx.lineWidth = t * 0.86; ctx.strokeStyle = avgOf(strip ? wall.img : null) ?? col.wall;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }
    ctx.translate(x1, y1); ctx.rotate(ang);
    const over = diag ? t * 0.14 : t / 2, total = len + over * 2;
    if (strip) {
      ctx.beginPath(); ctx.rect(-over, -t / 2, total, t); ctx.clip();
      const tw = stripRepeat(wall.img, t);
      const along = Math.cos(ang) * x1 + Math.sin(ang) * y1, phase = ((along % tw) + tw) % tw; // the pattern is fixed to the map, so overlapping runs agree
      for (let p = -phase - over; p < total; p += tw) ctx.drawImage(wall.img, p, -t / 2, tw, t);
    } else {
      ctx.fillStyle = patOf(wall) ?? col.wall;
      ctx.fillRect(-over, -t / 2, total, t);
    }
    ctx.restore();
  };
  // Slanted and curved walls are joined into chains and drawn as one band with proper mitred corners, so no pieces poke out at the joins
  const key = (x, y) => `${Math.round(x * 64)},${Math.round(y * 64)}`;
  const slanted = r => Math.abs(Math.sin(2 * Math.atan2(r.y2 - r.y1, r.x2 - r.x1))) > 0.02;
  const at = new Map();
  for (const r of L.walls) for (const k of [key(r.x1, r.y1), key(r.x2, r.y2)]) { if (!at.has(k)) at.set(k, []); at.get(k).push(r); }
  const inChain = new Set(L.walls.filter(slanted));
  for (const r of L.walls) if (!inChain.has(r) && [key(r.x1, r.y1), key(r.x2, r.y2)].some(k => at.get(k).some(slanted))) inChain.add(r);
  const chains = [], seen = new Set();
  for (const r of L.walls) {
    if (!inChain.has(r) || seen.has(r)) continue;
    seen.add(r);
    const pts = [[r.x1, r.y1], [r.x2, r.y2]], members = [r];
    const grow = front => {
      for (let guard = 0; guard < 4000; guard++) {
        const node = front ? pts[0] : pts[pts.length - 1], list = at.get(key(node[0], node[1]));
        if (list.length !== 2) return;
        const o = list.find(q => !seen.has(q)); if (!o || !inChain.has(o)) return;
        seen.add(o); members.push(o);
        const other = key(o.x1, o.y1) === key(node[0], node[1]) ? [o.x2, o.y2] : [o.x1, o.y1];
        if (front) pts.unshift(other); else pts.push(other);
      }
    };
    grow(false); grow(true);
    chains.push({ pts, members, wall: wallItemOf(r) });
  }
  const drawChain = ({ pts, wall }) => {
    const strip = wall?.img && wall.category === "walls", t = thOf(wall);
    const trace = () => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * cellPx, y * cellPx) : ctx.moveTo(x * cellPx, y * cellPx))); if (key(...pts[0]) === key(...pts[pts.length - 1])) ctx.closePath(); };
    ctx.save(); ctx.lineJoin = "miter"; ctx.miterLimit = 3; ctx.lineCap = "butt";
    if (strip) {
      trace(); ctx.lineWidth = t; ctx.strokeStyle = avgOf(wall.img, 0.55); ctx.stroke();
      trace(); ctx.lineWidth = t * 0.8; ctx.strokeStyle = avgOf(wall.img); ctx.stroke();
      for (let i = 0; i + 1 < pts.length; i++) {
        const [ax, ay] = pts[i], [bx, by] = pts[i + 1], x1 = ax * cellPx, y1 = ay * cellPx, len = Math.hypot((bx - ax) * cellPx, (by - ay) * cellPx);
        ctx.save(); ctx.translate(x1, y1); ctx.rotate(Math.atan2(by - ay, bx - ax));
        ctx.beginPath(); ctx.rect(0, -t / 2, len, t); ctx.clip();
        const tw = stripRepeat(wall.img, t);
        const phase = ((Math.cos(Math.atan2(by - ay, bx - ax)) * x1 + Math.sin(Math.atan2(by - ay, bx - ax)) * y1) % tw + tw) % tw;
        for (let p = -phase; p < len; p += tw) ctx.drawImage(wall.img, p, -t / 2, tw, t);
        ctx.restore();
      }
    } else { trace(); ctx.lineWidth = t; ctx.strokeStyle = patOf(wall) ?? col.wall; ctx.stroke(); }
    ctx.restore();
  };
  const drawWalls = () => { for (const r of L.walls) if (!inChain.has(r)) drawRun(r); for (const c of chains) drawChain(c); };
  // Wall shadows: the walls are drawn far off the canvas and only their blurred shadow lands on the floor (a wide soft one for depth, a tight one for contact).
  // Doors are gaps in the wall list, so a shadow stops at a door frame and the door is drawn over it; closed secret doors count as wall so they leave no tell-tale gap.
  const ws = Math.max(0, Math.min(2, Number(wallShadow) || 0));
  if (ws > 0) {
    const mask = document.createElement("canvas"); mask.width = cv.width; mask.height = cv.height;
    const real = ctx; ctx = mask.getContext("2d");
    drawWalls();
    L.doors.forEach((d, i) => { if ((doorStates[i] ?? 0) === 2) drawRun(d, images.wall); });
    ctx.globalCompositeOperation = "source-in"; ctx.fillStyle = "#000"; ctx.fillRect(0, 0, mask.width, mask.height);
    ctx = real;
    for (const [alpha, blur, dx, dy] of [[0.95 * ws, cellPx * 0.3, cellPx * 0.05, cellPx * 0.09], [0.9 * ws, cellPx * 0.08, cellPx * 0.02, cellPx * 0.035]]) {
      ctx.save(); ctx.globalAlpha = Math.min(1, alpha); ctx.filter = `blur(${blur}px)`; ctx.drawImage(mask, dx, dy); ctx.restore();
    }
  }
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = cellPx * 0.12; ctx.shadowOffsetX = cellPx * 0.03; ctx.shadowOffsetY = cellPx * 0.04;
  drawWalls();
  ctx.restore();
  drawWalls();

  // doors: a wooden door with planks, hinges and a handle. Locked doors have iron bands and a padlock, secret doors look like wall,
  // open archways show only the stone posts.
  L.doors.forEach((d, i) => {
    const st = doorStates[i] ?? 0;
    if (st === 2) { // secret doors look exactly like wall. Animated ones: paint the whole wall, cut the middle out as Foundry's door picture (the very same pixels), then clear the middle again
      const shadowed = () => { ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = cellPx * 0.12; ctx.shadowOffsetX = cellPx * 0.03; ctx.shadowOffsetY = cellPx * 0.04; drawRun(d, images.wall); ctx.restore(); drawRun(d, images.wall); };
      const x1 = d.x1 * cellPx, y1 = d.y1 * cellPx, len = Math.hypot((d.x2 - d.x1) * cellPx, (d.y2 - d.y1) * cellPx), ang = Math.atan2(d.y2 - d.y1, d.x2 - d.x1);
      const ux = Math.cos(ang), uy = Math.sin(ang), t = thOf(images.wall), m0 = len * DOOR_INSET, ml = len * (1 - 2 * DOOR_INSET), mg = t * 1.6;
      const corner = (a, b) => [x1 + ux * a - uy * b, y1 + uy * a + ux * b];
      const cs = [corner(m0, -mg), corner(m0 + ml, -mg), corner(m0 + ml, mg), corner(m0, mg)].map(([x, y]) => [Math.round(x), Math.round(y)]);
      const bx = Math.max(0, Math.floor(Math.min(...cs.map(c => c[0])))), by = Math.max(0, Math.floor(Math.min(...cs.map(c => c[1]))));
      const bw = Math.min(cv.width, Math.ceil(Math.max(...cs.map(c => c[0])))) - bx, bh = Math.min(cv.height, Math.ceil(Math.max(...cs.map(c => c[1])))) - by;
      const under = document.createElement("canvas"); under.width = bw; under.height = bh; under.getContext("2d").drawImage(cv, bx, by, bw, bh, 0, 0, bw, bh);
      shadowed();
      const tex = document.createElement("canvas"); tex.width = Math.max(8, Math.round(ml)); tex.height = Math.max(4, Math.round(t));
      const g = tex.getContext("2d"); g.translate(0, tex.height / 2); g.rotate(-ang); g.translate(-(x1 + ux * m0), -(y1 + uy * m0)); g.drawImage(cv, 0, 0);
      (cv.secretTextures ??= new Map()).set(i, tex);
      ctx.save(); ctx.beginPath(); cs.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.clip();
      ctx.clearRect(bx, by, bw, bh); ctx.drawImage(under, bx, by); ctx.restore();
      return;
    }
    if (st === 4) return; // a plain opening: nothing painted
    ctx.save();
    ctx.translate(d.x1 * cellPx, d.y1 * cellPx);
    ctx.rotate(Math.atan2(d.y2 - d.y1, d.x2 - d.x1));
    drawDoor(ctx, Math.hypot(d.x2 - d.x1, d.y2 - d.y1) * cellPx, th, st, col, animatedDoors);
    ctx.restore();
  });
  // windows: glass in a wooden frame between two stone posts, set into the outside wall
  for (const w of L.windows ?? []) {
    ctx.save();
    ctx.translate(w.x1 * cellPx, w.y1 * cellPx);
    ctx.rotate(Math.atan2(w.y2 - w.y1, w.x2 - w.x1));
    drawWindow(ctx, Math.hypot(w.x2 - w.x1, w.y2 - w.y1) * cellPx, th);
    ctx.restore();
  }
  for (const r of L.chimneys ?? []) drawStack(ctx, r, cellPx); // the stack of a chimney from a fire on a floor below
  return cv;
}

/** A window seen from above, drawn along +x from 0 to len, centred on the wall line (t = wall thickness). */
export function drawWindow(ctx, len, t) {
  const post = Math.max(4, len * 0.12), fw = t * 1.3, x0 = post, w = len - post * 2, fh = Math.max(4, t * 0.62), lw = Math.max(1, t * 0.07);
  // shadow, then the wooden frame
  ctx.fillStyle = "rgba(0,0,0,.35)"; ctx.fillRect(x0 + 1.5, -fh / 2 + 2, w, fh);
  ctx.fillStyle = "#4b3726"; ctx.fillRect(x0, -fh / 2, w, fh);
  // the glass: three panes, pale blue, a little lighter toward the top edge
  const gi = Math.max(1.5, fh * 0.16), gx = x0 + gi, gw = w - gi * 2, gy = -fh / 2 + gi, gh = fh - gi * 2;
  const g = ctx.createLinearGradient(0, gy, 0, gy + gh); g.addColorStop(0, "#cfe6ef"); g.addColorStop(1, "#7fa9bb");
  ctx.fillStyle = g; ctx.fillRect(gx, gy, gw, gh);
  ctx.save(); ctx.beginPath(); ctx.rect(gx, gy, gw, gh); ctx.clip(); // two light streaks across the glass
  ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = Math.max(1, gh * 0.18);
  for (const f of [0.22, 0.62]) { ctx.beginPath(); ctx.moveTo(gx + gw * f, gy + gh + 2); ctx.lineTo(gx + gw * f + gh * 1.2, gy - 2); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = "#4b3726"; ctx.lineWidth = Math.max(1.5, lw * 1.4);
  for (const f of [1 / 3, 2 / 3]) { const x = gx + gw * f; ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy + gh); ctx.stroke(); }
  ctx.strokeStyle = "#2a1d12"; ctx.lineWidth = lw; ctx.strokeRect(x0, -fh / 2, w, fh);
  // the stone posts at each end, like a door frame
  for (const x of [0, len - post]) {
    ctx.fillStyle = "#77716a"; ctx.strokeStyle = "#2b2824"; ctx.lineWidth = lw;
    ctx.fillRect(x, -fw / 2, post, fw); ctx.strokeRect(x, -fw / 2, post, fw);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(x + 1, -fw / 2 + 1, post - 2, Math.max(1, fw * 0.16));
  }
}

/** The picture Foundry shows for a closed secret door: the map's own wall, so the door cannot be told from the wall around it. */
export function secretDoorTexture(wall, cellPx, ppsq, wallFrac = WALL_FRAC) {
  const t = wallThickness(wall, cellPx, ppsq, wallFrac), w = Math.max(8, Math.round(cellPx * (1 - 2 * DOOR_INSET)));
  const c = document.createElement("canvas"); c.width = w; c.height = t;
  const g = c.getContext("2d");
  if (wall?.img && wall.category === "walls") { const tw = stripRepeat(wall.img, t); for (let p = 0; p < w; p += tw) g.drawImage(wall.img, p, 0, tw, t); }
  else { g.fillStyle = DEFAULT_COLORS.wall; g.fillRect(0, 0, w, t); }
  return c;
}

/** Where a door's leaf sits inside its frame: the leaf is this much shorter at each end than the opening (as a share of the opening). */
export const DOOR_INSET = 0.14;

/** One door in a stone frame, across an opening that runs along +x from the origin and is `len` long. `t` = wall thickness. */
export function drawDoor(ctx, len, t, st, col = DEFAULT_COLORS, frameOnly = false) {
  const post = Math.max(5, len * DOOR_INSET), fw = t * 1.5, dh = Math.max(5, t * 0.5);
  ctx.lineJoin = "round";
  // the threshold: a worn stone sill across the opening between the posts, so an open door still reads as a doorway
  if (len - post * 2 > 2) {
    const sw = Math.max(4, t * 1.05), x0 = post - 1, w = len - post * 2 + 2;
    ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.fillRect(x0 + 1, -sw / 2 + 1.5, w, sw);
    const g = ctx.createLinearGradient(0, -sw / 2, 0, sw / 2); g.addColorStop(0, "#8a8379"); g.addColorStop(0.5, "#7a746b"); g.addColorStop(1, "#5f5a53");
    ctx.fillStyle = g; ctx.fillRect(x0, -sw / 2, w, sw);
    ctx.strokeStyle = "rgba(30,27,24,.7)"; ctx.lineWidth = Math.max(1, t * 0.06); ctx.strokeRect(x0, -sw / 2, w, sw);
    ctx.strokeStyle = "rgba(30,27,24,.35)"; ctx.lineWidth = 1;
    const n = Math.max(1, Math.round(w / (t * 2.2)));
    for (let k = 1; k < n; k++) { const x = x0 + (w * k) / n; ctx.beginPath(); ctx.moveTo(x, -sw / 2); ctx.lineTo(x, sw / 2); ctx.stroke(); }
  }
  // the leaf (unless Foundry draws it, or it is an open archway)
  if (!frameOnly && st !== 3) {
    const x0 = post + 1, w = len - post * 2 - 2;
    ctx.fillStyle = "rgba(0,0,0,.4)"; ctx.fillRect(x0 + 1.5, -dh / 2 + 2, w, dh);
    const g = ctx.createLinearGradient(0, -dh / 2, 0, dh / 2);
    if (st === 1) { g.addColorStop(0, "#7d3a32"); g.addColorStop(1, "#582620"); } else { g.addColorStop(0, "#a8723d"); g.addColorStop(1, "#7a4d27"); }
    ctx.fillStyle = g; ctx.fillRect(x0, -dh / 2, w, dh);
    ctx.strokeStyle = "rgba(40,22,10,.55)"; ctx.lineWidth = 1;
    const planks = Math.max(4, Math.round(w / (len * 0.12)));
    for (let k = 1; k < planks; k++) { const x = x0 + (w * k) / planks; ctx.beginPath(); ctx.moveTo(x, -dh / 2); ctx.lineTo(x, dh / 2); ctx.stroke(); }
    ctx.strokeStyle = "#2a1a0e"; ctx.lineWidth = Math.max(1.5, t * 0.08); ctx.strokeRect(x0, -dh / 2, w, dh);
    ctx.fillStyle = "#3a3d44";
    for (const y of [-dh * 0.28, dh * 0.28]) ctx.fillRect(x0 + 1, y - dh * 0.09, w * 0.16, dh * 0.18);
    if (st === 1) {
      ctx.fillStyle = "#3a3d44";
      for (const f of [0.34, 0.62]) ctx.fillRect(x0 + w * f, -dh / 2, Math.max(2, w * 0.05), dh);
      const r = Math.max(4, len * 0.1), cx = x0 + w / 2;
      ctx.strokeStyle = "#d9d9de"; ctx.lineWidth = Math.max(2, r * 0.32);
      ctx.beginPath(); ctx.arc(cx, -r * 0.35, r * 0.62, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = "#e8c34a"; ctx.strokeStyle = "#6b5210"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(cx - r * 0.85, -r * 0.3, r * 1.7, r * 1.25); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#3b2c08"; ctx.beginPath(); ctx.arc(cx, r * 0.22, r * 0.17, 0, 7); ctx.fill();
    } else {
      ctx.fillStyle = "#e0c070"; ctx.strokeStyle = "#5b4510"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x0 + w * 0.84, 0, Math.max(2, dh * 0.2), 0, 7); ctx.fill(); ctx.stroke();
    }
  }
  // the stone frame: a block at each side, a little wider than the wall, with a lit top edge
  for (const x of [0, len - post]) {
    ctx.fillStyle = "#77716a"; ctx.strokeStyle = "#2b2824"; ctx.lineWidth = Math.max(1.5, t * 0.08);
    ctx.fillRect(x, -fw / 2, post, fw); ctx.strokeRect(x, -fw / 2, post, fw);
    ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fillRect(x + 1, -fw / 2 + 1, post - 2, Math.max(1, fw * 0.16));
    ctx.fillStyle = "rgba(0,0,0,.22)"; ctx.fillRect(x + 1, fw / 2 - Math.max(1, fw * 0.16) - 1, post - 2, Math.max(1, fw * 0.16));
  }
}

export const canvasToBlob = (cv, type = "image/png", q) => new Promise(res => cv.toBlob(res, type, q));

export const ROOF_STYLES = { shingle: "Slate shingles", tile: "Clay tiles", thatch: "Thatch", shake: "Wooden shakes" };
const ROOF_COL = { shingle: [84, 92, 108], tile: [168, 82, 56], thatch: [182, 152, 86], shake: [112, 84, 54] };

/**
 * A pitched roof for the whole building, seen from above. Every room and hall is a gable: two slopes (one lit, one in shade) meeting at a ridge,
 * with courses of shingles running along the ridge. Ridges follow the building's long side so the wings line up. Transparent outside the building.
 */
export function bakeRoof(L, { cellPx = 100, style = "shingle", seed = 1, chimneys = true, more = [] } = {}) {
  const W = L.cols * cellPx, H = L.rows * cellPx, col = ROOF_COL[style] ?? ROOF_COL.shingle, c = cellPx;
  let st = (Number(seed) || 1) * 2654435761 >>> 0; const rnd = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296);
  const mk = () => { const k = document.createElement("canvas"); k.width = W; k.height = H; return k; };
  const rects = (L.rooms ?? []).map(r => ({ x: r.x * c, y: r.y * c, w: r.w * c, h: r.h * c, hall: !!r.hall }));
  if (!rects.length) return mk();
  if ((L.rooms ?? []).length === 1 && L.rooms[0].shape === "round") return coneRoof(L.rooms[0], { W, H, c, col, style, rnd, mk });
  const bx0 = Math.min(...rects.map(r => r.x)), bx1 = Math.max(...rects.map(r => r.x + r.w)), by0 = Math.min(...rects.map(r => r.y)), by1 = Math.max(...rects.map(r => r.y + r.h));
  const longX = bx1 - bx0 >= by1 - by0, ov = c * 0.32;
  // footprint of everything (also used for the eave shadow)
  const mask = mk(), mg = mask.getContext("2d"); mg.fillStyle = "#fff";
  for (const r of rects) mg.fillRect(r.x - ov, r.y - ov, r.w + 2 * ov, r.h + 2 * ov);
  const tex = mk(), g = tex.getContext("2d");
  const rowH = style === "thatch" ? c * 0.16 : style === "tile" ? c * 0.22 : c * 0.18, sw = style === "tile" ? c * 0.26 : style === "thatch" ? c * 0.5 : c * 0.3;
  const tone = (k, a = 1) => `rgba(${Math.min(255, col[0] * k) | 0},${Math.min(255, col[1] * k) | 0},${Math.min(255, col[2] * k) | 0},${a})`;
  // One roof per wing, not per room: cover the footprint with a few big rectangles (largest first), the way a real house has a main roof and one or two crossing wings.
  const cols = L.cols, rows = L.rows, occ = new Uint8Array(cols * rows);
  for (const r of rects) for (let y = Math.round(r.y / c); y < Math.round((r.y + r.h) / c); y++) for (let x = Math.round(r.x / c); x < Math.round((r.x + r.w) / c); x++) if (x >= 0 && y >= 0 && x < cols && y < rows) occ[y * cols + x] = 1;
  // a room set a square back from the outside wall (a notch) stays under the main roof, as a covered porch: fill the gap between the
  // walls on either side of it, so the roof runs straight over it instead of breaking into strips
  { const at = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && occ[y * cols + x] === 1, add = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (at(x, y)) continue;
      const span = (dx, dy) => { for (let k = 1; k <= 7; k++) if (at(x + dx * k, y + dy * k)) return k; return 0; };
      // a notch one square deep: house behind it, open air in front, and the rooms on either side end level with its front
      // (in the corner of an L or a courtyard the wings go on further out, and that stays open)
      const notch = (ax, ay) => { // ax, ay: the direction along the wall
        const a = span(-ax, -ay), b = span(ax, ay); if (!a || !b || a + b > 8) return false;
        for (const [dx, dy] of [[ay, ax], [-ay, -ax]]) if (at(x + dx, y + dy) && !at(x - dx, y - dy) && !at(x - ax * a - dx, y - ay * a - dy) && !at(x + ax * b - dx, y + ay * b - dy)) return true;
        return false;
      };
      if (notch(1, 0) || notch(0, 1)) add.push(y * cols + x);
    }
    for (const i of add) { occ[i] = 1; rects.push({ x: (i % cols) * c, y: Math.floor(i / cols) * c, w: c, h: c, porch: true }); mg.fillRect((i % cols) * c - ov, Math.floor(i / cols) * c - ov, c + 2 * ov, c + 2 * ov); } }
  const left = occ.slice(), cover = [], total = occ.reduce((a, b) => a + b, 0);
  for (let n = 0; n < 5; n++) {
    let best = null; const sat = new Int32Array((cols + 1) * (rows + 1));
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) sat[(y + 1) * (cols + 1) + x + 1] = left[y * cols + x] + sat[y * (cols + 1) + x + 1] + sat[(y + 1) * (cols + 1) + x] - sat[y * (cols + 1) + x];
    const area = (x, y, w, h) => sat[(y + h) * (cols + 1) + x + w] - sat[y * (cols + 1) + x + w] - sat[(y + h) * (cols + 1) + x] + sat[y * (cols + 1) + x];
    for (let y0 = 0; y0 < rows; y0++) for (let x0 = 0; x0 < cols; x0++) {
      if (!occ[y0 * cols + x0]) continue;
      let maxW = cols - x0;
      for (let y1 = y0; y1 < rows && maxW > 0; y1++) {
        let w = 0; while (w < maxW && occ[y1 * cols + x0 + w]) w++;
        maxW = w; if (!w) break;
        for (let ww = 1; ww <= w; ww++) { const sc = area(x0, y0, ww, y1 - y0 + 1); if (!best || sc > best.sc) best = { sc, x: x0, y: y0, w: ww, h: y1 - y0 + 1 }; }
      }
    }
    if (!best || best.sc < Math.max(8, total * 0.06)) break;
    cover.push(best); for (let yy = best.y; yy < best.y + best.h; yy++) for (let xx = best.x; xx < best.x + best.w; xx++) left[yy * cols + xx] = 0;
    if (!left.some(v => v)) break;
  }
  if (!cover.length) cover.push({ x: Math.round(bx0 / c), y: Math.round(by0 / c), w: Math.round((bx1 - bx0) / c), h: Math.round((by1 - by0) / c) });
  // what is left (a bay a square deep, a lean-to): each piece that is a whole rectangle gets a small roof of its own, pitched like the rest
  for (let i = 0; i < cols * rows; i++) {
    if (!left[i]) continue;
    const x0 = i % cols, y0 = Math.floor(i / cols); let w = 1, h = 1;
    while (x0 + w < cols && left[y0 * cols + x0 + w]) w++;
    while (y0 + h < rows && [...Array(w).keys()].every(k => left[(y0 + h) * cols + x0 + k])) h++;
    cover.push({ x: x0, y: y0, w, h }); for (let yy = y0; yy < y0 + h; yy++) for (let xx = x0; xx < x0 + w; xx++) left[yy * cols + xx] = 0;
  }
  // anything the wings miss gets a plain pitched patch so there are no holes
  const order = [...cover].reverse().map(b => ({ x: b.x * c, y: b.y * c, w: b.w * c, h: b.h * c })); // small wings first, the main roof on top
  const patch = mk(), pg = patch.getContext("2d"); pg.fillStyle = tone(0.86);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (left[y * cols + x]) pg.fillRect(x * c - ov * 0.5, y * c - ov * 0.5, c + ov, c + ov);
  g.drawImage(patch, 0, 0);
  for (const r of order) {
    const x0 = r.x - ov, y0 = r.y - ov, w = r.w + 2 * ov, h = r.h + 2 * ov;
    const horiz = r.w / r.h > 1.35 ? true : r.h / r.w > 1.35 ? false : longX; // ridge direction
    g.save(); g.beginPath(); g.rect(x0, y0, w, h); g.clip();
    const half = (horiz ? h : w) / 2;
    for (const side of [0, 1]) { // 0 = lit slope (top / left), 1 = shaded slope
      const sx = horiz ? x0 : side ? x0 + w / 2 : x0, sy = horiz ? (side ? y0 + h / 2 : y0) : y0, sW = horiz ? w : w / 2, sH = horiz ? h / 2 : h;
      g.save(); g.beginPath(); g.rect(sx, sy, sW, sH); g.clip();
      g.fillStyle = tone(side ? 0.76 : 1.04); g.fillRect(sx, sy, sW, sH);
      // courses parallel to the ridge, starting at the eave
      const len = horiz ? w : h, span = half;
      for (let d = 0, row = 0; d < span + rowH; d += rowH, row++) {
        const eave = side ? (horiz ? y0 + h - d - rowH : x0 + w - d - rowH) : (horiz ? y0 + d : x0 + d);
        for (let u = -sw, k = 0; u < len + sw; u += sw, k++) {
          const off = (row % 2) * sw / 2, f = 0.97 + rnd() * 0.06, shade = (side ? 0.76 : 1.04) * f * (0.8 + 0.2 * Math.min(1, d / span));
          g.fillStyle = tone(shade);
          const px = (horiz ? x0 + u + off : eave), py = (horiz ? eave : y0 + u + off), pw = horiz ? sw : rowH, ph = horiz ? rowH : sw;
          if (style === "tile") { g.beginPath(); g.roundRect(px, py, pw, ph, Math.min(pw, ph) * 0.45); g.fill(); } else g.fillRect(px, py, pw + 0.5, ph + 0.5);
          g.strokeStyle = "rgba(0,0,0,.14)"; g.lineWidth = Math.max(1, c * 0.008);
          if (horiz) { g.beginPath(); g.moveTo(px, py + ph); g.lineTo(px + pw, py + ph); g.moveTo(px, py); g.lineTo(px, py + ph); g.stroke(); } else { g.beginPath(); g.moveTo(px + pw, py); g.lineTo(px + pw, py + ph); g.moveTo(px, py); g.lineTo(px + pw, py); g.stroke(); }
        }
      }
      if (style === "thatch") { g.strokeStyle = "rgba(60,44,18,.22)"; g.lineWidth = Math.max(1, c * 0.012); for (let i = 0; i < sW * sH / (c * c) * 10; i++) { const x = sx + rnd() * sW, y = sy + rnd() * sH, a = horiz ? (side ? -1.2 : 1.2) + (rnd() - 0.5) * 0.4 : (side ? 2.7 : 0.4) + (rnd() - 0.5) * 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * c * 0.22, y + Math.sin(a) * c * 0.22); g.stroke(); } }
      g.restore();
    }
    // ridge cap: a dark groove with a lit edge
    g.lineCap = "round";
    const rx0 = horiz ? x0 + c * 0.1 : x0 + w / 2, rx1 = horiz ? x0 + w - c * 0.1 : x0 + w / 2, ry0 = horiz ? y0 + h / 2 : y0 + c * 0.1, ry1 = horiz ? y0 + h / 2 : y0 + h - c * 0.1;
    g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = c * 0.09; g.beginPath(); g.moveTo(rx0, ry0); g.lineTo(rx1, ry1); g.stroke();
    g.strokeStyle = tone(1.18); g.lineWidth = c * 0.05; g.beginPath(); g.moveTo(rx0 - (horiz ? 0 : c * 0.015), ry0 - (horiz ? c * 0.015 : 0)); g.lineTo(rx1 - (horiz ? 0 : c * 0.015), ry1 - (horiz ? c * 0.015 : 0)); g.stroke();
    g.restore();
    g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = c * 0.025; g.strokeRect(x0, y0, w, h); // eave edge
  }
  // cut to the footprint and add a soft shadow of the eaves
  const out = mk(), og = out.getContext("2d");
  const dark = mk(), dg = dark.getContext("2d"); dg.fillStyle = "#000"; // the shadow is the footprint in BLACK (a white footprint shows as a glow)
  for (const r of rects) dg.fillRect(r.x - ov, r.y - ov, r.w + 2 * ov, r.h + 2 * ov);
  og.filter = `blur(${Math.round(c * 0.14)}px)`; og.globalAlpha = 0.55; og.drawImage(dark, c * 0.1, c * 0.12); og.filter = "none"; og.globalAlpha = 1;
  const cut = mk(), cg = cut.getContext("2d"); cg.drawImage(tex, 0, 0); cg.globalCompositeOperation = "destination-in"; cg.drawImage(mask, 0, 0);
  og.drawImage(cut, 0, 0);
  if (chimneys) for (const ch of chimneyPlaces(L, more)) drawChimney(og, ch.x * c, ch.y * c, c, style, rnd);
  return out;
}

/**
 * A round tower's roof: a cone seen from above. Courses of shingles (or tiles, or thatch) run round it in rings, each one smaller
 * than the last, lit from the upper left like every other roof here, up to a finial at the point. It throws a soft round shadow.
 */
function coneRoof(r, { W, H, c, col, style, rnd, mk }) {
  const cx = (r.x + r.w / 2) * c, cy = (r.y + r.h / 2) * c, R = (Math.min(r.w, r.h) / 2) * c + c * 0.32;
  const tone = (k, a = 1) => `rgba(${Math.min(255, col[0] * k) | 0},${Math.min(255, col[1] * k) | 0},${Math.min(255, col[2] * k) | 0},${a})`;
  const rowH = style === "thatch" ? c * 0.16 : style === "tile" ? c * 0.22 : c * 0.18, sw = style === "tile" ? c * 0.26 : style === "thatch" ? c * 0.5 : c * 0.3;
  const light = -0.75 * Math.PI; // from the upper left
  const out = mk(), g = out.getContext("2d");
  g.save(); g.filter = `blur(${Math.round(c * 0.14)}px)`; g.globalAlpha = 0.55; g.fillStyle = "#000"; g.beginPath(); g.arc(cx + c * 0.1, cy + c * 0.12, R, 0, Math.PI * 2); g.fill(); g.restore();
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = tone(0.9); g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  for (let rad = R, row = 0; rad > c * 0.15; rad -= rowH, row++) {
    const inner = Math.max(0, rad - rowH), n = Math.max(6, Math.round((2 * Math.PI * rad) / sw)), step = (2 * Math.PI) / n, off = (row % 2) * step / 2;
    for (let k = 0; k < n; k++) {
      const a0 = off + k * step, a1 = a0 + step, mid = (a0 + a1) / 2;
      const facing = Math.cos(mid - light), shade = (0.8 + 0.34 * facing) * (0.97 + rnd() * 0.06) * (0.88 + 0.12 * (1 - rad / R));
      g.fillStyle = tone(shade);
      g.beginPath(); g.arc(cx, cy, rad, a0, a1); g.arc(cx, cy, inner, a1, a0, true); g.closePath(); g.fill();
      g.strokeStyle = "rgba(0,0,0,.14)"; g.lineWidth = Math.max(1, c * 0.008);
      g.beginPath(); g.moveTo(cx + Math.cos(a0) * inner, cy + Math.sin(a0) * inner); g.lineTo(cx + Math.cos(a0) * rad, cy + Math.sin(a0) * rad); g.stroke();
    }
    g.strokeStyle = "rgba(0,0,0,.2)"; g.lineWidth = Math.max(1, c * 0.01); g.beginPath(); g.arc(cx, cy, inner, 0, Math.PI * 2); g.stroke();
  }
  if (style === "thatch") { g.strokeStyle = "rgba(60,44,18,.22)"; g.lineWidth = Math.max(1, c * 0.012); for (let i = 0; i < (R * R) / (c * c) * 30; i++) { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * R, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * c * 0.25, y + Math.sin(a) * c * 0.25); g.stroke(); } }
  g.restore();
  g.strokeStyle = "rgba(0,0,0,.5)"; g.lineWidth = c * 0.025; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke(); // eave edge
  // the finial at the point: a small dark cap with a lit edge
  g.fillStyle = "rgba(0,0,0,.45)"; g.beginPath(); g.arc(cx + c * 0.04, cy + c * 0.05, c * 0.24, 0, Math.PI * 2); g.fill();
  g.fillStyle = tone(0.55); g.beginPath(); g.arc(cx, cy, c * 0.2, 0, Math.PI * 2); g.fill();
  g.fillStyle = tone(1.25); g.beginPath(); g.arc(cx - c * 0.05, cy - c * 0.05, c * 0.08, 0, Math.PI * 2); g.fill();
  return out;
}

/** Where chimneys go: over every fireplace, forge, stove and oven (at the wall they stand against), never two within three squares, at most five; none when there is no fire. */
export function chimneyPlaces(L, more = []) { return chimneyStacks([L, ...more]); }

/**
 * The chimneys of a building, ground floor first: Ls[0] is the ground floor, Ls[1] the floor above and so on.
 * Each: { x, y } where it comes out of the roof, `from` the floor its fire is on, and `rect` (in squares) the stack's breast
 * against the wall on every floor above that one: the smoke has to get from the fire to the roof somehow.
 */
export function chimneyStacks(Ls) {
  const HEAT = new Set(["hearth", "forge", "stove", "oven"]), out = [];
  Ls.forEach((L, f) => {
    for (const s of L?.slots ?? []) {
      if (!HEAT.has(s.kind) || out.length >= 5) continue;
      const q = Math.round((((s.rot || 0) % 360) + 360) % 360 / 90) % 4, d = [[0, -1], [1, 0], [0, 1], [-1, 0]][q]; // 0 north wall, 90 east, 180 south, 270 west
      const x = s.ax + d[0] * 0.05, y = s.ay + d[1] * 0.05;
      if (out.some(o => Math.hypot(o.x - x, o.y - y) < 3)) continue;
      // the breast: from the wall behind the fire into the room, deep enough to hold the flue that comes out of the roof above it
      const half = (s.mode === "free" ? (s.fit?.h ?? 1) : 0) / 2, horiz = d[0] !== 0;
      const wallAt = Math.round(horiz ? s.ax + d[0] * half : s.ay + d[1] * half), along = horiz ? s.ay : s.ax;
      const depth = Math.min(1.2, Math.max(0.6, Math.abs(wallAt - (horiz ? x : y)) + 0.55)), wide = 1.2;
      const a0 = wallAt, a1 = wallAt - (horiz ? d[0] : d[1]) * depth;
      const [i0, i1] = [Math.min(a0, a1), Math.max(a0, a1)], [b0, b1] = [along - wide / 2, along + wide / 2];
      const rect = horiz ? { x0: i0, x1: i1, y0: b0, y1: b1 } : { x0: b0, x1: b1, y0: i0, y1: i1 };
      out.push({ x, y, from: f, d, rect });
    }
  });
  // no fireplace, forge, stove or oven anywhere: no chimney (a chimney with no fire under it makes no sense)
  return out;
}

/**
 * Which chimney stacks pass through floor `f` of a building (Ls ground floor first): every stack from a fire on a lower floor, where this floor has floor
 * under it. Returns copies whose `rect` may be moved along the wall (up to a square, as a real flue can lean) so the breast keeps clear of this floor's
 * doors, windows and stairs; a stack that cannot keep clear is left out.
 */
export function stacksOnFloor(stacks, Ls, f) {
  const L = Ls[f]; if (!L) return [];
  const HEAT = new Set(["hearth", "forge", "stove", "oven"]), out = [];
  const near = (w, r, m) => { for (let i = 0; i <= 16; i++) { const x = w.x1 + (w.x2 - w.x1) * i / 16, y = w.y1 + (w.y2 - w.y1) * i / 16; if (x > r.x0 - m && x < r.x1 + m && y > r.y0 - m && y < r.y1 + m) return true; } return false; };
  const stairs = (L.slots ?? []).filter(s => s.kind === "stairs" && s.dir);
  const stairBox = s => { const fw = s.fit?.w ?? 1, fh = s.fit?.h ?? 1, side = ((s.rot ?? 0) / 90) % 2 ? [fh, fw] : [fw, fh], ext = Math.max(...side) / 2 + 1; return { x0: s.ax - ext, x1: s.ax + ext, y0: s.ay - ext, y1: s.ay + ext }; };
  const over = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const floorUnder = r => { const cx = Math.floor((r.x0 + r.x1) / 2), cy = Math.floor((r.y0 + r.y1) / 2); return cx >= 0 && cy >= 0 && cx < L.cols && cy < L.rows && !!L.type[cy * L.cols + cx]; };
  const clear = r => floorUnder(r) && ![...L.doors, ...(L.windows ?? [])].some(w => near(w, r, 0.35)) && !stairs.some(s => over(stairBox(s), r)) && !L.walls.some(w => { for (let i = 1; i < 16; i++) { const x = w.x1 + (w.x2 - w.x1) * i / 16, y = w.y1 + (w.y2 - w.y1) * i / 16; if (x > r.x0 + 0.02 && x < r.x1 - 0.02 && y > r.y0 + 0.02 && y < r.y1 - 0.02) return true; } return false; });
  for (const c of stacks) {
    if (c.from >= f) continue;
    if ((L.slots ?? []).some(s => HEAT.has(s.kind) && Math.hypot(s.ax - c.x, s.ay - c.y) < 1.7)) continue; // a fire of this floor shares the flue
    const horiz = c.d[0] !== 0;
    for (const sh of [0, 0.4, -0.4, 0.8, -0.8, 1.1, -1.1]) {
      const r = horiz ? { ...c.rect, y0: c.rect.y0 + sh, y1: c.rect.y1 + sh } : { ...c.rect, x0: c.rect.x0 + sh, x1: c.rect.x1 + sh };
      if (clear(r)) { out.push({ ...c, rect: r }); break; }
    }
  }
  return out;
}

/** A chimney breast seen from above, on a floor the chimney passes through: a block of stone or brick standing out from the wall. */
function drawStack(g, r, c) {
  const x = r.x0 * c, y = r.y0 * c, w = (r.x1 - r.x0) * c, h = (r.y1 - r.y0) * c;
  g.save();
  g.shadowColor = "rgba(0,0,0,.5)"; g.shadowBlur = c * 0.12; g.shadowOffsetX = c * 0.06; g.shadowOffsetY = c * 0.08;
  g.fillStyle = "rgb(104,98,92)"; g.fillRect(x, y, w, h);
  g.shadowColor = "transparent";
  g.fillStyle = "rgb(126,120,113)"; g.fillRect(x + c * 0.04, y + c * 0.04, w - c * 0.08, h - c * 0.08);
  g.strokeStyle = "rgba(0,0,0,.22)"; g.lineWidth = Math.max(1, c * 0.012); // courses of stone, laid across the breast
  const rows = Math.max(2, Math.round(h / (c * 0.22)));
  for (let k = 1; k < rows; k++) { g.beginPath(); g.moveTo(x, y + k * h / rows); g.lineTo(x + w, y + k * h / rows); g.stroke(); }
  const cols = Math.max(2, Math.round(w / (c * 0.4)));
  for (let k = 0; k < rows; k++) for (let j = 0; j < cols; j++) { const px = x + (j + (k % 2 ? 0.5 : 1)) * w / cols; if (px >= x + w - 1) continue; g.beginPath(); g.moveTo(px, y + k * h / rows); g.lineTo(px, y + (k + 1) * h / rows); g.stroke(); }
  g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x, y, w, c * 0.05); g.fillRect(x, y, c * 0.05, h); // lit edges (top, left)
  g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, y + h - c * 0.05, w, c * 0.05); g.fillRect(x + w - c * 0.05, y, c * 0.05, h); // shaded edges
  g.strokeStyle = "rgba(0,0,0,.45)"; g.lineWidth = c * 0.025; g.strokeRect(x, y, w, h);
  g.restore();
}

const CHIMNEY_COL = { shingle: [120, 118, 114], tile: [150, 92, 70], thatch: [128, 122, 112], shake: [128, 122, 112] };
/** A chimney stack seen from above: a stone or brick block with a lit rim, a dark flue and a shadow thrown toward the lower right. */
function drawChimney(g, x, y, c, style, rnd) {
  const s = c * 1.1, h = s / 2, col = CHIMNEY_COL[style] ?? CHIMNEY_COL.shingle, tone = (k, a = 1) => `rgba(${Math.min(255, col[0] * k) | 0},${Math.min(255, col[1] * k) | 0},${Math.min(255, col[2] * k) | 0},${a})`;
  g.save();
  g.shadowColor = "rgba(0,0,0,.45)"; g.shadowBlur = c * 0.12; g.shadowOffsetX = c * 0.14; g.shadowOffsetY = c * 0.18;
  g.fillStyle = tone(0.8); g.fillRect(x - h, y - h, s, s);
  g.shadowColor = "transparent";
  g.fillStyle = tone(1); g.fillRect(x - h + c * 0.03, y - h + c * 0.03, s - c * 0.06, s - c * 0.06);
  g.strokeStyle = "rgba(0,0,0,.18)"; g.lineWidth = Math.max(1, c * 0.012); // courses of brick or stone
  for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(x - h, y - h + k * s / 5); g.lineTo(x + h, y - h + k * s / 5); g.stroke(); }
  for (let k = 0; k < 5; k++) for (let j = 0; j < 2; j++) { const px = x - h + (j + (k % 2 ? 0.25 : 0.75)) * s / 2 * (0.9 + rnd() * 0.2); g.beginPath(); g.moveTo(px, y - h + k * s / 5); g.lineTo(px, y - h + (k + 1) * s / 5); g.stroke(); }
  g.fillStyle = tone(1.18); g.fillRect(x - h, y - h, s, c * 0.07); g.fillRect(x - h, y - h, c * 0.07, s); // lit edges (top, left)
  g.fillStyle = tone(0.62); g.fillRect(x - h, y + h - c * 0.07, s, c * 0.07); g.fillRect(x + h - c * 0.07, y - h, c * 0.07, s); // shaded edges (bottom, right)
  const f = s * 0.42; g.fillStyle = "#171412"; g.fillRect(x - f / 2, y - f / 2, f, f); // the flue
  g.strokeStyle = tone(0.5); g.lineWidth = c * 0.04; g.strokeRect(x - f / 2, y - f / 2, f, f);
  g.restore();
}
