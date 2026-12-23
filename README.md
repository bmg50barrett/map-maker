# Map Maker (work in progress)

A one-page hex map maker for D&D campaigns: mark hexes with terrain and place towns, dungeons and points of interest. Live at https://map.duckweed.dev/, or open `index.html` in a browser. The name is tentative.

The page is in the house style of Duckweed's D&D Tools, shared with [Dungeon Drafter](https://github.com/bmg50barrett/Dungeon-Maker), the [Encounter Roller](https://github.com/bmg50barrett/duckweeds-encounter-roller), the [Loot Generator](https://github.com/bmg50barrett/Loot-Generator), the [Puzzle Maker](https://github.com/bmg50barrett/puzzle-generator) and the [Town Builder](https://github.com/bmg50barrett/town-builder). `aeldara.css`, `aeldara.js` and `fonts/` are copies of Dungeon-Maker's originals; change them there and copy them here.

## What it does

- **Size:** columns and rows, 1 to 60 each, 10 x 10 to start. Hexes are flat-topped and numbered by column and row (0304 is column 3, row 4). They keep their numbers when the size changes; a smaller map cuts off what is outside it.
- **Columns:** Map, Mark, Towns, Dungeons and Points of Interest each fold to a tab at the left, as in Dungeon Drafter. A marker's list opens when you go to its name.
- **Name:** in the Map column, or click the title over the map.
- **Terrain:** grassland, forest, hills, mountains, swamp, desert, snow, water; one to a hex. Click, or drag with a mouse; tap on a touch screen. **Fill blank hexes** gives the chosen terrain to every hex that has none.
- **Towns, dungeons and points of interest (POIs):** one marker to a hex, on top of the terrain. Name, rename and remove them in their lists.
- **Name after placing:** on, a marker you place is ready to be named: type, then Enter or a click elsewhere finishes the name and you can place the next. Off, it gets a numbered name. Click a marker to rename it.
- **Erase** clears a hex. **Undo** and **Redo** (Ctrl+Z, Ctrl+Y) cover every change, New Map included. A drag is one step.
- **Keyboard:** with the map focused, the arrow keys move and Enter marks the hex.
- **Share** (the button at the top) copies a link that holds the whole map. The map is also kept on the device as you work. Opening someone's link keeps your own map until you choose between them.
- **Fit** shows the whole map with nothing to scroll. The scroll wheel zooms toward the pointer. Zoomed in, the map scrolls inside its own box.
- **Print** prints the map alone.

## The code

`map.js` holds the terrains, geometry, edits and links, with no page (`window.HexMap`, or `require` in Node). `index.html` is the page. There is no build step.

To add a terrain, add an entry to `TERRAINS` in `map.js` with a letter no other terrain has. A new kind of marker is an entry in `PLACES`, a drawing in the page's `PLACE_ART`, and a list section in the page. Old links must keep opening: never change or reuse a letter, and raise `LINK_VERSION` if the link format changes.

## Tests

    node tests/map.test.js
    node tests/style.test.js
