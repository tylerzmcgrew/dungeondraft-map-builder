/**
 * Traps in a dungeon: where they lie (in the corridors, away from the doors and the stairs, and just inside the door of a room worth
 * guarding: a treasury, a vault, a crypt, a tomb), and what each does. Our own numbers, in the spirit of a fifth-edition table of
 * simple traps: a save to avoid it, damage on a failed save. Pure data: main.js makes the regions, the pit pictures and the GM notes.
 */
import { tl } from "./text.js";
import { roomTitle } from "./notes.js";

/** kind -> its save (ability, DC), its damage on a failed save (dice, type), how often it is chosen */
export const TRAPS = {
  pit: { name: "Hidden pit", save: "dex", dc: 12, dmg: "2d6", type: "bludgeoning", w: 25, text: "The floor gives way under {name}: a hidden pit, ten feet deep." },
  darts: { name: "Dart trap", save: "dex", dc: 13, dmg: "2d4", type: "piercing", w: 22, text: "A plate clicks under {name}'s foot and darts shoot from holes in the walls." },
  blade: { name: "Scything blade", save: "dex", dc: 14, dmg: "2d10", type: "slashing", w: 10, text: "A blade swings out of a slot in the wall at {name}." },
  gas: { name: "Poison gas", save: "con", dc: 13, dmg: "2d8", type: "poison", w: 10, text: "A hiss: green gas pours from cracks round {name}." },
  fire: { name: "Fire jet", save: "dex", dc: 13, dmg: "3d6", type: "fire", w: 10, text: "Flame roars out of a hidden nozzle at {name}." },
  net: { name: "Falling net", save: "dex", dc: 11, dmg: null, type: null, w: 10, text: "A weighted net drops from the ceiling onto {name}: restrained until it is cut free (AC 10, 5 hit points)." },
  alarm: { name: "Alarm", save: null, dc: null, dmg: null, type: null, w: 8, text: "A tripwire under {name}'s foot: bells ring somewhere ahead. Whatever is near knows someone is coming." },
  teleport: { name: "Teleport rune", save: null, dc: null, dmg: null, type: null, w: 5, text: "A rune flares under {name}, who is somewhere else in the dungeon." }
};
export const TRAP_LEVELS = { none: 0, few: 0.3, many: 0.6 };
const GUARDED = new Set(["treasure", "vault", "crypt", "tomb", "armory", "shrine", "ritual", "throne"]);

/** a little seeded random */
function rngOf(seed) { let h = 2166136261; for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let a = h >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; } // (mulberry32)

/**
 * Where the traps of one level lie: [{ kind, x, y, room, dest? }], x, y the square (top left). how: "none" | "few" | "many".
 * One square each, at least five squares apart, none in a doorway, next to a door or on the stairs, none under furniture.
 */
export function pickTraps(L, how = "few", seed = "traps") {
  const share = TRAP_LEVELS[how] ?? 0; if (!share || !L?.rooms?.length) return [];
  const R = rngOf(`${seed}:traps`), W = L.cols, H = L.rows, n = Math.max(1, Math.round(L.rooms.length * share));
  const near = new Set(); // squares next to a door or by the stairs
  const mark = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) near.add(`${Math.floor(x) + i},${Math.floor(y) + j}`); };
  for (const d of L.doors ?? []) { mark(d.x1, d.y1, 1); mark(d.x2 - (d.dir === "h" ? 1 : 0), d.y2 - (d.dir === "v" ? 1 : 0), 1); mark(d.x1 - (d.dir === "v" ? 1 : 0), d.y1 - (d.dir === "h" ? 1 : 0), 1); }
  const busy = new Set(); // squares with furniture on them
  for (const s of L.slots ?? []) { if (s.kind === "stairs") mark(s.ax, s.ay, 2);
    if (s.mode === "free" && s.fit && s.kind !== "rug" && s.kind !== "runner") { const hw = Math.max(s.fit.w, s.fit.h) / 2; for (let y = Math.floor(s.ay - hw); y <= Math.floor(s.ay + hw); y++) for (let x = Math.floor(s.ax - hw); x <= Math.floor(s.ax + hw); x++) busy.add(`${x},${y}`); } }
  const ok = (x, y) => x > 0 && y > 0 && x < W - 1 && y < H - 1 && !near.has(`${x},${y}`) && !busy.has(`${x},${y}`);
  // in the corridors (the squares with corridor on both sides along their way: a real passage, not a corner)
  const corr = [], guarded = [];
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (L.corrAt?.[i] >= 0 && L.roomAt?.[i] < 0 && ok(x, y)) corr.push({ x, y, room: null }); }
  // just inside the door of a room worth guarding
  for (const d of L.doors ?? []) for (const rid of d.rooms ?? []) { const r = L.rooms[rid]; if (!r || !GUARDED.has(r.purposeUsed)) continue;
    const cx = Math.floor((d.x1 + d.x2) / 2), cy = Math.floor((d.y1 + d.y2) / 2);
    // the square two in from the door (one clear square inside it), or beside that one
    for (const [x, y, ix, iy] of d.dir === "v" ? [[cx, cy, 1, 0], [cx - 1, cy, -1, 0]] : [[cx, cy, 0, 1], [cx, cy - 1, 0, -1]]) for (const lat of [0, 1, -1]) {
      const X = x + ix * 2 + (iy ? lat : 0), Y = y + iy * 2 + (ix ? lat : 0);
      if (L.roomAt?.[Y * W + X] === rid && X > 0 && Y > 0 && X < W - 1 && Y < H - 1 && !busy.has(`${X},${Y}`) && !near.has(`${X},${Y}`)) guarded.push({ x: X, y: Y, room: rid }); } }
  const pool = [...guarded.map(c => ({ ...c, w: 3 })), ...corr.map(c => ({ ...c, w: 1 }))], out = [];
  const total = () => pool.reduce((a, c) => a + c.w, 0);
  for (let k = 0; k < 200 && out.length < n && pool.length; k++) {
    let r = R() * total(), i = 0; for (; i < pool.length - 1; i++) if ((r -= pool[i].w) <= 0) break;
    const c = pool.splice(i, 1)[0]; if (out.some(t => Math.abs(t.x - c.x) + Math.abs(t.y - c.y) < 5)) continue;
    const kinds = Object.entries(TRAPS).filter(([k]) => k !== "teleport" || L.rooms.length > 2); let q = R() * kinds.reduce((a, [, t]) => a + t.w, 0), kind = kinds[0][0];
    for (const [k2, t] of kinds) if ((q -= t.w) <= 0) { kind = k2; break; }
    const trap = { kind, x: c.x, y: c.y, room: c.room };
    if (kind === "teleport") { // to the middle of another room, on a free square
      const rooms = L.rooms.filter(rm => rm.id !== c.room && rm.w >= 3 && rm.h >= 3), rm = rooms[Math.floor(R() * rooms.length)];
      const spots = []; if (rm) for (let y = rm.y + 1; y < rm.y + rm.h - 1; y++) for (let x = rm.x + 1; x < rm.x + rm.w - 1; x++) if (L.roomAt?.[y * W + x] === rm.id && !busy.has(`${x},${y}`)) spots.push({ x, y });
      if (!spots.length) { trap.kind = "darts"; } else trap.dest = spots[Math.floor(R() * spots.length)];
    }
    out.push(trap);
  }
  return out.filter(t => !out.some(o => o.dest && Math.abs(o.dest.x - t.x) <= 1 && Math.abs(o.dest.y - t.y) <= 1)); // never land on (or beside) another trap
}

/** the trap's name and what happens, in the user's language */
export const trapName = kind => tl(`Trap.${kind}.Name`, TRAPS[kind]?.name ?? kind);
export const trapText = (kind, name) => tl(`Trap.${kind}.Text`, TRAPS[kind]?.text ?? "", { name });

const SAVE = { dex: "Dexterity", con: "Constitution", wis: "Wisdom", str: "Strength" };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
/** what a trap asks for, in words: "Dexterity save DC 13, or 2d4 piercing damage." */
export function trapRule(kind) {
  const t = TRAPS[kind]; if (!t?.save) return "";
  const save = tl(`Trap.Save.${t.save}`, SAVE[t.save]);
  return t.dmg ? tl("Trap.RuleDamage", "{save} save DC {dc}, or {dmg} {type} damage ({half}).", { save, dc: t.dc, dmg: t.dmg, type: tl(`Trap.Type.${t.type}`, t.type), half: tl("Trap.HalfOnSave", "half on a success") })
    : tl("Trap.RuleNoDamage", "{save} save DC {dc} to avoid it.", { save, dc: t.dc });
}
/** the GM's notes for a level's traps and secret doors: { title, x, y, html, icon }, x, y in squares */
export function trapNotes(L, traps, doorStates = []) {
  const out = [];
  for (const [i, tr] of traps.entries()) {
    const t = TRAPS[tr.kind], how = tl("Trap.Spot", "Found with a Wisdom (Perception) check DC {dc}; disarmed with thieves' tools, Dexterity DC {dc}.", { dc: (t.dc ?? 12) + 1 });
    const dest = tr.dest ? `<p>${esc(tl("Trap.Lands", "It sends them to the square marked \"landing\" in {room}.", { room: (() => { const i = L.rooms.findIndex(r => r.id === L.roomAt[tr.dest.y * L.cols + tr.dest.x]); return i >= 0 ? roomTitle(L.rooms[i], i) : tl("Notes.AnotherRoom", "another room"); })() }))}</p>` : "";
    out.push({ title: `${tl("Trap.Title", "Trap")} ${i + 1}: ${trapName(tr.kind)}`, x: tr.x + 0.5, y: tr.y + 0.5, icon: "icons/svg/trap.svg",
      html: `<h2>${esc(trapName(tr.kind))}</h2><p>${esc(trapText(tr.kind, tl("Trap.Someone", "the first one to step here")))}</p>${trapRule(tr.kind) ? `<p><b>${esc(trapRule(tr.kind))}</b></p>` : ""}${dest}<p><em>${esc(how)}</em></p><p><small>${esc(tl("Trap.Region", "A region on the map sets it off when a token steps in, and says so in the chat; it goes off once. Turn its behaviour back on to set it again."))}</small></p>` });
  }
  let k = 0;
  for (const [di, d] of (L.doors ?? []).entries()) {
    if ((doorStates[di] ?? 0) !== 2) continue; k++;
    out.push({ title: `${tl("Trap.SecretDoor", "Secret door")} ${k}`, x: (d.x1 + d.x2) / 2, y: (d.y1 + d.y2) / 2, icon: "icons/svg/door-secret-outline.svg",
      html: `<h2>${esc(tl("Trap.SecretDoor", "Secret door"))}</h2><p>${esc(tl("Trap.SecretText", "It looks like plain wall. A Wisdom (Perception) check DC 15 finds it, or DC 10 for someone searching this stretch of wall; a hidden catch opens it. On the map it is a secret door: only the GM sees it until it is opened."))}</p>` });
  }
  return out;
}
