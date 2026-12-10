# Dungeondraft Map Builder

**Version 0.46.0** · Foundry VTT V14

A Foundry VTT module that builds dungeons, caves and buildings for you: the layout, floors, walls, doors, stairs, furniture, lights and roof, using the module's own art and your Dungeondraft asset packs. A building with several floors and basements becomes one scene with Foundry's own Scene Levels.

Requires Foundry V14 and [Dungeondraft Asset Tiles](https://github.com/tylerzmcgrew/dungeondraft-tiles) 1.1.6 or newer. Your own packs are optional: the module ships its own starter art. Recommended: Baileywiki Better Levels and Baileywiki Mass Edit.

## Installation

In Foundry, go to **Add-on Modules → Install Module** and paste this into **Manifest URL**:

```
https://github.com/tylerzmcgrew/dungeondraft-map-builder/releases/latest/download/module.json
```

Or download `dungeondraft-map-builder.zip` from the [latest release](https://github.com/tylerzmcgrew/dungeondraft-map-builder/releases/latest) and unzip it into a folder named `dungeondraft-map-builder` inside your Foundry `Data/modules/` folder (the folder name must match, or Foundry will not update it).

Then enable **Dungeondraft Map Builder** in your world under **Manage Modules**.

## How to use

As the GM, open it from the **Map Builder** button in the Scenes tab, or from the dungeon button in the Tiles controls. The builder has two modes.

### Simple

Four steps, with the preview on the right:

1. **Start.** Pick a starting point: Tavern, Cottage, Manor, Smithy, Alchemist's shop, Temple, Keep, Wizard tower, Dungeon, Deep dungeon, Cave system, or a ship: Longship, Cog, Carrack or Galleon. Each one lists the rooms it will have. **Design with AI…** at the top makes one from your own packs (see below), and your own saved starting points are listed under **My starting points**, each with a trash button to delete it.
2. **Size.** Size, floors above ground (up to 12), levels underneath (up to 10) and windows (none, few, some or many).
3. **Look.** Theme and roof. Press **New building** until you like it.
4. **Build.** Choose whether to add lights and GM notes, then build.

**Ships** are built deck by deck, each deck a level of one scene on open water: the castles and quarterdeck above, the main deck, the decks below down to the hold. Stairs climb from the main deck to the quarterdeck and forecastle, ladders go down through hatches, and the masts stand through every deck. Each deck's floor is the shape of the hull, so a token on a deck above is hidden from the decks below it. A ship's Size step picks the kind of ship instead of a size. Every ship has a **ship's wheel** token at its helm: it is the ship, so dragging it sails the ship with its decks, sails and crew, and turning it turns the whole ship (its token HUD has arrows to sail ahead or astern and to turn to port or starboard; Shift goes further). Players own the wheel, so they can sail. **Ready for battle** makes the ship a D&D 5e vehicle with its armour, hull points, damage threshold, speed and weapons, so it can take its turn in combat. The wheel needs Baileywiki Mass Edit; Ready for battle needs the D&D 5e system.

**Fine-tune it in Advanced** moves the same building into Advanced mode without losing anything.

**Make your own by hand…** (beside Design with AI) lists the rooms yourself: the ground floor's and the upper floors', where each goes (by the front door, at the front, at the back, anywhere, or next to another room) and which are big, plus the kind of building, its size, floors and look. It is saved as one of your starting points; **Change its rooms** opens it again.

### Towns and cities

The **Town and City Builder** is a window of its own: open it with the **Town Builder** button in the Scenes tab, the city button in the Tiles tools, or **Make a town or city…** on the building wizard's first screen. It goes in three steps (**Lay out**, **Change**, **Build**) and lays out a hamlet, village, town or city seen from above, after real medieval towns: streets with a market, long plots with the house on the street and a garden behind, back lanes, temples and inns, fields round it, and (for a town or city) a wall with towers and a gatehouse at every gate.

- **Shape:** a crossroads, a long street, houses round a green, a planned grid, a ring town, or a hilltop with a castle on the hill; or let the size choose. The wall follows the shape.
- **Water:** a river with a bridge (sometimes a stream joins it), a coast with a quay and jetties, a bay, a lake beside the town, or an island with bridges to the land.
- **Climate:** green land, desert (sand, palms, an oasis), snow (snow on the ground and the roofs, pines), swamp, tropical or mountains. **Land** adds woods, hills, a cliff or marsh.
- **Always has:** choose which important buildings every town gets, and how many: temples, inns, a town hall, a mayor's house, storehouses, guardhouses, stables, smithies… and your own kinds of building too.
- Outside the gates are a suburb of houses, inns and stables, a tannery by the water, a windmill, the gallows by the road, and sometimes a monastery in its own walled close. Temples have a graveyard, and in a town some streets belong to one trade.
- Farther out are farmsteads among the fields (a farmhouse you can build, a barn, a farmyard and a paddock), a watermill on a river, and on the coast a harbour wall with a light at its end.
- The places that matter are named on the map with generic names ("Inn 2", "Town hall", "North gate", "Market"). In Foundry they are text tags: double-click one to rename it or hide it.

Every house is a real Map Builder building turned so its door faces the street. The map gets most of the window, with three tools above it (as in the room view), each with its steps written out:

- **Pick buildings.** Click a building to build it with its rooms inside (it turns gold); click again to leave it a roof only. Choose the look of their insides.
- **Paint quarters and land.** Pick a brush (Market, Rich quarter, Poor quarter, Park or Rub out) and drag over the map; when you let go the town is laid out again round your quarters. The painting stays faintly visible while you use the other tools.
  The land brushes (Woods, Clear, Hills, Mountains, Water, Marsh) paint the country: thick woods, open ground, rolling hills, rocky snow-capped mountains, a lake, a marsh. Houses keep off painted woods, mountains, water and marsh.
- **Mark a part to play.** Drag a box over the map (up to 120 by 120 squares), then **Build this part**.

**Market day** and **Night** (under How the map looks) change how the town map is painted: stalls and crowds, or moonlight with lit windows and lanterns. **Tokens follow the ground** keeps the height of the land in the scene: tokens walking up the hills and mountains round the town rise with them (the town itself is at 0; tokens flying or upstairs are left alone). **Build the town map** makes the whole town as one scene, with a pin on each building picked, which is built as a scene of its own. **Build the part at full size** makes the marked part at full size: one square is 5 feet, every building has its walls and doors, and the buildings picked inside it are built in place, with their floors as levels of the scene and working stairs. Zoom in with the buttons above the map, or turn the mouse wheel over it (drag with the right button to move about); close up, a town is shown as it will be painted. All of the town is drawn by the module; no pack art is needed.

### Encounter maps

The **Encounter map** window (the tree button in the Scenes tab or in the Tiles tools) paints a piece of the country at battle-map size, one square 5 feet: **a road through the woods**, **a campsite** beside the road, **a ruined watchtower** on a rise above it, **a river ford**, **an ambush on the road** (a tree felled across it, a wagon overturned short of it), **standing stones** round an altar, **a ruined chapel** and its graveyard, or **a river bridge**. Every map is dressed with some of: fallen logs, stumps, flowers in the clearings, ferns, a fairy ring, a pond, a rocky outcrop. Choose the size, the climate (the same six as towns) and day or night, see it in the preview, and **Build scene**.

- Big tree trunks, the tents, boulders, the standing stones, the wagon and ruined walls block sight; the tent flaps are doors. A bridge's parapets stop a body but not the eye.
- The camp's fire gives light (at night the scene is dark and the fire lit). The props are the module's own art: the fire, bedrolls, packs, the tower's spiral stair and rubble.
- The ford, the tower's fallen rubble, a felled tree, a pond and the deep water are regions of difficult terrain, which only the GM sees.
- Each map has a GM note with ideas for who is there.

### Advanced

The full editor, in tabs:

- **Layout.** Layout type (House with hallways and rooms, Block building, Dungeon or Cave), size, room and corridor shapes, corridor width. The tool bar above the preview edits by hand: **Rooms** (move, resize, add, delete, draw a room's shape), **Corridors** (connect rooms, change a corridor's shape or width), **Doors** (click a doorway to make it a door, locked, secret, archway, opening or wall), **Add object** and **Undo**.
- **Levels.** Floors and basements, each with its own layout type and look. **Windows** sets how many windows a house or block building has. A level can be **Based on** another one (fit inside its outline, copy its walls, line up the stairs). **Reroll this level's layout** changes just that level.
- **Doors.** Share of locked and secret doors, door animation, and a list of every door.
- **Look.** Floors and walls from the built-in art or your packs, for the whole map or for one room or corridor. Roof material (slate, clay, thatch, wooden shakes) and chimneys.
- **Fill.** Room types (tavern, kitchen, library, barracks, crypt and many more) furnish each room to suit it. Change what goes in each kind of spot, or give one spot its own object. **Lock** a room to keep it while rerolling the furniture everywhere else.
- **Packs & AI.** Pack profiles and AI design (see below).
- **Build.** Lights, GM notes, Mass Edit, one scene per level, and **Save as my starting point**.

### What a build makes

- One scene. Each floor and basement is a Scene Level, and the roof is its own level that fades when someone is under it.
- The painted map as locked tiles (one per room and hallway), real walls and doors (locked and secret doors included), and the furniture as tiles.
- Stairs that suit the building: a ladder through a hatch in a cottage or smithy, a spiral stair in a tower or keep, an L-shaped stair turning on a corner landing in an inn, a carpeted grand stair from a manor's hall and a U-shaped (dog-leg) back stair above it, and a straight flight everywhere else (change it with **Stairs** in Advanced > Levels). As in real buildings, the stairs are in a stair hall off the entrance hall, near the front door, and run along a wall, and every flight has a landing at the bottom and at the top, kept free of furniture and never in a doorway. The floor below shows the flight with a handrail; the floor above shows the opening, railed off, with the steps going down into the dark. The stairs are Change Level regions (the same way Foundry and Better Levels do them), and the railings are walls that stop movement but not sight, so a token steps on from the landing at the bottom step going up, or from the landing at the top step going down. It comes off at the other end, on the top or bottom step.
- A wizard tower is round by default: one round room on every floor, its furniture standing flat against the curved wall, a rug or ritual circle in the middle, windows spaced round the wall, and a spiral stair that moves a quarter of the way round on each floor. Its roof is a cone. For a square tower, set **Shape** in Advanced > Layout to **Rectangle** (or another shape). **Round tower** there makes any type of building round.
- Chimneys only stand over fireplaces, forges, stoves and ovens. A building without one has no chimney.
- Windows in the outside walls above ground, as Foundry window walls: they block movement, and a token standing at one can see out.
- Every level has a floor: a Define Surface region over its rooms and hallways, so game systems that know about levels (such as dnd5e 6) and Better Levels know where a token stands.
- With **Add lights**, torches, braziers, fireplaces and lamps become real Foundry lights, and the scene is darkened.
- With **Add GM notes**, a Journal with a page for every room and a pin on each room. Players do not see them.
- With Mass Edit enabled, the building is linked so it moves as one, and it is added to Mass Edit's Preset Browser (Tiles, tagged "building").

Full-size images are unpacked from your pack files when you build, the same way Dungeondraft Asset Tiles does it. The module asks once for every pack it still needs.

## Designing with an AI

In **Packs & AI** (or **Design with AI…** in Simple), describe the building, for example "sci-fi horror hospital", pick which of your packs to use and press **Copy bundle** (or **Download .txt**, or **Show text**). **Bundle size** decides how long it is: **Short** (the default, about 50,000 characters) fits one message of a free AI chat and shows a few of every kind of furniture from each pack; choose **Medium** or **Everything** for an AI that takes long texts. Paste the bundle into any AI, paste its JSON answer back and press **Check and import**. The bundle holds the module's instructions, its room and furniture vocabulary, your pack profiles and the *names* of your assets, never the pictures.

The import checks every name against your real packs, leaves out what it cannot find and shows a report. The answer can include a **kit**: new room types with their own furniture, so the building is not limited to the built-in rooms. The result is saved as a theme and a starting point.

Pack profiles (quality rank, top-down or angled, drawn-in shadows, style group, stairs turn) tell the AI which packs to prefer and keep very different styles apart. They are saved in your data folder and shared by every world.

## Included art

The module ships a small set of original floors, wall strips, doors and objects (ship props and deck planking among them) ("Map Builder Basics", in `assets/`, MIT license). They show up in every picker next to your own packs and need no pack file. The built-in themes use them.

## Screenshots

A walled city on a river, from the Town and City Builder, and a desert town on a bay (the module's own art only; the names are tags you can rename in Foundry):

![A walled city on a river](docs/town-city.jpg)

![A desert town on a bay](docs/town-desert.jpg)

## Translations

All the module's text is in [`lang/en.json`](lang/en.json). To translate it, copy that file (for example to `lang/de.json`), translate the text on the right of each line (keep the words in `{braces}` and any `<b>` tags as they are), and open a pull request or an issue with the file.

The names it writes on maps (wards, gates, roads, the kinds of building, room names in the GM notes) come from the same file, so a map is labelled in the language of the GM who makes it. The bundle sent to an AI under Design with AI stays in English, and so do the names of the module's own stair pictures.

## Support

Open an issue at <https://github.com/tylerzmcgrew/dungeondraft-map-builder/issues> with your Foundry version, active modules and any console (F12) errors.

## Changelog

What changed in each version: [CHANGELOG.md](CHANGELOG.md).

## AI assistance

This module was written with AI assistance (Claude, by Anthropic). The author describes what it should do, tests it in Foundry and maintains it.

## License

MIT. See [LICENSE](LICENSE). Asset packs you use keep their own licenses.
