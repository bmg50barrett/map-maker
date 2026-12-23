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
  const keys = Object.keys(M.TERRAINS);
  for (const [cols, rows] of [[10, 10], [1, 1], [3, 17], [60, 60]]) {
    let m = M.create(cols, rows);
    m.name = 'Vale & "Mere", 50% done';
    for (let i = 0; i < cols * rows; i += 1 + (i % 4)) m = i % 97 < 90 ? { ...m, terrain: { ...m.terrain, [M.at(i % cols, Math.floor(i / cols))]: keys[Math.floor(i / 6) % keys.length] } } : m;
    m = M.addPlace(M.addPlace(m, 'town', 0, 0, "Queen's Rest, by: the & sea = #1"), 'dungeon', cols - 1, rows - 1, 'Æthelred’s Burh');
    assert.deepStrictEqual(M.parseLink(M.toLink(m)), m);
  }
  assert.strictEqual(M.toLink(M.create()), '#v=3&s=10x10');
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
test('bad links are refused, not half read', () => {
  for (const bad of ['', '#', '#v=1', '#v=1&s=0x5', '#v=1&s=999x5', '#v=1&s=5x5&n=%E0%A4%A', '#hello']) assert.strictEqual(M.parseLink(bad), null, bad);
  assert.deepStrictEqual(M.parseLink('#v=99&s=5x5'), { tooNew: true });
  assert.strictEqual(M.marked(M.parseLink('#v=1&s=2x2&h=g999999999&t=9:9:Out')), 4);
});
test('every terrain has its own letter, both themes and a drawing', () => {
  const all = Object.values(M.TERRAINS);
  assert.strictEqual(new Set(all.map((t) => t.code)).size, all.length);
  for (const t of all) assert.ok(/^[a-z]$/.test(t.code) && t.fill.length === 2 && t.mark.length === 2 && t.art, t.label);
});

console.log(failures ? `${failures} FAILURE(S)` : 'map: all checks passed');
process.exit(failures ? 1 : 0);
