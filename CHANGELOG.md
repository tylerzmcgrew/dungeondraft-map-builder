# Changelog

## 0.46.0 (2026-12-09)
- **Ships**
  - Stairs, not ladders, from the main deck up to the quarterdeck and the forecastle (clear of the masts and of the doors into the cabins). Ladders still go down through the hatches.
  - New top-down art for the ladder and for the hatch over it (a raised coaming, the treads going down into the dark, the lid laid open).
  - No secret doors on a ship, and no door in the rail at the gangway: it is a gap.
  - Each deck's surface and its "carries tokens" region are the shape of the hull, not rectangles.
  - The ship's wheel (and any token on a deck above) is hidden from the decks below: the deck surfaces now cull tokens, as Foundry's own levels do.
- **Encounter maps**
  - Four new places: an **ambush on the road** (a tree felled across it, a wagon overturned short of it, its load spilled, thick cover both sides), **standing stones** (a ring of stones round an altar, a faint light at night), a **ruined chapel** with its graveyard (broken walls, overturned pews, leaning headstones, an open grave) and a **river bridge** (a stone bridge with parapets over deep water).
  - Every map gets some dressing: fallen logs, stumps, flowers in the clearings, ferns at the edge of the trees, mushrooms by the logs, a fairy ring, a pond with lilies and reeds, a rocky outcrop whose boulders block sight.
  - A campsite, tower, stone circle or chapel is placed so all of it stays off the road (a tower's outbuilding sometimes stood on it).

## 0.45.0 (2026-12-09)
- **Small boats**, three new starting points (on a ship's Size step too):
  - **Rowboat**: an open boat with two thwarts and a pair of oars out on each side.
  - **Fishing boat**: a lateen sail, the nets and baskets of the catch on the open deck, a cuddy in the bow with a bunk.
  - **River keelboat**: a long, shallow river boat with its cargo box amidships (cargo along both sides, bunks at the after end), a square sail, the crew's fire box aft, and a long steering sweep over the stern.
  - Each has the ship's wheel token at its stern to sail it, and its own numbers when made ready for battle.
  - New art of our own: a thwart, a heap of fishing net, a basket of fish.
- **Harbour ships you can board** (grand cities on the sea): every ship in the harbour is now a real kind at its real size: fishing boats, cogs and carracks tied up at the piers, galleons, carracks, cogs and the odd longship at anchor. Click one, as you click a building, to build her with her decks:
  - building the city map, she gets a scene of her own on open water (all her decks, her wheel), pinned on the map where she lies;
  - building a part at full size, she is moored in place: her decks are levels of the part's scene, turned to lie along her pier or at her anchor, with her wheel to sail her away (her hold is in her own scene only).
  - Harbours come out a little different from before for the same seed (the ships are their real sizes, with room between them and the piers).
- **Lights**:
  - A big ship's three stern lanterns give light.
  - Her cabins below decks have a lantern standing on the deck, even where the hull curves and no lamp can hang on the wall; small boats have one in the cuddy or the cargo box. The hold and the powder room stay dark.
  - Ovens and spit roasts give firelight, as hearths, stoves and forges do.
  - Lights and the GM's note pins are linked to their building (Link the building on), so a ship's lanterns and notes sail with her.
- **Traps** (Build: Traps none, a few or many; the Dungeon, Deep dungeon and Caves recipes start with a few). There are eight kinds: hidden pit, dart trap, scything blade, poison gas, fire jet, falling net, alarm and teleport rune.
  - Where they go: in the corridors, and just inside the door of a room worth guarding (a treasury, a crypt, a shrine), never in a doorway, by the stairs or under furniture.
  - Each is a region only the GM sees. When a token steps in, it says in the chat what happened, with the save and a damage roll to click, then goes quiet (turn its behaviour back on to set it again). A pit or a net stops the token. A teleport rune sends the token to a landing square in another room.
  - Each trap and each secret door has a GM note, with a pin on the map: the save, the damage, and the checks to find and disarm it.
- **Encounter maps**: a new window (the tree button in the Scenes tab and the Tiles tools) paints a battle map of the country: a road through the woods, a campsite, a ruined watchtower or a river ford, small, medium or large, in any of the town climates, by day or by night.
  - Big trunks, tents and the tower's walls are walls; the tent flaps are doors. The camp fire gives light.
  - The ford, the rubble and the deep water are difficult-terrain regions. Each map has a GM note.

## 0.44.0 (2026-12-09)
- **Ship's wheel**: a ship has a ship's wheel token at its helm (on a longship, at the steering oar). The wheel is the ship: drag it and the ship sails, decks, sails, crew and all; turn it and the whole ship turns about the wheel. Its token HUD has arrows to sail ahead or astern along the ship's heading (one square, Shift: six) and to turn to port or starboard (15°, Shift: 45°). Players own it, so they can sail. It is set up as Baileywiki's vehicles are (Mass Edit: two-way linked to the ship, no turning by itself, moves through walls). Needs Baileywiki Mass Edit; "Ship's wheel steers the ship" (on by default) on the ship's Size step.
- **Ready for battle** (the ship's Size step, or Advanced): the ship becomes a vehicle (D&D 5e) with an armour class, hull points, a damage threshold and its speed under sail, and its weapons with their attacks: the guns standing on its decks (a galleon's 18 cannons, a carrack's 4), or on a cog a ballista on each castle. Put the wheel token in the combat tracker and the ship takes its turn; attacks on the ship target the wheel. A hit below the damage threshold does nothing (the ship shrugs it off). Our own numbers, written for this module.
- A ship's deck is one tile, not one per room, and it is left unlocked: it is the handle the ship is moved by. The sails are locked, so a click on the deck never picks them up.
- Ships look more like ships:
  - The hull has no corners: full shoulders at the bow running in to the stem, the stern drawn in round the quarters to a transom narrower than the beam. A longship is pointed at both ends, a quarter of its length each.
  - Outside the rail: the hull's sides with their wales, the channels at each mast where the shrouds come down, the anchors catted at the bow, the rudder, three stern lanterns on a carrack or galleon, and a galleon's beakhead with its figurehead. A longship has its shields along both sides and its carved stem and stern, and the steering oar on the starboard quarter.
  - Sails: on each square-rigged mast the course with the topsail above it, all braced round to the same wind; a lateen sail on the mizzen of a carrack or galleon; a spritsail under the bowsprit; fighting tops; a pennant streaming from the main.
  - Guns stand in pairs, a gun to port and its twin to starboard (before, a gangway or a hatch on one side left the two sides uneven). A longship's sea chests are paired the same way.
  - A carrack and a galleon carry the ship's boat in the waist, on the centre line between the masts.
  - New art of our own: the ship's boat, a ballista, and the ship's wheel token.
- From the quarterdeck and forecastle you see the main deck below between them (before, only the water showed).
- Fixed: on a ship, a ladder or mast at the curve of the hull could be left out (the galleon's forecastle ladder was missing), and the galleon's forecastle ladder stood on the foremast.
- `tools/check.mjs` checks that no ladder stands on a mast, that the boat is clear of masts and hatches, that every gun has its twin, and that an armed cog has its ballista.

## 0.43.0 (2026-12-09)
- **Ships**: four new starting points, Longship, Cog, Carrack and Galleon, laid out like the real ships. Each deck is a level of one scene, named as a deck (the quarterdeck and forecastle, the main deck, the gun deck, the hold), and the ship lies on open water.
  - **Longship**: one open deck, the rowers' sea chests along both sides, the mast amidships.
  - **Cog**: the master's cabin under the sterncastle with the helm above it, the open waist with its cargo hatch and capstan, the forepeak, and below them the hold and a galley.
  - **Carrack**: the great cabin and steerage aft under the quarterdeck, the waist, the galley under the forecastle; below, the officers' cabins, the crew's hammocks and the bosun's store; at the bottom the bread room, the hold and the cable tier.
  - **Galleon**: guns along both sides on the main deck and the gun deck, the ship's wheel on the quarterdeck, the great cabin and the wardroom aft, and deep in the hull the powder room, the brig, the hold and the cable tier.
- Ladders go down through hatches, each one under the hatch above it, and the masts stand through every deck. The hull curves to the bow and the stern, and the rooms fill its shape.
- In Simple mode a ship's Size step picks the ship (each kind comes with its own decks), and the scene is named after it.
- New art of the module's own, drawn for ships: a mast, a cannon on its carriage, a hammock, a ship's wheel, a capstan, a hatch grating and deck planking, with a **Ship** theme that uses them. Your own packs are used too when they have these.
- Fixed: some words could bring in the wrong art from a pack ("cannon" brought in cannonballs). A room's furniture can now leave out names like these.
- Ships sail: every deck carries the tokens on it (Mass Edit's Link Token, as Better Levels' Vehicle button sets it up), so moving the ship moves its crew. A token put down on a deck or climbing a ladder onto one is taken aboard too. Needs Baileywiki Mass Edit, and Link the building on.
- Sails over the open decks: a yard and its sail at every mast, bellied forward, the fighting top, the bowsprit, shrouds and stays; they fade when a token goes under them. A longship has its red and white striped sail.
- The ship sits in the water: its shadow under the hull, white water along its sides and a bow wave, on a tile that moves with the ship.
- Mountains and hills look like land, not see-through circles: the ground is shaded from a real height map, lit from the top left. In the mountains the hills rise to bare rock and snow-capped crags out in the country, easing down to gentle slopes where the town is built (no houses on peaks). A grand city's high ground climbs from a broken cliff face, with fallen rock at its foot, through pine slopes and rock to snow on the far heights; no ploughed fields high up.
- Zoom in on the map: turn the mouse wheel over the preview to zoom where it points, and drag with the right (or middle) button to move about, in the Map Builder and the Town and City Builder. Zoomed in on a town (2× and closer), the part in view is shown as it will be painted, roofs, roads, trees and all, instead of coloured blocks.
- Paint the land (Town and City Builder, Advanced, the paint tool): Woods, Clear ground, Hills, Mountains, Water and Marsh brushes, beside the quarters (or wards) brushes. Woods grow thick trees; clear ground has no trees or fields; hills roll (houses can stand on them); mountains rise to rock and snow; water makes a pond or lake with a muddy shore; marsh has wet ground, pools, reeds and a few willows. No houses are laid out in painted woods, mountains, water or marsh. In a grand city the land takes outside the city.
- Ground height (Town and City Builder, "Tokens follow the ground", on by default): a town or city scene keeps the height of its land, and a token walking up a hill, a mountain or a city's high ground rises with it (its elevation), and comes down again. The town itself stands at 0. A token flying above the ground, or on an upper floor, is left alone.
- `tools/check.mjs` checks ships too, towns and cities with painted land, and the ground's height: every deck's rooms furnished and joined, every ladder under a hatch.

## 0.42.0
- New size in the Town and City Builder: **Grand city**, for a city that should feel huge (about 2800 by 2100 feet, four times a City). It is laid out in wards, each with its own kind and a big name on the map: the Market Ward round a great square, the Castle Ward with the castle in its walled bailey, the Temple Ward round the great temple, noble, trades and poor wards, a Dock Ward on the water, the Cemetery Ward, and field wards inside the wall. Wide avenues run from each gate to the market (and down to the docks), streets along the edges of the wards, lanes and alleys between the blocks; the blocks are odd-shaped, with rounded corners. A river runs between the wards with several bridges; the wall follows the edge of the city, with towers and a gatehouse at each gate, and roads and fields outside.
- Grand cities are full: every block is lined with houses side by side, their fronts to the street, about a thousand roofs in a city, each with its own colour, light and shade and a chimney or two (flat roofs in the desert). Poor wards are packed tight, the trades and docks have work yards with crates, barrels and timber behind, the noble ward has a few great houses on lawns with trees, the market square is full of stalls round a well, and the cemetery has tombs among its graves.
- The important buildings of a grand city are real buildings with rooms: the castle keep in its bailey, the great temple in its close, and what Always has lists (temples, inns, town hall, guardhouses, storehouses, stables, smithies, apothecaries, workshops, manors in the noble ward), each named on the map with its door on a street. Click one to build it with its rooms inside, as in a town.
- Grand cities on the sea have a harbour: the shore follows the docks, a stone sea wall along the quays, wooden piers out into the water with ships tied up beside them, more ships at anchor, and a breakwater with a lighthouse at its end. On a bay the city wraps round its harbour, and bay cities are bigger than before.
- The land round a grand city: Cliffs puts a cliff along one side (the side away from the sea), so the city is squeezed between the sea and the cliff, with no wall along the cliff; most times the castle stands up on the high ground above it, with a road climbing to it. Mountains always have the cliff and the castle above, with rocks and pines. Woods, hills and marsh (pools and reeds) work too. In the desert the fields grow only near water, round an oasis when there is no river or sea, with palms; snow and mountains have pines, swamps willows.
- A grand city has up to six gates, and each road out is named on the map ("Salt Road", "North Road"... plain names, a road's way or what lies along it).
- The Town and City Builder has Simple and Advanced, as the building maker does (it remembers which). Simple asks only the size, the setting (inland, on a river, on the coast, round a bay, sea and cliffs, under a cliff) and the climate. Advanced has every setting.
- Advanced, for a grand city: Streets (winding, mixed, or planned with every ward ruled in a grid), How crowded (roomy with gardens and gaps, usual, or packed wall to wall), and Paint wards: brush a market, castle, temple, noble, trades, dock, poor, houses, cemetery or field ward over the city, and it is laid out again with your wards.
- Fixed: in a narrow harbour city the market ward could be made a dock ward, so the city had no market.
- Towns are drawn faster, most of all when redrawn after a change: a city's redraw takes under a second instead of over three, a town's about half a second instead of two. The towns are the same as before.
- Fixed: after drawing several towns in one session, redrawing the same seed could give a different town (a guardhouse or the monastery somewhere else, other fields). A redraw now always matches. Because of the fix, a walled town, a city or a grand city comes out different from earlier versions for the same seed; hamlets and villages are unchanged.
- A part of a grand city can be marked and built at full size to play in: walls round every house with a door on its street, the city wall open at its gates, and the picked buildings built in place with their floors as levels.
- Fixed: a dungeon with round rooms sometimes had a room sealed off, or its floor ran out past the walls, when two hallways met a round room at the same spot (about 6 in 100 such dungeons). Any hallway that seals a room, leaks or leaves a wall across a floor is now laid another way.
- Fixed: a cave level under a building now and then had a passage pinched shut where it left a cave (about 1 in 150).
- Fixed: the path out to a monastery's gate could run through a house outside the town.
- `tools/check.mjs` checks dungeons, buildings, towns and grand cities offline (sealed rooms, stray walls, doors onto streets, buildings on their own ground); GitHub runs it on every push.
- All the text is now in a language file (`lang/en.json`), so Map Builder can be translated: the windows, messages, room notes, and the names it writes on maps (wards, gates, roads, the kinds of building). Names on a map are in the language of the GM who makes it. Nothing looks different in English, and maps are the same as before for the same seed.
- The country round a town: a **watermill** on the river bank outside a river town, its wheel in the stream, a weir across the river above it and a track to the road; **farmsteads** out among the fields, each a farmhouse facing the road (a real building, to build with its rooms like any other) with a lane to the road, a barn across the farmyard beside it (a hay rick and a cart) and a fenced paddock of sheep or cattle behind; and on the coast a stone **harbour wall** out from the end of the quay, past the jetties and back along the shore, with a light at its end, so the boats lie in still water (towns and cities, some villages). Because of these, towns come out different from earlier versions for the same seed.
- How the map looks, in the town's Build step: **Market day** fills the market with stalls under striped awnings and a crowd, puts a fair round a village green, and people and carts along the main road; **Night** lays moonlight over the whole map, with lit windows, the inns' doors bright, lanterns on the market and at the gates, and the harbour light or lighthouse shining. Both work for grand cities too, and show in the preview.

## 0.41.0
- Towns are no longer square. Choose a shape, or let the size choose one: a crossroads (an oval town where two roads meet), a long street, houses round a big green, a planned grid, a ring town (rings of streets round the market, with streets out to the wall like the spokes of a wheel), or a hilltop with the castle on the hill and the market below it. The town wall follows the shape of the town.
- Every gate in a town wall has a gatehouse: a tower on each side and a roof over the passage. Walls turn with towers at the bends.
- The places that matter are named on the map with generic names: "Inn 2", "Town hall", "North gate", "Market", "Bridge", "Quay"... In Foundry they are text tags you can see at a glance; double-click one to rename it, or hide it. A tick box turns them off in the preview.
- Always has: in the town window, choose which important buildings every town gets and how many of each. Any kind of building can be chosen, your own kinds (made by hand or by an AI) as well. Each goes where it belongs: a temple or town hall on the market, a guardhouse or stables by a gate, an inn on the main street, a storehouse by the quay. The window says if one did not fit.
- Water: besides a river or a coast, a bay curving round the town, a lake beside it, or an island with bridges to the land. A river bends more, and sometimes a stream joins it.
- Climate: green land, desert (sand, palms, an oasis, clay roofs, fields only near water), snow (snow on the ground, the roofs and the pines, frozen ponds), swamp (pools, reeds, willows), tropical (palms, thatch) or mountains (rocks, pines, slate roofs, a cliff, hills). Land adds woods, hills, a cliff or marsh to any of them.
- Outskirts: outside the gates of a walled town, a suburb of houses, inns, smithies and stables along each road. A tannery by the water, a windmill out among the fields, the gallows beside the road in, and sometimes a monastery in its own walled close with a chapel, a dormitory and graves. Temples in town have a graveyard behind, and in a town or city some lanes are the street of one trade ("Smiths' Street").
- Town and city maps are bigger, with more country round the town for all of this; the towns themselves are the same size.
- New kinds of building: town hall, mayor's house / office, storehouse / granary, guardhouse and stables / livery, in towns and in the building wizard.
- Fixed: a few town buildings had their door on a back yard instead of the street.

## 0.40.1
- The Town and City Builder is now a window of its own, apart from the building wizard: a Town Builder button in the Scenes tab, a city button in the Tiles tools, and Make a town or city… opens it too. It goes in three steps of its own: Lay out (size, wall, water, New town), Change (pick buildings, paint quarters, mark a part, each explained) and Build (the town map, or the part at full size, each saying what it makes).
- The town maker is easier to use. The map now takes most of the window, with a toolbar above it like the room view's: Pick buildings, Paint quarters and Mark a part to play, each with its steps written out and its own buttons (brushes with their colours, brush size, Clear, Build this part, zoom). The left side is in three steps: lay out the town, change it on the map, build.
- Fixed: in Simple mode the town's map did not take clicks, so buildings could not be picked, quarters painted or a part marked.
- The release download is now named dungeondraft-map-builder.zip instead of module.zip, so unzipping it by hand makes a folder with the module's own name, which Foundry can update.

## 0.40.0
- Towns and cities: "Make a town or city…" on the first screen of Simple mode. A hamlet, village, town or city seen from above, laid out as real medieval towns were: a main street that widens into a cobbled market (or a crossroads with a green, in a village), long narrow plots along every street with the house on the street front and its garden or yard behind, back lanes along the plot ends, a temple on the market, inns, shops and smithies, and fields and woods round it. A town or city has a wall with round towers and a gate on every road.
  - Every house is a real Map Builder building, turned so its front door faces the street. Click buildings in the preview to build them with their rooms inside: each becomes a scene of its own with every floor, and a pin on the town map opens it.
  - Build the town map: the whole town as one light picture (no walls), its roofs painted as the buildings' own roofs. Or drag over the preview to mark a part (up to 120 by 120 squares) and build it at full size: one square is 5 feet, and every building has its outside walls and closed doors, as does the town wall.
  - In a part built at full size, the buildings picked are built in place: their floors become levels of the part's scene (Ground floor, Floor 2… and Roofs), their roofs fade as you go in, and you walk in from the street through the front door and up their stairs. The part stays in daylight. In a test part with an inn and a house, both stairs of the inn worked both ways and a token walked in through an open front door (a shut one stopped it).
  - From an upper floor of a building built in place you still see the street and the town round it below.
  - Streets are not ruler-straight: they jog a square or two now and then, more out in the country than inside a wall, and stay straight through the market and the crossing.
  - A city has a castle in one corner of its wall, as the castles of walled towns stood (Conwy, Caernarfon): its own curtain wall with towers shuts it off from the streets, a gatehouse faces into town, and a path leads across the bailey to the keep at the far end (three floors). A chapel, a smithy and workshops stand against the walls on either side, with a well in the bailey. The keep can be picked and built in place like any building; in a test, both its stairs worked both ways. In 20 test cities, all 20 had a castle and keep.
  - A river (Water: River): it runs through the town across the main road, away from the market, as towns grew at a crossing. One stone bridge carries the main road over it; the back lanes end at the water, plots back onto the bank, and the town wall stops at each bank with a tower on either side. In 80 test towns with a river (all four sizes), every one had its bridge, no house or lane was on the water or the bank, and every front door faced its street.
  - A coast (Water: Coast): the sea along the north or south side, as in the harbour towns of the time. A stone quay runs along the waterfront, lined with houses, with the streets running down to it and wooden jetties out into the water, boats tied up at them and more lying off. Outside the town the shore wanders, with a sandy beach. The town wall comes down to the water on either side, with a tower where it ends. A city's castle stands on the landward side. In 80 test towns on a coast (all four sizes), every one had its jetties, no house or street was in the sea, and every front door faced its street; in a full-size part, an inn on the waterfront built in place had both its stairs working.
  - Paint quarters by hand: a brush over the preview paints a market (a cobbled square as big as the patch), a rich quarter, a poor quarter or a park, and the town is laid out again when you let go. The painting is kept with the town. In test cities painted all over, a rich quarter had about a third fewer buildings at 8 rooms each, with manors among them, and a poor one a fifth more at 3 rooms each (4.4 unpainted). A park has a lawn and trees and no houses.
  - Fixed: an inn now and then had its front door away from the street. Its cellar changed where the doors went, and the town measured it without one. In 2,580 buildings in 60 test towns, every front door faces its street.
  - Everything in the town is drawn by the module itself; no pack art.
  - A building can now be flipped left to right or top to bottom (every floor, cellar and stair with it). The town uses this to face doors onto the street. In tests of 2,400 pairs of stairs in flipped buildings, every pair met.
- Make your own by hand: a second button beside Design with AI on the first screen of Simple mode. List the rooms of the ground floor and of the floors above, where each goes (by the front door, at the front, at the back, anywhere, or next to another room in the list) and which are big, the rooms a bigger building adds, the kind of building, its size and floors, and its look. It is saved as one of your starting points, and "Change its rooms" opens it again to edit. No AI and no new room types are needed.
  - In a house, the front door opens into the first room of the ground floor when it is "by the front door", as it does for the built-in buildings.
  - In 480 test levels made from four such lists (a bakery, a library, a barn, a fighting school), every room was reachable and every pair of stairs was in place, and in 118 of the 120 houses the front door opened into the first room (in one of the other two the training hall did not fit).
- Advanced mode: double-click a room to open it on its own. The preview zooms in on the room, and a panel gives its type, its shape (dungeons), Draw shape, Rearrange furniture and Lock, and the object tools (add, choose, turn, remove). Drag the yellow handle on a wall to move it:
  - In a house or building the rooms share their walls, so the whole wall moves: the room on the other side gives up or takes the space, and an outside wall moves the building's edge (a door to the outside in it moves too). The wall moves on every floor that shares the building's walls, so the floors stay lined up and the stairs still meet (the moves are kept with the building's settings, and used for every floor in the preview and the build; a new seed or other building settings drop them). A move is refused when, on any of those floors, a room would get under 3 squares across (a passage under 2), rooms would overlap or a sealed gap would open, and along the corner of an L-shaped room. Undo takes a move back on every floor.
  - A dungeon room grows or shrinks on its own, kept a square clear of the others.
  - In 260 test buildings of two to four levels, about 4,000 random wall moves (stairwells included) left every floor with the ground floor's outline, every pair of stairs meeting, and no new gaps or cut-off rooms.
  - In a test manor, 109 wall moves (every wall of every room, one square each way) all left no gaps, no stray walls and every room reachable; 43 more were refused. In a test dungeon, 94 resizes, all sound.
- No more sealed empty strips between rooms. A piece of a row of rooms too short to be a room of its own was left as an empty gap, shut in by walls, in about 1 in 15 buildings. Now it goes to the room beside it: the room grows by that strip, or takes it as a corner (as an L-shaped room does). In 2,520 test levels none are left (before, 168 had one).
- The front door opens into the room where business is done, so whoever keeps it sees who comes in. In an inn that is the common room; in a keep, the guard post; in a temple, the shrine (at the end opposite the altar); in a smithy, workshop or alchemist's shop, the shop itself; in a cottage, the living room. The door goes in that room's outside wall, on the street side where it can. If the room is shut in by other rooms, it trades places with one on the outside. The old way in at the end of the passage stays as a side door unless it is close by. Manors and towers keep their entrance hall.
  - An inn's common room has its bar on the wall facing the front door, or on a side wall when a door is in the way, with the fire on another wall. An inn of five rooms or more always has a great hall for its common room. In 57 test inns, common rooms with a bar went from 5 to 41 and with a fire from 27 to 37.
  - A shrine's altar stands at the far end from the door, with the benches facing it down the room; a nave with pillars keeps its benches inside them. A guard post has its weapon racks on the far wall. An alchemist's shop has a counter two squares in from the door, to one side of it.
- Buildings are less boxy, after how real houses were built (the medieval hall house, and houses added to over time):
  - A great hall: in a building of six rooms or more, often the main room (an inn's common room, a manor's dining hall, a keep's barracks, a temple's shrine) spans the whole depth of the building at one end, with no passage through it. The passage to the other rooms opens off its side.
  - The outside wall is no longer one straight line. Now and then a room is a square shallower (a notch, which the main roof runs over as a covered porch) or pushes out a square (a bay with its own small roof). The wall facing the passage stays in line.
  - A lean-to: about half of the bigger buildings get a small one-storey room against an outside wall (a store or larder), with its own roof. It is only on the ground floor.
  - Roofs: bays and lean-tos get small pitched roofs of their own instead of flat strips.
- L-shaped rooms: in about four houses in ten, a room reaches round the corner of the room beside it along the outside wall, as rooms grow round a closet, a chimney or a neighbour's corner in a real house. The wall steps round the corner and the door between the two goes in the longest straight stretch of wall they share. Both rooms keep their doors to the passage. The shape is the same on every floor, except that a washroom is always a plain room. Furniture is laid out over the whole room and kept off the corner it gave away; the room that gives a corner keeps a main part at least 4 squares across. Stairwells are never L-shaped.
- A stable room type, for a stable building or a template of your own: a manger at the head of each stall along a wall, a water trough, hay in a corner and saddles on their stands. The module now draws its own hay manger, water trough and saddle stand; with packs, it uses theirs (hay feeders, water troughs, saddle stands, horse saddles). Inns do not get one: a stable stood apart from the inn.
- Furniture is no longer kept off a wall because of a door on the other side of it. The space kept clear round a door was spilling through the wall into the next room. Rooms near a corner door get more against their walls; washrooms with a tub went to 150 in 150.
- Washrooms go where the pipes are. Upstairs, the washroom is picked first and sits over the kitchen or the washroom of the floor below, so the waste runs straight down (before, only 48 of 236 did; now all do). On the ground floor it goes beside the kitchen (one wet wall, one fire to heat the water).
- Washrooms are small rooms. A big room given to one is cut in two: a washroom three squares deep at the end over the pipes, and a room of its own (a bedroom or storage) with its own door. The new wall is only on that floor. Median washroom size went from 36 squares to 15.
- A washroom has one door, near the end of its wall, so it is never a room people walk through and there is a wall free for the tub. The tub tries every wall before giving up. Washrooms with a tub went from 42 in 99 to 149 in 150.
- Upstairs rooms left over are no longer made into larders (a larder belongs by the kitchen).
- Chimneys run up through every floor above the fire. Before, a fireplace, stove, oven or forge got a chimney on the roof, but the floors in between showed nothing where its flue passes. Now each of those floors shows a stone chimney breast against the wall, with walls round it so tokens and sight cannot pass through, and no furniture in it. Where a door, window or stairs on that floor is in the way, the breast moves up to a square along the wall, as a real flue can lean. In 240 test buildings, 263 of 269 such breasts fit; the other 6 are left out (the roof chimney stays).
- The same seed now always gives the same building. Before, a building's room types (and on some floors where the stairs went) could come out differently depending on what had been built before in the same session, so now and then the stairs on one floor did not meet the stairs on the next. Two places drew random numbers while sorting, and how often the sort asked for one could change from run to run. Each room or corner now gets its number once, before the sort. In 1,100 test levels built in different orders, none differ and every pair of stairs meets. Buildings from a given seed look different from 0.39.0.

## 0.39.0
- Thicker walls. Walls are now at least 0.3 of a square thick (before, a pack wall was drawn as thin as its picture, often about a tenth of a square). A thin pack wall is widened in step, so its stone or brick is not stretched. A new **Wall thickness** slider (in the Doors section, beside Wall shadows) sets the least thickness, from 0.1 to 0.4 of a square. Wall shadows are a little darker by default.
- Doors have a stone sill across the opening, between the stone posts, so an open door still reads as a doorway.
- Doors wider than about a square and a fifth (the mouth of a two wide hallway, a grand entrance) are double doors. Before, every door was single.
- Caves: the stairs now stay where the rock was cut away round them. Before, the stairs were placed a second time after the rough outline was made, and could land in uncut rock: in 400 cave stairs, 36 had rock less than half a square from a step or landing (one could not be stepped onto at the top). Now none do, and the nearest rock is 0.83 of a square away. Cave levels with a room cut off went from 2 in 300 to 1.

## 0.38.0
- Caves: every cave level, basements included, is now one cave with one rough outline. Before, a cave basement was cave rooms joined by straight hallways, and in about a third of them a room was cut off. The room the stairs come down into is roughened with the rest, with straight walls kept round the stairs and their landings.
- Caves: the rough edge can no longer pinch a passage shut. Every passage keeps a clear core about two thirds of a square wide.
- Round rooms in dungeons: a doorway that a corridor meets at a slant, or right beside another doorway, is now opened out too, stopping short of the other doorway. Where two corridors reach the same part of a round room, the side wall of one no longer runs across the other's floor.
- In tests of 300 cave levels and 200 other dungeons, compared with 0.36.0: cave levels with a room cut off went from 70 to 2, cave levels with a stray wall piece from 144 to 0 (most of those were the checker reading cave outlines wrong, now fixed), and round-room dungeons with a sealed room from 19 in 100 to 1.
- Better Levels: with Baileywiki Better Levels on, 0.37.0's floor surfaces drew grey square blocks over every level. The surfaces now mark only the floor of each level, and the map shows as it should.
- Design with AI: a new **Bundle size** choice. **Short** (the default, about 50,000 characters) fits one message of a free AI chat; **Medium** is about 120,000; **Everything** lists every object. All of your packs share the room, big packs getting more lines than small ones. With all 20 test packs, the bundle went from 363,000 characters to 49,000 (Short).
- Design with AI: packs whose names start the same (TC..., WFW...) are put in one style group when you have not set one, so the AI keeps to packs that belong together. The Style box shows the guess. Lines in the bundle are shorter (tags the name already says are left out).

## 0.37.0
- Wizard towers are round. A tower is one round room on every floor (study, library, workroom, bedroom, with a ritual room at the top), with:
  - furniture standing flat against the curved wall, and a rug or ritual circle in the middle;
  - windows spaced round the wall;
  - a spiral stair that moves a quarter of the way round on each floor, so no flight stands over the one below;
  - a front door, and a cone roof.
  For a square tower, set **Shape** in Advanced > Layout to **Rectangle**. **Round tower** there makes any type of building round.
- Chimneys only stand over a fireplace, forge, stove or oven. Before, a building with none got one anyway.
- Every level now has a floor: a Define Surface region over its rooms and hallways. Game systems that know about levels (dnd5e 6) and Baileywiki Better Levels use it to know where a token stands. Stair regions are named the way Better Levels names them ("Stair Ground floor ↔ Floor 2").
- Round rooms in dungeons: where a hallway met a round room off its middle, the doorway was a sliver and the rooms behind it looked sealed. Those doorways are now opened out along the curve to a full square (in 200 test dungeons, sealed-looking rooms went from 22 to 10 and sliver doorways from 77 to 39).
- Design with AI:
  - Furniture is chosen by size. A picture far bigger than its spot is no longer shrunk to a speck: a picture close to the spot's size is used, and a spot whose pictures are all far too big stays empty. The bundle now tells the AI how big each kind of spot is.
  - Big furniture (shelves, tables, coffins) stands square to the walls instead of at random angles.
  - A kind the AI left out borrows pictures from a similar kind (a runner from rugs, a chest from treasure, a candelabra from braziers), instead of leaving a bare floor.
  - A kit's rooms fit the house's rooms: the bundle asks for room sizes that fit (4 to 6 deep, 4 to 9 long), and an AI room needs one square less than it asks for.
  - Floors of the same type are no longer furnished identically.
  - A design for a tower (or spire, lighthouse, minaret) is round unless the answer says "footprint": "auto". Its own rooms are used floor by floor, with its grandest room (a summoning hall...) at the top.

## 0.36.0
Stairs redesigned from how real buildings are built (researched: Wikipedia "Staircase", historic house plans).
- Stairs run along a wall with the top step in a corner. The floor below shows the flight with a handrail; the floor above shows the opening, railed off. Railings are walls that stop movement but not sight, so a token steps on only at the bottom step going up or the top step going down, and comes off at the other end.
- Every flight has a landing at the bottom and at the top: nothing is placed on it, and a door that would open onto it moves along its wall (or, if it cannot, becomes a plain opening).
- Stair type by building: a ladder through a hatch (cottage, smithy), a spiral stair (tower, keep), an L-shaped stair turning on a corner landing (inn), a carpeted grand stair and U-shaped back stairs (manor), a straight flight elsewhere. Change it with **Stairs** in Advanced > Levels. New built-in art for each.
- The stairwell is off the entrance hall, near the front door.
- Caves and round rooms: stairs stand square to the grid, and the rock is cut back around them and their landings.
- Two flights in one small space (towers, caves) no longer put a landing on the other flight or in a doorway.
- Round and angled rooms: a door that missed the room's outline no longer leaves a gap to the outside; the room now reaches out to the door.
- Your packs: built-in art is now the same size as your packs' objects (it is drawn at 160 px a square, packs at 256). Stair pictures drawn the other way round from their spot are turned to fit (pack profile "Stairs turn": Automatic). A stepladder, bunk ladder, car hatchback or map label is no longer taken for a ladder or hatch.
- Block buildings (Advanced > Layout) with several floors: the floors above share the ground floor's walls, so the stairs meet. Before, the flight going up and the one coming down were in different rooms.
- Windows: houses and block buildings get windows in their outside walls, on the ground floor and above (never underground). Few puts one window in each room, Some one in each outside wall (more in long walls), Many about every other square. Choose None, Few, Some (the default) or Many in Simple (Size step), in Advanced > Levels, or in an AI design's answer. Windows are Foundry window walls: they block movement, and a token right at one sees and lights through it, but not from further back. They are kept clear of doors, stairs and tall furniture such as shelves and fireplaces.
- Lights: only things that give light become lights. Before, every object from a pack whose folder is called "Sci-Fi..." lit up (workbenches, plants, puddles). Fluorescent lights, spotlights and light panels now give light.
- Design with AI:
  - The bundle shows a few of every kind of furniture from a big pack (tables, beds, torches, forges...). Before, a pack with thousands of objects was cut off in the order of its own folders, so the AI never saw its furniture. Tags every object in a pack shares are left out, which makes bundles 10 to 30% smaller.
  - Clearer rules for the AI: what counts as a name, when to leave out walls, floors or stairs, and how a kit's room lists work.
  - The import accepts answers with comments or trailing commas, and names pasted with "(x2 variants)" or [tags]. It says when a size, floor count or roof was not possible and what it used instead.
  - A kit that lists the stairwell no longer gets a second stairwell with stairs that lead nowhere (the module places the stairwell itself).
- Building wizard: your own starting points have a trash button. "Tavern over a dungeon" is gone (build a tavern with levels underneath instead).

## 0.35.3
- Stairs: a token that takes the stairs now always comes off at the other end of the flight from where it stepped on, going up or going down. Before, going up from the room side left it about half a square from where it started, so it looked as if it had not moved. Tested both ways in Foundry 14.371.
- The "Map Builder stairs:" lines in the browser console are gone.

## 0.35.2
- Chimneys: a chimney stack runs up through the floors above it, so nothing (such as a chest) is placed where it passes on those floors.

## 0.35.1
- Stairs: after a token changes floor the module now waits for the move to finish before placing it at the end of the flight, so the rest of a dragged path cannot undo it. It writes a line starting "Map Builder stairs:" to the browser console each time (where the token arrived, where it was put, the flight's direction), to help find out what is going wrong.

## 0.35.0
- Stairs: a flight between two floors is now one straight flight. Going down, the token lands at the far end of the flight (the end against the wall) on the floor below; going up, it lands at the top. The flight drawn on the lower floor is turned around to match, so it rises out of the wall toward the room. (Foundry keeps a token's x and y when it changes level, so the module now moves it along the flight after the level change.) The stair regions remember which way their flight runs.
- Chimneys: a roof now always gets at least one chimney. Chimneys also count fireplaces, forges, stoves and ovens on the upper floors, not only the ground floor. When a building has none at all, one is put over the back wall of its biggest room. Chimneys only show when the building has a roof (Roof in the wizard or Advanced) and "Chimneys" is on.
- Pack files: building no longer asks for the same pack file again and again. The module now asks once for every pack whose objects have not been copied into Foundry yet, tells you which pack it is, and if a file is not chosen it offers to build without that pack's objects (or stops with a clear message if the floors or walls need it).

## 0.34.0
- Stairs now work the way Foundry v14 itself (and Better Levels) does them: one region per staircase, listed on both levels it joins, with an elevation band from the lower floor to the upper floor and a Change Level behavior. Before, each flight was a separate one-level region with no destination, which would not have moved anyone. Found by reading the Baileywiki Better Levels code. If this Foundry has no Change Level behavior, the old teleport stairs are still used. Half-made stairs are removed if Foundry refuses part of them.
- Mass Edit presets: before saving a building the module now asks Mass Edit to prepare the preset index for its working compendium (Baileywiki's own content module does the same), in case the new preset was not being listed. The building shows in the Preset Browser's main list; the EXTERNAL section is for presets from other compendiums and folders of images, not for presets saved in your world.

## 0.33.0
- Fixed the white glow around the roof. The soft shadow under the eaves was being drawn in white instead of black. It is now a dark, soft shadow. Rebuild the roof (build the building again) to see it.
- Chimneys: roofs get a chimney stack (brick on clay tile, stone on the others, with a dark flue and a shadow) over every fireplace, forge, stove and oven, at most five and never two close together. Switch them off with "Chimneys" under Roof in Simple, or "Chimneys over fireplaces" next to the roof material in Advanced.
- Simple: the "Level shown in the preview" buttons are now at the top of the Size and Look steps instead of the bottom.
- Packs & AI: Download .txt now uses Foundry's own save function (the plain download link did nothing in some setups). There is also a "Show text" button that shows the whole bundle in a box you can select and copy, and pressing "Check and import" with an empty box now says to paste the answer first.

## 0.32.0
- New room types can be made from data. A "kit" holds its own furniture kinds, its own room types (a name, a smallest size, a line of story and a short list of steps such as "beds along the long walls, one gurney against a short wall, wall lights") and which rooms the building has on each floor. The AI answer (Packs & AI) can now include a kit, so a "sci-fi hospital" gets wards, laboratories and a reception instead of the nearest built-in rooms. Kits are saved inside the theme and loaded with it. The bundle for the AI explains the format. Everything in a kit is checked and trimmed when imported.
- Lights: torches, wall lights, braziers, candelabras, fireplaces, forges and lamps now become real Foundry lights (warm and flickering for fire, cool and steady for sci-fi lights and screens), and the scene is darkened so they matter. The Build tab (and the last step of Simple) has an "Add lights" switch.
- GM notes: each building gets a Journal with a page for every room (what it is for, what stands in it, its doors including locked and secret ones, and its stairs) and a pin on every room that opens that page. Players do not see them. Switch off with "Add GM notes".
- Reroll and lock: select a room and press Lock to keep it as it is. The Fill tab has "Furniture in unlocked rooms" (new furniture everywhere else, same walls and doors) and, for dungeons and caves, "Furniture and room types". Locked rooms show a padlock on the preview. On a basement or an upper floor, the Levels tab has "Reroll this level's layout", which changes only that level (levels based on it follow, and the stairs are lined up again).

## 0.31.0
- Design from your own asset packs with an AI. New "Packs & AI" tab in Advanced, and a "Design with AI…" entry at the top of the starting-point list in Simple. Describe the building (for example "sci-fi horror hospital"), pick which of your packs to use, and Copy bundle (or Download .txt). The bundle is one text: instructions for the AI, the module's room and furniture vocabulary, your pack profiles and the NAMES of your assets (no pictures). Paste it into any AI, paste its JSON answer back and press "Check and import".
- The import checks every name against your real packs (exact name first, then closest name), leaves out anything it cannot find, shows a report, and makes a theme plus a starting point card (size, floors, basements, roof and roof material come from the answer). Known limit: the AI can only choose among the building types and room types the module already has, and rename the theme.
- Pack profiles: for each pack you set a quality rank (1 to 5), top-down or angled, drawn-in shadows, a style group and a stairs turn. The AI is asked to prefer high ranks and one style, and the import will not mix the best pack with a much lower-ranked one inside the same kind of spot. Profiles are saved in the data folder, so every world shares them.
- Stairs from another pack: when the picture is close to the shape the layout reserved (within 1.6 times) it is stretched to fit, otherwise it is fitted inside; "Stairs turn" rotates stairs that are drawn running the other way.

## 0.30.0
- Simple mode restyled after the DC20 character creation wizard: a title bar, a strip of icon tabs for the four steps (Start, Size, Look, Build), a list of starting points on the left with a big description pane on the right, stepper boxes for floors and levels, tile buttons for size, roof and theme, and wide Back / Next buttons at the bottom. The preview stays on the right. Starting points are chosen with Next (nothing is rebuilt while you browse the list).
- Starting points now list the rooms they will have, and your own saved starting points can be deleted from the list.

## 0.29.0
- Simple mode is now a four-step guided screen: 1. pick a starting point, 2. size and levels, 3. look (with a New building button), 4. build. Advanced mode stays the full editor with tabs, and "Fine-tune it in Advanced" moves the same building across without losing anything.
- Starting points (each one sets the rooms, floors, roof and look of every level): Tavern, Tavern over a dungeon, Cottage, Manor, Smithy, Alchemist's shop, Temple, Keep, Wizard tower, Dungeon, Deep dungeon, Cave system. New building types behind them: Cottage, Smithy, Alchemist's shop, Wizard tower. In Advanced, Build tab, "Save as my starting point" adds your own card to the first screen.
- Many more levels: up to 12 floors above ground (a tower) and up to 10 levels underneath, in Simple and Advanced. Underground levels can be rooms and hallways or caves, and each level gets its own look.
- Stairs now line up on every level of a stack: a flight stands in the same place on the floor below and the floor above (houses and towers as well as dungeons). Stairwells for floors with flights both up and down are chosen big enough, and a flight that has no room in the stairwell is moved to a wall of the biggest room instead of being left out.

## 0.28.0
- Levels can be based on another level. On every level above or below the ground floor, the Levels tab has "Based on": pick a level, then choose Fit inside its outline (a basement stays under the house), Copy its rooms and walls (same walls, different insides) and Line up the stairs. A basement under a house or block building now fits inside the building by default, and its stair room is bigger so the door is not right beside the stairs.
- Roof: one big gable per wing of the building (main roof plus one or two crossing wings) instead of one per room, with quieter shingle lines.
- Simple mode is now one short panel: what to build, size, floors, basement, roof, theme, then New building and Build. Advanced mode has tabs: Layout, Levels, Doors, Look, Fill, Build.
- Mass Edit: after a building is added, the Preset Browser opens on Tiles with the building searched. The browser only lists one type at a time and can be locked to one type (the lock icon); the building is a Tile preset in the main list, not under External.

## 0.27.1
- Doors tool: the Wall brush now also removes doorways that belong to hallways and corridors. It removes that connection (the corridor and its doors) when every room can still be reached another way, and says so; if walling it up would cut rooms off, it tells you and leaves it.

## 0.27.0
- Fixed: a dungeon (or any bigger) basement was cut off at the edge of the scene. The scene now fits the biggest level.
- Stairs now line up between levels: on a dungeon or cave level the stairs stand exactly where the stairs of the level next to it (toward the ground floor) stand, in a stair room made for them. Levels built as House or Block layouts are not aligned yet.
- Roof redrawn: pitched gables with a lit and a shaded slope, courses of shingles along the ridge and a ridge cap, in slate, clay, thatch or shake.
- Small buildings: ask for 2-6 rooms and you get about that many. New shapes: One row of rooms, Small L; block buildings get a corner cut away and different proportions, so they are no longer always square.
- Simple and Advanced modes in the builder window. Simple shows size (Small to Huge), layout, building type, shape, floors, basements and roof; Advanced shows every setting.
- Adding a building to Mass Edit's presets now checks that it worked and says why if it did not (see the Preset Browser, Tile type).

## 0.26.1
- Baileywiki Mass Edit (when enabled): every building is linked with Mass Edit's Linker. The floor pieces and the roof are two-way linked, walls, props, secret-door tiles and stair regions only receive. Moving the building (any floor piece) moves everything; moving or deleting a prop, wall or door leaves the building where it is. Deleting a floor piece deletes the building.
- Every finished building is added to Mass Edit's preset browser (tagged "building"), levels included, so it can be dropped into any scene. Untick "Link the building and add it to Mass Edit presets" to skip both.

## 0.26.0
- Multi-level buildings are now ONE scene using Foundry's own Scene Levels: every floor and basement is a level, stairs are Change Level regions (falls back to teleport regions if Foundry refuses). Turn on "One scene per level" for the old way. Baileywiki Better Levels and Mass Edit are recommended, not required.
- Roof level: tick "Roof level" and pick slate, clay, thatch or wooden shakes. The roof is its own level above the building and fades when someone is under it.
- Hallways can be made wider (up to 4 squares) or narrower: click a corridor in the Corridors tool.
- Sacks, hay and other loose props no longer poke into walls. Size variation stays inside the space a prop was given.
- The level buttons wrap instead of running off the window.
- Cave entrance is now one asset (the arch and rocks variants are gone): a ring of grey boulders with a soft darkness inside that fades toward the opening and stays within the rocks.
- Statue knight holds its sword point-down in both hands.
- Bedroll renamed "Sleeping roll" so beds in buildings are real beds.

## 0.25.0
- Every level now has its own layout and type: pick House, Building, Dungeon or Cave per floor/basement, then its theme. A cave basement under a tavern no longer turns the tavern into a cave.
- Cave entrance redrawn as arches of grey boulders (three variants). Cave pit removed.
- Stairs art has no arrows. Stacks of levels get stairs up/down on every level, for any layout.
- Redrawn props: bed (longer), bar counter, long table, locker, wardrobe (top-down), wine rack, stove, throne, treasure pile, well (no rings), rope coil, hay pile, fruit bowl, bread basket, apple crate, herb rack, cage (no bone), ladder hatch (top-down), statue.
- New: statue knight, gargoyle, lion; potted plant, fern and flowers (plants inside buildings are now potted).
- Many props vary in size from room to room.

## 0.24.0
- Caves: new Cave entrance art (a rock mouth opening into the dark) replaces the hole.
- Stairs: new Stairs up and Stairs down art (up = lighter treads and an arrow toward the wall, down = treads sinking into the dark). Stairwells and basement stairs pick the right one. New Ladder hatch art.
- Multi-level buildings: Basements (0-2) under a House. Basements are a Dungeon (or Cave) as big as the building, with their own stairs up; the ground floor stairwell gets stairs down. Level tabs run from Basement to the top floor, and building makes one scene per level.
- Shadows are stronger (default raised, slider goes to 2).
- Locked doors: rooms that would be kept shut (storage, armory, treasure, prison, torture, alchemist, ritual, war room) have all their ordinary doors locked if one is.
- 13 new props: bread basket, cheese wheel, meat pie, cutting board, plates, apple crate, brick oven, herb rack, spit roast. Kitchens and pantries use them (oven by the hearth, herbs on the wall, food on the tables, a spit in big kitchens).
- Fixed: loading a theme with saved door settings no longer fails.

## 0.23.0
- Caves: the entrance is now a hole in the floor (Cave pit) instead of stairs. New stalagmite spire, cluster and group art for caves.
- Wall torches are never hung over furniture (bookcases, beds, shelves) and reserve their spot so nothing is put under them later.
- More natural rooms: sacks and odds and ends lie in loose heaps at random angles, chairs and crates sit slightly off square, tables carry mugs, bottles, fruit and books. Rooms get more small household items (rope, broom, pot, hay, floor lantern). 12 new props.
- Wall shadows: soft shadows on the floor along every wall (slider in the doors section, 0 turns them off). Shadows stop at door frames; closed secret doors still count as wall so they stay hidden.
- Multi-floor houses: set Floors (1-4) for the House layout. Every floor has the same walls and halls, a stairwell room in the same place with a flight up and a flight down, and different rooms per floor (bedrooms upstairs). Building makes one scene per floor and links the stairs with teleport regions (untested in Foundry; if refused you get a warning).
- House layout no longer puts random stairs in halls.

## 0.22.0
- New layout: House. A hallway (or several, for L, T and U shaped buildings) with rooms off it, one door from the hall into each room, openings where halls meet, an entrance from outside and a back door from the kitchen. Pick the shape and the building type (inn, manor, keep, temple, workshop) in the Layout section.
- Rooms are chosen to make sense together: the kitchen next to the dining room or tavern, a pantry next to the kitchen, bedrooms and bathrooms at the back, a guard post by the door in a keep. No room is left without a purpose. Hover a room number to see what it is for.
- The old layout is now called Block (rooms share walls, no hallways).
- Doors off a house hallway are not secret unless you tick "Secret doors in hallways too"; the entrance is never secret.
- Furnishing with a reason: taverns have a bar with barrels and a wine rack behind it and stools in front; storage has crates stacked in blocks, rows of barrels and sacks piled together instead of scattered; kitchens have a stove or hearth, a chopping block and a work table; every room gets a few small touches so none is bare.
- New room types: hallway, entrance hall, parlor, study, pantry, shared bedroom, washroom, war room, weaver's workshop.
- 15 new props: writing desk, sofa, wardrobe, bath tub, bar counter, stove, butcher block, loom, map table, chess table, wine rack, wash basin, hall runner, cave steps and cave pit.
- Caves use rough rock steps instead of clean stone stairs.

## 0.21.0
- Buildings: the map is cropped to the building plus a small margin, so the preview and the scene are no longer mostly empty grid.
- Rooms are furnished toward the middle: central tables, pillars, statues, work islands and aisles instead of everything against the walls. Tables are staggered and some are turned.
- New room types: Dining hall / banquet (long tables), Training hall (dummies, racks, armor stands), Ritual chamber (circle, candelabras, altar).
- New props: long table, training dummy, lectern, globe, ritual circle, candelabra, armor stand.
- Existing types reworked: armory, treasury, library, alchemist, smithy, prison, statue hall, crypt, shrine, throne room, fountain court.

## 0.20.0
- New Layout setting: Dungeon (rooms and hallways, as before) or Building. A building is one block of rooms that share walls, cut up like a floor plan, with doors in the shared walls and no hallways. Every room can be reached, Loops adds extra doors, and every door can be secret. Room shapes and Corridor shapes are hidden in building mode.

## 0.19.4
- "Secret doors in hallways too" ticks itself above 15% Secret but can now be unticked (and stays as you set it).
- Hovering a room's number in the preview shows its type, size and shape.

## 0.19.3
- A Secret % above 15 always counts hallway doors too, even when the value was already saved from before (the box shows as ticked).

## 0.19.2
- Setting Secret % above 15 now turns on "Secret doors in hallways too" by itself, so 100% really makes every door secret.

## 0.19.1
- Room types now work in round, cut-corner, cross and L shaped rooms: the room is furnished inside the biggest plain rectangle that fits in it (no wall lights there, since the outline is not straight). A room that is too small for the chosen type says so instead of silently doing nothing.
- "Secret doors in hallways too" option. Random secret doors normally only go between rooms that share a wall, so Secret % did nothing in layouts without any. The Doors section now says how many such doors the layout has, and the option lets any door be secret.

## 0.19.0
- New Doors tool. Pick Door, Locked, Secret, Archway, Opening or Wall, then click a doorway to change it, or click a wall to add one (a preview shows what you will get). Shift-click a doorway to step through the kinds. Doorways are outlined on the map and hovering shows what a click will do. No more pop-up menus.
- "All doors" list in the Doors section: every door by the rooms it joins, with a drop-down for its kind. Hovering a row lights the door up on the map.
- Room type: pick a room (Fill & edit points) and choose its type from "Room type" next to the map, or under "Fill the rooms". The room is laid out again for that type. "Shuffle layout" keeps the type and tries a new arrangement.
- Furniture you walk up to (chests, shelves, racks, cages, altars, forges, fireplaces) keeps a clear space in front, so a pillar can no longer stand in front of a chest.
- Plants only appear in themes where they fit (tavern, library, temple), not in dungeons or crypts.

## 0.18.0
- The map is now cut into one tile per room and one per hallway instead of a grid of 1000 px pieces, so moving or swapping a room is a single tile. Tiles overlap by 2 px, so no hairline seams show between them. Cave maps are still cut into large pieces.
- The map is painted at up to twice the grid resolution (capped for big maps) and shown scaled down, so it stays sharp when zoomed in.
- Floor patterns now shift by whole squares, so floor lines continue from a room into its hallway (no more mismatched patches).
- Wall textures are fixed to the map, so overlapping wall pieces agree. New brick wall: two even courses, so it reads the same on every wall.
- Doors that touch (the mouth of a two wide hallway) become one wide door.
- 13 new props: cauldron, anvil, forge, well, fountain, statue, cage, torture table, throne, workbench, brazier, alchemy table, fireplace.
- 6 new room purposes: alchemist's lab, smithy, fountain court, torture chamber, guard post, statue hall. Taverns, libraries, storerooms, kitchens, prisons and throne rooms have new layouts too (bars, free-standing stacks, shelving in rows, fireplaces, cages, thrones). A purpose is less likely to repeat in the same map.

## 0.17.0
- Room purposes: every rectangular room gets a purpose (barracks, library, crypt, tavern, kitchen, bedroom, armory, prison, shrine, treasure, storage, throne room) and its furniture is laid out to suit it: beds in rows, tables with chairs around them, coffins in lines, pillars either side of a rug. Set the mix for the whole map (or pick a theme) or choose a purpose for one room under "Fill the rooms".
- Furniture from purposes is listed in its own group in "Fill the rooms", so each role (beds, tables, shelves...) can be given other objects.
- Rooms can now sit side by side and share a wall and a door, so not every pair of rooms needs a hallway.
- Secret doors only appear between rooms that share a wall (no more hallways ending at a blank wall). They are no longer animated: a tile cut from the map's own wall covers the gap and is hidden when the door is opened.

## 0.16.0
- **Secret doors** are now cut out of the map's own wall (the same pixels), so a closed one cannot be told from the wall around it.
- **Torches** are fixed to the wall (a new torch picture that hangs off the wall edge) and are bigger. In corridors they go on the corridor wall, never on the floor.
- **Placing objects**: crates, tables, beds, chests and the like always sit square to the room; bones, rubble and plants lie at any angle; chairs turn to face the middle of the room. No more crooked jitter on wall objects.
- **Stairs**: 5 new kinds (narrow, wide, descending into darkness, wood, spiral), a sensible size (1 or 2 squares wide, 1.5 deep), each theme picks its own, and nothing is placed next to them.
- Two doors in the same wall between the same two rooms, a few squares apart, are now one door.
- Cave dungeons: wall objects sit against the real cave wall; no corner objects.

## 0.15.1
- Top-down fixes: no handle dot on the wood and iron doors, cabinet and locker redrawn as seen from above (no knobs), chest has a small iron hasp instead of a gold plate.

## 0.15.0
- 12 new props: stalagmite, stalagmite cluster, boulder, crystals (blue and purple), puddle, moss, cobweb, campfire, bedroll, ore rock, treasure pile. The Cave theme uses them.

## 0.14.0
- Redrawn, shaded props: chair, stool, bed, chest, torch, candle, rug, sack, urn, pillar, altar, bucket, bones, skull, rubble, stairs.
- Four new plant variants: fern, bush, flowers, mushrooms (and a nicer leafy plant). Themes pick between them.

## 0.13.1
- New **Rock wall** (rough natural stone, no bricks), used by the Cave theme.

## 0.13.0
- Cave-only dungeons (Cave rooms) are now built as one cave: the whole floor is a single shape with a single rough outline wall. No more straight leftover walls, square corridor bits, gaps or sealed rooms, and no doors.

## 0.12.0
- **Cave only** now makes every room a cave (rooms are at least 6 wide so they have room to be rock-like), not just some of them.
- A cave passage that causes trouble is re-rolled up to twice before it falls back to a plain bend, so fewer passages end up straight.
- Doors: "Remove all doors" and "Bring doors back" buttons in the Doors section on the left, and a "No doors" button above the map.
- Removed the corridor width setting from the left panel (corridors are 1 square wide).

## 0.11.1
- Cave passages no longer leave stray wall pieces inside floors or seal rooms off. If a cave passage would cause that, that one passage is drawn as a plain bend instead (about 1 in 10).

## 0.11.0
- Cave passages are smoother and look like rock instead of a zigzag.
- Picking **Cave only** room shapes now also picks cave passages. The Corridor shapes dropdown sits right under Corridors in the left panel (the one above the map is gone).
- Doors: cave rooms and passages have **no doors** (plain openings). Click any door to change it or remove it (plain opening). Click a wall between two rooms, or a room and a corridor, to add a door, archway or opening there. New door state: plain opening (no door, no frame).

## 0.10.1
- New **Corridor shapes** setting in the Layout panel (left side): Mixed, Match the rooms (cave rooms get cave passages), One bend, Two bends, Diagonal steps, Winding cave. It changes every corridor at once without making a new layout, and new layouts use it too. Hand-drawn corridors are replaced when you change it.

## 0.10.0
- **Cave passages are now real caves**: the hallway outline is rough and wobbly (walls and floor follow the same crooked edge), not just a bendy straight corridor. Corridors tool > "Set every corridor to…" > Winding cave passage, or one corridor at a time from its popup.
- Walls on round, octagon and other slanted rooms are drawn as one band with clean mitred corners (no more pieces poking out).
- Secret doors: the door picture Foundry shows is now cut from this map's own wall, and the wall at both ends of the door is painted, so a closed secret door blends in.

## 0.9.0
- Removed the dark patch under doors.
- Curved and slanted walls are drawn as one even band instead of jagged pieces.
- Secret doors now look exactly like wall on the map (animated ones use a stone-wall door picture).
- Draw your own corridors: in the Corridors tool click a corridor, then **Edit its shape**. Drag bends, click the corridor to add one, move where it enters a room. "Set every corridor to…" replaces the old Corridor shapes setting.
- Edit the objects of one room: zoomed view where you drag, turn, change, add and remove objects. Moving a generated object makes it your own object. Undo now covers object changes.
- Object pictures in the preview keep their real proportions.

## 0.8.0
- Shape editor is zoomed in on the room you are editing, with bigger handles and a fit/zoom control for the preview.
- New corridor shape: **Winding cave passage**. Twisting, uneven passages that open straight into rooms (no door). Choose it in Corridor shapes, or per corridor with the "Make it" buttons.

## 0.7.0
- Real circles: round rooms are true circles with smooth walls. Cut-corner, cross, L and cave rooms also have exact outlines (diagonal walls, no stair-steps). Walls, doors, floors and object points follow the outline.
- Draw your own room shape: in the Rooms tool, select a room and press **Draw shape**. Drag points, click a line to add a point, Delete removes the selected point.
- Doors are smaller and sit in a stone frame; the animated door picture is thinner. Foundry's door animation now opens onto floor instead of leaving a painted wall behind it (secret doors included when animated).
- Fixed black patches in the built-in art (stone wall strip and the dark planks floor).
- Built-in themes use the same floor for rooms and corridors.

## 0.6.0
- Fixed the object points in the editor preview being drawn in the wrong place (all piled in the top-left corner), and a stray "null" in the toolbar.
- Room shapes: round, cut corners, cross, L shape and cave, as well as rectangles. Choose "Room shapes" in the layout settings, or select a room in the Rooms tool and change its shape (and turn it). Walls, doors, floors, object points and the painted map all follow the shape.
- Corridor shapes: one bend, two bends (Z) and diagonal steps. Choose them in the layout settings, or change a single corridor from its popup in the Corridors tool.
- Animated doors: the scene's doors use Foundry's own door animation (swing, slide, swivel, ascend or descend), door pictures that come with this module (wood, iron-banded for locked, stone for secret) and a door sound. Turn it off under Doors to paint the doors into the map as before.

## 0.5.0
- Edit the layout by hand. New tool bar above the preview: **Rooms** (drag a room to move it, drag its yellow handles to resize, Add room, Delete room), **Corridors** (click two rooms to connect or disconnect them; click a corridor to flip its bend, move its ends or remove it), **Add object**, and **Undo** (Ctrl+Z).
- New door art: wooden doors with posts, hinges and a handle, iron bands and a padlock for locked doors, a dashed "S" for secret doors, and a new **open archway** type (no wall, no door). Click a door in the preview to cycle its type.
- Hover any coloured point or door in the preview for a popup that explains what it is and what it will get. A colour legend sits under the preview.
- Click a point to choose its own object, leave it empty, go back to the normal choice, or remove it. Add your own objects anywhere (hold Shift for fine placement) and turn or remove them.
- The same seed always gives the same dungeon, and points and doors keep their choices when you edit the layout.

## 0.4.5
- Correctly fixed the painted map and objects being shifted up and left. In Foundry v14 a tile's x,y is where its anchor sits (the middle by default). Tiles are now created with `texture.anchorX/anchorY = 0.5` and their centre as x,y. (0.4.4 set the wrong field.)

## 0.4.4
- Fixed the painted map and the objects being shifted up and left of the walls. Tiles are now created with their anchor at the top-left corner, so they sit exactly where the layout says (Foundry v14 can otherwise treat the position as the tile centre).

## 0.4.3
- After creating the scene, the builder checks that Foundry kept the full map size, sets it again if not, and warns with the real numbers if it still differs.

## 0.4.2
- Themes are now only the built-in ones made from the included art. A look made from your own packs is saved with **Save as my theme…** and listed under "My themes".
- The painted map is cut into 1000 px pieces (was 2000) for graphics drivers with small texture limits.

## 0.4.1
- Fixed big maps showing floors and walls only in the top-left corner on some computers. The painted map is now cut into locked tiles of at most 2000 px, so graphics drivers with a 2048 px texture limit show all of it.

## 0.4.0
- Ships its own starter art ("Map Builder Basics", made for this module, MIT): 9 floors, 4 wall strips and 26 simple top-down objects. It shows up in every picker next to your own packs and needs no pack file.
- New **Themes** presets (Dungeon, Crypt, Tavern, Library, Barracks, Storage, Cave, Temple) that set room floor, corridor floor, walls and objects in one click.
- Pick **Edit: one room / one corridor** (or click it in the preview) to give it its own floor and walls, from any pack. Presets apply to whatever is selected there.
- The preview now shows the chosen floors.

## 0.3.0

- Presets. Seven built-in presets (Tavern, Crypt / Tomb, Library / Study, Barracks, Storage / Warehouse, Sci-fi lab, Prison / Cells) fill every kind of spot with objects found by name in the packs you have imported, so they work with any pack.
- Save your own presets: the objects for each kind of spot, plus floors, walls and door settings. They are stored in your data folder next to your packs, so every world can use them.

## 0.2.0

- Each kind of spot can have several objects. Each spot gets one of them, so a wall can mix shelves, crates and barrels.
- Doors: set the share of locked and secret doors, then click a door in the preview to change it (normal, locked, secret). Locked doors are drawn in red with a lock. Secret doors are drawn as wall and are real Foundry secret doors.
- Stairs: a new kind of spot (set how many in the layout settings). Pick a stairs object for it.
- The painted map is now a locked tile at the bottom of the scene instead of the scene background.

## 0.1.3

- Requires Dungeondraft Asset Tiles 1.1.6 (fixes the pack file window).

## 0.1.2

- Building asks for the needed pack files once, in one window, instead of once per pack. Requires Dungeondraft Asset Tiles 1.1.6.

## 0.1.1

- Fixes the painted floors and walls not showing up in Foundry V14. V14 keeps the scene background on the scene's level, so the image is now set there.

## 0.1.0

First version. Requires Foundry V14 and Dungeondraft Asset Tiles 1.1.0 or newer.

- Generates a seeded layout of rooms and corridors, with doors where corridors meet rooms.
- Paints floors and walls from your Dungeondraft packs into one background image, and creates real Foundry walls and doors.
- Marks spots for props (along walls, corners, room centres, scattered, corridors). You pick an object for each kind of spot, for all rooms or for a single room, and it is placed as tiles.
