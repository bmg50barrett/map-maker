# Map Maker (work in progress)

A one-page hex map maker for D&D campaigns: mark hexes with terrain, draw roads, trails and rivers, and place towns, dungeons, points of interest and ruins. Live at https://map.duckweed.dev/, or open `index.html` in a browser. The name is tentative.

The page is in the house style of Duckweed's D&D Tools, shared with [Dungeon Drafter](https://github.com/bmg50barrett/Dungeon-Maker), the [Encounter Roller](https://github.com/bmg50barrett/duckweeds-encounter-roller), the [Loot Generator](https://github.com/bmg50barrett/Loot-Generator), the [Puzzle Maker](https://github.com/bmg50barrett/puzzle-generator) and the [Town Builder](https://github.com/bmg50barrett/town-builder). `aeldara.css`, `aeldara.js` and `fonts/` are copies of Dungeon-Maker's originals; change them there and copy them here.

## What it does

- **Size:** columns and rows, 1 to 60 each, 10 x 10 to start. Hexes are flat-topped and numbered by column and row (0304 is column 3, row 4). They keep their numbers when the size changes; a smaller map cuts off what is outside it.
- **Columns:** Map, Mark, Measure, Encounters, Towns, Dungeons, Points of Interest, Ruins and Display each fold to a tab at the left, as in Dungeon Drafter.
- **Name:** in the Map column, or click the title over the map.
- **Terrain:** grassland, farmland, light forest, heavy forest, jungle, hills, mountains, swamp, desert, badlands, snow, water; one to a hex, except hills. Click, or drag with a mouse; tap on a touch screen. Hills share a hex with light or heavy forest, jungle or desert (lightly forested hills, forested hills, hills with jungle, sand dunes): mark it with both, in either order, and click it again with one of them to take that one off. **Fill blank hexes** gives the chosen terrain to every hex that has none.
- **Roads** run from hex center to hex center, curve into each other and branch where they meet. **Trails** are the same but dotted, and join up with roads; on one stretch there is a road or a trail, not both. **Rivers** run along the borders between hexes and cover them; a road over a river gets a bridge. A river that ends at a water hex flows out into it. Both can run on past the map's edge: a road from any outer side of a hex, a river from where a border meets the edge. Drag to draw (going back over the last stretch takes it away), or click a start and then each next point, and right click (or click the last point again) to stop.
- **Pointer:** marks nothing. Click a marker to rename it, or drag a zoomed map around. Escape puts any tool down and goes back to the Pointer, and so does a second click on Measure a journey or Roll an encounter. The page starts with it.
- **Measure a journey:** click a hex to start, then each stop; right click (or click the last stop again) to finish. The fastest way between stops is drawn, with its miles, hours and days, on foot or on horseback. A day is 8 hours of travel, and a hex that does not fit in it waits until morning: a tent marks each camp. A road or trail helps only when it is followed from hex to hex. Rivers add no time, but crossings without a bridge are counted. Water needs a road or trail across it. The journey itself is not kept.
- **Hex size and travel times:** 3 miles to start, with the hours to enter each kind of hex; both can be changed, and are kept with the map and its link. A new size scales the times. The numbers come from the regional maps in *Hexploration* by Mystic Arts; light forest and badlands (3 hours) are our own, other terrains it does not cover go by its forest, farmland and blank hexes by its plains, and trails take half the time of their terrain.
- **Encounters:** choose Roll an encounter and click a hex. The [Encounter Roller](https://github.com/bmg50barrett/duckweeds-encounter-roller) rolls one for the party levels, at one of the difficulties that are on, from creatures that live in the hex's terrain (`HABITATS` in `map.js`; water is coastal only beside land). Click again, or Reroll, for another. The page loads the roller's headless build from its own site, so nothing of it is copied here; the map and its link keep each encounter's seed code, which the roller turns back into the same encounter. **Open in roller** opens it there, without changing the roller's own settings. A small sword marks the hex. **Sources** (folded) picks the source books, from the roller's own list; it is remembered on the device. When a hex's terrain changes so that it no longer has the habitats its encounter was rolled for, the encounter stays and is marked **Out of date** in the list, and with a dashed ring and a ! on the map, until it is rerolled or the terrain fits again (`outOfDate` in `map.js`: worked out from the seed code, so nothing more is kept).
- **Towns, dungeons, points of interest (POIs) and ruins:** one marker to a hex, on top of the terrain. Name, rename and remove them in their lists.
- **Name after placing:** on, a marker you place is ready to be named right on the map: type, then Enter or a click elsewhere finishes the name and you can place the next. Off, it gets a numbered name. Click a marker to rename it.
- **Erasing:** a whole hex (terrain, marker, encounter, its roads and trails and the rivers along its sides), or only roads, trails or rivers. **Undo** and **Redo** (Ctrl+Z, Ctrl+Y) cover every change, New Map included. A drag is one step.
- **Keyboard:** with the map focused, the arrow keys move and Enter marks the hex. For a river they move from corner to corner.
- **Share** (the button at the top) copies a link that holds the whole map. The map is also kept on the device as you work. Opening someone's link keeps your own map until you choose between them.
- **Display:** show or hide the hex numbers, and under them the hours to enter each hex on foot, with no road or trail. The encounters' swords can be hidden too. All are remembered on the device, not in the map.
- **Fit** shows the whole map with nothing to scroll. The scroll wheel zooms toward the pointer. Zoomed in, the map scrolls inside its own box.
- **Print** prints the map alone.

## The code

`map.js` holds the terrains, geometry, edits and links, with no page (`window.HexMap`, or `require` in Node). `index.html` is the page. There is no build step.

To add a terrain, add an entry to `TERRAINS` in `map.js` with a letter no other terrain has. Two terrains that share a hex have an entry in `STACKS`. The colors of roads and rivers are in `LINES`. The travel times are in `TRAVEL`: a new terrain needs an entry there and in `HABITATS`. A new kind of marker is an entry in `PLACES`, a drawing in the page's `PLACE_ART`, and a list section in the page. Old links must keep opening: never change or reuse a letter, and raise `LINK_VERSION` if the link format changes.

## Tests

    node tests/map.test.js
    node tests/style.test.js
