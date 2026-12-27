/*
 * Map Maker engine: the terrains, the hex geometry, the edits and the share links, with no page.
 * In the browser it is window.HexMap; in Node, require('./map.js').
 *
 * The hexes are flat-topped and stand in columns; every second column sits half a hex lower. A hex is named by its
 * column and row, counted from 1: 0304 is column 3, row 4. In the code both count from 0.
 *
 * A map is plain data: { name, cols, rows, terrain: { '2,3': 'forest' }, places: [{ kind: 'town', col, row, name }],
 * roads: { '2,3,s': true }, trails: {}, rivers: { '2,3,s': true }, miles: 3, hours: {} }. `miles` is the width of a hex, and `hours`
 * the travel times that differ from the usual ones (see TRAVEL). Roads, trails and rivers are sets of links between two hexes that touch: a
 * road or trail crosses the border the two share, from center to center, and a river runs along it.
 * Edits never change the map they are given; they return a new one, which is what makes undo simple.
 */
(function () {
  const LINK_VERSION = 9; // (1: towns only; 2: dungeons; 3: points of interest; 4: roads and rivers; 5: their exits off the map, and ruins; 6: jungle; 7: stacked terrains; 8: trails; 9: hex size and travel times)
  const DEFAULT_SIZE = 10;
  const MAX_SIZE = 60; // columns or rows
  const MAX_NAME = 40;

  // One entry per terrain. `code` is its letter in share links: never change or reuse one. `fill` is the color of the
  // hex and `mark` the color of its drawing, in Parchment and in Lamplight. `art` is the drawing, for a hex with a
  // radius of 50 centered on 0,0: strokes, or shapes with class="solid". It leaves room for
  // the hex's number, 18 to each side from -39 to -24. The look follows the Atlas of Mystara's hexes; the drawings are our own.
  const TERRAINS = {
    grassland: {
      label: 'Grassland', code: 'g', fill: ['#e6f59a', '#6c7838'], mark: ['#849e54', '#a8b673'],
      art: '<path class="solid" d="M-28.4 2Q-29.6 -0.4 -34.1 -2.1Q-28.6 0.2 -26.6 2zM-27.1 2Q-27.8 -2.3 -31.3 -5.2Q-26.7 -1.2 -25.2 2zM-25.7 2Q-26.1 -3.6 -28 -7.3Q-24.8 -2.2 -23.8 2zM-24.3 2Q-24.3 -3.7 -24.9 -7.5Q-22.9 -2.3 -22.4 2zM-22.9 2Q-22.6 -4.3 -22.1 -8.6Q-21.1 -2.8 -21.1 2zM-21.6 2Q-20.8 -3.7 -19.8 -7.5Q-19.2 -2.3 -19.7 2zM-20.2 2Q-19.1 -3.4 -15.7 -6.9Q-17.3 -2 -18.3 2zM-18.8 2Q-17.3 -1.6 -13.8 -4Q-15.4 -0.7 -16.9 2zM-17.4 2Q-15.6 -0.7 -9.8 -2.5Q-13.6 0 -15.6 2zM15.3 9Q14.3 6.7 10.7 5.1Q15.2 7.2 17 9zM16.5 9Q15.9 4.8 12.7 2Q16.9 5.8 18.2 9zM17.7 9Q17.4 3.6 15.6 0Q18.5 4.9 19.4 9zM19 9Q19 3.8 17.9 0.4Q20.2 5.1 20.6 9zM20.2 9Q20.5 2.8 21.5 -1.3Q21.8 4.4 21.8 9zM21.4 9Q22 3.7 23.7 0.2Q23.5 5.1 23 9zM22.6 9Q23.6 3.9 25.9 0.6Q25.1 5.2 24.3 9zM23.8 9Q25.1 5.3 27.9 2.9Q26.8 6.2 25.5 9zM25 9Q26.7 7.1 30.6 5.8Q28.4 7.5 26.7 9zM-10.1 32Q-11.1 29.4 -14.9 27.7Q-10.2 30.1 -8.3 32zM-8.8 32Q-9.5 28.4 -12 25.9Q-8.4 29.3 -7 32zM-7.5 32Q-7.8 26.9 -9.7 23.5Q-6.6 28.2 -5.7 32zM-6.2 32Q-6.2 25.1 -6.4 20.5Q-4.9 26.8 -4.4 32zM-4.9 32Q-4.5 25.6 -3.9 21.3Q-3.1 27.2 -3.1 32zM-3.6 32Q-2.9 25.7 -0.7 21.4Q-1.3 27.3 -1.8 32zM-2.3 32Q-1.2 26.4 1.1 22.7Q0.4 27.8 -0.5 32zM-1 32Q0.4 27.5 3.5 24.5Q2.2 28.6 0.8 32zM0.3 32Q2 29.6 7.2 28.1Q3.9 30.2 2.1 32z"/>',
    },
    forest: {
      label: 'Forest', code: 'f', fill: ['#78aa46', '#34541f'], mark: ['#5a8c2d', '#5d8c3a'],
      art: '<path class="solid" d="M-20 -21L-18.4 1.5 -18 24 -22 24 -21.6 1.5zM-20 -14.1Q-21.1 -14.6 -22.5 -15.1Q-21.3 -16.4 -20 -18.3zM-20 -18.3Q-18.6 -16.4 -17.2 -15Q-18.8 -14.5 -20 -14.1zM-20 -9.9Q-21.5 -10 -23.6 -10.3Q-21.8 -12.1 -20 -14.1zM-20 -14.1Q-17.9 -12 -15.8 -9.9Q-18.2 -9.8 -20 -9.9zM-20 -5.8Q-22.4 -5 -25.7 -4.9Q-22.8 -7.7 -20 -10zM-20 -10Q-17.3 -7.7 -14.6 -5Q-17.7 -5.1 -20 -5.8zM-20 -1.6Q-23 -0.2 -27.2 0.3Q-23.6 -3.3 -20 -5.8zM-20 -5.8Q-16.8 -3.4 -13.6 -0.3Q-17.3 -0.5 -20 -1.6zM-20 2.5Q-23.5 4.4 -28.3 5.1Q-24.2 0.9 -20 -1.7zM-20 -1.7Q-15.9 0.9 -11.9 5Q-16.6 4.4 -20 2.5zM-20 6.7Q-24 9.1 -29.4 10Q-24.7 5.2 -20 2.5zM-20 2.5Q-15.4 5.2 -10.8 9.8Q-16.2 9 -20 6.7zM-20 10.9Q-24.8 14 -31.4 15.3Q-25.7 9.6 -20 6.7zM-20 6.7Q-14.2 9.7 -8.4 15.5Q-15.1 14.1 -20 10.9zM-20 15Q-25 18.4 -31.8 19.7Q-25.9 13.8 -20 10.8zM-20 10.8Q-13.9 13.9 -7.7 20.1Q-14.8 18.6 -20 15zM20 -19L21.6 3.5 22 26 18 26 18.4 3.5zM20 -12.1Q19 -12.7 17.5 -13.2Q18.8 -14.4 20 -16.3zM20 -16.3Q21.4 -14.4 22.9 -12.9Q21.2 -12.5 20 -12.1zM20 -7.9Q18.2 -7.8 15.8 -7.9Q17.9 -10 20 -12.1zM20 -12.1Q22.3 -10 24.5 -7.7Q21.9 -7.6 20 -7.9zM20 -3.8Q17.6 -3 14.3 -2.8Q17.1 -5.7 20 -8zM20 -8Q22.6 -5.8 25.1 -3.2Q22.1 -3.2 20 -3.8zM20 0.4Q17.3 1.5 13.5 1.8Q16.8 -1.4 20 -3.8zM20 -3.8Q23.5 -1.4 26.9 2.1Q22.9 1.7 20 0.4zM20 4.5Q17 5.9 12.9 6.4Q16.4 2.8 20 0.3zM20 0.3Q23.9 2.9 27.9 6.8Q23.3 6.3 20 4.5zM20 8.7Q16.4 10.7 11.4 11.4Q15.7 7.1 20 4.5zM20 4.5Q24.2 7.1 28.5 11.4Q23.6 10.7 20 8.7zM20 12.9Q16 15.3 10.5 16.2Q15.2 11.4 20 8.7zM20 8.7Q25.6 11.6 31.2 17.2Q24.7 16 20 12.9zM20 17Q15.4 20 9.1 21.2Q14.6 15.7 20 12.8zM20 12.8Q25.6 15.8 31.2 21.4Q24.7 20.1 20 17zM0 -17L1.6 10 2 37 -2 37 -1.6 10zM0 -9.2Q-1.4 -9.5 -3.2 -9.8Q-1.6 -11.5 0 -13.4zM0 -13.4Q1.8 -11.4 3.6 -9.6Q1.5 -9.3 0 -9.2zM0 -4.2Q-1.9 -4 -4.4 -4.1Q-2.2 -6.3 0 -8.4zM0 -8.4Q2.4 -6.3 4.8 -3.9Q2 -3.8 0 -4.2zM0 0.7Q-2.7 1.9 -6.5 2.2Q-3.3 -1.1 0 -3.5zM0 -3.5Q3.5 -1 7 2.5Q2.9 2.1 0 0.7zM0 5.7Q-3.6 7.7 -8.6 8.4Q-4.3 4.2 0 1.5zM0 1.5Q4.3 4.2 8.6 8.5Q3.6 7.8 0 5.7zM0 10.7Q-3.8 12.9 -9.1 13.8Q-4.5 9.2 0 6.5zM0 6.5Q4.7 9.3 9.4 13.9Q3.9 13.1 0 10.7zM0 15.7Q-4.5 18.7 -10.8 19.8Q-5.4 14.4 0 11.5zM0 11.5Q6 14.6 12.1 20.6Q5.1 19.2 0 15.7zM0 20.7Q-5.9 25 -14 26.8Q-7 19.8 0 16.5zM0 16.5Q5.8 19.5 11.7 25.4Q4.9 24 0 20.7zM0 25.7Q-5.5 29.7 -13.2 31.3Q-6.6 24.7 0 21.5zM0 21.5Q6.7 24.7 13.4 31.4Q5.6 29.7 0 25.7z"/>',
    },
    jungle: {
      label: 'Jungle', code: 'j', fill: ['#78aa2d', '#48640f'], mark: ['#50822d', '#84b13f'],
      art: '<path class="solid" d="M9.6 27Q11 7.2 15.9 -9L18.3 -9Q14 9 14.7 27zM17 -9Q6.1 -7.6 -2.8 -0.2Q6.1 -16.4 17 -9zM17 -9Q7.5 -12.6 -0.3 -13.7Q7.5 -20.7 17 -9zM17 -9Q12.4 -14.6 8.7 -21.3Q12.4 -21.9 17 -9zM17 -9Q19.1 -22.3 20.8 -23.2Q19.1 -14.9 17 -9zM17 -9Q24.7 -22.2 31 -18.5Q24.7 -14.1 17 -9zM17 -9Q28.3 -17.6 37.5 -3.9Q28.3 -8.8 17 -9zM17 -9Q10.2 -2.4 4.6 5.2Q10.2 -9.7 17 -9zM17 -9Q23.1 -9.4 28.1 5.3Q23.1 -2.1 17 -9zM-18.8 24Q-18.2 11.3 -21.8 1L-20 1Q-15.8 12.5 -14.9 24zM-21 1Q-29.2 1.7 -36 6.4Q-29.2 -5 -21 1zM-21 1Q-27.5 -2 -32.8 -4.1Q-27.5 -8.2 -21 1zM-21 1Q-22.1 -3.6 -22.9 -10Q-22.1 -9.2 -21 1zM-21 1Q-16.2 -9.4 -12.3 -7Q-16.2 -3.2 -21 1zM-21 1Q-12.9 -5.6 -6.3 4.5Q-12.9 1.1 -21 1zM-21 1Q-16.4 0.8 -12.7 11.4Q-16.4 6.4 -21 1zM1.7 29Q4 25.6 6.2 26.7Q8.6 22.7 11.4 25.6Q14.3 22.1 16.6 26.2Q20 25.1 22.4 29zM-24.2 26Q-22.6 23.6 -21 24.4Q-19.4 21.6 -17.4 23.6Q-15.4 21.2 -13.8 24.1Q-11.4 23.3 -9.8 26zM-9.8 37Q-8.2 34.8 -6.8 35.5Q-5.2 32.9 -3.4 34.8Q-1.5 32.5 0 35.2Q2.2 34.5 3.8 37zM25.5 24Q26.5 22.5 27.5 23Q28.5 21.2 29.8 22.5Q31 21 32 22.8Q33.5 22.3 34.5 24z"/>',
    },
    hills: {
      label: 'Hills', code: 'h', fill: ['#e1c85a', '#766424'], mark: ['#928143', '#b09e5d'],
      art: '<path class="solid" d="M-23.6 -5.3C-13.5 -6.7 -5.2 -15.9 2.2 -16.9C10.4 -17.6 16 -7.6 31.6 -8.4C16.9 -5.3 10.4 -14.5 4.9 -14.5C1.2 -14.2 0.3 -9.9 -2.4 -6.8L-5.2 -7.2 -7.5 -4.4 -10.7 -5.7 -13.5 -3.5 -16.2 -5 -19 -4zM-35.4 15.3C-23.5 13.7 -13.8 2.9 -5.2 1.7C4.6 0.8 11 12.6 29.4 11.6C12.1 15.3 4.6 4.5 -1.9 4.5C-6.2 5 -7.3 9.9 -10.6 13.6L-13.8 13.2 -16.5 16.4 -20.3 14.9 -23.5 17.5 -26.8 15.8 -30 16.8zM-19.6 34.3C-10.6 33 -3.2 24.9 3.4 23.9C10.7 23.3 15.7 32.2 29.6 31.5C16.5 34.3 10.7 26.1 5.8 26.1C2.5 26.4 1.7 30.2 -0.7 33L-3.2 32.6 -5.2 35.1 -8.1 34 -10.6 35.9 -13 34.6 -15.5 35.4z"/>',
    },
    mountains: {
      label: 'Mountains', code: 'm', fill: ['#b48c3c', '#54401d'], mark: ['#6c5732', '#9b8153'],
      art: '<path class="solid" d="M-15 -19L-21.1 -10.9 -25.5 -4.1 -30.1 2.6 -34.4 8 -31.3 10.7 -28.3 6.9 -25.6 11.8 -22.2 7.5 -20.7 2.1 -17.7 -2.3 -18.8 -6.6 -15.6 -10.9zM-15.8 -16.4Q-12.2 -9.6 -4.8 -3.6L-3.8 -4.6Q-10.8 -11 -15 -19zM21 -10L15.7 -3.7 12.6 1.6 8.8 6.8 6.1 11 8.1 13.1 10.5 10.2 12.6 13.9 15.3 10.6 16.5 6.4 18.9 3 18 -0.3 20.6 -3.7zM20.2 -7.4Q24.6 1.8 34.2 9.1L35.2 8.1Q26.4 0.1 21 -10zM-2 5L-8.2 12.8 -14.3 19.3 -20.4 25.8 -24.8 31 -21.8 33.6 -18.1 30 -14.9 34.6 -10.7 30.5 -8.9 25.3 -5.2 21.1 -6.6 17 -2.7 12.8zM-2.8 7.6Q3.5 19.6 18.8 28.4L19.8 27.4Q6.3 17.5 -2 5z"/>',
    },
    swamp: {
      label: 'Swamp', code: 's', fill: ['#afdca0', '#3d6452'], mark: ['#549178', '#86bda0'],
      art: '<path class="solid" fill-rule="evenodd" d="M-14 18C-15.500 14-16 10-17 6C-23 9-30 5-29-1C-36-3-35-12-28-13C-27-20-18-22-14-18C-9-22-1-18-2-12C4-9 4-1-2 1C-3 7-9 8-12 6C-12.500 10-11.500 14-10.500 18zM-13-15.500C-9-18.500-4-15.500-4.700-11C.8-8.500.8-2.500-4-1.200C-5 3.500-9 4.600-12.200 3C-15 1-11.500-2-14.500-4C-18-7-12-9-13-15.500z"/><path class="solid" d="M15.5 17Q14.6 14.7 10.5 13.1Q15.4 15.3 17.1 17zM16.7 17Q16.1 13 14.1 10.4Q17 14 18.3 17zM17.9 17Q17.5 11.7 16.6 8.2Q18.6 13.1 19.5 17zM19 17Q19 11.5 18.4 7.9Q20.2 12.9 20.6 17zM20.2 17Q20.5 11.5 21.2 7.8Q21.8 12.9 21.8 17zM21.4 17Q22 12.2 22.8 8.9Q23.4 13.4 23 17zM22.5 17Q23.5 12.8 25.3 10Q25 13.8 24.1 17zM23.7 17Q25 13.7 27.6 11.5Q26.6 14.5 25.3 17zM24.9 17Q26.5 15.2 30.2 13.9Q28.2 15.6 26.5 17zM-4.1 36Q-5.2 33.9 -9.1 32.4Q-4.2 34.4 -2.3 36zM-2.8 36Q-3.5 32.7 -5.6 30.5Q-2.4 33.5 -1 36zM-1.5 36Q-1.9 30.6 -4 27Q-0.7 31.9 0.3 36zM-0.2 36Q-0.2 30.2 -1 26.3Q1.1 31.6 1.6 36zM1.1 36Q1.5 29.2 1.4 24.7Q2.9 30.9 2.9 36zM2.4 36Q3.1 28.9 5.5 24.2Q4.7 30.7 4.2 36zM3.7 36Q4.8 30.8 7.4 27.4Q6.5 32.1 5.5 36zM5 36Q6.4 32.6 9.6 30.4Q8.2 33.5 6.8 36zM6.3 36Q8.1 33.7 12.5 32.1Q10 34.3 8.1 36z"/><path stroke-width="1.5" d="M21 16Q21 2.2 23.5 -7"/><path stroke-width="4" d="M23.4 -6l0.3 -5.5"/><path stroke-width="1.5" d="M0 34Q0 23.8 -2.5 17"/><path stroke-width="4" d="M-2.3 18l-0.3 -5.5"/><path stroke-width="1.5" d="M5 34Q5 20.8 6.5 12"/><path stroke-width="4" d="M6.4 13l0.2 -5.5"/>',
    },
    desert: { // (sand: grains of a few sizes)
      label: 'Desert', code: 'd', fill: ['#facd82', '#80602f'], mark: ['#927d55', '#b99c6c'],
      art: '<path stroke-width="2.9" d="M-11.7 -23.2l1.7 .1M18.6 4.6l1.4 .6M27.6 13.9l1.2 -.2M-34.3 19.2l.9 -.8M11.8 9.3l2 -0M-19.5 -30.5l1.7 .7M-9.1 14l.8 -.7M-35.8 -3.6l1.8 -.6M3.9 32.7l1 -.6M24.6 -33.6l1.5 -1.1M15.2 21.5l1.6 -1.2M17.6 -7.7l1.3 -.9M-21.9 34.2l1.1 -1M22.7 -24.6l1.1 .5"/><path stroke-width="2.1" d="M-25.8 5.8l.5 -.1M-.2 40.5l.9 -.1M8.8 38l.6 -.4M1 8.2l.5 -.4M17.8 36.3l.5 -0M34.7 9.6l.7 -.4M36.2 -19l.7 -.5M-26.2 -27.3l.6 -.3M-41.9 -.4l.4 .1M31.9 18.6l.6 -.4M-29.8 26.1l.4 -.2M36.5 1.2l.5 -0M6.6 19l.6 -.2M24.9 26l.8 -.1M-38.6 -9.6l.9 .3M-12.5 25.4l.5 -0M-12.7 -12.8l.5 -.1M-18.3 29l.4 -.3M37.1 16.5l.8 .3M27.4 -13.3l.3 -.4M-1.6 -21.3l.5 -.3M24.9 1.9l.4 -.4M16.2 -18.8l.5 -.2M-9.3 3.8l.7 .3M-8.4 38.2l.3 -.3M-29.1 -17.5l.6 -.1"/><path stroke-width="1.4" d="M-40.4 5.7l.3 .1M13.2 -3.7l.2 -.1M6.6 -4.1l.2 -.1M3.7 -9.9l.3 -.1M-12.7 39.2l.3 .1M1.1 16.1l.2 -.2M-22.6 -19.8l.3 -.1M-22.7 24.8l.3 -.1M-34.7 -17.3l.2 .1M-4.2 3.6l.2 -.1M.9 -7.2l.2 -.1M-5.2 -18.1l.3 0M-26.4 -13.2l.2 -0M43.2 1.3l.4 -.1M2.7 21.4l.3 -.2M9.2 .3l.2 -.2M-5.7 -21.8l.2 -.3M-10.1 -5.7l.4 0M12.8 -40.1l.2 -.2M-5.2 23.2l.2 .1M-13.3 -3.2l.2 -.1M7 -40.9l.3 -0M21.9 11.9l.3 0M18.1 -27.1l.3 -.1M26.9 -27.8l.2 -0M2.1 -14.1l.2 -.1M-20.9 1.9l.3 -.1M-16.4 11.8l.3 -.1M24.5 38.8l.3 -.1M11 -19.6l.2 -0M-23.7 16.3l.3 -.1M30.2 24.4l.3 -.2M-.9 27.7l.3 -.2M-28.5 13.9l.2 .1M23.7 7.4l.2 -.1M-28.4 -3.2l.3 0M32.5 -2.7l.3 -.2M-19.7 -6.1l.3 -.2"/><path stroke-width="0.8" d="M-14.6 17h.01M7.9 -13.2h.01M19.7 -35h.01M16.1 40.2h.01M-20.2 -41h.01M-8.8 -18.5h.01M31.3 -25.7h.01M36.7 6.3h.01M39.8 -8.6h.01M46.8 1.3h.01M10.9 27.7h.01M39.3 7.3h.01M-31.4 11.8h.01M-16.8 -16.1h.01M-12.2 21h.01M6.3 -19.7h.01M21.4 37.8h.01M4.4 -23.3h.01M-47 1h.01M27.3 -17.7h.01M24.2 -2.2h.01M18.4 31.3h.01M-15.7 -39.2h.01M-17.3 38h.01M30 5h.01M-33 -23.3h.01M-24.8 -39.4h.01M2.7 -3.5h.01M-27.3 10h.01M-3.8 16.5h.01M-3.2 -1h.01M6.7 4.6h.01M27.1 35.5h.01M-22.2 -13.6h.01"/>',
    },
    snow: {
      label: 'Snow', code: 'n', fill: ['#f5f5f5', '#68737b'], mark: ['#7c807a', '#b9c3c8'],
      art: '<path stroke-width="1.1" d="M-19.9 -40.5h4.5M22.3 -33.1h5.9M-28.7 -28.8h6M-28.6 -25.2h3M23.5 -25.4h3M-15.5 -21.9h11M11.9 -21.5h4.5M31.8 -22.1h2.9M-21 -18.8h11M-36.6 -14.1h3M-11 -15h11M6 -14.6h8M30.4 -15.1h8M-40.7 -11h4.5M-31.4 -10.3h3M-6.3 -10.6h4.5M15 -10.2h8M-40.7 -7.2h6M-25.7 -6.5h4.5M-16.7 -6.6h3M25 -7.8h6M38.1 -6.6h5.1M-35.5 -3.6h3M-26.2 -3.3h6M-13 -2.8h3M4.4 -3.5h8M17.4 -2.8h3M23.6 -3.4h11M-44.8 0.9h8M-20.8 0.1h4.5M-0.2 -0.3h8M15.9 0.4h11M31.3 -0.4h6M-33.6 3.2h4.5M-23.3 4.1h11M-4.6 3.6h3M3.8 3.8h3M24.1 3.7h11M-42.3 7.8h11M17.9 7h4.5M-16.1 11.8h3M35.7 11.4h5.2M8.6 14.7h3M17.6 15.7h8M34.1 14.4h4.5M-23.2 19h3M-11.9 18.6h8M29.4 19.2h6M-30.9 22.1h6M-1 22.1h3M8.9 22h4.5M-27.6 25.7h11M19.1 26.1h4.5M28.4 26h3.9M-26.9 29.3h3M5.9 29.6h4.5M14.8 30.2h6M0.5 33.2h3M8.9 33.4h8M24.8 33h3M-21.9 37.2h11M13.2 36.8h3M11.3 41.2h8"/><path stroke-width="1.5" opacity=".5" d="M-6.7 -41h6M2.5 -40.8h11M17 -40.5h6M-23.4 -32.7h4.5M22.1 -28.9h8.3M30.3 -25.6h2.3M-31.6 -21.3h11M3.3 -22h3M20.9 -22h6M-35.1 -18.1h8M-3.9 -17.9h8M11.8 -18.8h4.5M23.6 -18.9h11M-29.4 -14.2h3M-20 -14.7h3M20.2 -14h6M-21.1 -11.4h6M6.5 -10.2h4.5M28.5 -11.2h6M37.6 -11h3.5M-6.1 -6.7h8M10.6 -7.7h8M-44.9 -4.1h6M-5.9 -3.3h6M40.4 -4.1h5M-32.5 0h4.5M-13 -0.5h4.5M41.9 -0.1h3M-42.4 3.2h4.5M13.6 4h3M-23.3 7.8h11M-4.4 8.2h4.5M6.5 8.1h3M29.2 7.4h3M35.5 7.8h3M-40.9 11.6h3M-31.6 10.7h11M-5.6 11.6h4.5M4.9 10.7h8M17.6 11.5h3M24.1 11.1h4.5M-37.4 15.3h3M-29.7 14.7h11M-11 14.6h11M-35.3 18.2h6M4.8 18.6h8M18.3 18.4h8M-19.6 21.8h11M19.5 22.8h4.5M29.6 22.8h3M-8 26h8M6.8 26.1h6M-19.6 29.9h8M-6.6 29.7h8M23.9 29.6h6.3M-26.7 33.5h3M-18.5 33.5h11M-2.3 37.7h11M-23.2 40.3h8M-12.2 40.5h4.5M-0.9 41.5h6"/>',
    },
    water: {
      label: 'Water', code: 'w', fill: ['#78c8f5', '#255c80'], mark: ['#4a9cc9', '#5fa3c9'],
      art: '', // (plain, as on Mystara's maps)
    },
  };
  // Two terrains that share a hex, one laid on the other. A map keeps these like any other terrain of a hex; painting makes
  // and undoes them (see lay and lift). Each symbol keeps the color it has on a hex of its own.
  const STACKS = {
    forestedHills: {
      label: 'Forested Hills', of: ['hills', 'forest'], code: 'k', fill: ['#87b955', '#3f5a28'],
      art: '<path class="solid" style="color:var(--hills-mark)" d="M-33.6 5.5C-26.8 4.5 -21.2 -1.7 -16.2 -2.3C-10.7 -2.8 -6.9 3.9 3.6 3.4C-6.3 5.5 -10.7 -0.7 -14.4 -0.7C-16.9 -0.5 -17.5 2.4 -19.3 4.5L-21.2 4.2 -22.8 6.1 -24.9 5.2 -26.8 6.7 -28.6 5.7 -30.5 6.3zM-23.4 33.7C-15.9 32.7 -9.8 25.9 -4.4 25.2C1.8 24.6 5.8 32 17.4 31.4C6.5 33.7 1.8 26.9 -2.3 26.9C-5 27.2 -5.7 30.3 -7.8 32.6L-9.8 32.4 -11.5 34.4 -13.9 33.4 -15.9 35.1 -18 34 -20 34.7z"/><path class="solid" style="color:var(--forest-mark)" d="M20 -22L21.6 3 22 28 18 28 18.4 3zM20 -14.6Q18.8 -15 17.1 -15.4Q18.5 -16.9 20 -18.8zM20 -18.8Q21.5 -16.9 23 -15.4Q21.3 -15 20 -14.6zM20 -10Q18 -9.6 15.2 -9.6Q17.6 -12 20 -14.2zM20 -14.2Q22.2 -12.1 24.4 -9.9Q21.8 -9.8 20 -10zM20 -5.4Q17.6 -4.5 14.2 -4.4Q17.1 -7.3 20 -9.6zM20 -9.6Q22.9 -7.3 25.9 -4.3Q22.5 -4.5 20 -5.4zM20 -0.8Q17.2 0.5 13.3 0.8Q16.7 -2.5 20 -5zM20 -5Q23.6 -2.5 27.2 1.1Q23 0.7 20 -0.8zM20 3.9Q16.3 6 11.2 6.8Q15.6 2.3 20 -0.3zM20 -0.3Q24.6 2.4 29.2 6.9Q23.8 6.1 20 3.9zM20 8.5Q16.2 10.7 10.9 11.5Q15.5 7 20 4.3zM20 4.3Q24.8 7 29.6 11.8Q24 10.9 20 8.5zM20 13.1Q15.6 15.9 9.6 17Q14.8 11.8 20 8.9zM20 8.9Q26.1 12 32.2 18.1Q25.1 16.6 20 13.1zM20 17.8Q14.4 21.8 6.6 23.4Q13.3 16.8 20 13.5zM20 13.5Q25.8 16.5 31.5 22.3Q24.8 21 20 17.8z"/>',
    },
    jungleHills: {
      label: 'Hills with Jungle', of: ['hills', 'jungle'], code: 'l', fill: ['#87b955', '#5d7417'],
      art: '<path class="solid" style="color:var(--jungle-mark)" d="M13.9 18Q15.1 0.9 20.1 -13L22.1 -13Q17.8 2.5 18.4 18zM21 -13Q11.5 -11.8 3.7 -5.3Q11.5 -19.5 21 -13zM21 -13Q12.7 -16.2 5.9 -17.1Q12.7 -23.2 21 -13zM21 -13Q17 -17.9 13.7 -23.8Q17 -24.3 21 -13zM21 -13Q22.8 -24.6 24.3 -25.4Q22.8 -18.2 21 -13zM21 -13Q27.8 -24.5 33.3 -21.3Q27.8 -17.5 21 -13zM21 -13Q30.9 -20.5 39 -8.5Q30.9 -12.8 21 -13zM21 -13Q15 -7.2 10.2 -0.6Q15 -13.6 21 -13zM21 -13Q26.4 -13.4 30.7 -0.5Q26.4 -7 21 -13zM7.5 20Q9.4 17.1 11.2 18.1Q13.2 14.8 15.5 17.1Q17.9 14.3 19.8 17.7Q22.6 16.8 24.5 20z"/><path class="solid" style="color:var(--hills-mark)" d="M-37 5.4C-30.4 4.5 -25 -1.5 -20.2 -2.2C-14.8 -2.6 -11.2 3.9 -1 3.4C-10.6 5.4 -14.8 -0.6 -18.4 -0.6C-20.8 -0.4 -21.4 2.4 -23.2 4.4L-25 4.2 -26.5 6 -28.6 5.2 -30.4 6.6 -32.2 5.6 -34 6.2zM-24.2 36C-16.1 34.9 -9.4 27.4 -3.5 26.6C3.2 26 7.6 34.1 20.2 33.4C8.4 36 3.2 28.6 -1.3 28.6C-4.2 28.9 -5 32.3 -7.2 34.8L-9.4 34.5 -11.2 36.7 -13.8 35.7 -16.1 37.4 -18.3 36.3 -20.5 37z"/>',
    },
    dunes: {
      label: 'Sand Dunes', of: ['hills', 'desert'], code: 'e', fill: ['#e6c88c', '#6d5a37'],
      art: '<path class="solid" style="color:var(--hills-mark)" d="M-22.4 -5.5C-12.7 -6.8 -4.8 -15.6 2.2 -16.6C10.2 -17.3 15.4 -7.7 30.4 -8.5C16.3 -5.5 10.2 -14.3 4.9 -14.3C1.4 -13.9 0.5 -9.9 -2.2 -6.9L-4.8 -7.2 -7 -4.6 -10.1 -5.8 -12.7 -3.7 -15.4 -5.1 -18 -4.2zM-33.6 15.1C-22.4 13.6 -13.2 3.3 -5 2.2C4.1 1.4 10.3 12.5 27.6 11.6C11.3 15.1 4.1 4.9 -2 4.9C-6.1 5.3 -7.1 10 -10.1 13.4L-13.2 13 -15.8 16.1 -19.3 14.7 -22.4 17.1 -25.4 15.5 -28.5 16.5zM-18.4 34.1C-9.8 33 -2.8 25.1 3.4 24.3C10.5 23.7 15.1 32.2 28.4 31.5C15.9 34.1 10.5 26.3 5.8 26.3C2.7 26.6 1.9 30.2 -0.5 32.9L-2.8 32.6 -4.8 34.9 -7.5 33.8 -9.8 35.7 -12.2 34.4 -14.5 35.2z"/><path stroke-width="1.7" style="color:var(--desert-mark)" d="M-29.7 -21.7h.01M-45.1 -3h.01M-4.1 -18.6h.01M32.7 17.5h.01M-17.7 -22.7h.01M-20.3 -36.1h.01M33.3 -9.5h.01M39.4 -2.5h.01M-41 10.9h.01M26.7 -19.3h.01M28.5 -27.1h.01M-29.7 19.5h.01M-36.8 -6.7h.01M-27.8 -8.9h.01M-30.4 -29.1h.01M-24 -26.1h.01M23 37h.01M36.7 8.7h.01M-23.3 27.2h.01M11 -18.5h.01M-1.7 19.4h.01M-40.8 3.9h.01M19 -0.2h.01M-34.9 -0.3h.01M12.1 -0.5h.01M-4.3 -39.9h.01M20.6 -27h.01M11 21.5h.01M-27.5 33.6h.01M4.8 22.5h.01M-20.1 19.2h.01M45 2h.01M3.4 0.3h.01M10.1 -39.7h.01M-22.2 -2.3h.01M34.2 -22.5h.01M18.7 22.5h.01M21.4 -36.1h.01M-6.8 -1.9h.01M29.7 10.4h.01M-13.7 19h.01M-20 39.5h.01M30.4 -1.7h.01M4.5 38.4h.01M-3.7 39.2h.01M-14.2 0h.01M-20.3 33.3h.01M-28.8 -2.7h.01M1.9 -19.9h.01M24.8 21.1h.01M-24.6 -16.9h.01M-34 -15.9h.01M31.8 24.1h.01M20.7 -19.4h.01M-10.2 -22h.01M16 38.2h.01M37.7 -16h.01M41.6 -9.4h.01M-26.6 -35.6h.01M3.6 -40h.01M38.4 14.6h.01M-35.7 17h.01"/>',
    },
  };
  const LOOKS = { ...TERRAINS, ...STACKS }; // all that a hex can look like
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
    trail: { label: 'Trail', field: 'trails', one: 'stretch of trail', many: 'stretches of trail', code: 'a', fill: ['#6e4a26', '#e2c892'], mark: ['#f3e4bd', '#1f1610'] },
    river: { label: 'River', field: 'rivers', one: 'stretch of river', many: 'stretches of river', code: 'i', fill: ['#62b6e6', '#4a95c2'], mark: ['#2f6f96', '#12324a'] },
  };
  // Hours to enter a hex on foot, for a hex 3 miles across. The numbers are those of the regional maps in Hexploration by Mystic
  // Arts; terrains it does not have go by its forest. `ride`: a horse takes half as long. A blank hex counts as grassland, and
  // water is not here because only a road or trail leads across it. `code` is used in share links: never change or reuse one.
  const TRAVEL = {
    road: { label: 'Road', code: 'r', hours: 1, ride: true },
    ...Object.fromEntries(Object.entries({
      grassland: [2, true], hills: [2, true], forest: [4], jungle: [4], swamp: [4], desert: [4], snow: [4], mountains: [8],
      forestedHills: [4], jungleHills: [4], dunes: [4],
    }).map(([key, [hours, ride = false]]) => [key, { label: LOOKS[key].label, code: LOOKS[key].code, hours, ride }])),
  };
  const DEFAULT_MILES = 3;
  const MAX_MILES = 100; // the width of a hex
  const MAX_HOURS = 999;
  const DAY = 8; // hours of travel in a day
  const crosses = (kind) => kind !== 'river'; // a road or a trail: from hex center to hex center, where a river follows the borders
  const BY_CODE = Object.fromEntries(Object.entries(LOOKS).map(([key, t]) => [t.code, key]));

  const at = (col, row) => `${col},${row}`;
  const label = (col, row) => String(col + 1).padStart(2, '0') + String(row + 1).padStart(2, '0');
  const cleanName = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
  const isSize = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_SIZE;
  const inside = (map, col, row) => col >= 0 && row >= 0 && col < map.cols && row < map.rows;

  // ---- the map and its edits --------------------------------------------------------------------------------------

  function create(cols = DEFAULT_SIZE, rows = DEFAULT_SIZE) {
    if (!isSize(cols) || !isSize(rows)) throw new RangeError(`a map is 1 to ${MAX_SIZE} hexes each way`);
    return { name: '', cols, rows, terrain: {}, places: [], roads: {}, trails: {}, rivers: {}, miles: DEFAULT_MILES, hours: {} };
  }
  const placeAt = (map, col, row) => map.places.find((t) => t.col === col && t.row === row) || null;
  const marked = (map) => Object.keys(map.terrain).length + map.places.length + Object.keys(map.hours).length + (map.miles === DEFAULT_MILES ? 0 : 1) + Object.values(LINES).reduce((n, { field }) => n + Object.keys(map[field]).length, 0);

  /** Set a hex's terrain, or clear it with null. A place on it stays. */
  function paint(map, col, row, terrain) {
    if (!inside(map, col, row) || (terrain && !LOOKS[terrain])) return map;
    const key = at(col, row);
    if ((map.terrain[key] || null) === (terrain || null)) return map;
    const next = { ...map.terrain };
    if (terrain) next[key] = terrain;
    else delete next[key];
    return { ...map, terrain: next };
  }
  /** The terrains on a hex: none, one, or the two of a stack. */
  function terrainsAt(map, col, row) {
    const t = map.terrain[at(col, row)];
    return t ? (STACKS[t] || { of: [t] }).of : [];
  }
  /** Lay a terrain on a hex. It stacks with a terrain there that it can share the hex with, and takes the place of any other. */
  function lay(map, col, row, terrain) {
    const there = terrainsAt(map, col, row);
    if (there.includes(terrain)) return map;
    const stack = Object.keys(STACKS).find((s) => STACKS[s].of.includes(terrain) && STACKS[s].of.some((t) => there.includes(t)));
    return paint(map, col, row, stack || terrain);
  }
  /** Take one of the two terrains of a stack off a hex, which leaves the other. A terrain on its own stays. */
  function lift(map, col, row, terrain) {
    const there = terrainsAt(map, col, row);
    return there.length > 1 && there.includes(terrain) ? paint(map, col, row, there.find((t) => t !== terrain)) : map;
  }
  /** Give every blank hex this terrain. */
  function fillBlank(map, terrain) {
    if (!LOOKS[terrain]) return map;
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
  /** Clear a hex of everything: its terrain, its place, the roads and trails into it and the rivers along its sides. */
  function erase(map, col, row) {
    return Object.keys(LINES).reduce((m, kind) => removeLines(m, kind, linksOf(m, col, row, kind)), removePlace(paint(map, col, row, null), col, row));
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
    for (const each of [all, nodes, exits]) each.trail = each.road; // (trails go wherever roads can)
    lastLinks = { cols, rows, all, nodes, exits };
    return lastLinks;
  }
  const isExit = (spot) => spot.split(',').length > 2;
  /** The keys of the roads that can run into a hex, or of the rivers that can run along its sides, exits included. */
  function linksOf(map, col, row, kind = 'road') {
    const { all, nodes } = links(map);
    const keys = (nodes.road[at(col, row)] || []).map((l) => l.key);
    if (crosses(kind)) return keys;
    return keys.filter((k) => all.river[k]).flatMap((k) => [k, `${k},u`, `${k},v`]).filter((k) => all.river[k]);
  }
  /** Add roads, trails or rivers along these links. A road takes the place of a trail on the same link, and a trail that of a road. */
  function addLines(map, kind, keys) {
    const { field } = LINES[kind];
    const all = links(map).all[kind];
    const fresh = keys.filter((k) => all[k] && !map[field][k]);
    if (!fresh.length) return map;
    const rival = { road: 'trail', trail: 'road' }[kind];
    return { ...(rival ? removeLines(map, rival, fresh) : map), [field]: { ...map[field], ...Object.fromEntries(fresh.map((k) => [k, true])) } };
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
  // A road or trail goes from spot to spot, a spot being a hex ('2,3'); a river's spots are the corners of the hexes.
  // Exits have spots of their own, off the map (see links).

  const two = (key) => key.split(',').slice(0, 2).map(Number);
  /** Where a spot is. */
  function spotAt(kind, spot, R) {
    const [x, y] = two(spot);
    if (isExit(spot)) {
      const [, , side, end] = spot.split(',');
      const p = pair(x, y, side);
      const from = crosses(kind) ? center(...(end === 'a' ? p.b : p.a), R) : spotAt(kind, p[end], R);
      const to = crosses(kind) ? center(...p[end], R) : add(from, add(from, spotAt(kind, p[end === 'u' ? 'v' : 'u'], R), -1));
      return add(from, unit(add(to, from, -1)), (crosses(kind) ? H / 2 + PAST : PAST) * R);
    }
    return crosses(kind) ? center(x, y, R) : { x: (x * R) / 2, y: (y * R * H) / 2 };
  }
  /** The spot nearest a point, with its distance in radii, or null when there is none near. */
  function spotNear(map, kind, x, y, R) {
    const far = (spot) => { const p = spotAt(kind, spot, R); return Math.hypot(p.x - x, p.y - y) / R; };
    const { nodes, exits } = links(map);
    let best = null;
    const see = (spot) => { const d = far(spot); if (!best || d < best.far) best = { spot, far: d }; };
    if (crosses(kind)) {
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
      if (far < (crosses(kind) ? 0.38 : 0.3) && (!best || far < best.far)) best = { key, far };
    }
    return best && best.key;
  }

  // ---- travel -----------------------------------------------------------------------------------------------------

  const cents = (n) => Math.round(n * 100) / 100;
  const isAmount = (n, max) => Number.isFinite(n) && cents(n) > 0 && n <= max;
  const usualHours = (map, key) => (TRAVEL[key].hours * map.miles) / DEFAULT_MILES;
  /** The hours it takes on foot to enter a hex of this kind (a key of TRAVEL). */
  const hoursFor = (map, key) => map.hours[key] ?? usualHours(map, key);
  /** Set the width of a hex in miles. Every travel time changes with it. */
  function setMiles(map, miles) {
    if (!isAmount(miles, MAX_MILES)) throw new RangeError(`a hex is up to ${MAX_MILES} miles wide`);
    if (cents(miles) === map.miles) return map;
    const next = { ...map, miles: cents(miles) };
    next.hours = Object.fromEntries(Object.entries(map.hours).map(([key, h]) => [key, Math.min(MAX_HOURS, Math.max(0.01, cents((h * next.miles) / map.miles)))]));
    return next;
  }
  /** Set the hours it takes on foot to enter a hex of this kind; null goes back to the usual time. */
  function setHours(map, key, hours) {
    if (hours !== null && !isAmount(hours, MAX_HOURS)) throw new RangeError(`a hex takes up to ${MAX_HOURS} hours`);
    const next = { ...map.hours };
    if (hours === null || cents(hours) === cents(usualHours(map, key))) delete next[key];
    else next[key] = cents(hours);
    return next[key] === map.hours[key] ? map : { ...map, hours: next };
  }
  /** The hours to go over a link into the hex `to`. A road or trail only counts when it runs along the link itself: a road takes its
      own time, and a trail half that of the terrain. Into water there is no other way (a trail there goes by grassland). */
  function linkHours(map, key, to, ride) {
    const terrain = map.terrain[to] || 'grassland';
    const road = map.roads[key];
    if (terrain === 'water' && !road && !map.trails[key]) return Infinity;
    const kind = road ? 'road' : terrain === 'water' ? 'grassland' : terrain;
    return hoursFor(map, kind) / (map.trails[key] ? 2 : 1) / (ride && TRAVEL[kind].ride ? 2 : 1);
  }
  // Time on the way is counted in hours of travel, DAY to a day, so 8 is both the end of the first day and the start of the
  // second. A hex that does not fit in what is left of a day waits for the next morning.
  const tidy = (t) => Math.round(t * 1e6) / 1e6; // (thirds of an hour add up to whole ones)
  const enter = (clock, hours) => {
    const morning = tidy(Math.ceil(tidy(clock / DAY)) * DAY);
    return tidy(clock + hours) > morning && morning > clock ? morning : clock;
  };
  /** The fastest way from hex to hex, setting out at this time: the links in order, each { to, key, hours, start, clock }, or null
      when there is no way. Among ways that arrive together it is the one with the fewest hours, then unbridged rivers, then hexes, then the straightest. */
  function fastest(map, from, to, ride, clock) {
    const near = links(map).nodes.road;
    const [a, b] = [spotAt('road', from, 1), spotAt('road', to, 1)];
    const off = (spot) => { const p = spotAt('road', spot, 1); return Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)); };
    const less = (x, y) => { for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - y[i]) > 1e-7) return x[i] < y[i]; return false; };
    const best = { [from]: { cost: [clock, 0, 0, 0, 0] } };
    const done = {};
    const heap = [{ spot: from, cost: best[from].cost }]; // (the least cost is at 0, and each one is before those at 2i+1 and 2i+2)
    const push = (one) => {
      let i = heap.push(one) - 1;
      for (let up; i && less(one.cost, heap[up = (i - 1) >> 1].cost); i = up) { heap[i] = heap[up]; heap[up] = one; }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (!heap.length) return top;
      let i = 0;
      for (;;) {
        let kid = 2 * i + 1;
        if (kid + 1 < heap.length && less(heap[kid + 1].cost, heap[kid].cost)) kid++;
        if (kid >= heap.length || !less(heap[kid].cost, last.cost)) break;
        heap[i] = heap[kid];
        i = kid;
      }
      heap[i] = last;
      return top;
    };
    while (heap.length) {
      const { spot, cost } = pop();
      if (done[spot]) continue;
      done[spot] = true;
      if (spot === to) break;
      for (const l of near[spot]) {
        if (isExit(l.to) || done[l.to]) continue;
        const hours = linkHours(map, l.key, l.to, ride);
        if (hours === Infinity) continue;
        const start = enter(cost[0], hours);
        const ford = !!map.rivers[l.key] && !map.roads[l.key] && !map.trails[l.key];
        const next = [tidy(start + hours), tidy(cost[1] + hours), cost[2] + (ford ? 1 : 0), cost[3] + 1, cost[4] + off(l.to)];
        if (best[l.to] && !less(next, best[l.to].cost)) continue;
        best[l.to] = { cost: next, back: spot, link: { from: spot, to: l.to, key: l.key, hours, start, clock: next[0], camp: start > cost[0] || (start > 0 && start % DAY === 0), ford } };
        push({ spot: l.to, cost: next });
      }
    }
    if (!done[to]) return null;
    const way = [];
    for (let s = to; s !== from; s = best[s].back) way.unshift(best[s].link);
    return way;
  }
  const halfUp = (h) => Math.ceil(tidy(h * 2)) / 2;
  /**
   * A journey from stop to stop (hexes, as 'c,r'), on foot or with `ride` on horseback, each stretch the fastest way.
   * Gives `miles`; `hours` on the move, up to the next half hour; `days`, of 8 hours each; `fords`, the rivers crossed with no bridge,
   * and `camps`, the hexes where a night is spent before going on; `legs`, the same for each stretch with its `way`; and `blocked`,
   * the number of the first leg with no way, or -1. A journey stops short at a blocked leg.
   */
  function travel(map, stops, ride = false) {
    const legs = [];
    let clock = 0;
    let blocked = -1;
    for (let i = 1; i < stops.length; i++) {
      const way = fastest(map, stops[i - 1], stops[i], ride, clock);
      if (!way) { blocked = i - 1; break; }
      if (way.length) clock = way[way.length - 1].clock;
      legs.push({ from: stops[i - 1], to: stops[i], way, miles: cents(way.length * map.miles), hours: halfUp(way.reduce((n, l) => n + l.hours, 0)) });
    }
    const way = legs.flatMap((l) => l.way);
    return {
      legs, blocked, miles: cents(way.length * map.miles), hours: halfUp(way.reduce((n, l) => n + l.hours, 0)), days: Math.ceil(tidy(clock / DAY)),
      fords: way.filter((l) => l.ford).map(({ from, to }) => ({ from, to })), camps: way.filter((l) => l.camp).map((l) => l.from),
    };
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
  function armsOf(map, kinds, R, shift, turn) {
    const arms = {};
    const mids = {};
    const all = links(map).all[kinds[0]];
    for (const [key, kind] of kinds.flatMap((k) => Object.keys(map[LINES[k].field]).map((key) => [key, k])).sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (!all[key]) continue;
      const { ends } = all[key];
      const [a, b] = ends.map((s) => spotAt(kind, s, R));
      const dir = unit(add(b, a, -1));
      const k = Math.hypot(b.x - a.x, b.y - a.y) / (R * (crosses(kind) ? H : 1));
      const m = add({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, { x: -dir.y, y: dir.x }, shift * R * bend(key, 1));
      const w = turn * bend(key, 2);
      const along = { x: dir.x * Math.cos(w) - dir.y * Math.sin(w), y: dir.x * Math.sin(w) + dir.y * Math.cos(w) };
      const back = { x: -along.x, y: -along.y };
      mids[key] = { m, along };
      (arms[ends[0]] ||= []).push({ kind, m, k, into: back, straight: { x: -dir.x, y: -dir.y } });
      (arms[ends[1]] ||= []).push({ kind, m, k, into: along, straight: dir });
    }
    return { arms, mids };
  }

  /** The last bit of a road or river that leaves the map. */
  const leave = ([{ m, into, straight }], v, R) => curve(m, add(m, into, 0.12 * R), add(v, straight, -0.12 * R), v);

  /** Dots along a curve, evenly spaced, as a path of points to be drawn with round caps. Where the next curve goes on from
      this one, so do the dots. */
  function dots(a, b, c, d, R) {
    const on = (t) => {
      const [p, q, r, s] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      return { x: a.x * p + b.x * q + c.x * r + d.x * s, y: a.y * p + b.y * q + c.y * r + d.y * s };
    };
    const steps = Array.from({ length: 25 }, (_, i) => on(i / 24));
    const far = [0];
    for (let i = 1; i < steps.length; i++) far.push(far[i - 1] + Math.hypot(steps[i].x - steps[i - 1].x, steps[i].y - steps[i - 1].y));
    const n = Math.max(1, Math.round(far[24] / (0.21 * R)));
    let path = '';
    for (let i = 0, k = 1; i < n; i++) {
      const want = (far[24] * (i + 0.5)) / n;
      while (far[k] < want) k++;
      const t = (want - far[k - 1]) / (far[k] - far[k - 1]);
      path += `M${pt(add(steps[k - 1], add(steps[k], steps[k - 1], -1), t))}h.01`;
    }
    return path;
  }
  /**
   * The roads and trails, as SVG paths: the `roads`; the `exits`, the ends of roads that leave the map (to be drawn with open
   * ends); the `trails`, as dots; and the `bridges`, a short straight deck wherever one crosses a river. At each hex the two
   * arms that are most in line make one smooth curve, roads before trails, and every other arm bends into it, as a side road
   * does. Where there is a place, the curve goes right through the center of the hex; elsewhere it may cut the corner a little.
   */
  function roadPaths(map, R) {
    const { arms, mids } = armsOf(map, ['road', 'trail'], R, 0.13, 0.2);
    const out = { road: [], trail: [], exits: [] };
    const draw = (kind, ...points) => out[kind].push(kind === 'trail' ? dots(...points, R) : curve(...points));
    for (const [spot, list] of Object.entries(arms)) {
      const v = spotAt('road', spot, R);
      if (isExit(spot)) {
        const [{ kind, m, into, straight }] = list;
        if (kind === 'trail') draw(kind, m, add(m, into, 0.12 * R), add(v, straight, -0.12 * R), v);
        else out.exits.push(leave(list, v, R));
        continue;
      }
      if (list.length === 1) {
        const [{ kind, m, into, k }] = list;
        draw(kind, m, add(m, into, 0.4 * k * R), add(v, into, -0.25 * R), v);
        continue;
      }
      const roads = list.filter((c) => c.kind === 'road');
      const first = roads.length > 1 ? roads : list;
      let main = null;
      for (let i = 0; i < first.length; i++) for (let j = i + 1; j < first.length; j++) {
        const d = dot(first[i].straight, first[j].straight);
        if (!main || d < main.d - 1e-6) main = { d, a: first[i], b: first[j] };
      }
      const { a, b } = main;
      const flow = unit(add(a.into, b.into, -1)); // the way the main road runs through the middle, from a to b
      let mid = v;
      if (placeAt(map, ...two(spot))) {
        draw(a.kind, a.m, add(a.m, a.into, 0.4 * a.k * R), add(v, flow, -0.28 * R), v);
        draw(b.kind, v, add(v, flow, 0.28 * R), add(b.m, b.into, 0.4 * b.k * R), b.m);
      } else {
        const c1 = add(a.m, a.into, 0.58 * a.k * R);
        const c2 = add(b.m, b.into, 0.58 * b.k * R);
        const half = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
        const [p, q, r] = [half(a.m, c1), half(c1, c2), half(c2, b.m)];
        mid = half(half(p, q), half(q, r));
        if (a.kind === b.kind) draw(a.kind, a.m, c1, c2, b.m);
        else { // (a road that goes on as a trail: the same curve in two halves)
          draw(a.kind, a.m, p, half(p, q), mid);
          draw(b.kind, mid, half(q, r), r, b.m);
        }
      }
      for (const c of list) {
        if (c === a || c === b) continue;
        const lean = dot(c.into, flow) >= 0 ? 1 : -1;
        const join = unit(add({ x: c.into.x * 0.55, y: c.into.y * 0.55 }, flow, lean * 0.85));
        draw(c.kind, c.m, add(c.m, c.into, 0.36 * c.k * R), add(mid, join, -0.36 * R), mid);
      }
    }
    const bridges = Object.keys(mids).filter((k) => map.rivers[k]).map((k) => `M${pt(add(mids[k].m, mids[k].along, -0.17 * R))}L${pt(add(mids[k].m, mids[k].along, 0.17 * R))}`);
    return { roads: out.road.join(''), exits: out.exits.join(''), trails: out.trail.join(''), bridges: bridges.join('') };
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
    const { arms } = armsOf(map, ['river'], R, 0.03, 0.12);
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

  // ---- share links: #v=9&s=10x10&n=Name&h=<terrain>&r=<roads>&i=<rivers>&a=<trails>&rx=&ix=&ax=<their exits>&t=<towns>&d=<dungeons>&p=<points of interest>&u=<ruins>&m=<miles>&w=<travel times> ----
  // h reads the hexes row by row, a letter each ('-' is blank) with a count when several in a row match; blanks at the
  // end are left out. r, i and a read them the same way: a letter says which of a hex's own links (see links) have a road, river or trail,
  // a to g for 1 to 7,
  // adding 1 for s, 2 for d and 4 for u. rx, ix and ax go through the exits in the order links() lists them, with x for each in use. t, d, p and u are col:row:name, joined by commas. m is the width of a hex
  // if it is not 3 miles, and w the travel times that were changed: the code from TRAVEL and the hours, joined by commas. Old links must keep opening: a change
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
    const h = pack(cells, (hex) => (map.terrain[hex] ? LOOKS[map.terrain[hex]].code : '-'));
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
    if (map.miles !== DEFAULT_MILES) parts.push(`m=${map.miles}`);
    const times = Object.keys(TRAVEL).filter((key) => map.hours[key]).map((key) => TRAVEL[key].code + map.hours[key]);
    if (times.length) parts.push(`w=${times.join(',')}`);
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
      if (isAmount(+got.m, MAX_MILES)) out = setMiles(out, +got.m);
      for (const time of (got.w || '').split(',')) {
        const key = Object.keys(TRAVEL).find((k) => TRAVEL[k].code === time[0]);
        if (key && isAmount(+time.slice(1), MAX_HOURS)) out = setHours(out, key, +time.slice(1));
      }
      return out;
    } catch (err) {
      return null; // (a link cut short or mistyped)
    }
  }

  const HexMap = {
    LINK_VERSION, DEFAULT_SIZE, MAX_SIZE, MAX_NAME, TERRAINS, STACKS, LOOKS, PLACES, LINES, at, label, isSize, inside, create, placeAt, marked, paint, terrainsAt, lay, lift, fillBlank,
    addPlace, renamePlace, removePlace, erase, resize, center, extent, corners, hexAt, toLink, parseLink,
    linksOf, isExit, addLines, removeLines, spotAt, spotNear, route, stepFrom, lineNear, roadPaths, riverPaths,
    TRAVEL, DEFAULT_MILES, MAX_MILES, MAX_HOURS, hoursFor, setMiles, setHours, travel,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = HexMap;
  else window.HexMap = HexMap;
})();
