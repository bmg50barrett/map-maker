// The house style shared by Duckweed's D&D Tools: aeldara.css, aeldara.js and fonts/ are copies of Dungeon-Maker's
// originals. With a Dungeon-Maker folder beside this one, check the copies have not drifted from them; without one,
// check only that the copies are here and the page uses them.
//   node tests/style.test.js
const fs = require('fs');
const path = require('path');
const here = path.join(__dirname, '..');
const original = path.join(here, '..', 'Dungeon-Maker');
let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };

const files = ['aeldara.css', 'aeldara.js', ...fs.readdirSync(path.join(here, 'fonts')).map((f) => 'fonts/' + f)];
for (const f of ['aeldara.css', 'aeldara.js', 'fonts/CrimsonPro-latin.woff2', 'fonts/IMFellEnglishSC-latin.woff2']) {
  if (!fs.existsSync(path.join(here, f))) fail(`${f} is missing`);
}
if (fs.existsSync(path.join(original, 'aeldara.css'))) {
  for (const f of files) {
    const theirs = path.join(original, f);
    if (!fs.existsSync(theirs)) fail(`${f} is not in Dungeon-Maker`);
    else if (!fs.readFileSync(theirs).equals(fs.readFileSync(path.join(here, f)))) fail(`${f} has drifted from Dungeon-Maker's: copy it again`);
  }
} else {
  console.log('  (no Dungeon-Maker folder beside this one: the copies are not compared)');
}

const html = fs.readFileSync(path.join(here, 'index.html'), 'utf8');
const head = html.slice(0, html.indexOf('</head>'));
if (!head.includes('href="aeldara.css"') || !head.includes('src="aeldara.js"')) fail('index.html should load aeldara.css and aeldara.js in the <head>');
if (!/<a data-tool="map"[^>]*aria-current="page">Map Maker \(WIP\)<\/a>/.test(html)) fail('the top bar should mark the Map Maker as the page you are on');
if (/Duckweed.s Map/.test(html)) fail('the tool is named without "Duckweed\'s"');
const own = (html.match(/<style>([\s\S]*?)<\/style>/) || ['', ''])[1].replace(/\/\*[\s\S]*?\*\//g, '');
const colors = own.match(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g) || [];
if (colors.length) fail(`index.html writes colors of its own (use aeldara.css's custom properties): ${colors}`);
if (/border-radius:\s*(?!0)/.test(own) || /box-shadow/.test(own) || /text-transform:\s*uppercase/.test(own)) fail('rules of the house: square corners, no shadows, no all caps');

console.log(failures ? `${failures} FAILURE(S)` : 'style: all checks passed');
process.exit(failures ? 1 : 0);
