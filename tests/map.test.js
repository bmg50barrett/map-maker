// The Map Maker engine: sizes, edits, geometry and share links.
//   node tests/map.test.js
const assert = require('assert');
const M = require('../map.js');
let failures = 0;
const test = (name, fn) => { try { fn(); } catch (err) { failures++; console.log(`  FAIL ${name}: ${err.message}`); } };

test('a new map is 10 x 10 and blank', () => {
  const m = M.create();
  assert.deepStrictEqual([m.cols, m.rows, M.marked(m)], [10, 10, 0]);
  for (const bad of [0, -1, 1.5, NaN, M.MAX_SIZE + 1]) assert.throws(() => M.create(bad, 5), RangeError);
});
test('edits return a new map and leave the old one alone', () => {
  const a = M.create();
  const b = M.addPlace(M.paint(a, 2, 3, 'forest'), 'town', 2, 3, '  Barrow   ford ');
  assert.strictEqual(M.marked(a), 0);
  assert.strictEqual(b.terrain['2,3'], 'forest');
  assert.strictEqual(M.placeAt(b, 2, 3).name, 'Barrow ford');
  assert.strictEqual(M.paint(b, 2, 3, 'forest'), b, 'no change, same map');
  assert.strictEqual(M.paint(b, 10, 0, 'forest'), b, 'outside');
  assert.strictEqual(M.paint(b, 0, 0, 'lava'), b, 'unknown terrain');
  assert.strictEqual(M.marked(M.erase(b, 2, 3)), 0);
});
test('one place to a hex, numbered names, no empty names', () => {
  let m = M.addPlace(M.addPlace(M.create(), 'town', 0, 0), 'town', 1, 1);
  assert.deepStrictEqual(m.places.map((t) => t.name), ['Town 1', 'Town 2']);
  assert.strictEqual(M.addPlace(m, 'dungeon', 0, 0, 'Again'), m);
  assert.strictEqual(M.addPlace(m, 'castle', 3, 3), m);
  assert.strictEqual(M.addPlace(m, 'dungeon', 3, 3).places[2].name, 'Dungeon 1');
  m = M.addPlace(M.removePlace(m, 0, 0), 'town', 5, 5);
  assert.deepStrictEqual(m.places.map((t) => t.name), ['Town 2', 'Town 1']);
  assert.strictEqual(M.renamePlace(m, 5, 5, '  '), m);
});
test('resizing keeps hex numbers and cuts off the rest', () => {
  let m = M.addPlace(M.paint(M.paint(M.create(), 1, 1, 'hills'), 9, 9, 'water'), 'town', 9, 0, 'Edge');
  m = M.resize(m, 5, 12);
  assert.deepStrictEqual([m.cols, m.rows, m.terrain, m.places], [5, 12, { '1,1': 'hills' }, []]);
});
test('filling leaves marked hexes as they are', () => {
  const m = M.fillBlank(M.paint(M.create(4, 3), 0, 0, 'water'), 'grassland');
  assert.strictEqual(Object.keys(m.terrain).length, 12);
  assert.strictEqual(m.terrain['0,0'], 'water');
});
test('hexAt finds the nearest center, and nothing outside', () => {
  const m = M.create(7, 6);
  const R = 50;
  const size = M.extent(7, 6, R);
  for (let x = -40; x < size.width + 40; x += 7.3) for (let y = -40; y < size.height + 40; y += 6.7) {
    let best = null;
    for (let c = -2; c < 9; c++) for (let r = -2; r < 8; r++) {
      const p = M.center(Math.abs(c) === 1 && c < 0 ? 1 : c, r, R); // (column -1 stands as low as column 1)
      const px = R * (1 + 1.5 * c);
      const d = Math.hypot(px - x, p.y - y);
      if (!best || d < best.d) best = { d, c, r };
    }
    const want = M.inside(m, best.c, best.r) ? { col: best.c, row: best.r } : null;
    assert.deepStrictEqual(M.hexAt(m, x, y, R), want, `${x},${y}`);
  }
});
test('hexes are numbered from 0101', () => assert.deepStrictEqual([M.label(0, 0), M.label(2, 9)], ['0101', '0310']));

test('a link holds the whole map', () => {
  const keys = Object.keys(M.LOOKS);
  for (const [cols, rows] of [[10, 10], [1, 1], [3, 17], [60, 60]]) {
    let m = M.create(cols, rows);
    m.name = 'Vale & "Mere", 50% done';
    for (let i = 0; i < cols * rows; i += 1 + (i % 4)) m = i % 97 < 90 ? { ...m, terrain: { ...m.terrain, [M.at(i % cols, Math.floor(i / cols))]: keys[Math.floor(i / 6) % keys.length] } } : m;
    m = M.addPlace(M.addPlace(m, 'town', 0, 0, "Queen's Rest, by: the & sea = #1"), 'dungeon', cols - 1, rows - 1, 'Æthelred’s Burh');
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      m = c * r > 40 ? m : M.addLines(M.addLines(m, 'road', M.linksOf(m, c, r).filter((k, i) => (c + r + i) % 3)), 'river', M.linksOf(m, c, r, 'river').filter((k, i) => (c * r + i) % 2));
    }
    assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
  }
  assert.strictEqual(M.toLink(M.create()), '#v=11&s=10x10');
});
test('links made with version 1 keep opening', () => {
  const m = M.parseLink('#v=1&s=4x3&n=Old%20Vale&h=g2-fh4msdnw&t=2:1:Mere');
  assert.strictEqual(m.name, 'Old Vale');
  assert.deepStrictEqual(m.places, [{ kind: 'town', col: 1, row: 0, name: 'Mere' }]);
  assert.deepStrictEqual(m.terrain, { '0,0': 'grassland', '1,0': 'grassland', '3,0': 'forest', '0,1': 'hills', '1,1': 'hills', '2,1': 'hills', '3,1': 'hills', '0,2': 'mountains', '1,2': 'swamp', '2,2': 'desert', '3,2': 'snow' });
});
test('links made with version 2 keep opening', () => {
  const m = M.parseLink('#v=2&s=4x3&h=f&t=2:1:Mere&d=4:3:The%20Pit');
  assert.deepStrictEqual(m.places, [{ kind: 'town', col: 1, row: 0, name: 'Mere' }, { kind: 'dungeon', col: 3, row: 2, name: 'The Pit' }]);
});
test('links made with version 3 keep opening', () => {
  const m = M.parseLink('#v=3&s=4x3&d=4:3:Pit&p=1:2:Old%20Stones');
  assert.deepStrictEqual(m.places, [{ kind: 'dungeon', col: 3, row: 2, name: 'Pit' }, { kind: 'poi', col: 0, row: 1, name: 'Old Stones' }]);
  assert.strictEqual(M.addPlace(m, 'poi', 2, 2).places[2].name, 'POI 1');
  assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
});
test('hills stack with forest, jungle and desert, and come apart again', () => {
  const on = (m) => m.terrain['1,1'];
  const lay = (...list) => list.reduce((m, t) => M.lay(m, 1, 1, t), M.create(3, 3));
  for (const [cover, both] of [['lightForest', 'lightForestedHills'], ['forest', 'forestedHills'], ['jungle', 'jungleHills'], ['desert', 'dunes']]) {
    for (const m of [lay('hills', cover), lay(cover, 'hills')]) {
      assert.strictEqual(on(m), both);
      assert.strictEqual(on(M.lift(m, 1, 1, cover)), 'hills');
      assert.strictEqual(on(M.lift(m, 1, 1, 'hills')), cover);
      assert.strictEqual(M.lift(m, 1, 1, 'water'), m);
      assert.strictEqual(M.lay(m, 1, 1, 'hills'), m);
      assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
      assert.strictEqual(on(M.lay(m, 1, 1, 'water')), 'water');
    }
  }
  assert.strictEqual(on(lay('hills', 'forest', 'jungle')), 'jungleHills', 'one cover takes the place of another');
  assert.strictEqual(on(lay('forest', 'desert')), 'desert', 'no such pair');
  assert.strictEqual(on(lay('hills', 'lightForest', 'forest')), 'forestedHills', 'a light forest grows heavy');
  assert.strictEqual(on(lay('mountains', 'hills')), 'hills');
  const one = lay('hills');
  assert.strictEqual(M.lift(one, 1, 1, 'hills'), one, 'on its own it stays');
});
test('trails work as roads do, and join them', () => {
  const m = M.create(5, 5);
  const way = M.route(m, 'trail', '0,1', '4,2').map((l) => l.key);
  assert.deepStrictEqual(way, M.route(m, 'road', '0,1', '4,2').map((l) => l.key));
  const trail = M.addLines(m, 'trail', [...way, '4,2,d']);
  assert.deepStrictEqual(M.parseLink(M.toLink(trail)), trail);
  assert.strictEqual(M.marked(trail), 5);
  const { trails, roads, exits } = M.roadPaths(trail, 50);
  assert.ok(!roads && !exits && !/NaN|undefined/.test(trails));
  const at = [...trails.matchAll(/M(\S+) (\S+)h/g)].map(([, x, y]) => ({ x: +x, y: +y }));
  for (const p of at) { // evenly spaced, across hexes too
    const near = Math.min(...at.filter((q) => q !== p).map((q) => Math.hypot(p.x - q.x, p.y - q.y)));
    assert.ok(near > 8 && near < 13, `${near} apart`);
  }
  // a road takes a trail's place, and the other way round
  const both = M.addLines(trail, 'road', way.slice(0, 2));
  assert.deepStrictEqual([Object.keys(both.roads).length, Object.keys(both.trails).length], [2, 3]);
  assert.strictEqual(Object.keys(M.addLines(both, 'trail', way).roads).length, 0);
  assert.ok(M.roadPaths(both, 50).roads && M.roadPaths(both, 50).trails);
  assert.strictEqual(M.marked(M.erase(M.addLines(m, 'trail', ['2,2,s']), 2, 2)), 0);
});
test('links made with version 8 keep opening', () => {
  const m = M.parseLink('#v=8&s=3x3&r=a&a=-b&ax=x');
  assert.deepStrictEqual([Object.keys(m.roads), Object.keys(m.trails).length], [['0,0,s'], 2]);
});
test('links made with version 10 keep opening', () => {
  assert.deepStrictEqual(M.parseLink('#v=10&s=4x1&h=aobi').terrain, { '0,0': 'farmland', '1,0': 'lightForest', '2,0': 'badlands', '3,0': 'lightForestedHills' });
});
test('links made with version 7 keep opening', () => {
  assert.deepStrictEqual(M.parseLink('#v=7&s=3x1&h=kle').terrain, { '0,0': 'forestedHills', '1,0': 'jungleHills', '2,0': 'dunes' });
});
test('links made with version 6 keep opening', () => {
  assert.deepStrictEqual(M.parseLink('#v=6&s=3x3&h=gj2-f').terrain, { '0,0': 'grassland', '1,0': 'jungle', '2,0': 'jungle', '1,1': 'forest' });
});
test('links made with version 5 keep opening', () => {
  const m = M.parseLink('#v=5&s=3x3&r=a&rx=x-3x&ix=-x&u=2:2:Old%20Hall');
  assert.deepStrictEqual(Object.keys(m.roads), ['0,0,s', '-1,-1,d', '-1,1,u']);
  assert.deepStrictEqual(Object.keys(m.rivers), ['0,0,d,v']);
  assert.deepStrictEqual(m.places, [{ kind: 'ruins', col: 1, row: 1, name: 'Old Hall' }]);
});
test('links made with version 4 keep opening', () => {
  const m = M.parseLink('#v=4&s=3x3&r=gb-a&i=-2e');
  assert.deepStrictEqual(Object.keys(m.roads).sort(), ['0,0,d', '0,0,s', '0,1,s', '1,0,d']);
  assert.deepStrictEqual(Object.keys(m.rivers), ['2,0,s']);
  assert.deepStrictEqual(Object.keys(M.parseLink('#v=4&s=3x3&i=-3e').rivers).sort(), ['0,1,s', '0,1,u']);
});
test('neighbors share one link, whose ends are real corners of both hexes', () => {
  const m = M.create(5, 5);
  assert.strictEqual(M.linksOf(m, 2, 2).length, 6);
  assert.strictEqual(M.linksOf(m, 0, 0).length, 6);
  assert.strictEqual(M.linksOf(m, 2, 2, 'river').length, 6);
  assert.strictEqual(M.linksOf(m, 0, 0, 'river').length, 4); // (two borders, each with an exit)
  assert.strictEqual(M.linksOf(M.create(1, 1), 0, 0, 'river').length, 0);
  for (const key of M.linksOf(m, 2, 2)) for (const kind of ['road', 'river']) {
    const one = M.addLines(m, kind, [key]);
    assert.strictEqual(M.marked(one), 1);
    assert.strictEqual(M.marked(M.erase(one, 2, 2)), 0);
    assert.strictEqual(M.addLines(one, kind, [key]), one);
  }
  assert.strictEqual(M.addLines(m, 'road', ['5,4,s', '9,9,d']), m, 'links off the map');
});
test('routes join spot to spot, the shortest way', () => {
  const m = M.create(8, 8);
  for (const [kind, from, to, n] of [['road', '0,0', '0,5', 5], ['road', '0,0', '7,0', 7], ['road', '3,3', '3,3', 0]]) assert.strictEqual(M.route(m, kind, from, to).length, n);
  const a = M.spotNear(m, 'river', 130, 130, 50).spot;
  const b = M.spotNear(m, 'river', 420, 380, 50).spot;
  const way = M.route(m, 'river', a, b);
  let on = a;
  for (const l of way) {
    const [p, q] = [on, l.to].map((s) => M.spotAt('river', s, 50));
    assert.ok(Math.abs(Math.hypot(p.x - q.x, p.y - q.y) - 50) < 0.01, 'one border long');
    on = l.to;
  }
  assert.strictEqual(on, b);
});
test('a road is under the middle of its link, and a river under its border', () => {
  const m = M.addLines(M.addLines(M.create(5, 5), 'road', ['2,2,s']), 'river', ['2,2,d']);
  const a = M.center(2, 2, 50);
  assert.strictEqual(M.lineNear(m, 'road', a.x, a.y + 40, 50), '2,2,s');
  assert.strictEqual(M.lineNear(m, 'river', a.x + 37, a.y + 21, 50), '2,2,d');
  assert.strictEqual(M.lineNear(m, 'river', a.x, a.y - 40, 50), null);
  assert.strictEqual(M.spotNear(m, 'river', -400, -400, 50), null);
});
test('a smaller map cuts off its roads and rivers', () => {
  const m = M.addLines(M.addLines(M.create(5, 5), 'road', ['2,2,s', '0,0,s']), 'river', ['3,3,d', '0,0,d']);
  const s = M.resize(m, 3, 3);
  assert.deepStrictEqual([Object.keys(s.roads).sort(), Object.keys(s.rivers)], [['0,0,s', '2,2,s'], ['0,0,d']]);
});
test('drawings are smooth paths with no broken numbers', () => {
  let m = M.create(6, 6);
  for (let c = 0; c < 6; c++) for (let r = 0; r < 6; r++) m = M.addLines(M.addLines(m, 'road', M.linksOf(m, c, r).slice(c % 3)), 'river', M.linksOf(m, c, r, 'river').slice(r % 4));
  m = M.addPlace(m, 'town', 2, 2);
  const { roads, bridges, exits } = M.roadPaths(m, 50);
  for (const d of [roads, bridges, exits, M.riverPaths(m, 50).rivers, M.riverPaths(m, 50).exits]) assert.ok(d && !/NaN|undefined|Infinity|e-/.test(d));
  const size = M.extent(6, 6, 50);
  for (const d of [roads, exits, M.riverPaths(m, 50).rivers, M.riverPaths(m, 50).exits]) for (const [, x, y] of d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) {
    assert.ok(+x > -40 && +y > -40 && +x < size.width + 40 && +y < size.height + 40, `${x} ${y} is far off the map`);
  }
  assert.deepStrictEqual(M.roadPaths(M.create(), 50), { roads: '', exits: '', trails: '', bridges: '' });
});
test('a river that ends at water flows into it', () => {
  const river = M.addLines(M.create(5, 5), 'river', ['2,2,s']); // (its ends touch 2,2 and 2,3, and 1,2 to the left and 3,2 to the right)
  const mouths = (...wet) => M.riverPaths(wet.reduce((m, [c, r]) => M.paint(m, c, r, 'water'), river), 50).mouths;
  assert.deepStrictEqual(mouths(), []);
  assert.deepStrictEqual(mouths([0, 0], [4, 4]), []);
  assert.strictEqual(mouths([3, 2])[0].angle, 0);
  assert.strictEqual(mouths([1, 2], [3, 2]).length, 2);
  for (const wet of [[2, 2], [2, 3], [1, 2], [3, 2]]) for (const { x, y } of mouths(wet)) assert.ok(Math.hypot(x - M.center(...wet, 50).x, y - M.center(...wet, 50).y) < 51, 'in or at the water hex');
  assert.strictEqual(mouths([2, 2]).length, 2, 'water beside it');
  const on = M.addLines(M.paint(river, 3, 2, 'water'), 'river', ['2,2,d']);
  assert.strictEqual(M.riverPaths(on, 50).mouths.length, 1, 'only where it ends (now at 3,1 or 3,2)');
});
test('roads and rivers can leave the map, and only there', () => {
  for (const [cols, rows] of [[5, 5], [4, 7], [1, 3], [3, 1], [1, 1]]) {
    const m = M.create(cols, rows);
    const { width, height } = M.extent(cols, rows, 50);
    const spots = new Set();
    for (const kind of ['road', 'trail', 'river']) for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) for (const key of M.linksOf(m, c, r, kind)) {
      const one = M.addLines(m, kind, [key]);
      const exits = kind === 'trail' ? !M.addLines(one, 'road', [key]).trails[key] && M.roadPaths(M.addLines(m, 'road', [key]), 50).exits : (kind === 'road' ? M.roadPaths(one, 50) : M.riverPaths(one, 50)).exits;
      if (!exits) continue;
      const spot = kind !== 'river' ? [`${key},a`, `${key},b`].find((s) => M.route(m, kind, M.at(c, r), s).length === 1) : key;
      const p = M.spotAt(kind, spot, 50);
      spots.add(`${Math.round(p.x)},${Math.round(p.y)}`);
      assert.strictEqual(M.hexAt(m, p.x, p.y, 50), null, 'ends off the map');
      assert.ok(p.x > -26 && p.y > -26 && p.x < width + 26 && p.y < height + 26, 'but close by');
      assert.strictEqual(M.spotNear(m, kind, p.x, p.y, 50).spot, spot);
      assert.strictEqual(M.lineNear(one, kind, p.x, p.y, 50), key);
      assert.deepStrictEqual(M.parseLink(M.toLink(one)), one);
      assert.strictEqual(M.marked(M.erase(one, c, r)), 0);
    }
    if (cols === 1 && rows === 1) assert.strictEqual(spots.size, 6);
  }
  assert.ok(!M.spotNear(M.create(), 'road', -200, 100, 50));
});
test('a river cut by a smaller map runs on off its edge; a bigger map takes a road into the new hex', () => {
  const m = M.addLines(M.create(3, 5), 'river', ['0,1,d', '0,2,u', '0,1,s', '0,2,d']);
  const s = M.resize(m, 3, 2);
  assert.deepStrictEqual(Object.keys(s.rivers).sort(), ['0,1,d', '0,1,d,u']);
  assert.deepStrictEqual(Object.keys(M.resize(s, 3, 5).rivers), ['0,1,d']);
  const road = M.resize(M.addLines(M.create(3, 3), 'road', ['1,2,s']), 3, 4);
  assert.strictEqual(M.route(road, 'road', '1,2', '1,3')[0].key, '1,2,s');
  assert.ok(road.roads['1,2,s'] && !M.roadPaths(road, 50).exits);
});
test('bad links are refused, not half read', () => {
  for (const bad of ['', '#', '#v=1', '#v=1&s=0x5', '#v=1&s=999x5', '#v=1&s=5x5&n=%E0%A4%A', '#hello']) assert.strictEqual(M.parseLink(bad), null, bad);
  assert.deepStrictEqual(M.parseLink('#v=99&s=5x5'), { tooNew: true });
  assert.strictEqual(M.marked(M.parseLink('#v=1&s=2x2&h=g999999999&t=9:9:Out')), 4);
});
test('every terrain has its own letter, both themes and a drawing (water is plain)', () => {
  const all = Object.values(M.LOOKS);
  assert.strictEqual(new Set(all.map((t) => t.code)).size, all.length);
  for (const t of all) assert.ok(/^[a-z]$/.test(t.code) && t.fill.length === 2 && (t.of ? t.of.every((k) => t.art.includes(`var(--${k}-mark)`)) : t.mark.length === 2) && (t.art || t.code === 'w'), t.label);
});

// ---- travel ----
const strip = (terrain, n = 12) => M.fillBlank(M.create(1, n), terrain); // one column, so there is one way
const go = (m, n, ride) => M.travel(m, ['0,0', `0,${n}`], ride);
const keys = (n) => Array.from({ length: n }, (_, i) => `0,${i},s`);
test('hours to enter a hex, on foot and on horseback, with a road, a trail and neither', () => {
  const want = { grassland: [1, 1, 2, 0.5, 0.5, 1], hills: [1, 1, 2, 0.5, 0.5, 1], farmland: [1, 1, 2, 0.5, 0.5, 1], mountains: [1, 4, 8, 0.5, 4, 8], lightForest: [1, 1.5, 3, 0.5, 1.5, 3], badlands: [1, 1.5, 3, 0.5, 1.5, 3] };
  for (const t of Object.keys(M.LOOKS)) {
    if (t === 'water') continue;
    const m = strip(t);
    const ways = [M.addLines(m, 'road', keys(1)), M.addLines(m, 'trail', keys(1)), m];
    assert.deepStrictEqual([false, true].flatMap((ride) => ways.map((w) => go(w, 1, ride).hours)), want[t] || [1, 2, 4, 0.5, 2, 4], t);
  }
  assert.strictEqual(go(M.create(1, 3), 2).hours, 4, 'blank hexes count as grassland');
  const half = go(M.addLines(strip('grassland'), 'road', keys(3)), 3, true);
  assert.deepStrictEqual([half.miles, half.hours, half.days], [9, 1.5, 1]);
});
test('8 hours a day: a hex that does not fit waits for the morning', () => {
  let m = M.paint(strip('forest'), 0, 2, 'mountains'); // 4, then 8, then 4
  assert.deepStrictEqual([go(m, 1).days, go(m, 2).days, go(m, 3).days], [1, 2, 3]);
  assert.deepStrictEqual(go(m, 3).camps, ['0,1', '0,2']);
  assert.strictEqual(go(m, 3).hours, 16);
  assert.deepStrictEqual([go(strip('forest'), 2).days, go(strip('forest'), 2).camps], [1, []], 'exactly one day');
  const stops = M.travel(m, ['0,0', '0,1', '0,2', '0,3']);
  assert.deepStrictEqual([stops.days, stops.hours, stops.legs.map((l) => l.hours)], [3, 16, [4, 8, 4]], 'the day goes on past a stop');
  m = M.setMiles(strip('mountains'), 6);
  assert.deepStrictEqual([go(m, 1).days, go(m, 2).days], [2, 4], 'a hex of 16 hours');
  m = M.setMiles(M.addLines(strip('grassland'), 'road', keys(11)), 1);
  assert.deepStrictEqual([go(m, 1).hours, go(m, 3).hours, go(m, 4).hours, go(m, 11).miles], [0.5, 1, 1.5, 11], 'thirds of an hour');
});
test('a road counts only when it is followed; the fastest way takes it', () => {
  let m = M.fillBlank(M.create(3, 6), 'forest');
  const down = (c) => Array.from({ length: 5 }, (_, i) => `${c},${i},s`);
  m = M.addLines(M.addLines(m, 'road', down(0)), 'road', down(1));
  assert.strictEqual(M.travel(m, ['0,2', '1,2']).hours, 4, 'from one road over to another beside it');
  assert.strictEqual(M.travel(m, ['0,0', '0,5']).hours, 5);
  const near = M.travel(m, ['2,0', '2,5']); // along the column 20 hours; over to the road and back is less
  assert.ok(near.hours < 20 && near.legs[0].way.some((l) => m.roads[l.key]));
});
test('water: no way across but a road or trail, and a way round', () => {
  let m = M.paint(strip('grassland', 5), 0, 2, 'water');
  assert.deepStrictEqual([go(m, 4).blocked, go(m, 4).legs.length, go(m, 1).blocked], [0, 0, -1]);
  assert.strictEqual(go(M.addLines(m, 'road', keys(4)), 4).hours, 4);
  assert.strictEqual(go(M.addLines(m, 'trail', keys(4)), 4).hours, 4);
  assert.strictEqual(M.travel(m, ['0,2', '0,1']).hours, 2, 'off the water is fine');
  m = M.paint(M.create(3, 3), 1, 1, 'water');
  assert.ok(!M.travel(m, ['1,0', '1,2']).legs[0].way.some((l) => l.to === '1,1'));
});
test('rivers add no time; crossings without a bridge are counted', () => {
  const m = M.addLines(strip('grassland', 4), 'river', keys(3));
  const wet = M.travel(M.addLines(m, 'road', ['0,1,s']), ['0,0', '0,3']);
  assert.deepStrictEqual([wet.hours, wet.fords], [5, [{ from: '0,0', to: '0,1' }, { from: '0,2', to: '0,3' }]]);
  assert.strictEqual(M.travel(M.addLines(M.create(3, 4), 'river', ['1,1,s']), ['1,0', '1,3']).fords.length, 1, 'no detour that costs time');
});
test('the way found is never slower than any other (checked against every simple path)', () => {
  let seed = 7;
  const roll = (n) => (seed = (seed * 48271) % 2147483647) % n;
  const kinds = [...Object.keys(M.LOOKS), 'water'];
  for (let run = 0; run < 40; run++) {
    let m = M.create(3, 3);
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) {
      m = M.paint(m, c, r, kinds[roll(kinds.length)]);
      for (const kind of ['road', 'trail', 'river']) m = M.addLines(m, kind, M.linksOf(m, c, r, 'road').filter((k) => roll(6) === 0 && M.linksOf(m, c, r, kind).includes(k)));
    }
    const ride = !!roll(2);
    const step = (a, b) => { const t = M.travel(m, [a, b], ride); return t.legs[0] && t.legs[0].way.length === 1 ? t.legs[0].way[0].hours : null; };
    const hexes = Array.from({ length: 9 }, (_, i) => `${i % 3},${Math.floor(i / 3)}`);
    let best = Infinity;
    const walk = (at, seen, clock) => {
      if (at === '2,2') { best = Math.min(best, clock); return; }
      for (const to of hexes) {
        if (seen.includes(to) || M.route(m, 'road', at, to).length !== 1) continue;
        const t = step(at, to);
        if (t === null) continue; // (no way straight over, or a detour is faster)
        const left = 8 - (clock % 8);
        walk(to, [...seen, to], (t > left && left < 8 ? clock + left : clock) + t);
      }
    };
    walk('0,0', ['0,0'], 0);
    const got = M.travel(m, ['0,0', '2,2'], ride);
    const end = got.legs[0] ? got.legs[0].way.at(-1).clock : Infinity;
    assert.strictEqual(end, best, `run ${run}`);
  }
});
test('hex size and travel times: they scale together, and links keep them', () => {
  let m = M.setMiles(M.create(), 6);
  assert.deepStrictEqual([M.hoursFor(m, 'road'), M.hoursFor(m, 'mountains')], [2, 16]);
  m = M.setHours(m, 'forestedHills', 12);
  assert.strictEqual(M.hoursFor(M.setMiles(m, 3), 'forestedHills'), 6);
  assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
  assert.ok(M.toLink(m).endsWith('&m=6&w=k12'));
  assert.deepStrictEqual(M.setHours(m, 'forestedHills', 8).hours, {}, 'the usual time is not kept');
  assert.deepStrictEqual(M.setHours(m, 'forestedHills', null).hours, {});
  for (const bad of [0, -1, NaN, 1e4, 0.001]) { assert.throws(() => M.setMiles(m, bad), RangeError); assert.throws(() => M.setHours(m, 'road', bad), RangeError); }
  const old = M.parseLink('#v=8&s=5x5&h=g3');
  assert.deepStrictEqual([old.miles, old.hours], [3, {}]);
  assert.deepStrictEqual(M.parseLink('#v=9&s=5x5&m=-4&w=r0,z9,,gx'), M.create(5, 5), 'nonsense is left out');
  assert.strictEqual(new Set(Object.values(M.TRAVEL).map((t) => t.code)).size, Object.keys(M.TRAVEL).length);
});
test('a journey over the biggest map is quick', () => {
  const m = M.create(60, 60);
  const start = Date.now();
  assert.strictEqual(M.travel(m, ['0,0', '59,59']).legs[0].way.length, 89);
  assert.ok(Date.now() - start < 1000);
});

// ---- encounters (with a stand-in for the Encounter Roller) ----
test('every terrain has habitats, a stack those of both, a blank hex those of grassland', () => {
  assert.deepStrictEqual(Object.keys(M.HABITATS).sort(), Object.keys(M.TERRAINS).sort());
  const on = (t) => M.habitatsOf(M.paint(M.create(), 1, 1, t), 1, 1);
  assert.deepStrictEqual([on(null), on('forestedHills'), on('dunes'), on('water')], [['grassland'], ['hill', 'forest'], ['hill', 'desert'], ['coastal', 'underwater']]);
});
test('water with water on every side is not coastal', () => {
  const sea = M.fillBlank(M.create(5, 5), 'water');
  const [open, shore] = [['underwater'], ['coastal', 'underwater']];
  for (const [c, r] of [[2, 2], [0, 0], [4, 3]]) assert.deepStrictEqual(M.habitatsOf(sea, c, r), open, 'past the edge does not count');
  for (const land of ['desert', null]) {
    const m = M.paint(sea, 2, 2, land);
    const beside = [];
    for (let c = 0; c < 5; c++) for (let r = 0; r < 5; r++) if (m.terrain[M.at(c, r)] === 'water' && M.habitatsOf(m, c, r).length === 2) { assert.deepStrictEqual(M.habitatsOf(m, c, r), shore); beside.push(M.at(c, r)); }
    assert.deepStrictEqual(beside.sort(), ['1,1', '1,2', '2,1', '2,3', '3,1', '3,2'], 'the six round the land');
  }
});
test('rolling asks the roller for the hex, and rolls again when nothing fits', () => {
  const asked = [];
  const roller = (fits) => ({ roll: (o) => { asked.push(o); return { code: `C1.x${o.ops}`, encounter: fits(o.ops) }; } });
  const m = M.paint(M.create(), 1, 1, 'swamp');
  const go = (fits, random) => M.rollEncounter(roller(fits), m, 1, 1, { levels: [3, 4], difficulties: ['low', 'high'] }, random);
  assert.strictEqual(go(() => ({ ok: true }), () => 0.5), 'C1.x');
  assert.deepStrictEqual(asked[0], { levels: [3, 4], difficulty: 'high', area: 'certain', table: 'shapes', env: ['swamp'], habitats: 3, seed: 2 ** 31, ops: '' });
  assert.strictEqual(go((ops) => ({ ok: ops.length === 2 })), 'C1.xtt');
  assert.strictEqual(go(() => ({ ok: true, crowded: true })), 'C1.xttttt', 'a crowd if there is nothing else');
  assert.strictEqual(go(() => ({ ok: false })), null);
  asked.length = 0;
  for (let i = 0; i < 60; i++) go(() => ({ ok: true }));
  assert.deepStrictEqual([...new Set(asked.map((o) => o.difficulty))].sort(), ['high', 'low']);
});
test('the chosen books go to the roller', () => {
  const asked = [];
  const E = { roll: (o) => { asked.push(o.books); return { code: 'C1.x', encounter: { ok: true } }; } };
  M.rollEncounter(E, M.create(), 1, 1, { levels: [3], difficulties: ['low'], books: ['ToB1'] });
  M.rollEncounter(E, M.create(), 1, 1, { levels: [3], difficulties: ['low'] });
  assert.deepStrictEqual(asked, [['ToB1'], undefined]);
});
test('an encounter is out of date when its hex no longer has the habitats it was rolled for', () => {
  const on = (env, t) => M.outOfDate(M.setEncounter(M.paint(M.create(), 1, 1, t), 1, 1, `C1.3.1100..f.1..shapes..${env}.h3`), 1, 1);
  for (const [env, t] of [['grassland', null], ['grassland', 'farmland'], ['forest', 'jungle'], ['forest', 'forestedHills'], ['hill', 'badlands'], ['forest+hill', 'forestedHills'], ['underwater', 'water']]) assert.strictEqual(on(env, t), null, `${env} on ${t}`);
  assert.deepStrictEqual([on('grassland', 'water'), on('desert+hill', 'desert')], [['grassland'], ['desert', 'hill']]);
  // the sea round it matters too: a shore fight is out of date once there is no shore
  const shore = M.setEncounter(M.fillBlank(M.paint(M.create(5, 5), 2, 1, 'desert'), 'water'), 2, 2, 'C1.3.1100..f.1..shapes..coastal+underwater.h3');
  assert.strictEqual(M.outOfDate(shore, 2, 2), null);
  const sea = M.paint(shore, 2, 1, 'water');
  assert.deepStrictEqual(M.outOfDate(sea, 2, 2), ['coastal', 'underwater']);
  assert.strictEqual(sea.encounters['2,2'], shore.encounters['2,2'], 'and it is kept');
  assert.deepStrictEqual(M.outOfDate(M.parseLink(M.toLink(sea)), 2, 2), ['coastal', 'underwater'], 'also from a link');
  // no encounter, or a code that names no habitat
  assert.deepStrictEqual([M.outOfDate(M.create(), 1, 1), M.outOfDate(M.setEncounter(M.create(), 1, 1, 'C1.a'), 1, 1)], [null, null]);
});
test('encounters stay with the map: links, erasing, resizing, the newest last', () => {
  const code = 'C1.3-3-3-3.1100..f.1kvy199.tt.shapes..forest+hill.h';
  let m = M.setEncounter(M.setEncounter(M.create(), 1, 1, code), 9, 9, 'C1.b');
  m = M.setEncounter(m, 1, 1, code);
  assert.deepStrictEqual(Object.keys(m.encounters), ['9,9', '1,1']);
  assert.strictEqual(M.toLink(M.parseLink(M.toLink(m))), M.toLink(m));
  assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
  assert.deepStrictEqual(M.erase(m, 1, 1).encounters, { '9,9': 'C1.b' });
  assert.deepStrictEqual(M.resize(m, 5, 5).encounters, { '1,1': code });
  assert.strictEqual(M.setEncounter(m, 2, 2, '<b>'), m);
  assert.strictEqual(M.setEncounter(m, 2, 2, null), m);
  assert.deepStrictEqual(M.parseLink('#v=11&s=2x2&e=9:9:C1.a,1:1,1:2:<x>,2:2:C1.ok').encounters, { '1,1': 'C1.ok' });
});
test('party levels', () => {
  assert.deepStrictEqual([M.parseParty('3, 3 4'), M.parseParty('20')], [[3, 3, 4], [20]]);
  for (const bad of ['', '0', '21', 'x', '3,,x', '1 '.repeat(13)]) assert.strictEqual(M.parseParty(bad), null, bad);
});

console.log(failures ? `${failures} FAILURE(S)` : 'map: all checks passed');
process.exit(failures ? 1 : 0);
