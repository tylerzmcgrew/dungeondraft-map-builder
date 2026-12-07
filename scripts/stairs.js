/**
 * Stairs between floors, in one table, so the room plan, the pictures, the Foundry regions and the railings always agree.
 *
 * Every kind is described in its own frame, in squares: the wall it stands against runs along the TOP (v = 0), the bottom step
 * is toward the LEFT (u = 0) and the flight climbs toward the RIGHT; the room is below (v > 0). Turned to a wall, +u points
 * along the wall (toward the corner where the top step is) and +v points into the room. Pictures are drawn in the same frame.
 *
 * As real stairs have them (see Wikipedia, "Staircase"): a LANDING at both ends, at least as long as the stair is wide, never in
 * a doorway; and stairs that turn (L- and U-shaped) have a landing where they turn.
 *
 * For each kind and size W x H (u x v):
 *   shapes     the stair itself (the Change Level region, and the opening in the floor above)
 *   railsLow   railings on the lower floor: the flight can only be stepped on at its bottom step
 *   railsHigh  railings round the opening on the upper floor: it can only be stepped into at its top step
 *   back       the side(s) against the wall: railed on both floors too, for a level whose own walls are elsewhere (a basement)
 *   up, down   where a token stands when it arrives on the upper floor (the top step) and on the lower floor (the bottom step)
 *   landLow    the landing in front of the bottom step (lower floor), landHigh the landing at the top step (upper floor)
 */

export const STAIR_TYPES = { auto: "Suit the building", straight: "Straight flight", lshape: "L-shaped, landing at the turn", ushape: "U-shaped (dog-leg), landing at the turn", grand: "Grand stair", spiral: "Spiral stair", ladder: "Ladder and hatch" };

/** which one a building uses between two floors (fLow = the lower of the two) */
export function stairTypeFor(o = {}, fLow = 0) {
  if (STAIR_TYPES[o.stairType] && o.stairType !== "auto") return o.stairType;
  const t = o.buildingType;
  if (t === "cottage" || t === "smithy") return "ladder";  // a loft or a cellar under a small home: a ladder through a hatch
  if (t === "tower" || t === "keep") return "spiral";      // a narrow stair winding up inside the walls
  if (t === "manor") return fLow === 0 ? "grand" : "ushape"; // the show stair from the hall; a dog-leg back stair above
  if (t === "inn") return "lshape";                        // up from the common room into the corner, turning on a landing
  return "straight";
}

const flight = (W, H) => ({
  shapes: [[0, 0, W, H]],
  railsLow: [[0, H, W, H], [W, H, W, 0]], railsHigh: [[0, H, W - 1, H], [0, 0, 0, H]], back: [[0, 0, W, 0]],
  up: [W - 0.5, H - 0.5], down: [0.5, H - 0.5],
  landLow: [-1, 0, 0, H], landHigh: [W - 1, H, W, H + 1]
});

/**
 * lens: lengths along the wall to try, longest first. depth: across. corner: the top end must be against the room's end wall.
 * The first flight of an L or U is the room side; a U turns back on itself so both its ends are at the same end.
 */
export const STAIRS = {
  straight: { lens: [3, 2.5, 2], depth: 1.1, geo: flight },
  grand: { lens: [4, 3.5, 3], depth: 1.6, geo: flight, fallback: "straight" },
  spiral: { lens: [2], depth: 2, geo: flight }, // no room in the stairwell: it goes on a plain wall, still a spiral
  ladder: { lens: [1], depth: 1, geo: () => ({ shapes: [[0, 0, 1, 1]], railsLow: [], railsHigh: [], up: [0.5, 0.5], down: [0.5, 0.5], landLow: [0, 1, 1, 2], landHigh: [0, 1, 1, 2] }) },
  // U (dog-leg): up the room-side flight to a landing across the far end, then back along the wall; the top step is above the bottom step
  ushape: { lens: [3.5, 3], depth: 2, fallback: "straight", geo: (W, H) => ({
    shapes: [[0, 0, W, H]],
    railsLow: [[0, H, W, H], [W, H, W, 0], [0, 0, 0, H / 2], [0, H / 2, W - 1, H / 2]], railsHigh: [[0, H, W, H], [W, H, W, 0], [0, H / 2, 0, H]], back: [[0, 0, W, 0]],
    up: [0.5, H / 4], down: [0.5, H * 3 / 4],
    landLow: [-1, H / 2, 0, H], landHigh: [-1, 0, 0, H / 2]
  }) },
  // L: along the wall into the corner, a square landing there, then along the end wall back into the room
  lshape: { lens: [3], depth: 3, corner: true, fallback: "straight", geo: (W, H) => ({
    shapes: [[0, 0, W, 1], [W - 1, 1, W, H]],
    railsLow: [[W, H, W - 1, H], [W - 1, H, W - 1, 1], [W - 1, 1, 0, 1]], railsHigh: [[W - 1, H, W - 1, 1], [W - 1, 1, 0, 1], [0, 1, 0, 0]], back: [[0, 0, W, 0], [W, 0, W, H]],
    up: [W - 0.5, H - 0.5], down: [0.5, 0.5],
    landLow: [-1, 0, 0, 1], landHigh: [W - 1, H, W, H + 1]
  }) }
};

const HV = [[1, 0], [0, 1], [-1, 0], [0, -1]], NV = [[0, 1], [-1, 0], [0, -1], [1, 0]];
export const quarterOf = rot => Math.round((((rot || 0) % 360) + 360) % 360 / 90) % 4;

/** A stair of a kind and size, centred at (cx, cy) and turned by rot, in the room's squares: every part as above, turned to fit. */
export function stairGeometry(type, W, H, cx, cy, rot) {
  const g = (STAIRS[type] ?? STAIRS.straight).geo(W, H), q = quarterOf(rot), h = HV[q], n = NV[q];
  const pt = (u, v) => [cx + h[0] * (u - W / 2) + n[0] * (v - H / 2), cy + h[1] * (u - W / 2) + n[1] * (v - H / 2)];
  const rect = ([u0, v0, u1, v1]) => { const [a, b] = pt(u0, v0), [c, d] = pt(u1, v1); return [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)]; };
  const seg = ([u0, v0, u1, v1]) => [...pt(u0, v0), ...pt(u1, v1)];
  return { shapes: g.shapes.map(rect), railsLow: [...g.railsLow, ...(g.back ?? [])].map(seg), railsHigh: [...g.railsHigh, ...(g.back ?? [])].map(seg), up: pt(...g.up), down: pt(...g.down), landLow: rect(g.landLow), landHigh: rect(g.landHigh), head: h, into: n };
}
