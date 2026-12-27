/*
 * Map Maker engine: the terrains, the hex geometry, the edits and the share links, with no page.
 * In the browser it is window.HexMap; in Node, require('./map.js').
 *
 * The hexes are flat-topped and stand in columns; every second column sits half a hex lower. A hex is named by its
 * column and row, counted from 1: 0304 is column 3, row 4. In the code both count from 0.
 *
 * A map is plain data: { name, cols, rows, terrain: { '2,3': 'forest' }, places: [{ kind: 'town', col, row, name }],
 * roads: { '2,3,s': true }, rivers: { '2,3,s': true } }. Roads and rivers are sets of links between two hexes that touch: a
 * road crosses the border the two share, from center to center, and a river runs along it.
 * Edits never change the map they are given; they return a new one, which is what makes undo simple.
 */
(function () {
  const LINK_VERSION = 5; // (1: towns only; 2: dungeons; 3: points of interest; 4: roads and rivers; 5: their exits off the map, and ruins)
  const DEFAULT_SIZE = 10;
  const MAX_SIZE = 60; // columns or rows
  const MAX_NAME = 40;

  // One entry per terrain. `code` is its letter in share links: never change or reuse one. `fill` is the color of the
  // hex and `mark` the color of its drawing, in Parchment and in Lamplight. `art` is the drawing, for a hex with a
  // radius of 50 centered on 0,0: strokes, or shapes with class="solid". It is drawn a little smaller, below the
  // hex's number, unless it is `full`: drawn to the edges.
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
    desert: { // sand: grains of a few sizes, all over the hex but for its number
      label: 'Desert', code: 'd', fill: ['#facd82', '#80602f'], mark: ['#927d55', '#b99c6c'], full: true,
      art: '<path stroke-width="2.9" d="M-11.7 -23.2l1.7 .1M18.6 4.6l1.4 .6M27.6 13.9l1.2 -.2M-34.3 19.2l.9 -.8M11.8 9.3l2 -0M-19.5 -30.5l1.7 .7M-9.1 14l.8 -.7M-35.8 -3.6l1.8 -.6M3.9 32.7l1 -.6M24.6 -33.6l1.5 -1.1M15.2 21.5l1.6 -1.2M17.6 -7.7l1.3 -.9M-21.9 34.2l1.1 -1M22.7 -24.6l1.1 .5"/><path stroke-width="2.1" d="M-25.8 5.8l.5 -.1M-.2 40.5l.9 -.1M8.8 38l.6 -.4M1 8.2l.5 -.4M17.8 36.3l.5 -0M34.7 9.6l.7 -.4M36.2 -19l.7 -.5M-26.2 -27.3l.6 -.3M-41.9 -.4l.4 .1M31.9 18.6l.6 -.4M-29.8 26.1l.4 -.2M36.5 1.2l.5 -0M6.6 19l.6 -.2M24.9 26l.8 -.1M-38.6 -9.6l.9 .3M-12.5 25.4l.5 -0M-12.7 -12.8l.5 -.1M-18.3 29l.4 -.3M37.1 16.5l.8 .3M27.4 -13.3l.3 -.4M-1.6 -21.3l.5 -.3M24.9 1.9l.4 -.4M16.2 -18.8l.5 -.2M-9.3 3.8l.7 .3M-8.4 38.2l.3 -.3M-29.1 -17.5l.6 -.1"/><path stroke-width="1.4" d="M-40.4 5.7l.3 .1M13.2 -3.7l.2 -.1M6.6 -4.1l.2 -.1M3.7 -9.9l.3 -.1M-12.7 39.2l.3 .1M1.1 16.1l.2 -.2M-22.6 -19.8l.3 -.1M-22.7 24.8l.3 -.1M-34.7 -17.3l.2 .1M-4.2 3.6l.2 -.1M.9 -7.2l.2 -.1M-5.2 -18.1l.3 0M-26.4 -13.2l.2 -0M43.2 1.3l.4 -.1M2.7 21.4l.3 -.2M9.2 .3l.2 -.2M-5.7 -21.8l.2 -.3M-10.1 -5.7l.4 0M12.8 -40.1l.2 -.2M-5.2 23.2l.2 .1M-13.3 -3.2l.2 -.1M7 -40.9l.3 -0M21.9 11.9l.3 0M18.1 -27.1l.3 -.1M26.9 -27.8l.2 -0M2.1 -14.1l.2 -.1M-20.9 1.9l.3 -.1M-16.4 11.8l.3 -.1M24.5 38.8l.3 -.1M11 -19.6l.2 -0M-23.7 16.3l.3 -.1M30.2 24.4l.3 -.2M-.9 27.7l.3 -.2M-28.5 13.9l.2 .1M23.7 7.4l.2 -.1M-28.4 -3.2l.3 0M32.5 -2.7l.3 -.2M-19.7 -6.1l.3 -.2"/><path stroke-width="0.8" d="M-14.6 17h.01M7.9 -13.2h.01M19.7 -35h.01M16.1 40.2h.01M-20.2 -41h.01M-8.8 -18.5h.01M31.3 -25.7h.01M36.7 6.3h.01M39.8 -8.6h.01M46.8 1.3h.01M10.9 27.7h.01M39.3 7.3h.01M-31.4 11.8h.01M-16.8 -16.1h.01M-12.2 21h.01M6.3 -19.7h.01M21.4 37.8h.01M4.4 -23.3h.01M-47 1h.01M27.3 -17.7h.01M24.2 -2.2h.01M18.4 31.3h.01M-15.7 -39.2h.01M-17.3 38h.01M30 5h.01M-33 -23.3h.01M-24.8 -39.4h.01M2.7 -3.5h.01M-27.3 10h.01M-3.8 16.5h.01M-3.2 -1h.01M6.7 4.6h.01M27.1 35.5h.01M-22.2 -13.6h.01"/>',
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
    ruins: { label: 'Ruins', one: 'ruin', many: 'ruins', code: 'u' },
  };
  // What is drawn along the links between hexes. `code` is its part of a share link: never change or reuse one. `fill` and
  // `mark` are its color and the color of its edges, in Parchment and in Lamplight.
  const LINES = {
    road: { label: 'Road', field: 'roads', one: 'stretch of road', many: 'stretches of road', code: 'r', fill: ['#f3e4bd', '#cdb07c'], mark: ['#7d5a34', '#1f1610'] },
    river: { label: 'River', field: 'rivers', one: 'stretch of river', many: 'stretches of river', code: 'i', fill: ['#6fa6b8', '#5a9cb3'], mark: ['#38616e', '#14303b'] },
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
    return { name: '', cols, rows, terrain: {}, places: [], roads: {}, rivers: {} };
  }
  const placeAt = (map, col, row) => map.places.find((t) => t.col === col && t.row === row) || null;
  const marked = (map) => Object.keys(map.terrain).length + map.places.length + Object.keys(map.roads).length + Object.keys(map.rivers).length;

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
  /** Put a town, dungeon, point of interest or ruins on a hex; one place to a hex. Without a name it is the first free "Town 1", "Town 2"... */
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
  /** Clear a hex of everything: its terrain, its place, the roads into it and the rivers along its sides. */
  function erase(map, col, row) {
    return ['road', 'river'].reduce((m, kind) => removeLines(m, kind, linksOf(m, col, row, kind)), removePlace(paint(map, col, row, null), col, row));
  }

  // A link is a pair of hexes that touch: a road runs from one center to the other, a river along the border they share. The
  // pair's key belongs to its upper or left hex, with a side: s below it, u to its upper right, d to its lower right.
  // A corner's name is its place in half radii across and half hex heights down, as whole numbers.
  /** A link's hexes a and b, and the corners u and v at the ends of their border. */
  function pair(c, r, side) {
    const odd = c & 1;
    const x = 2 + 3 * c;
    const y = 2 * r + 1 + odd;
    if (side === 's') return { a: [c, r], b: [c, r + 1], u: at(x - 1, y + 1), v: at(x + 1, y + 1) };
    if (side === 'd') return { a: [c, r], b: [c + 1, r + odd], u: at(x + 1, y + 1), v: at(x + 2, y) };
    return { a: [c, r], b: [c + 1, r + odd - 1], u: at(x + 1, y - 1), v: at(x + 2, y) };
  }
  /** Everything a road or river can run along on a map of this size: `all` has each link by key with the two spots it joins
      (hexes for roads, corners for rivers), `nodes` the links at each spot, and `exits` the links that leave the map. */
  // An exit leads to a spot of its own just off the map. A road leaves over any outer side of a hex: its key is the usual one
  // for a pair, with only one of the hexes on the map. A river leaves where a border meets the map's edge, straight on: its key
  // is the border's with the end it leaves at, u or v. An exit's spot has its key as its name, for a road with a or b, the hex that is off the map.
  let lastLinks = null;
  function links({ cols, rows }) {
    if (lastLinks && lastLinks.cols === cols && lastLinks.rows === rows) return lastLinks;
    const all = { road: {}, river: {} };
    const nodes = { road: {}, river: {} };
    const exits = { road: [], river: [] }; // (share links count on the order of these)
    const join = (kind, a, b, key, out) => {
      all[kind][key] = { key, ends: [a, b], out };
      (nodes[kind][a] ||= []).push({ to: b, key });
      (nodes[kind][b] ||= []).push({ to: a, key });
      if (out) exits[kind].push(key);
    };
    const size = { cols, rows };
    const borders = [];
    for (let c = -1; c < cols; c++) for (let r = -1; r <= rows; r++) for (const side of ['s', 'd', 'u']) {
      const { a, b, u, v } = pair(c, r, side);
      const key = `${at(c, r)},${side}`;
      const [inA, inB] = [inside(size, ...a), inside(size, ...b)];
      if (inA && inB) {
        join('road', at(...a), at(...b), key, false);
        join('river', u, v, key, false);
        borders.push({ key, u, v });
      } else if (inA) join('road', at(...a), `${key},b`, key, true);
      else if (inB) join('road', at(...b), `${key},a`, key, true);
    }
    const open = borders.flatMap(({ key, u, v }) => [[u, `${key},u`], [v, `${key},v`]]).filter(([corner]) => nodes.river[corner].length === 1);
    for (const [corner, key] of open) join('river', corner, key, key, true);
    lastLinks = { cols, rows, all, nodes, exits };
    return lastLinks;
  }
  const isExit = (spot) => spot.split(',').length > 2;
  /** The keys of the roads that can run into a hex, or of the rivers that can run along its sides, exits included. */
  function linksOf(map, col, row, kind = 'road') {
    const { all, nodes } = links(map);
    const keys = (nodes.road[at(col, row)] || []).map((l) => l.key);
    if (kind === 'road') return keys;
    return keys.filter((k) => all.river[k]).flatMap((k) => [k, `${k},u`, `${k},v`]).filter((k) => all.river[k]);
  }
  /** Add roads or rivers along these links. */
  function addLines(map, kind, keys) {
    const { field } = LINES[kind];
    const all = links(map).all[kind];
    const fresh = keys.filter((k) => all[k] && !map[field][k]);
    return fresh.length ? { ...map, [field]: { ...map[field], ...Object.fromEntries(fresh.map((k) => [k, true])) } } : map;
  }
  function removeLines(map, kind, keys) {
    const { field } = LINES[kind];
    if (!keys.some((k) => map[field][k])) return map;
    const next = { ...map[field] };
    for (const k of keys) delete next[k];
    return { ...map, [field]: next };
  }
  /** Change the size. Hexes keep their numbers; those outside the new size are cut off. A road or river that ran on into them now
      leaves the map there. */
  function resize(map, cols, rows) {
    if (!isSize(cols) || !isSize(rows)) throw new RangeError(`a map is 1 to ${MAX_SIZE} hexes each way`);
    if (cols === map.cols && rows === map.rows) return map;
    const next = { ...map, cols, rows };
    next.terrain = Object.fromEntries(Object.entries(map.terrain).filter(([key]) => inside(next, ...key.split(',').map(Number))));
    next.places = map.places.filter((p) => inside(next, p.col, p.row));
    const { all, exits } = links(next);
    for (const [kind, { field }] of Object.entries(LINES)) next[field] = Object.fromEntries(Object.entries(map[field]).filter(([key]) => all[kind][key]));
    // (a cut road is an exit by itself, as its key is the same; a river needs one where it is cut)
    const before = links(map).nodes.river;
    const cut = exits.river.filter((key) => {
      const [corner] = all.river[key].ends;
      return next.rivers[key.slice(0, -2)] && (before[corner] || []).some((l) => map.rivers[l.key] && !all.river[l.key]);
    });
    return addLines(next, 'river', cut);
  }

  // ---- geometry: R is the distance from a hex's center to its corners ---------------------------------------------

  const H = Math.sqrt(3); // a hex is H * R tall
  const PAST = 0.5; // how far past the map's edge a road or river is drawn, in radii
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

  // ---- drawing roads and rivers -----------------------------------------------------------------------------------
  // A road goes from spot to spot, a spot being a hex ('2,3'); a river's spots are the corners of the hexes.
  // Exits have spots of their own, off the map (see links).

  const two = (key) => key.split(',').slice(0, 2).map(Number);
  /** Where a spot is. */
  function spotAt(kind, spot, R) {
    const [x, y] = two(spot);
    if (isExit(spot)) {
      const [, , side, end] = spot.split(',');
      const p = pair(x, y, side);
      const from = kind === 'road' ? center(...(end === 'a' ? p.b : p.a), R) : spotAt(kind, p[end], R);
      const to = kind === 'road' ? center(...p[end], R) : add(from, add(from, spotAt(kind, p[end === 'u' ? 'v' : 'u'], R), -1));
      return add(from, unit(add(to, from, -1)), (kind === 'road' ? H / 2 + PAST : PAST) * R);
    }
    return kind === 'road' ? center(x, y, R) : { x: (x * R) / 2, y: (y * R * H) / 2 };
  }
  /** The spot nearest a point, with its distance in radii, or null when there is none near. */
  function spotNear(map, kind, x, y, R) {
    const far = (spot) => { const p = spotAt(kind, spot, R); return Math.hypot(p.x - x, p.y - y) / R; };
    const { nodes, exits } = links(map);
    let best = null;
    const see = (spot) => { const d = far(spot); if (!best || d < best.far) best = { spot, far: d }; };
    if (kind === 'road') {
      const h = hexAt(map, x, y, R);
      if (h) see(at(h.col, h.row));
      if (h && best.far < 0.7) return best; // (well inside a hex, it is the hex that is meant)
    } else {
      const cx = Math.round((2 * x) / R);
      const cy = Math.round((2 * y) / (R * H));
      for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) if (nodes.river[at(cx + i, cy + j)]) see(at(cx + i, cy + j));
    }
    for (const key of exits[kind]) see(links(map).all[kind][key].ends[1]);
    return best && (best.far < 1 || hexAt(map, x, y, R)) ? best : null;
  }
  /** The links on the way from one spot to another: the shortest way, and of those the one nearest a straight line. */
  function route(map, kind, from, to) {
    const near = links(map).nodes[kind];
    if (from === to || !near[from] || !near[to]) return [];
    const steps = { [to]: 0 };
    for (let edge = [to]; edge.length && steps[from] === undefined;) {
      const next = [];
      for (const s of edge) for (const l of near[s]) if (steps[l.to] === undefined) { steps[l.to] = steps[s] + 1; next.push(l.to); }
      edge = next;
    }
    if (steps[from] === undefined) return [];
    const a = spotAt(kind, from, 1);
    const b = spotAt(kind, to, 1);
    const off = (spot) => { const p = spotAt(kind, spot, 1); return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)); };
    const way = [];
    for (let s = from; s !== to;) {
      const l = near[s].filter((n) => steps[n.to] === steps[s] - 1).reduce((x, y) => (off(y.to) < off(x.to) - 1e-9 ? y : x));
      way.push(l);
      s = l.to;
    }
    return way;
  }
  /** The spot next to this one in the direction dx,dy, or the same spot when there is none that way. */
  function stepFrom(map, kind, spot, dx, dy) {
    const p = spotAt(kind, spot, 1);
    let best = { to: spot, d: 0.3 };
    for (const { to } of links(map).nodes[kind][spot] || []) {
      const q = spotAt(kind, to, 1);
      const d = ((q.x - p.x) * dx + (q.y - p.y) * dy) / Math.hypot(q.x - p.x, q.y - p.y);
      if (d > best.d + 1e-6) best = { to, d };
    }
    return best.to;
  }
  /** The road or river already there that a point is on, or null. */
  function lineNear(map, kind, x, y, R) {
    const h = hexAt(map, x, y, R);
    const { all, exits } = links(map);
    let best = null;
    for (const key of [...(h ? linksOf(map, h.col, h.row, kind) : []), ...exits[kind]]) {
      if (!map[LINES[kind].field][key]) continue;
      const { ends, out } = all[kind][key];
      const [a, b] = ends.map((s) => spotAt(kind, s, R));
      const t = Math.max(0.2, Math.min(out ? 1 : 0.8, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2)));
      const far = Math.hypot(a.x + t * (b.x - a.x) - x, a.y + t * (b.y - a.y) - y) / R;
      if (far < (kind === 'road' ? 0.38 : 0.3) && (!best || far < best.far)) best = { key, far };
    }
    return best && best.key;
  }

  // Small bends that look drawn by hand come from the link's key, so a map always looks the same.
  function bend(key, salt) { // -1 to 1
    let h = 2166136261 ^ salt;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h ^= h >>> 13;
    return ((h >>> 0) / 4294967295) * 2 - 1;
  }
  const add = (p, q, k = 1) => ({ x: p.x + q.x * k, y: p.y + q.y * k });
  const dot = (p, q) => p.x * q.x + p.y * q.y;
  const unit = (p) => { const n = Math.hypot(p.x, p.y) || 1; return { x: p.x / n, y: p.y / n }; };
  const pt = (p) => `${+p.x.toFixed(1)} ${+p.y.toFixed(1)}`;
  const curve = (a, b, c, d) => `M${pt(a)}C${pt(b)} ${pt(c)} ${pt(d)}`;

  /** The arms at every spot: from the middle of each link into the spot. `m` is where the line crosses the middle, `into` its
      direction there, and `k` the reach of its curves (less for an exit, which is shorter). Both sides of a link share them, so the line runs smoothly from spot to spot. */
  function armsOf(map, kind, R, shift, turn) {
    const arms = {};
    const mids = {};
    const all = links(map).all[kind];
    for (const key of Object.keys(map[LINES[kind].field]).sort()) {
      if (!all[key]) continue;
      const { ends } = all[key];
      const [a, b] = ends.map((s) => spotAt(kind, s, R));
      const dir = unit(add(b, a, -1));
      const k = Math.hypot(b.x - a.x, b.y - a.y) / (R * (kind === 'road' ? H : 1));
      const m = add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: -dir.y, y: dir.x }, shift * R * bend(key, 1));
      const w = turn * bend(key, 2);
      const along = { x: dir.x * Math.cos(w) - dir.y * Math.sin(w), y: dir.x * Math.sin(w) + dir.y * Math.cos(w) };
      const back = { x: -along.x, y: -along.y };
      mids[key] = { m, along };
      (arms[ends[0]] ||= []).push({ m, k, into: back, straight: { x: -dir.x, y: -dir.y } });
      (arms[ends[1]] ||= []).push({ m, k, into: along, straight: dir });
    }
    return { arms, mids };
  }

  /** The last bit of a road or river that leaves the map. */
  const leave = ([{ m, into, straight }], v, R) => curve(m, add(m, into, 0.12 * R), add(v, straight, -0.12 * R), v);

  /**
   * The roads, as one SVG path, the ends that leave the map as another (to be drawn with open ends), and a third with a short straight deck wherever a road crosses a river. At each hex the
   * two arms that are most in line make one smooth curve, and every other arm bends into it, as a side road does. Where there
   * is a place, the curve goes right through the center of the hex; elsewhere it may cut the corner a little.
   */
  function roadPaths(map, R) {
    const { arms, mids } = armsOf(map, 'road', R, 0.13, 0.2);
    const out = [];
    const exits = [];
    for (const [spot, list] of Object.entries(arms)) {
      const v = spotAt('road', spot, R);
      if (isExit(spot)) { exits.push(leave(list, v, R)); continue; }
      if (list.length === 1) {
        const [{ m, into, k }] = list;
        out.push(curve(m, add(m, into, 0.4 * k * R), add(v, into, -0.25 * R), v));
        continue;
      }
      let main = null;
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const d = dot(list[i].straight, list[j].straight);
        if (!main || d < main.d - 1e-6) main = { d, a: list[i], b: list[j] };
      }
      const { a, b } = main;
      const flow = unit(add(a.into, b.into, -1)); // the way the main road runs through the middle, from a to b
      let mid = v;
      if (placeAt(map, ...two(spot))) {
        out.push(curve(a.m, add(a.m, a.into, 0.4 * a.k * R), add(v, flow, -0.28 * R), v), curve(v, add(v, flow, 0.28 * R), add(b.m, b.into, 0.4 * b.k * R), b.m));
      } else {
        const c1 = add(a.m, a.into, 0.58 * a.k * R);
        const c2 = add(b.m, b.into, 0.58 * b.k * R);
        out.push(curve(a.m, c1, c2, b.m));
        mid = { x: (a.m.x + 3 * c1.x + 3 * c2.x + b.m.x) / 8, y: (a.m.y + 3 * c1.y + 3 * c2.y + b.m.y) / 8 };
      }
      for (const c of list) {
        if (c === a || c === b) continue;
        const lean = dot(c.into, flow) >= 0 ? 1 : -1;
        const join = unit(add({ x: c.into.x * 0.55, y: c.into.y * 0.55 }, flow, lean * 0.85));
        out.push(curve(c.m, add(c.m, c.into, 0.36 * c.k * R), add(mid, join, -0.36 * R), mid));
      }
    }
    const bridges = Object.keys(mids).filter((k) => map.rivers[k]).map((k) => `M${pt(add(mids[k].m, mids[k].along, -0.17 * R))}L${pt(add(mids[k].m, mids[k].along, 0.17 * R))}`);
    return { roads: out.join(''), exits: exits.join(''), bridges: bridges.join('') };
  }
  /**
   * Where a river that ends at a corner flows out into water: the point and the direction (in radians), or null when no hex
   * there is water. Water straight ahead is best; water beside the river's last stretch takes a turn off its border.
   */
  function mouthAt(map, v, straight, R) {
    const turned = (w) => ({ x: straight.x * Math.cos(w) - straight.y * Math.sin(w), y: straight.x * Math.sin(w) + straight.y * Math.cos(w) });
    const wet = (w) => {
      const p = add(v, turned(w), 0.3 * R);
      const h = hexAt(map, p.x, p.y, R);
      return h && map.terrain[at(h.col, h.row)] === 'water';
    };
    const side = [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3].find(wet);
    if (side === undefined) return null;
    const flow = turned(side * 0.6);
    return { ...(side ? add(v, turned(side), 0.2 * R) : v), angle: Math.atan2(flow.y, flow.x), flow };
  }
  /**
   * The rivers, as one SVG path; the stretches with an open end as another, for those that leave the map or flow into water;
   * and the mouths, where a river flows into water. The rivers keep so close to the borders that, drawn thick enough (0.2 R),
   * they cover them.
   */
  function riverPaths(map, R) {
    const { arms } = armsOf(map, 'river', R, 0.03, 0.12);
    const out = [];
    const exits = [];
    const mouths = [];
    for (const [spot, list] of Object.entries(arms)) {
      const v = spotAt('river', spot, R);
      if (isExit(spot)) { exits.push(leave(list, v, R)); continue; }
      if (list.length === 1) {
        const [{ m, into, k, straight }] = list;
        const mouth = mouthAt(map, v, straight, R);
        const end = mouth || v;
        (mouth ? exits : out).push(curve(m, add(m, into, 0.2 * k * R), add(end, mouth ? mouth.flow : straight, -0.15 * R), end));
        if (mouth) mouths.push({ x: mouth.x, y: mouth.y, angle: mouth.angle });
      }
      if (list.length > 2) out.push(`M${pt(v)}h0.01`); // (fills the middle of a fork)
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        out.push(curve(list[i].m, add(list[i].m, list[i].into, 0.44 * list[i].k * R), add(list[j].m, list[j].into, 0.44 * list[j].k * R), list[j].m));
      }
    }
    return { rivers: out.join(''), exits: exits.join(''), mouths };
  }

  // ---- share links: #v=5&s=10x10&n=Name&h=<terrain>&r=<roads>&i=<rivers>&rx=&ix=<their exits>&t=<towns>&d=<dungeons>&p=<points of interest>&u=<ruins> ----
  // h reads the hexes row by row, a letter each ('-' is blank) with a count when several in a row match; blanks at the
  // end are left out. r and i read them the same way: a letter says which of a hex's own links (see links) have a road or river,
  // a to g for 1 to 7,
  // adding 1 for s, 2 for d and 4 for u. rx and ix go through the exits in the order links() lists them, with x for each in use. t, d, p and u are col:row:name, joined by commas. Old links must keep opening: a change
  // to this format takes a new LINK_VERSION, and parseLink keeps reading the old ones.

  /** A letter for each of these, as a short text; `letter` gives '-' for nothing. */
  function pack(list, letter) {
    let text = '';
    let run = '-';
    let count = 0;
    const flush = () => { if (count) text += run + (count > 1 ? count : ''); };
    for (const one of list) {
      const l = letter(one);
      if (l === run) count++;
      else { flush(); run = l; count = 1; }
    }
    if (run !== '-') flush();
    return text;
  }
  /** Read such a text back: calls each(one, letter) for those that have a letter. */
  function unpack(list, text, each) {
    let i = 0;
    for (const [, letter, n] of (text || '').matchAll(/([a-z-])(\d*)/g)) {
      const end = Math.min(list.length, i + (n ? +n : 1));
      if (letter !== '-') for (let k = i; k < end; k++) each(list[k], letter);
      i = end;
    }
  }
  /** The hexes, row by row. */
  const hexes = ({ cols, rows }) => Array.from({ length: cols * rows }, (_, i) => at(i % cols, Math.floor(i / cols)));
  const SIDES = ['s', 'd', 'u'];

  function toLink(map) {
    const cells = hexes(map);
    const { all, exits } = links(map);
    const h = pack(cells, (hex) => (map.terrain[hex] ? TERRAINS[map.terrain[hex]].code : '-'));
    const parts = [`v=${LINK_VERSION}`, `s=${map.cols}x${map.rows}`];
    if (map.name) parts.push(`n=${encodeURIComponent(map.name)}`);
    if (h) parts.push(`h=${h}`);
    for (const [kind, { field, code }] of Object.entries(LINES)) {
      const has = (key) => map[field][key] && !all[kind][key].out;
      const text = pack(cells, (hex) => '-abcdefg'[SIDES.reduce((n, side, i) => n + (has(`${hex},${side}`) ? 1 << i : 0), 0)]);
      if (text) parts.push(`${code}=${text}`);
      const ends = pack(exits[kind], (key) => (map[field][key] ? 'x' : '-'));
      if (ends) parts.push(`${code}x=${ends}`);
    }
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
      const cells = hexes(map);
      const { all, exits } = links(map);
      unpack(cells, got.h, (hex, letter) => { if (BY_CODE[letter]) map.terrain[hex] = BY_CODE[letter]; });
      let out = map;
      for (const [kind, { code }] of Object.entries(LINES)) {
        const keys = [];
        unpack(cells, got[code], (hex, letter) => SIDES.forEach((side, i) => { if ((letter.charCodeAt(0) - 96) & (1 << i)) keys.push(`${hex},${side}`); }));
        const ends = [];
        unpack(exits[kind], got[`${code}x`], (key) => ends.push(key));
        out = addLines(out, kind, [...keys.filter((k) => all[kind][k] && !all[kind][k].out), ...ends]);
      }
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
    LINK_VERSION, DEFAULT_SIZE, MAX_SIZE, MAX_NAME, TERRAINS, PLACES, LINES, at, label, isSize, inside, create, placeAt, marked, paint, fillBlank,
    addPlace, renamePlace, removePlace, erase, resize, center, extent, corners, hexAt, toLink, parseLink,
    linksOf, isExit, addLines, removeLines, spotAt, spotNear, route, stepFrom, lineNear, roadPaths, riverPaths,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HexMap;
  else window.HexMap = HexMap;
})();
