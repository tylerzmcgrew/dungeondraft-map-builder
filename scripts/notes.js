/** GM notes: one page per room (what it is for, what stands in it, which doors it has) and where to put the map pin. Pure functions: main.js turns them into a Journal and Notes. */
import { PURPOSES, ROLES } from "./rooms.js";
import { slotFill } from "./build.js";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const HALL_NAMES = { hall: "Hallway", foyer: "Entrance hall", general: "Room" };
const SKIP = new Set(["light", "stairs", "decor", "household", "tabletop", "debris"]);

export function roomTitle(r, n) {
  const k = r.purposeUsed ?? "general", base = HALL_NAMES[k] ?? PURPOSES[k]?.name ?? "Room";
  return `${n + 1}. ${base}`;
}

/**
 * @returns {{ id, title, x, y, html, hall }[]}  x,y in grid squares (the middle of the room)
 */
export function roomNotes(L, { assigns = [], slotOv = {}, seed = "props", doorStates = [], levelName = "" } = {}) {
  const out = [], title = new Map(L.rooms.map((r, i) => [r.id, roomTitle(r, i)]));
  for (const [i, r] of L.rooms.entries()) {
    const k = r.purposeUsed ?? "general", story = PURPOSES[k]?.story ?? (k === "hall" ? "A passage between rooms." : k === "foyer" ? "Where the building opens to the outside." : "");
    // what stands in it
    const things = new Map(); let up = false, down = false;
    for (const s of L.slots) {
      if (s.room !== r.id) continue;
      if (s.kind === "stairs") { if (s.dir === "up") up = true; else if (s.dir === "down") down = true; continue; }
      if (SKIP.has(s.kind)) continue;
      const f = slotFill(L, assigns, slotOv, s, seed); if (f.state !== "fill" && f.state !== "override") continue;
      const label = ROLES[s.kind]?.name ?? ({ wall: "Wall furniture", corner: "Corner pieces", centre: "Centrepiece", scatter: "Scattered objects", corridor: "Objects" }[s.kind] ?? s.kind);
      const e = things.get(label) ?? { n: 0, names: new Set() }; e.n++; if (f.asset?.name) e.names.add(f.asset.name); things.set(label, e);
    }
    const list = [...things.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 12).map(([label, e]) => `<li>${e.n} × ${esc(label)}${e.names.size ? ` <em>(${esc([...e.names].slice(0, 2).join(", "))})</em>` : ""}</li>`).join("");
    // doors
    const doors = [];
    for (const [di, d] of L.doors.entries()) {
      if (!d.rooms?.includes(r.id) && !(d.exit && d.rooms?.includes(r.id))) continue;
      const other = d.rooms.find(x => x !== r.id), st = doorStates[di] ?? 0;
      const to = d.exit ? "the outside" : other !== undefined && other >= 0 ? (title.get(other) ?? "another room") : "the outside";
      const what = st === 2 ? "<b>Secret door</b>" : st === 1 ? "Locked door" : st === 3 ? "Open archway" : st === 4 ? "Open passage" : "Door";
      doors.push(`<li>${what} to ${esc(to)}</li>`);
    }
    const html = `<h2>${esc(title.get(r.id))}</h2>${levelName ? `<p><small>${esc(levelName)}</small></p>` : ""}${story ? `<p><em>${esc(story)}</em></p>` : ""}` +
      (list ? `<h3>What is here</h3><ul>${list}</ul>` : "") +
      (doors.length ? `<h3>Doors</h3><ul>${doors.join("")}</ul>` : "") +
      (up || down ? `<p><b>Stairs:</b> ${[up ? "up" : "", down ? "down" : ""].filter(Boolean).join(" and ")}.</p>` : "");
    out.push({ id: r.id, title: title.get(r.id), x: r.poly ? r.poly.reduce((a, p) => a + p.x, 0) / r.poly.length : r.lab?.x ?? r.x + r.w / 2, y: r.poly ? r.poly.reduce((a, p) => a + p.y, 0) / r.poly.length : r.lab?.y ?? r.y + r.h / 2, html, hall: k === "hall" });
  }
  return out;
}
