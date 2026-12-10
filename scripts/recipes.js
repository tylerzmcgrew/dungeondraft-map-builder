/**
 * Starting points for the quick (Simple) screen. Each one sets what kind of building it is, which rooms it must have (through the building type),
 * how big it is, how many floors it has above and below ground, the roof, and the look of every level.
 */
export const RECIPE_RESET = { levelSalt: {}, layout: "house", buildingType: "auto", footprint: "auto", levels: {}, basementType: "dungeon", floor: 0, floors: 1, basements: 0, roof: false, roofStyle: "shingle", stairType: "auto", shapes: "mixed", purposeSet: "mixed", minRoom: 4, maxRoom: 9, hall: "mixed", windows: "some" };

export const RECIPES = [
  { id: "tavern", has: ["Common room", "Kitchen and pantry", "Rooms to rent", "Cellar storage"], name: "Tavern", icon: "fa-beer-mug-empty", text: "Common room, kitchen, rooms to rent upstairs and a cellar.", theme: "tavern", belowTheme: "storage",
    opts: { buildingType: "inn", rooms: 8, cols: 40, rows: 30, floors: 2, basements: 1, roof: true, roofStyle: "shake", levels: { [-1]: { layout: "dungeon", type: "storage" } } } },
  { id: "cottage", has: ["Main room", "Kitchen", "One or two bedrooms", "Thatched roof"], name: "Cottage", icon: "fa-house-chimney", text: "A small home: a main room, kitchen and a bedroom or two.", theme: "tavern",
    opts: { buildingType: "cottage", rooms: 4, cols: 30, rows: 24, floors: 1, basements: 0, roof: true, roofStyle: "thatch" } },
  { id: "manor", has: ["Parlour", "Dining hall", "Kitchen", "Library and study", "Bedrooms upstairs", "Storage cellar"], name: "Manor", icon: "fa-landmark", text: "A large house: parlour, dining hall, library, bedrooms upstairs, a cellar.", theme: "library", belowTheme: "storage",
    opts: { buildingType: "manor", rooms: 12, cols: 55, rows: 40, floors: 2, basements: 1, roof: true, roofStyle: "tile", levels: { [-1]: { layout: "dungeon", type: "storage" } } } },
  { id: "smithy", has: ["Forge at the front", "Storage", "Living rooms behind"], name: "Smithy", icon: "fa-hammer", text: "A forge at the front, storage beside it, living rooms behind.", theme: "storage",
    opts: { buildingType: "smithy", rooms: 5, cols: 30, rows: 24, floors: 1, basements: 0, roof: true, roofStyle: "shake" } },
  { id: "alchemist", has: ["Shop and workroom", "Storage", "Library upstairs", "Bedroom"], name: "Alchemist's shop", icon: "fa-flask", text: "A shop and workroom below, a library and bedroom above.", theme: "library", belowTheme: "storage",
    opts: { buildingType: "alchemist", rooms: 6, cols: 30, rows: 24, floors: 2, basements: 1, roof: true, roofStyle: "tile", levels: { [-1]: { layout: "dungeon", type: "storage" } } } },
  { id: "temple", has: ["Shrine", "Library", "Cells and dormitories", "Crypt below"], name: "Temple", icon: "fa-place-of-worship", text: "A shrine, a library, cells for the faithful and a crypt below.", theme: "temple", belowTheme: "crypt",
    opts: { buildingType: "temple", rooms: 9, cols: 45, rows: 35, floors: 1, basements: 1, roof: true, roofStyle: "shingle", levels: { [-1]: { layout: "dungeon", type: "crypt" } } } },
  { id: "keep", has: ["Guard post", "Barracks", "Armoury", "War room", "Dungeon below"], name: "Keep", icon: "fa-chess-rook", text: "Guard post, barracks, armoury and war room, with a dungeon underneath.", theme: "barracks", belowTheme: "dungeon",
    opts: { buildingType: "keep", rooms: 10, cols: 50, rows: 40, floors: 3, basements: 2, roof: true, roofStyle: "shingle", levels: { [-1]: { layout: "dungeon", type: "dungeon" } } } },
  { id: "tower", has: ["Study", "Library", "Workroom", "Bedroom", "Many floors"], name: "Wizard tower", icon: "fa-wand-sparkles", text: "A tall round tower: a study, library, workroom and bedroom stacked upward, with a ritual room at the top.", theme: "library", belowTheme: "storage",
    opts: { buildingType: "tower", rooms: 3, cols: 30, rows: 24, floors: 6, basements: 1, minRoom: 5, maxRoom: 7, footprint: "round", roof: true, roofStyle: "tile", levels: { [-1]: { layout: "dungeon", type: "storage" } } } },
  { id: "rowboat", has: ["Two thwarts", "A pair of oars each side"], name: "Rowboat", icon: "fa-water", text: "A small open boat, rowed: two thwarts, a pair of oars out on each side.", theme: "ship",
    opts: { layout: "ship", ship: "rowboat", floors: 1, basements: 0, roof: false, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "fishing", has: ["Nets and baskets of the catch", "A cuddy in the bow", "Lateen sail"], name: "Fishing boat", icon: "fa-fish", text: "A small fishing boat under a lateen sail: the nets and the catch on the open deck, a little cuddy in the bow to sleep in.", theme: "ship",
    opts: { layout: "ship", ship: "fishing", floors: 1, basements: 0, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "keelboat", has: ["Cargo box amidships", "Steering sweep", "Square sail"], name: "River keelboat", icon: "fa-boxes-stacked", text: "A long, shallow river boat: the cargo box amidships with bunks for the crew, a square sail, steered with a long sweep over the stern.", theme: "ship",
    opts: { layout: "ship", ship: "keelboat", floors: 1, basements: 0, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "longship", has: ["One open deck", "Rowers' chests along both sides", "Mast amidships"], name: "Longship", icon: "fa-water", text: "A raider's longship: one open deck, the rowers' sea chests along both sides, a mast amidships.", theme: "ship",
    opts: { layout: "ship", ship: "longship", floors: 1, basements: 0, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "cog", has: ["Master's cabin under the sterncastle", "Open waist and cargo hatch", "Hold and galley below"], name: "Cog", icon: "fa-sailboat", text: "A one-masted trading ship: a cabin under the sterncastle, the open waist, a hold and galley below.", theme: "ship", belowTheme: "ship",
    opts: { layout: "ship", ship: "cog", floors: 2, basements: 1, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "carrack", has: ["Great cabin and steerage", "Galley under the forecastle", "Crew berth and officers' cabins", "Cargo hold"], name: "Carrack", icon: "fa-anchor", text: "A three-masted merchant ship: the great cabin aft, the galley forward, the crew's hammocks below and a deep hold.", theme: "ship", belowTheme: "ship",
    opts: { layout: "ship", ship: "carrack", floors: 2, basements: 2, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "galleon", has: ["Quarterdeck with the wheel", "Guns on two decks", "Wardroom and great cabin", "Powder room, brig and hold"], name: "Galleon", icon: "fa-ship", text: "A warship: guns along both sides on two decks, the great cabin and wardroom aft, the powder room and brig deep in the hold.", theme: "ship", belowTheme: "ship",
    opts: { layout: "ship", ship: "galleon", floors: 2, basements: 2, roof: true, stairType: "ladder", windows: "none", chimneys: false, darkness: 0.2 } },
  { id: "dungeon", has: ["Rooms and hallways", "Mixed purposes"], name: "Dungeon", icon: "fa-skull", text: "Rooms joined by hallways, no building on top.", theme: "dungeon",
    opts: { traps: "few", layout: "dungeon", rooms: 8, cols: 40, rows: 30, floors: 1, basements: 0 } },
  { id: "deep-dungeon", has: ["Four levels down", "Stairs between levels"], name: "Deep dungeon", icon: "fa-stairs", text: "A dungeon that goes down for several levels, joined by stairs.", theme: "dungeon", belowTheme: "dungeon",
    opts: { traps: "few", layout: "dungeon", rooms: 7, cols: 40, rows: 30, floors: 1, basements: 4 } },
  { id: "caves", has: ["Cave rooms", "Winding passages", "Two levels down"], name: "Cave system", icon: "fa-mountain", text: "Winding cave passages that go down two levels.", theme: "cave", belowTheme: "cave",
    opts: { traps: "few", layout: "dungeon", rooms: 7, cols: 45, rows: 35, floors: 1, basements: 2, shapes: "cave", basementType: "cave" } }
];
