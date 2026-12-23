/*
 * Map Maker engine: the terrains, the hex geometry, the edits and the share links, with no page.
 * In the browser it is window.HexMap; in Node, require('./map.js').
 *
 * The hexes are flat-topped and stand in columns; every second column sits half a hex lower. A hex is named by its
 * column and row, counted from 1: 0304 is column 3, row 4. In the code both count from 0.
 *
 * A map is plain data: { name, cols, rows, terrain: { '2,3': 'forest' }, places: [{ kind: 'town', col, row, name }] }.
 * Edits never change the map they are given; they return a new one, which is what makes undo simple.
 */
(function () {
  const LINK_VERSION = 3; // (1: towns only; 2: dungeons; 3: points of interest)
  const DEFAULT_SIZE = 10;
  const MAX_SIZE = 60; // columns or rows
  const MAX_NAME = 40;

  // One entry per terrain. `code` is its letter in share links: never change or reuse one. `fill` is the color of the
  // hex and `mark` the color of its drawing, in Parchment and in Lamplight. `art` is the drawing, for a hex with a
  // radius of 50 centered on 0,0: strokes, or shapes with class="solid".
  const TERRAINS = {
    grassland: {
      label: 'Grassland', code: 'g', fill: ['#d3d49c', '#4a4e2c'], mark: ['#6f7a3c', '#a3a86a'],
      art: '<path d="M-22 10q-1-9-6-13M-22 10v-16M-22 10q1-9 6-13M18 0q-1-9-6-13M18 0v-16M18 0q1-9 6-13M2 26q-1-9-6-13M2 26v-16M2 26q1-9 6-13"/>',
    },
    forest: {
      label: 'Forest', code: 'f', fill: ['#a3b582', '#2f3f29'], mark: ['#3f5a34', '#86a070'],
      art: '<path class="solid" d="M-19-16l12 24h-24zM17-20l13 26h-26zM0 2l13 26h-26z"/><path d="M-19 8v6M17 6v6M0 28v6"/>',
    },
    hills: {
      label: 'Hills', code: 'h', fill: ['#d9bd86', '#57452a'], mark: ['#80592a', '#c39c62'],
      art: '<path d="M-34 10q15-26 30 0M0 4q16-28 32 0M-18 28q17-26 34 0"/>',
    },
    mountains: {
      label: 'Mountains', code: 'm', fill: ['#c0b3a2', '#47423e'], mark: ['#54483e', '#b5a999'],
      art: '<path d="M-36 22l20-38 13 24M-12 26l22-46 26 46z"/><path class="solid" d="M10-20l26 46h-16l-6-20-7-6z"/>',
    },
    swamp: {
      label: 'Swamp', code: 's', fill: ['#b3b794', '#373d30'], mark: ['#4f6350', '#8fa287'],
      art: '<path d="M-34 14h26M-4 26h30M4 2h28M-21 14v-22M-27 14l-3-14M-15 14l3-14M18 2v-20M12 2l-3-13M24 2l3-13M10 26v-14M5 26l-2-9M15 26l2-9"/>',
    },
    desert: {
      label: 'Desert', code: 'd', fill: ['#ecd9a4', '#6a5733'], mark: ['#a67c36', '#d8b878'],
      art: '<path d="M-34 0q12-12 24 0t24 0M-18 18q12-12 24 0t24 0"/><circle class="solid" cx="24" cy="-14" r="2.4"/><circle class="solid" cx="-6" cy="-16" r="2.4"/><circle class="solid" cx="-28" cy="20" r="2.4"/>',
    },
    snow: {
      label: 'Snow', code: 'n', fill: ['#eef0ec', '#69737a'], mark: ['#71858f', '#dbe4e8'],
      art: '<path d="M-18-16v22M-27.500-10.500l19 11M-8.500-10.500l-19 11M16 4v24M5.600 10l20.800 12M26.400 10l-20.800 12M20-18v10M15.700-15.500l8.600 5M24.300-15.500l-8.600 5"/>',
    },
    water: {
      label: 'Water', code: 'w', fill: ['#a9c3c8', '#243f4b'], mark: ['#3f6b78', '#7ba3b0'],
      art: '<path d="M-32-8q8-9 16 0t16 0 16 0 16 0M-24 8q8-9 16 0t16 0 16 0M-32 24q8-9 16 0t16 0 16 0 16 0"/>',
    },
  };
  // What can be placed on a hex, on top of its terrain. `label` also starts the names of new ones; `one` and `many` are
  // for the middle of a sentence. `code` is its part of a share link: never change or reuse one.
  const PLACES = {
    town: { label: 'Town', one: 'town', many: 'towns', code: 't' },
    dungeon: { label: 'Dungeon', one: 'dungeon', many: 'dungeons', code: 'd' },
    poi: { label: 'POI', one: 'point of interest', many: 'points of interest', code: 'p' },
  };
  const BY_CODE = Object.fromEntries(Object.entries(TERRAINS).map(([key, t]) => [t.code, key]));

  const at = (col, row) => `${col},${row}`;
  const label = (col, row) => String(col + 1).padStart(2, '0') + String(row + 1).padStart(2, '0');
  const cleanName = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  const isSize = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_SIZE;
  const inside = (map, col, row) => col >= 0 && row >= 0 && col < map.cols && row < map.rows;

  // ---- the map and its edits --------------------------------------------------------------------------------------

  function create(cols = DEFAULT_SIZE, rows = DEFAULT_SIZE) {
    if (!isSize(cols) || !isSize(rows)) throw new RangeError(`a map is 1 to ${MAX_SIZE} hexes each way`);
    return { name: '', cols, rows, terrain: {}, places: [] };
  }
  const placeAt = (map, col, row) => map.places.find((t) => t.col === col && t.row === row) || null;
  const marked = (map) => Object.keys(map.terrain).length + map.places.length;

  /** Set a hex's terrain, or clear it with null. A place on it stays. */
  function paint(map, col, row, terrain) {
    if (!inside(map, col, row) || (terrain && !TERRAINS[terrain])) return map;
    const key = at(col, row);
    if ((map.terrain[key] || null) === (terrain || null)) return map;
    const next = { ...map.terrain };
    if (terrain) next[key] = terrain;
    else delete next[key];
    return { ...map, terrain: next };
  }
  /** Give every blank hex this terrain. */
  function fillBlank(map, terrain) {
    if (!TERRAINS[terrain]) return map;
    const next = { ...map.terrain };
    for (let c = 0; c < map.cols; c++) for (let r = 0; r < map.rows; r++) if (!next[at(c, r)]) next[at(c, r)] = terrain;
    return Object.keys(next).length === Object.keys(map.terrain).length ? map : { ...map, terrain: next };
  }
  /** Put a town, dungeon or point of interest on a hex; one place to a hex. Without a name it is the first free "Town 1", "Town 2"... */
  function addPlace(map, kind, col, row, name) {
    if (!PLACES[kind] || !inside(map, col, row) || placeAt(map, col, row)) return map;
    const { label: word } = PLACES[kind];
    let n = 1;
    while (map.places.some((p) => p.name === `${word} ${n}`)) n++;
    return { ...map, places: [...map.places, { kind, col, row, name: cleanName(name) || `${word} ${n}` }] };
  }
  /** Rename a place; an empty name leaves it as it was. */
  function renamePlace(map, col, row, name) {
    const place = placeAt(map, col, row);
    const clean = cleanName(name);
    if (!place || !clean || clean === place.name) return map;
    return { ...map, places: map.places.map((p) => (p === place ? { ...p, name: clean } : p)) };
  }
  function removePlace(map, col, row) {
    const place = placeAt(map, col, row);
    return place ? { ...map, places: map.places.filter((p) => p !== place) } : map;
  }
  /** Clear a hex of its terrain and its place. */
  const erase = (map, col, row) => removePlace(paint(map, col, row, null), col, row);
  /** Change the size. Hexes keep their numbers; those outside the new size are cut off. */
  function resize(map, cols, rows) {
    if (!isSize(cols) || !isSize(rows)) throw new RangeError(`a map is 1 to ${MAX_SIZE} hexes each way`);
    if (cols === map.cols && rows === map.rows) return map;
    const next = { ...map, cols, rows };
    next.terrain = Object.fromEntries(Object.entries(map.terrain).filter(([key]) => inside(next, ...key.split(',').map(Number))));
    next.places = map.places.filter((p) => inside(next, p.col, p.row));
    return next;
  }

  // ---- geometry: R is the distance from a hex's center to its corners ---------------------------------------------

  const H = Math.sqrt(3); // a hex is H * R tall
  const center = (col, row, R) => ({ x: R * (1 + 1.5 * col), y: R * H * (row + 0.5 + (col % 2 ? 0.5 : 0)) });
  const extent = (cols, rows, R) => ({ width: R * (1.5 * cols + 0.5), height: R * H * (rows + (cols > 1 ? 0.5 : 0)) });
  /** The six corners of a hex centered on 0,0, as an SVG points list. */
  const corners = (R) => [0, 1, 2, 3, 4, 5].map((i) => {
    const a = (Math.PI / 3) * i;
    return `${+(R * Math.cos(a)).toFixed(2)},${+(R * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  /** The hex under a point, or null outside the map. */
  function hexAt(map, x, y, R) {
    const q = (x / R - 1) / 1.5;
    const s = y / (R * H) - 0.5 - q / 2; // (axial coordinates, then round to the nearest hex)
    let rq = Math.round(q);
    let rs = Math.round(s);
    const rt = Math.round(-q - s);
    const dq = Math.abs(rq - q);
    const ds = Math.abs(rs - s);
    const dt = Math.abs(rt + q + s);
    if (dq > ds && dq > dt) rq = -rs - rt;
    else if (ds > dt) rs = -rq - rt;
    const row = rs + (rq - (rq & 1)) / 2;
    return inside(map, rq, row) ? { col: rq + 0, row: row + 0 } : null; // (+ 0 turns -0 into 0)
  }

  // ---- share links: #v=3&s=10x10&n=Name&h=<terrain>&t=<towns>&d=<dungeons>&p=<points of interest> --------------------------------------------------
  // h reads the hexes row by row, a letter each ('-' is blank) with a count when several in a row match; blanks at the
  // end are left out. t, d and p are col:row:name, joined by commas. Old links must keep opening: a change to this format takes
  // a new LINK_VERSION, and parseLink keeps reading the old ones.

  function toLink(map) {
    let h = '';
    let run = null;
    let count = 0;
    const flush = () => { if (run) h += run + (count > 1 ? count : ''); };
    for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) {
      const t = map.terrain[at(c, r)];
      const letter = t ? TERRAINS[t].code : '-';
      if (letter === run) count++;
      else { flush(); run = letter; count = 1; }
    }
    if (run !== '-') flush();
    const parts = [`v=${LINK_VERSION}`, `s=${map.cols}x${map.rows}`];
    if (map.name) parts.push(`n=${encodeURIComponent(map.name)}`);
    if (h) parts.push(`h=${h}`);
    for (const [kind, { code }] of Object.entries(PLACES)) {
      const list = map.places.filter((p) => p.kind === kind).map((p) => `${p.col + 1}:${p.row + 1}:${encodeURIComponent(p.name)}`);
      if (list.length) parts.push(`${code}=${list.join(',')}`);
    }
    return '#' + parts.join('&');
  }

  /** The map in a link, { tooNew } for a link from a later version, or null if it is not a map link. */
  function parseLink(hash) {
    try {
      const got = {};
      for (const part of String(hash).replace(/^#/, '').split('&')) {
        const i = part.indexOf('=');
        if (i > 0) got[part.slice(0, i)] = part.slice(i + 1);
      }
      if (!/^\d+$/.test(got.v || '') || +got.v < 1) return null;
      if (+got.v > LINK_VERSION) return { tooNew: true };
      const size = /^(\d+)x(\d+)$/.exec(got.s || '');
      if (!size || !isSize(+size[1]) || !isSize(+size[2])) return null;
      const map = create(+size[1], +size[2]);
      map.name = cleanName(decodeURIComponent(got.n || ''));
      let i = 0;
      const cells = map.cols * map.rows;
      for (const [, letter, n] of (got.h || '').matchAll(/([a-z-])(\d*)/g)) {
        const end = Math.min(cells, i + (n ? +n : 1));
        const key = BY_CODE[letter];
        if (key) for (let k = i; k < end; k++) map.terrain[at(k % map.cols, Math.floor(k / map.cols))] = key;
        i = end;
      }
      let out = map;
      for (const [kind, { code }] of Object.entries(PLACES)) for (const p of (got[code] || '').split(',').filter(Boolean)) {
        const [c, r, name] = p.split(':');
        out = addPlace(out, kind, +c - 1, +r - 1, decodeURIComponent(name || ''));
      }
      return out;
    } catch (err) {
      return null; // (a link cut short or mistyped)
    }
  }

  const HexMap = {
    LINK_VERSION, DEFAULT_SIZE, MAX_SIZE, MAX_NAME, TERRAINS, PLACES, at, label, isSize, inside, create, placeAt, marked, paint, fillBlank,
    addPlace, renamePlace, removePlace, erase, resize, center, extent, corners, hexAt, toLink, parseLink,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HexMap;
  else window.HexMap = HexMap;
})();
