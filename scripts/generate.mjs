// Generates the animated SVGs in ../assets and the map/mascot used by ../play.
// Run: node scripts/generate.mjs   (stats.svg comes from the workflow)
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { catLayer, charLayer, blinkLayer, landmark, drawLandmark, PLANTS, ART_CSS } from './art.mjs';
import {
  C, Layer, textWidth, g, at, pct, BASE_CSS, REDUCED, writeSvg, rng, frame, outlinedText, ICON, panel,
  MASCOT_A, MASCOT_B, MASCOT_SLEEP, MASCOT_PAL,
} from './pixel.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = p => join(ROOT, p);
const TAU = Math.PI * 2;

// Both characters walking side by side; gap is the girl's offset from the boy in pixels.
const duo = (px, gap) => g('fa', charLayer('boy', 'A', px, 0, 0).toString() + charLayer('girl', 'A', px, gap, 0)) + g('fb', charLayer('boy', 'B', px, 0, 0).toString() + charLayer('girl', 'B', px, gap, 0));
// The cat trots behind; cx is its left edge relative to the boy, feet on the same line.
const withCat = (px, gap, cx) => duo(px, gap) + g('fb', catLayer('A', px, cx, 11 * px)) + g('fa', catLayer('B', px, cx, 11 * px));

// Ink outline around whatever is already drawn, so shapes hold up on white and dark pages.
function outlineShape(L, color = C.ink) {
  const add = [];
  for (const k of L.m.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!L.has(x + dx, y + dy)) add.push([x + dx, y + dy]);
  }
  for (const [x, y] of add) L.set(x, y, color);
}

function shineCss(name, travel, period = 5) {
  return `.${name}{animation:${name} ${period}s steps(20,end) infinite}@keyframes ${name}{0%{transform:translateX(0)}25%,100%{transform:translateX(${travel}px)}}`;
}
const cellsPath = (cells, P) => cells.map(([x, y]) => `M${x * P} ${y * P}h${P}v${P}h-${P}z`).join('');

// ---------- header: side-scrolling night city, the mascot walks in place ----------
function header() {
  const P = 4, CW = 200, CH = 60, W = CW * P, H = CH * P, GROUND = 50;
  const rnd = rng(7);

  const sky = new Layer(P);
  const bands = [[0, C.ink], [14, C.night], [27, C.dusk], [37, C.haze]];
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    let c = C.ink;
    for (const [s, col] of bands) if (y >= s) c = col;
    for (const [s, col] of bands) {
      if (y === s - 1 && (x + y) % 2 === 0) c = col;
      if (y === s - 2 && x % 4 === 0) c = col;
    }
    sky.set(x, y, c);
  }

  const MX = 174, MY = 11, R = 6;
  const moon = new Layer(P), halo = new Layer(P);
  for (let dy = -R - 4; dy <= R + 4; dy++) for (let dx = -R - 4; dx <= R + 4; dx++) {
    const d2 = dx * dx + dy * dy;
    if (d2 <= R * R + R) {
      const crater = (dx + 2) ** 2 + (dy + 1) ** 2 <= 2 || (dx - 2) ** 2 + (dy - 2) ** 2 <= 1 || (dx - 1) ** 2 + (dy + 3) ** 2 <= 0;
      moon.set(MX + dx, MY + dy, crater || (d2 > (R - 1.5) ** 2 && dx + dy > 2) ? C.silver : C.cream);
    } else if (d2 <= (R + 4) ** 2 && (dx + dy) % 2 === 0) halo.set(MX + dx, MY + dy, C.violet);
  }

  const stars = [new Layer(P), new Layer(P), new Layer(P)];
  const blocked = (x, y) => (x >= 44 && x <= 156 && y >= 4 && y <= 40) || (Math.abs(x - MX) <= 11 && Math.abs(y - MY) <= 11);
  for (let n = 0; n < 70;) {
    const x = Math.floor(rnd() * CW), y = Math.floor(rnd() * 36);
    if (blocked(x, y)) continue;
    const L = stars[n % 3];
    const col = n % 5 === 0 ? C.yellow : n % 3 === 0 ? C.blue : C.cream;
    if (n % 7 === 0) L.set(x, y, C.cream).set(x - 1, y, col).set(x + 1, y, col).set(x, y - 1, col).set(x, y + 1, col);
    else L.set(x, y, col);
    n++;
  }

  const shoot = new Layer(P);
  shoot.set(0, 0, C.cream).set(0, 1, C.cream);
  for (let i = 1; i <= 10; i++) shoot.set(-i, -Math.floor(i / 2), i < 3 ? C.cream : i < 6 ? C.silver : C.lavender);

  const CLOUD = ['....####......', '..########.##.', '.#############', '##############', '.############.'];
  const clouds = new Layer(P).sprite(CLOUD, 20, 8, { '#': '#3b2f86' }).sprite(CLOUD, 120, 20, { '#': '#33297a' }).tileX(CW);

  const far = new Layer(P);
  for (let x = 0; x < CW; x++) {
    const h = Math.round(13 + 4 * Math.sin(TAU * x / CW * 3) + 3 * Math.sin(TAU * x / CW * 7 + 1) + 1.5 * Math.sin(TAU * x / CW * 13));
    for (let y = GROUND - h; y < GROUND; y++) far.set(x, y, y === GROUND - h ? C.violet : y === GROUND - h + 1 && x % 2 ? C.violet : '#33287a');
  }
  far.tileX(CW);

  const city = new Layer(P), win = new Layer(P), winF = new Layer(P);
  for (let x = 0; x < CW;) {
    const w = Math.min(4 + Math.floor(rnd() * 6), CW - x), h = 4 + Math.floor(rnd() * 9);
    city.rect(x, GROUND - h, w, h, C.ink);
    if (w > 4 && rnd() < 0.3) city.set(x + 2, GROUND - h - 1, C.ink).set(x + 2, GROUND - h - 2, C.ink).set(x + 2, GROUND - h - 3, C.red);
    for (let wy = GROUND - h + 2; wy < GROUND - 1; wy += 2)
      for (let wx = x + 1; wx < x + w - 1; wx += 2)
        if (rnd() < 0.38) (rnd() < 0.2 ? winF : win).set(wx, wy, rnd() < 0.8 ? C.yellow : C.orange);
    x += w + Math.floor(rnd() * 3);
  }
  city.tileX(CW); win.tileX(CW); winF.tileX(CW);

  const ground = new Layer(P);
  for (let y = GROUND; y < CH; y++) for (let x = 0; x < CW; x++) {
    const c = y === GROUND ? C.green : y === GROUND + 1 ? (x % 2 ? C.green : C.moss) : y < GROUND + 4 ? C.moss : (rnd() < 0.14 ? C.dirt : C.brown);
    ground.set(x, y, c);
  }
  for (let x = 0; x < CW; x++) {
    const r = rnd();
    if (r < 0.14) ground.set(x, GROUND - 1, C.green);
    else if (r < 0.18) ground.set(x, GROUND - 1, rnd() < 0.5 ? C.pink : C.yellow);
  }
  for (let x = 0; x < CW; x += 25 + Math.floor(rnd() * 20)) ground.set(x, GROUND + 6, C.silver).set(x + 1, GROUND + 6, C.stone);
  ground.tileX(CW);

  const NAME = 'ANRLLDEV';
  const LP = 3, tw = textWidth(NAME, { scale: 2 }), tx = Math.round((W / LP - tw) / 2), ty = 13;
  const title = new Layer(LP);
  const titleCells = outlinedText(title, NAME, tx, ty, { scale: 2, fill: cy => (cy < 6 ? C.yellow : cy < 8 ? (cy % 2 ? C.orange : C.yellow) : C.orange), outline: C.ink, shadow: C.plum });

  const SUB = 'Apps, websites and games';
  const sub = new Layer(2);
  outlinedText(sub, SUB, Math.round((W / 2 - textWidth(SUB)) / 2), 48, { fill: C.cream, outline: C.ink });

  const css = BASE_CSS + `
.tw2{animation:tw 2s steps(1) -.5s infinite}
.sc0{animation:sc 200s linear infinite}.sc1{animation:sc 90s linear infinite}.sc2{animation:sc 40s linear infinite}.sc3{animation:sc 9s linear infinite}
@keyframes sc{to{transform:translateX(-${W}px)}}
.shoot{animation:shoot 8s linear infinite}
@keyframes shoot{0%,40%{opacity:0;transform:translate(0,0)}40.01%{opacity:1;transform:translate(0,0);animation-timing-function:steps(30,end)}52%{opacity:1;transform:translate(240px,120px)}52.01%,100%{opacity:0;transform:translate(240px,120px)}}
.halo{animation:halo 4s ease-in-out infinite}@keyframes halo{0%,100%{opacity:.35}50%{opacity:.8}}
.fa,.fb{animation-duration:.36s}.fb{animation-delay:-.18s}
` + shineCss('shine', tw * LP + 120) + REDUCED('.shoot,.shine{display:none}');

  const body = [
    `<defs><clipPath id="logo"><path d="${cellsPath(titleCells, LP)}"/></clipPath></defs>`,
    sky, g('halo', halo), moon, g('tw0', stars[0]), g('tw1', stars[1]), g('tw2', stars[2]),
    at(150, 0, g('shoot', shoot)),
    g('sc0', clouds), g('sc1', far), g('sc2', city + win + g('tw1', winF)), g('sc3', ground),
    title,
    `<g clip-path="url(#logo)"><g class="shine"><rect x="${tx * LP - 60}" y="0" width="24" height="${H}" fill="${C.cream}" opacity=".75"/></g></g>`,
    sub,
    at(230, GROUND * P - 60, withCat(3, 56, -40)),
  ].join('');
  writeSvg(out('assets/header.svg'), W, H, 'ANRLLDEV. Press start to play this profile as a small game.', css, body);
}

// ---------- about: RPG dialog window with the mascot's portrait ----------
function wrap(text, maxCells) {
  const lines = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (textWidth(next) <= maxCells) cur = next;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  return lines;
}

function about() {
  const P = 4, TP = 2, CW = 200, W = CW * P;
  const TEXT = "Halo! I'm anrlldev. Right now I'm building a study-program recommender, a college planner, a chat app that runs on Bluetooth, SQL lessons in Indonesian, and a site for a Japanese club. My university final projects live on their own island further down. The stats refresh every day.";
  const TX = 184, TY = 76, LH = 24;
  const LINES = wrap(TEXT, Math.floor((W - TX - 32) / TP));
  const CH = Math.max(52, Math.ceil((TY + LINES.length * LH + 20) / P));
  const H = CH * P;

  const L = new Layer(P);
  panel(L, CW, CH, 0, 0, { flat: true });
  const portrait = new Layer(P);
  frame(portrait, 32, 36, C.cream, C.ink, C.navy, 7, 8);
  for (let y = 31; y < 42; y++) for (let x = 9; x < 37; x++) portrait.set(x, y, y === 31 ? C.green : C.moss);
  portrait.set(12, 13, C.cream).set(31, 16, C.yellow).set(20, 11, C.cream).set(34, 24, C.cream);
  const pals = charLayer('boy', 'A', 3, 44, 64).toString() + charLayer('girl', 'A', 3, 100, 64);
  const blinkL = blinkLayer('boy', 3, 44, 64).toString() + blinkLayer('girl', 3, 100, 64);

  const tag = new Layer(TP);
  const nameW = textWidth('ANRLLDEV');
  frame(tag, nameW + 8, 13, C.ink, C.plum, C.plum, TX / TP - 1, 16);
  outlinedText(tag, 'ANRLLDEV', TX / TP + 3, 19, { fill: C.yellow, outline: C.ink });

  // Typing: each line is revealed by a clip that steps across it, one step per character.
  let css = BASE_CSS, defs = '', text = '';
  const T = 8, CPS = 0.02;
  let t = 0.3;
  LINES.forEach((line, i) => {
    const y = TY + i * LH, n = line.length, wpx = (textWidth(line) + 1) * TP;
    const s0 = (t / T) * 100, e0 = ((t + n * CPS) / T) * 100;
    defs += `<clipPath id="l${i}"><rect class="rv rv${i}" x="${TX}" y="${y - 4}" width="${wpx + 4}" height="${LH}"/></clipPath>`;
    text += `<g clip-path="url(#l${i})">${new Layer(TP, TX, y).text(line, 0, 0, { color: C.cream })}</g>`;
    css += `.rv${i}{transform-box:fill-box;transform-origin:0 0;animation:rv${i} ${T}s steps(${n},end) 1 both}`;
    css += `@keyframes rv${i}{0%{transform:scaleX(0)}${pct(s0)}{transform:scaleX(0)}${pct(e0)}{transform:scaleX(1)}100%{transform:scaleX(1)}}`;
    t += n * CPS + 0.08;
  });
  css += `.bl{animation:bl 4.2s steps(1) infinite}@keyframes bl{0%{opacity:0}93%{opacity:1}97%{opacity:0}}` + REDUCED('.bl{display:none}.rv{transform:none!important}');

  const svgBody = `<defs>${defs}</defs>` + L + portrait + pals + g('bl', blinkL) + tag + text;
  writeSvg(out('assets/about.svg'), W, H, TEXT, css, svgBody);
}


// ---------- world map: island overworld, one landmark per project ----------
// Lake in the middle, a ring road around it, the six places along the outside of the ring.
const RING = { x: 100, y: 50, rx: 58, ry: 20 };
const LAKE = { x: 100, y: 50, rx: 28, ry: 9 };
const ringPoint = t => [RING.x + RING.rx * Math.cos(t), RING.y + RING.ry * Math.sin(t)];
const ringYAt = (x, top) => RING.y + (top ? -1 : 1) * RING.ry * Math.sqrt(Math.max(0, 1 - ((x - RING.x) / RING.rx) ** 2));

// side: where the landmark sits relative to the ring; sign: where its board goes.
const MAIN = {
  tendril: { cx: 62, side: 'top', sign: 'left', label: 'TENDRIL' },
  dblab: { cx: 138, side: 'top', sign: 'right', label: 'DBLAB' },
  kompas: { side: 'left', sign: 'below', label: 'KOMPAS' },
  ivory: { side: 'right', sign: 'below', label: 'IVORY' },
  fileflow: { cx: 62, side: 'bottom', sign: 'left', label: 'FILEFLOW' },
  akari: { cx: 138, side: 'bottom', sign: 'right', label: 'AKARI' },
};
// The second island holds the university final projects; same shape, autumn colours, no mountains.
const UAS = {
  buzzkill: { cx: 100, side: 'top', sign: 'right', label: 'BUZZKILL' },
  netsync: { side: 'left', sign: 'below', label: 'NETSYNC' },
  sejukin: { side: 'right', sign: 'below', label: 'SEJUKIN' },
  artstudio: { cx: 62, side: 'bottom', sign: 'left', label: 'ARTSTUDIO' },
  finora: { cx: 138, side: 'bottom', sign: 'right', label: 'FINORA' },
};
// The island being drawn; useIsland() switches it.
let LANDMARKS = MAIN;
// Bounding box of each landmark on the map grid (cells).
const placeOf = key => {
  const d = LANDMARKS[key], lm = landmark(key);
  if (d.side === 'left') return { x: RING.x - RING.rx - 3 - lm.w, y: RING.y + 12 - lm.h, w: lm.w, h: lm.h };
  if (d.side === 'right') return { x: RING.x + RING.rx + 4, y: RING.y + 12 - lm.h, w: lm.w, h: lm.h };
  const x = d.cx - Math.floor(lm.w / 2);
  const y = d.side === 'top' ? Math.floor(ringYAt(d.cx, true)) - 3 - lm.h : Math.ceil(ringYAt(d.cx, false)) + 3;
  return { x, y, w: lm.w, h: lm.h };
};
// Where on the ring each place is visited: the ring point closest to the landmark.
let STOP_T = {}, STOPS = {};
function useIsland(set) {
  LANDMARKS = set; STOP_T = {}; STOPS = {};
  for (const key of Object.keys(LANDMARKS)) {
  const pl = placeOf(key), tx = pl.x + pl.w / 2, ty = pl.y + pl.h / 2;
  let best = 0, bd = Infinity;
  for (let i = 0; i < 360; i++) {
    const t = (i / 360) * Math.PI * 2, [x, y] = ringPoint(t), dd = (x - tx) ** 2 + (y - ty) ** 2;
    if (dd < bd) { bd = dd; best = t; }
  }
  STOP_T[key] = best;
  const [x, y] = ringPoint(best);
  STOPS[key] = [Math.round(x), Math.round(y) + 1];
  }
}

// Park props, drawn as cell maps (outlined) so they can be placed as standalone objects.
function propCells(rows, pal) {
  const m = new Map();
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (pal[ch]) m.set(`${x},${y}`, pal[ch]); }));
  const add = [];
  for (const k of m.keys()) {
    const [x, y] = k.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!m.has(`${x + dx},${y + dy}`)) add.push(`${x + dx},${y + dy}`);
  }
  for (const k of add) m.set(k, C.ink);
  return m;
}
// Benches face the lake: front view north of it, back view south of it, side views east and west.
const BENCH_PAL = { w: '#d08a55', W: '#8a4a2a', k: '#3a3f5c' };
const BENCH = {
  front: propCells(['.wwwwwww.', '.WWWWWWW.', '.k.....k.', 'wwwwwwwww', 'WWWWWWWWW', '.k.....k.'], BENCH_PAL),
  back: propCells(['.WWWWWWW.', 'wwwwwwwww', 'WWWWWWWWW', 'wwwwwwwww', 'WWWWWWWWW', '.k.....k.'], BENCH_PAL),
  east: propCells(['w....', 'w....', 'W....', 'wwwww', 'WWWWW', 'k...k', 'k...k'], BENCH_PAL),
  west: propCells(['....w', '....w', '....W', 'wwwww', 'WWWWW', 'k...k', 'k...k'], BENCH_PAL),
};
const LAMP = propCells(['.kkk.', 'kyYyk', 'kyyyk', '.kkk.', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '..k..', '.kkk.'], { k: '#3a3f5c', y: C.yellow, Y: C.cream });

// Ground colours per island. Flat patches of three grass tones instead of random speckles.
const GROUND_PAL = {
  main: { base: '#58b34f', light: '#74c95c', dark: '#469c49', tuft: '#2f7f3d', shade: '#357f3f' },
  uas: { base: '#a6a447', light: '#bdb957', dark: '#8e8f3c', tuft: '#6f7030', shade: '#6f6f31' },
};
const SEA = { foam: '#eafaff', shallow: '#6fd3f5', mid: C.blue, deep: '#1c7fd0', abyss: '#1a5aa6' };
const SAND = { base: '#ffe0b0', wet: '#e9bd86' };
const PATH = { base: '#f0d3a0', edge: '#b98a55', pebble: '#d9b27c' };

// Smooth value noise in 0..1, used for grass patches and groves.
function noise(seed, size) {
  const v = (x, y) => rng(seed + x * 7919 + y * 104729)();
  return (x, y) => {
    const gx = Math.floor(x / size), gy = Math.floor(y / size), s = f => f * f * (3 - 2 * f);
    const fx = s(x / size - gx), fy = s(y / size - gy);
    return (v(gx, gy) * (1 - fx) + v(gx + 1, gy) * fx) * (1 - fy) + (v(gx, gy + 1) * (1 - fx) + v(gx + 1, gy + 1) * fx) * fy;
  };
}
const SAILBOAT = ['.....k.....', '....wkr....', '...wwkrr...', '..wwwkrrr..', '.wwwwkrrrr.', '.....k.....', 'bbbbbbbbbbb', '.dddddddddd', '..ddddddd..'];

// Every object knows its box on the map grid and the row it stands on (base), so anything
// whose base is lower on screen is drawn in front.
function mapObjects() {
  const objs = [];
  const fromCells = (cells, x, y, kind, block) => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const k of cells.keys()) { const [a, b] = k.split(',').map(Number); minX = Math.min(minX, a); minY = Math.min(minY, b); maxX = Math.max(maxX, a); maxY = Math.max(maxY, b); }
    const w = maxX - minX + 1, h = maxY - minY + 1;
    objs.push({
      kind, x, y, w, h, base: y + h, block,
      draw: (px, ox, oy) => {
        const L = new Layer(px, ox - minX * px, oy - minY * px);
        for (const [k, c] of cells) { const [a, b] = k.split(',').map(Number); L.set(a, b, c); }
        return L.toString();
      },
    });
  };
  return { objs, fromCells };
}

function map({ withWalker }) {
  const uas = LANDMARKS === UAS, label = uas ? UAS_LABEL : MAP_LABEL;
  const P = 4, CW = 200, CH = 100, W = CW * P, H = CH * P;
  const rnd = rng(11);
  const base = new Layer(P), sparkA = new Layer(P), sparkB = new Layer(P);

  const island = (x, y) => ((x - 100) / 96) ** 4 + ((y - 50) / 47) ** 4 - 0.05 * Math.sin(x * 0.31) - 0.05 * Math.cos(y * 0.45 + x * 0.07);
  const lake = (x, y) => ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  const riverX = y => 100 + Math.round(1.5 * Math.sin(y / 3));
  const isRiver = (x, y) => !uas && y >= 26 && y < 43 && Math.abs(x - riverX(y)) <= 1;

  const gp = GROUND_PAL[uas ? 'uas' : 'main'], patch = noise(uas ? 61 : 23, 11), coast = noise(5, 6);
  const foam = new Layer(P);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const m = island(x, y), w = m + (coast(x, y) - 0.5) * 0.14, checker = (x + y) % 2 === 0;
    let c;
    if (m > 0.9 && w > 1) {
      c = w < 1.035 ? SEA.foam : w < 1.14 ? SEA.shallow : w < 1.17 ? (checker ? SEA.shallow : SEA.mid) : w < 1.34 ? SEA.mid : w < 1.4 ? (checker ? SEA.mid : SEA.deep) : w < 1.6 ? SEA.deep : SEA.abyss;
      if (w >= 1.08 && w < 1.105 && x > 1 && x < CW - 2 && y > 1 && y < CH - 2) foam.set(x, y, SEA.foam);
    } else if (m > 0.84) c = w > 0.96 || m < 0.855 ? SAND.wet : SAND.base;
    else {
      const n = patch(x, y);
      c = n > 0.66 ? gp.light : n > 0.63 ? (checker ? gp.light : gp.base) : n < 0.3 ? gp.dark : n < 0.33 ? (checker ? gp.dark : gp.base) : gp.base;
    }
    const lk = lake(x, y);
    if (lk <= 1.3 && m <= 0.84) c = lk > 1.12 ? SAND.wet : lk > 1 ? SAND.base : lk > 0.86 ? SEA.foam : lk > 0.6 ? SEA.shallow : lk > 0.5 ? (checker ? SEA.shallow : SEA.mid) : lk > 0.2 ? SEA.mid : lk > 0.15 ? (checker ? SEA.mid : SEA.deep) : SEA.deep;
    if (isRiver(x, y) && lk > 0.86) { c = x === riverX(y) ? SEA.shallow : SEA.mid; if (rnd() < 0.16) (rnd() < 0.5 ? sparkA : sparkB).set(x, y, SEA.foam); }
    base.set(x, y, c);
  }
  // Short wave dashes on open water.
  for (let n = 0; n < 260; n++) {
    const x = 3 + Math.floor(rnd() * 190), y = 3 + Math.floor(rnd() * 94), L = n % 2 ? sparkA : sparkB;
    const open = (i, j) => (island(i, j) > 1.22 || lake(i, j) < 0.5) && !L.has(i, j - 1) && !L.has(i, j + 1);
    if ([0, 1, 2].every(i => open(x + i, y)) && !L.has(x - 1, y) && !L.has(x + 3, y)) L.rect(x, y, lake(x, y) < 0.5 ? 2 : 3, 1, SEA.foam);
  }
  // A sailboat in one corner: the other island is a boat ride away.
  const boat = new Layer(P).sprite(SAILBOAT, 0, 0, { k: C.dirt, w: C.cream, r: uas ? C.orange : C.red, b: '#c97b4a', d: C.brown });
  outlineShape(boat);
  const boatAt = uas ? [4, 87] : [185, 87];
  frame(base, CW, CH, C.ink, C.navy, null);

  const taken = new Set();
  const mark = (x, y, w, h, pad = 1) => { for (let j = -pad; j < h + pad; j++) for (let i = -pad; i < w + pad; i++) taken.add(`${x + i},${y + j}`); };
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) if (island(x, y) > 0.8 || lake(x, y) <= 1.6 || isRiver(x, y)) taken.add(`${x},${y}`);

  // Flowers in a ring around the lake shore.
  const flowers = new Layer(P);
  const PETALS = [C.pink, C.yellow, C.cream, C.red, '#c08cff'];
  for (let i = 0; i < 70; i++) {
    const t = (i / 70) * Math.PI * 2 + rnd() * 0.05;
    if (Math.abs(Math.cos(t)) < 0.12 && Math.sin(t) < 0) continue;
    const r = 1.25 + rnd() * 0.18;
    const fx = Math.round(LAKE.x + LAKE.rx * Math.sqrt(r) * Math.cos(t)), fy = Math.round(LAKE.y + LAKE.ry * Math.sqrt(r) * Math.sin(t));
    if (isRiver(fx, fy)) continue;
    const col = PETALS[Math.floor(rnd() * PETALS.length)];
    flowers.set(fx, fy + 1, C.forest).set(fx, fy, col);
    if (rnd() < 0.5) flowers.set(fx - 1, fy, col).set(fx + 1, fy, col).set(fx, fy - 1, col).set(fx, fy, C.yellow);
  }

  const mtn = new Layer(P);
  // Back peak first, then the two in front; a jagged ridge splits the lit side from the shaded one.
  if (!uas) for (const [px, top, slope] of [[100, 8, 0.8], [90, 13, 0.75], [111, 12, 0.7]]) {
    for (let y = top - 1; y < 26; y++) {
      const w = Math.floor((y - top) * slope) + 1, ridge = px + ((y * 5) % 3) - 1;
      for (let x = px - w; x <= px + w; x++) {
        if (x < 80 || x > 120) continue;
        const d = y - top, snow = d < 4 + ((x * 7) % 3), lit = x <= ridge;
        mtn.set(x, y, y < top || Math.abs(x - px) === w ? C.ink : snow ? (lit ? '#ffffff' : '#c9d8ee') : lit ? ((x + y * 2) % 7 === 0 ? '#8592ac' : '#a3afc6') : ((x * 2 + y) % 9 === 0 ? '#56617d' : '#6b7794'));
      }
    }
  }
  if (!uas) mtn.rect(99, 22, 3, 4, SEA.shallow).rect(100, 22, 1, 4, SEA.foam).rect(98, 21, 5, 1, C.ink);
  if (!uas) mark(80, 8, 41, 19, 1);

  // Ring road: a 3-wide band stamped along the ellipse, with darker dotted edges.
  const road = new Layer(P), roadCells = new Set();
  for (let i = 0; i < 1400; i++) {
    const [x, y] = ringPoint((i / 1400) * Math.PI * 2);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) roadCells.add(`${Math.round(x) + dx},${Math.round(y) + dy}`);
  }
  for (const k of roadCells) {
    const [x, y] = k.split(',').map(Number);
    road.set(x, y, !roadCells.has(`${x},${y + 1}`) ? PATH.edge : (x * 13 + y * 7) % 17 === 0 ? PATH.pebble : PATH.base);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) taken.add(`${x + dx},${y + dy}`);
  }
  if (!uas) {
    const by = Math.round(ringYAt(100, true));
    road.rect(97, by - 2, 7, 5, C.brown);
    for (let i = 97; i <= 103; i++) { road.set(i, by - 2, C.ink); road.set(i, by + 2, C.ink); }
    for (let j = -1; j <= 1; j++) road.set(98, by + j, C.dirt).set(102, by + j, C.dirt);
  }

  const { objs, fromCells } = mapObjects();
  const shadows = new Layer(P), pads = new Layer(P);

  // Landmarks and their wooden signs.
  for (const [key, d] of Object.entries(LANDMARKS)) {
    const pl = placeOf(key);
    // A paved pad under the building and a short path from it to the ring.
    const [stx, sty] = STOPS[key], foot = pl.y + pl.h, pcx = pl.x + Math.floor(pl.w / 2);
    const pave = (x, y) => { if (!roadCells.has(`${x},${y}`)) { pads.set(x, y, (x * 13 + y * 7) % 17 === 0 ? PATH.pebble : PATH.base); taken.add(`${x},${y}`); } };
    for (let y = foot - 5; y <= foot + 1; y++) for (let x = pl.x - 1; x <= pl.x + pl.w; x++) {
      const end = x === pl.x - 1 || x === pl.x + pl.w;
      if (!(end && (y === foot - 5 || y === foot + 1))) pave(x, y);
    }
    const n = Math.max(Math.abs(stx - pcx), Math.abs(sty - foot + 2));
    for (let i = 0; i <= n; i++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) pave(Math.round(stx + (pcx - stx) * i / n) + dx, Math.round(sty - 1 + (foot - 1 - sty) * i / n) + dy);
    for (let i = 1; i < pl.w - 1; i++) shadows.set(pl.x + i, foot, PATH.edge);
    objs.push({ kind: `lm-${key}`, x: pl.x, y: pl.y, w: pl.w, h: pl.h, base: pl.y + pl.h, block: [pl.x + 2, pl.y + pl.h - 4, pl.w - 4, 4], draw: (px, ox, oy) => drawLandmark(key, px, ox, oy).svg });
    mark(pl.x, pl.y, pl.w, pl.h + 1, 2);
    const tw = textWidth(d.label), bw = Math.ceil((tw * 2 + 20) / P);
    let sx, sy;
    if (d.sign === 'left') { sx = pl.x - bw - 2; sy = pl.y + pl.h - 12; }
    else if (d.sign === 'right') { sx = pl.x + pl.w + 2; sy = pl.y + pl.h - 12; }
    else { sx = pl.x + Math.floor((pl.w - bw) / 2); sy = pl.y + pl.h + 2; }
    const below = d.sign === 'below';
    objs.push({
      kind: `sign-${key}`, x: sx, y: below ? sy - 2 : sy, w: bw, h: 10, base: below ? sy + 8 : sy + 10, block: null,
      draw: (px, ox, oy) => {
        const top = below ? 2 : 0;
        const L = new Layer(px, ox, oy);
        frame(L, bw, 8, C.ink, C.orange, C.brown, 0, top);
        for (const p of [2, bw - 3]) L.rect(p, below ? 0 : 8, 1, 2, C.dirt);
        const T = new Layer(px / 2, ox + Math.round((bw * px - tw * px / 2) / 2), oy + (top * px) + Math.round(px * 2.25)).text(d.label, 0, 0, { color: C.cream });
        return L.toString() + T;
      },
    });
    mark(sx, sy, bw, 11, 2);
  }

  // Benches facing the lake, lamps along the inner edge of the ring.
  for (const [t, view] of [[-2.3, 'front'], [Math.PI / 2, 'back']]) {
    const side = view === 'east' || view === 'west', bw = side ? 5 : 9, bh = side ? 7 : 6;
    const bx = Math.round(LAKE.x + (LAKE.rx + (side ? 6 : 7)) * Math.cos(t)) - Math.floor(bw / 2);
    const by = Math.round(LAKE.y + (LAKE.ry + 5) * Math.sin(t)) - bh + 2;
    fromCells(BENCH[view], bx, by, `bench-${view}`, [bx, by + bh - 2, bw, 2]);
    mark(bx, by, bw, bh, 1);
  }
  for (let i = 0; i < 4; i++) {
    const t = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const lx = Math.round(RING.x + (RING.rx - 5) * Math.cos(t)) - 2, ly = Math.round(RING.y + (RING.ry - 4) * Math.sin(t)) - 11;
    fromCells(LAMP, lx, ly, 'lamp', [lx + 1, ly + 10, 3, 2]);
    objs[objs.length - 1].glow = [lx + 2, ly + 1];
    mark(lx, ly, 5, 12, 1);
  }

  // Plants grow in groves: the noise decides which kind is common where.
  const plants = Object.entries(PLANTS[uas ? 'uas' : 'main']).map(([kind, cells]) => {
    const xs = [...cells.keys()].map(k => k.split(',').map(Number));
    return { kind, cells, w: Math.max(...xs.map(p => p[0])) + 2, h: Math.max(...xs.map(p => p[1])) + 2 };
  });
  const grove = noise(uas ? 91 : 47, 26);
  const plant = (pl, x, y) => {
    for (let j = 0; j < pl.h; j++) for (let i = 0; i < pl.w; i++) if (taken.has(`${x + i},${y + j}`)) return;
    const low = pl.h < 8;
    fromCells(pl.cells, x, y, pl.kind, low ? [x + 1, y + pl.h - 3, pl.w - 2, 2] : [x + (pl.w >> 1) - 2, y + pl.h - 3, 4, 2]);
    for (let i = 1; i < pl.w - 1; i++) for (let j = 0; j < 2; j++) if (j === 0 || (i > 2 && i < pl.w - 3)) shadows.set(x + i, y + pl.h - 1 + j, gp.shade);
    for (let j = low ? 0 : 3; j < pl.h + 1; j++) for (let i = 1; i < pl.w - 1; i++) taken.add(`${x + i},${y + j}`);
  };
  let bushes = 0;
  for (let n = 0; n < 6000 && bushes < 9; n++) {
    const x = 2 + Math.floor(rnd() * 192), y = 2 + Math.floor(rnd() * 92), r = grove(x, y) + (rnd() - 0.5) * 0.5;
    const before = objs.length, isBush = n > 4500;
    plant(plants[isBush ? 3 : r < 0.36 ? 2 : r < 0.62 ? 0 : 1], x, y);
    if (isBush && objs.length > before) bushes++;
  }

  // Small things on the grass that is still free: tufts, flowers, then mushrooms and rocks or pumpkins.
  const decor = new Layer(P);
  const DECOR = uas
    ? [['.g.', 'oOo', 'OoO'], ['.l.l', 'lrlr', '.ll.'], ['.rr.', 'rwrr', '.cc.']]
    : [['.rr.', 'rwrr', '.cc.'], ['.ss.', 'sStt', 'tttt'], ['p.y', 'gpg', '.g.']];
  const DECOR_PAL = { g: gp.tuft, o: '#e8782a', O: '#b9501c', l: C.orange, r: '#d9413a', w: C.cream, c: '#f0dcc0', s: '#c3cad6', S: '#ffffff', t: '#7f8aa0', p: C.pink, y: C.yellow };
  const scatter = (rows, count) => {
    const w = Math.max(...rows.map(r => r.length)), h = rows.length;
    for (let n = 0, put = 0; n < 400 && put < count; n++) {
      const x = 4 + Math.floor(rnd() * 190), y = 4 + Math.floor(rnd() * 90);
      let ok = true;
      for (let j = -1; j <= h; j++) for (let i = -1; i <= w; i++) if (taken.has(`${x + i},${y + j}`)) ok = false;
      if (!ok) continue;
      decor.sprite(rows, x, y, DECOR_PAL); mark(x, y, w, h, 1); put++;
    }
  };
  DECOR.forEach(rows => scatter(rows, 5));
  scatter(['g.g', '.g.'], 26);
  for (const [c, n] of uas ? [['l', 14], ['r', 10]] : [['p', 9], ['y', 9], ['w', 9]]) scatter([c], n);

  objs.sort((a, b) => a.base - b.base);
  const glowLayer = new Layer(P);
  for (const o of objs) if (o.glow) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5 && (dx + dy) % 2 === 0) glowLayer.set(o.glow[0] + dx, o.glow[1] + dy, C.yellow);

  // Cloud shadows: three overlapping puffs, solid, so they read as soft shade and not as noise.
  const cloudShade = new Layer(P);
  for (let y = 0; y < 14; y++) for (let x = 0; x < 46; x++) if ([[12, 8, 12, 5], [24, 6, 11, 6], [35, 8, 10, 5]].some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1)) cloudShade.set(x, y, C.ink);
  const lilies = new Layer(P);
  for (const [x, y, f] of [[79, 52, 1], [84, 55, 0], [117, 46, 1], [121, 50, 0]]) { lilies.rect(x, y, 3, 1, '#3fbf58').rect(x, y + 1, 3, 1, '#1f8a45').set(x + 2, y, SEA.mid); if (f) lilies.set(x + 1, y, C.pink); }
  const ducks = new Layer(P).rect(86, 48, 3, 2, C.cream).set(88, 47, C.cream).set(89, 47, C.orange).rect(110, 51, 3, 2, C.cream).set(112, 50, C.cream).set(113, 50, C.orange);

  const ground = base + g('tw0', sparkA) + g('tw1', sparkB) + g('tide', foam) + lilies + pads + road + flowers + decor + g('swim', ducks) + shadows + at(boatAt[0] * P, boatAt[1] * P, g('bob', boat));
  let css = BASE_CSS + `.swim{animation:swim 9s steps(9) infinite}@keyframes swim{50%{transform:translateX(16px)}}
.lampglow{opacity:.35;animation:lampglow 2.4s steps(2) infinite}@keyframes lampglow{50%{opacity:.6}}
.tide{animation:tide 3.2s steps(1) infinite}@keyframes tide{0%,100%{opacity:.9}35%{opacity:.45}65%{opacity:0}}
.bob{animation:bob 2.4s steps(1) infinite}@keyframes bob{50%{transform:translateY(${P}px)}}
.air{animation:air 9s infinite}@keyframes air{0%{transform:translate(0,0);opacity:0;animation-timing-function:steps(18,end)}6%{opacity:1}90%{opacity:1}100%{transform:translate(-48px,72px);opacity:0}}
.gull{animation:gull 30s linear infinite}@keyframes gull{from{transform:translate(-60px,0)}to{transform:translate(${W + 60}px,-60px)}}
.cs{opacity:.12;animation:cs 46s linear infinite}.cs2{animation-duration:63s;animation-delay:-30s}
@keyframes cs{from{transform:translateX(-200px)}to{transform:translateX(${W + 20}px)}}` + ART_CSS;
  const clouds = at(0, 70, g('cs cs1', cloudShade)) + at(0, 230, g('cs cs2', cloudShade));
  // In the air: falling leaves on the autumn island, gulls on the green one.
  let air = '';
  if (uas) for (let k = 0; k < 14; k++) air += g('air', new Layer(P).rect(24 + Math.floor(rnd() * 160), 8 + Math.floor(rnd() * 66), k % 3 ? 2 : 1, 1, [C.orange, '#d9413a', C.yellow][k % 3]), ` style="animation-delay:-${(k * 1.7).toFixed(1)}s"`);
  else {
    const up = ['w.....w', '.w...w.', '..www..'], flat = ['.......', 'wwwwwww', '...w...'];
    const gull = g('fa', new Layer(P).sprite(up, 0, 0, { w: '#ffffff' })) + g('fb', new Layer(P).sprite(flat, 0, 0, { w: '#ffffff' }));
    air = at(0, 120, g('gull', gull + at(44, 28, gull) + at(-12, 60, gull)));
  }

  if (withWalker) {
    // The walkers only ever stand on the ring, so each object is either always behind them
    // (its base is above the nearest stretch of road) or always in front.
    const roadYNear = o => {
      const cx = o.x + o.w / 2;
      if (Math.abs(cx - RING.x) >= RING.rx) return RING.y;
      const top = ringYAt(cx, true), bot = ringYAt(cx, false);
      return Math.abs(o.base - top) < Math.abs(o.base - bot) ? top : bot;
    };
    const behind = objs.filter(o => o.base <= roadYNear(o) + 1), front = objs.filter(o => o.base > roadYNear(o) + 1);
    const drawAll = list => list.map(o => o.draw(P, o.x * P, o.y * P)).join('');

    const order = Object.keys(LANDMARKS).sort((a, b) => ((STOP_T[a] + Math.PI / 2) % (Math.PI * 2)) - ((STOP_T[b] + Math.PI / 2) % (Math.PI * 2)));
    const N = 96, PAUSE = 1.5, SPEED = 0.09, t0 = STOP_T[order[0]];
    const pts = [];
    for (let i = 0; i <= N; i++) {
      const t = t0 + (i / N) * Math.PI * 2;
      const [x, y] = ringPoint(t);
      const stopKey = order.find(k => Math.abs(((STOP_T[k] - t0 + Math.PI * 4) % (Math.PI * 2)) - (i / N) * Math.PI * 2) < Math.PI / N);
      pts.push({ xy: stopKey ? STOPS[stopKey] : [Math.round(x), Math.round(y) + 1], stop: Boolean(stopKey) });
    }
    let t = 0;
    const frames = [{ t: 0, xy: pts[0].xy, steps: 0 }];
    t += PAUSE; frames.push({ t, xy: pts[0].xy, steps: 0 });
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1].xy, [bx, by] = pts[i].xy;
      const dist = Math.max(1, Math.abs(bx - ax) + Math.abs(by - ay));
      t += dist * SPEED;
      frames.push({ t, xy: pts[i].xy, steps: dist });
      if (pts[i].stop && i < pts.length - 1) { t += PAUSE; frames.push({ t, xy: pts[i].xy, steps: 0 }); }
    }
    const [sx, sy] = pts[0].xy;
    let kf = '';
    frames.forEach((f, i) => {
      const next = frames[i + 1];
      const tf = next && next.steps ? `;animation-timing-function:steps(${next.steps},end)` : ';animation-timing-function:steps(1,end)';
      kf += `${pct((f.t / t) * 100)}{transform:translate(${(f.xy[0] - sx) * P}px,${(f.xy[1] - sy) * P}px)${tf}}`;
    });
    css += `.route{animation:route ${t.toFixed(2)}s infinite}@keyframes route{${kf}}`;
    const walkers = at((sx - 4) * P, (sy - 10) * P, g('route', withCat(2, 37, -27)));
    const body = ground + mtn + drawAll(behind) + walkers + drawAll(front) + g('lampglow', glowLayer) + clouds + air;
    writeSvg(out(uas ? 'assets/map-uas.svg' : 'assets/map.svg'), W, H, label, css + REDUCED('.puff,.air,.gull{display:none}'), body);
  } else {
    // The game draws objects itself so the player can walk behind them.
    writeSvg(out(uas ? 'play/map-uas.svg' : 'play/map.svg'), W, H, label, css, ground + g('lampglow', glowLayer));
    const files = new Map();
    const objects = objs.map(o => {
      const name = o.kind === 'tree' || o.kind === 'bench' || o.kind === 'lamp' ? o.kind : o.kind;
      if (!files.has(name)) {
        files.set(name, true);
        writeSvg(out(`play/obj/${name}.svg`), o.w * P, o.h * P, name, BASE_CSS + ART_CSS, o.draw(P, 0, 0));
      }
      return { src: `obj/${name}.svg`, x: o.x, y: o.y, w: o.w, h: o.h, z: o.base, block: o.block };
    });
    if (uas) return { stops: STOPS, objects };
    objects.push({ src: 'obj/mountains.svg', x: 79, y: 7, w: 43, h: 21, z: 26, block: [80, 14, 41, 12] });
    const M = new Layer(P, -79 * P, -7 * P);
    for (const [k, c] of mtn.m) { const [a, b] = k.split(',').map(Number); M.set(a, b, c); }
    writeSvg(out('play/obj/mountains.svg'), 43 * P, 21 * P, 'mountains', '', M.toString());
    return { stops: STOPS, objects };
  }
}
const MAP_LABEL = 'World map: an island with a lake in the middle, flowers, benches and lamps around it, a ring road and six places along the road: Kompas, Ivory, Tendril, DBLab, FileFlow and AKARI.';
const UAS_LABEL = 'Final project island: an autumn island with a pond, a ring road and five places along the road: BuzzKill, NetSync Lab, Sejukin, ArtStudio Linux and Finora.';

// ---------- section ribbons (text only) ----------
function ribbon(file, text) {
  const P = 2, tw = textWidth(text);
  const BW = 7 + tw + 7;
  const L = new Layer(P);
  const tailC = '#5e1c40', shade = '#3b0f28';
  for (const side of [0, 1]) {
    for (let y = 3; y < 15; y++) for (let i = 0; i < 7; i++) {
      const notch = Math.max(0, 3 - Math.abs(y - 8.5)) | 0;
      if (i < notch) continue;
      L.set(side === 0 ? i : BW + 6 - i, y, i > 4 ? shade : tailC);
    }
  }
  for (let y = 0; y < 12; y++) for (let x = 3; x < BW + 4; x++) L.set(x, y, y === 0 ? C.pink : y === 11 ? shade : C.plum);
  outlineShape(L);
  outlinedText(L, text, 10, 2, { fill: C.yellow, outline: C.ink });
  writeSvg(out(`assets/${file}`), (BW + 8) * P, 16 * P, text, '', at(P, P, L.toString()));
}

// ---------- pixel buttons (wrapped in real links in the README) ----------
function button(file, label, w) {
  const P = 2, CW = Math.round(w / P), CH = 22;
  const L = new Layer(P);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    const ex = Math.min(x, CW - 1 - x), ey = Math.min(y, CH - 1 - y);
    if (ex + ey < 2) continue;
    L.set(x, y, ex === 0 || ey === 0 || ex + ey === 2 ? C.ink : y === 1 ? C.pink : y >= CH - 4 ? '#3b0f28' : C.plum);
  }
  outlinedText(L, label, Math.round((CW - textWidth(label)) / 2), 6, { fill: C.yellow, outline: C.ink });
  const css = shineCss('shine', CW * P + 80, 4) + REDUCED('.shine{display:none}');
  const body = `<defs><clipPath id="b"><rect x="${P}" y="${P}" width="${(CW - 2) * P}" height="${(CH - 5) * P}"/></clipPath></defs>` + L
    + `<g clip-path="url(#b)"><g class="shine"><rect x="-40" y="0" width="18" height="${CH * P}" fill="${C.cream}" opacity=".25"/></g></g>`;
  writeSvg(out(`assets/${file}`), CW * P, CH * P, label, css, body);
}

// ---------- quest cards: one per project, illustration alternates sides ----------
const QUESTS = [
  ['kompas', 'Kompas Program Studi', 'Study-program recommendations for students, based on grades, interests, talents and preferences.', 'NestJS, PostgreSQL', 'WEBSITE'],
  ['ivory', 'Ivory', 'Planner for college life: tasks, class schedule, grades and attendance. Works offline and syncs.', 'Node.js, Tauri, PWA', 'WEBSITE'],
  ['tendril', 'Tendril', 'Android chat that works over Bluetooth, no internet needed.', 'Kotlin, Jetpack Compose', 'WEBSITE'],
  ['dblab', 'DBLab', 'SQL lessons in Indonesian, with queries running right in the browser.', 'Next.js, sql.js', 'WEBSITE'],
  ['fileflow', 'FileFlow', 'Desktop app that automates file chores.', 'Tauri', 'WEBSITE'],
  ['akari', 'AKARI', 'Website for a Japanese culture club, with a meetings and attendance area.', 'Next.js, Supabase', 'WEBSITE'],
];
const UAS_QUESTS = [
  ['netsync', 'NetSync Lab', 'Computer Networks: a shared workspace for laptops on one LAN, built on raw TCP and UDP sockets.', 'Python, React', 'REPO'],
  ['finora', 'Finora', 'Object-Oriented Programming: a desktop finance app with budgets, savings goals and reports.', 'Java Swing, SQLite', 'REPO'],
  ['buzzkill', 'BuzzKill', 'First-person 3D game about hunting mosquitoes around the house, with a shop and a boss fight.', 'Unity, C#, Blender', 'REPO'],
  ['artstudio', 'ArtStudio Linux', 'Operating Systems lab: an Ubuntu-based distro for creative work, with its own look and apps.', 'Ubuntu 24.04, Cubic, GNOME', 'REPO'],
  ['sejukin', 'Sejukin', 'Design for a home AC service: book a visit, follow the technician, keep the history.', 'Figma', null],
];
// Each card gets its own time of day so the four read as different places.
const SCENES = {
  tendril: { sky: [C.blue, '#6cc4ff', '#a8dcff'], ground: [C.green, C.moss], accent: C.green },
  dblab: { sky: [C.ink, C.night, C.dusk], ground: [C.haze, C.navy], accent: C.blue },
  fileflow: { sky: [C.plum, C.red, C.orange, C.yellow], ground: [C.brown, C.dirt], accent: C.orange },
  akari: { sky: [C.ink, '#2b0f2a', C.plum], ground: [C.moss, '#00543a'], accent: C.pink },
  kompas: { sky: [C.navy, C.lavender, C.pink], ground: [C.green, C.moss], accent: C.yellow },
  netsync: { sky: [C.ink, C.navy, '#24508f'], ground: ['#b98a2e', '#8a6a1f'], accent: C.blue },
  finora: { sky: ['#1f9d74', '#7fd6a4', '#d9f2c4'], ground: ['#e0b64a', '#b98a2e'], accent: C.green },
  buzzkill: { sky: [C.ink, '#22103f', C.violet], ground: ['#8a6a1f', '#5a4312'], accent: '#b79bff' },
  artstudio: { sky: [C.orange, '#ffc46b', C.peach], ground: ['#b98a2e', C.brown], accent: C.orange },
  sejukin: { sky: ['#7ec8ff', '#b8e6ff', '#e9f8ff'], ground: ['#e0b64a', '#b98a2e'], accent: '#7ee0ff' },
  ivory: { sky: ['#8ea6c8', '#b9cbe3', '#dde7f3'], ground: ['#ffffff', '#d6e0ec'], accent: C.cream },
};
// Half-width cards: the README shows two per row on a desktop and one per row on a phone,
// so the text keeps a readable size on both. All cards share one height.
function questCard([key, name, desc, tags, action], i, all) {
  const P = 4, CW = 100, W = CW * P, SP = 6, TP = 2;
  const sc = SCENES[key];
  const bw = CW - 12, bh = 36, tx = 28, maxW = W - 56;
  const wrapped = d => wrap(d, Math.floor(maxW / TP));
  const lines = wrapped(desc), rows = Math.max(...all.map(q => wrapped(q[2]).length));
  const textTop = (6 + bh) * P + 20;
  const CH = Math.ceil((textTop + 28 + 18 + rows * 20 + 8 + 14 + 28) / P), H = CH * P;
  const rnd = rng(30 + i);
  const L = new Layer(P);
  panel(L, CW, CH, 0, 0, { flat: true });
  const bx = 6, by = 6;
  const box = new Layer(P);
  frame(box, bw, bh, C.cream, C.ink, C.dusk, bx, by);
  const horizon = by + 27;
  for (let y = by + 2; y < horizon; y++) {
    const f = (y - by - 2) / (horizon - by - 2), band = Math.min(sc.sky.length - 1, Math.floor(f * sc.sky.length));
    for (let x = bx + 2; x < bx + bw - 2; x++) {
      const next = sc.sky[Math.min(sc.sky.length - 1, band + 1)];
      const edge = (f * sc.sky.length) % 1 > 0.8 && (x + y) % 2 === 0;
      box.set(x, y, edge ? next : sc.sky[band]);
    }
  }
  for (let y = horizon; y < by + bh - 2; y++) for (let x = bx + 2; x < bx + bw - 2; x++) box.set(x, y, y === horizon ? sc.ground[0] : (rnd() < 0.15 ? sc.ground[0] : sc.ground[1]));

  const deco = new Layer(P), decoB = new Layer(P);
  if (key === 'tendril') {
    for (let k = -2; k <= 2; k++) for (let j = -2; j <= 2; j++) if (k * k + j * j <= 5) deco.set(bx + bw - 8 + k, by + 6 + j, C.yellow);
    for (const [cx, cy] of [[bx + 8, by + 7], [bx + 22, by + 12]]) deco.rect(cx, cy, 6, 2, C.cream).rect(cx + 1, cy - 1, 3, 1, C.cream);
  } else if (key === 'dblab') {
    // Small plus-shaped sparkles like the ones in the header sky, still.
    const plus = (cx, cy, c, c2) => { deco.set(cx, cy, c).set(cx - 1, cy, c2).set(cx + 1, cy, c2).set(cx, cy - 1, c2).set(cx, cy + 1, c2); };
    plus(bx + bw - 9, by + 7, C.blue, '#1d6fbf');
    plus(bx + 8, by + 10, C.lavender, '#5f574f');
    plus(bx + bw - 20, by + 14, C.lavender, '#5f574f');
    for (let n = 0; n < 18; n++) (n % 2 ? deco : decoB).set(bx + 3 + Math.floor(rnd() * (bw - 6)), by + 3 + Math.floor(rnd() * 16), C.lavender);
  } else if (key === 'fileflow') {
    for (let k = -5; k <= 5; k++) for (let j = -5; j <= 0; j++) if (k * k + j * j <= 25) deco.set(bx + bw / 2 + k, horizon - 1 + j, C.yellow);
    for (let x = bx + 4; x < bx + bw - 4; x += 7) decoB.rect(x, by + 6 + (x % 3), 4, 1, C.pink);
  } else if (key === 'kompas') {
    for (const [cx, cy] of [[bx + 8, by + 6], [bx + 16, by + 9], [bx + 33, by + 5]]) decoB.set(cx, cy, C.ink).set(cx - 1, cy - 1, C.ink).set(cx + 1, cy - 1, C.ink);
    for (let k = -2; k <= 2; k++) for (let j = -2; j <= 0; j++) if (k * k + j * j <= 5) deco.set(bx + bw - 7 + k, by + 22 + j, C.yellow);
  } else if (key === 'ivory') {
    for (let n = 0; n < 30; n++) (n % 2 ? deco : decoB).set(bx + 3 + Math.floor(rnd() * (bw - 6)), by + 3 + Math.floor(rnd() * 20), '#ffffff');
  } else if (key === 'netsync' || key === 'buzzkill') {
    for (let n = 0; n < 26; n++) (n % 2 ? deco : decoB).set(bx + 3 + Math.floor(rnd() * (bw - 6)), by + 3 + Math.floor(rnd() * 16), n % 3 ? C.cream : C.yellow);
  } else if (key === 'sejukin') {
    for (const [cx, cy] of [[bx + 4, by + 6], [bx + 34, by + 5]]) decoB.rect(cx, cy, 7, 2, '#ffffff').rect(cx + 2, cy - 1, 3, 1, '#ffffff');
  } else if (key === 'finora' || key === 'artstudio') {
    for (let n = 0; n < 16; n++) (n % 2 ? deco : decoB).set(bx + 4 + Math.floor(rnd() * (bw - 8)), by + 3 + Math.floor(rnd() * 12), key === 'finora' ? C.yellow : C.cream);
  } else {
    for (let x = bx + 3; x < bx + bw - 3; x++) deco.set(x, by + 4 + Math.round(Math.sin((x - bx) / 5) * 1.5), C.stone);
    for (let x = bx + 5, n = 0; x < bx + bw - 4; x += 6, n++) {
      const yy = by + 6 + Math.round(Math.sin((x - bx) / 5) * 1.5);
      (n % 2 ? deco : decoB).rect(x, yy, 2, 2, C.red).set(x, yy, C.yellow);
    }
  }

  // Scale the art so it always sits fully inside the frame, standing on the horizon.
  const lmInfo = landmark(key), room = (horizon + 2 - (by + 3)) * P;
  const LS = Math.min(4, Math.floor(room / lmInfo.h));
  const lx = bx * P + Math.round((bw * P - lmInfo.w * LS) / 2), ly = (horizon + 2) * P - lmInfo.h * LS;
  // Plants from the same island on both sides of the building, each standing on the ground.
  const flora = Object.values(PLANTS[UAS_QUESTS === all ? 'uas' : 'main']), side = new Layer(P);
  const half = Math.ceil(lmInfo.w * LS / P / 2) + 3, mid = bx + bw / 2;
  for (const [x, k] of [[mid - half - 10, i], [mid - half - 24, i + 2], [mid + half, i + 1], [mid + half + 14, i + 3]]) {
    const cells = [...flora[k % flora.length]].map(([c, col]) => [...c.split(',').map(Number), col]);
    const foot = Math.max(...cells.map(c => c[1]));
    for (const [cx, cy, col] of cells) side.set(x + cx, horizon + 2 + ((k + i) % 2) * 2 - foot + cy, col);
  }
  const inner = `<clipPath id="tile"><rect x="${(bx + 2) * P}" y="${(by + 2) * P}" width="${(bw - 4) * P}" height="${(bh - 4) * P}"/></clipPath>`;
  // Cards stay still: strip the blink and twinkle classes the landmark carries on the map.
  const lmSvgCard = drawLandmark(key, LS, lx, ly).svg;
  const still = key === 'dblab' ? lmSvgCard.replace(/ class="(tw0|tw1|blink)"/g, '') : lmSvgCard;
  const sprite = `<g clip-path="url(#tile)">${still}</g>`, extra = '';

  let y = textTop;
  const T = new Layer(TP);
  // A name too long for the usual size is set one step smaller, on the same baseline.
  const long = textWidth(name, { scale: 2 }) * TP > maxW, title = new Layer(long ? 3 : TP, tx, y + (long ? 7 : 0));
  outlinedText(title, name, 0, 0, { scale: long ? 1 : 2, fill: sc.accent, outline: C.ink, shadow: C.ink });
  // Where a click goes, as a small tag on the corner of the picture.
  if (action) {
    const label = `${action} ▶`, aw = textWidth(label) + 8;
    const ax = Math.round((bx + bw - 3) * P / TP) - aw, ay = Math.round((by + 3) * P / TP);
    frame(T, aw, 13, C.ink, C.plum, C.plum, ax, ay);
    T.text(label, ax + 4, ay + 3, { color: C.yellow });
  }
  y += 28 + 18;
  const descL = lines.map((line, k) => new Layer(TP, tx, y + k * 20).text(line, 0, 0, { color: C.cream })).join('');
  y += rows * 20 + 8;
  const tagL = new Layer(TP, tx, y).text(tags, 0, 0, { color: C.lavender });

  const css = BASE_CSS + `.lamp{animation:lamp 1.4s steps(1) infinite}@keyframes lamp{50%{opacity:.3}}
.puff{animation:puff 3s infinite;opacity:0}.p1{animation-delay:-1s}.p2{animation-delay:-2s}
@keyframes puff{0%{opacity:0;transform:translate(0,0);animation-timing-function:steps(6,end)}15%{opacity:1}100%{opacity:0;transform:translate(10px,-30px)}}
.drift{animation:drift 14s linear infinite}@keyframes drift{0%{transform:translateX(-16px)}50%{transform:translateX(16px)}100%{transform:translateX(-16px)}}` + REDUCED('.puff{display:none}');
  const decoSvg = key === 'tendril' || key === 'fileflow' || key === 'kompas' || key === 'sejukin' ? g('drift', decoB) + deco : key === 'dblab' ? deco + decoB : g('tw0', deco) + g('tw1', decoB);
  writeSvg(out(`assets/quest-${key}.svg`), W, H, `${name}: ${desc} ${tags}.`, css, `<defs>${inner}</defs>` + L + box + `<g clip-path="url(#tile)">${decoSvg}${side}</g>` + sprite + extra + title + T + descL + tagL);
}

// ---------- footer: the mascot sleeps by a campfire ----------
function footer() {
  const P = 4, CW = 200, CH = 40, W = CW * P, H = CH * P, GROUND = 32;
  const rnd = rng(42);
  const L = new Layer(P);
  for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
    let c = y < 12 ? C.ink : y < 22 ? C.night : C.dusk;
    if ((y === 11 || y === 21) && (x + y) % 2 === 0) c = y === 11 ? C.night : C.dusk;
    if (y >= GROUND) c = y === GROUND ? C.green : y === GROUND + 1 ? (x % 2 ? C.green : C.moss) : y < GROUND + 3 ? C.moss : (rnd() < 0.14 ? C.dirt : C.brown);
    L.set(x, y, c);
  }
  const stars = [new Layer(P), new Layer(P)];
  for (let n = 0; n < 30;) {
    const x = Math.floor(rnd() * CW), y = Math.floor(rnd() * 24);
    if (x > 40 && x < 160 && y > 2 && y < 16) continue;
    stars[n % 2].set(x, y, n % 4 === 0 ? C.yellow : C.silver);
    n++;
  }
  for (let x = 0; x < CW; x++) if (rnd() < 0.12) L.set(x, GROUND - 1, C.green);
  const THANKS = 'THANKS FOR VISITING';
  const title = new Layer(3);
  outlinedText(title, THANKS, Math.round((W / 3 - textWidth(THANKS)) / 2), 12, { fill: cy => (cy < 4 ? C.cream : C.silver), outline: C.ink, shadow: C.plum });
  const mascot = charLayer('boy', 'A', 3, 300, GROUND * P - 60).toString() + charLayer('girl', 'A', 3, 344, GROUND * P - 60) + catLayer('A', 3, 444, GROUND * P - 27);
  const log = new Layer(P).rect(73, GROUND - 4, 25, 4, C.brown).rect(73, GROUND - 4, 25, 1, '#c97b4a').rect(73, GROUND - 1, 25, 1, C.dirt).set(73, GROUND - 3, C.dirt).set(97, GROUND - 3, C.dirt);

  const FIRE = [
    ['....y...', '...yy...', '..yoyy..', '..yooy..', '.yoory..', '.yoroyy.', 'bbbbbbbb', '.b.bb.b.'],
    ['...y....', '...yy...', '..yyoy..', '..yooy..', '..yrooy.', '.yyoroy.', 'bbbbbbbb', '.b.bb.b.'],
  ];
  const firePal = { y: C.yellow, o: C.orange, r: C.red, b: C.brown };
  const fireGlow = new Layer(P);
  for (let y = -6; y <= 6; y++) for (let x = -10; x <= 10; x++) if ((x / 10) ** 2 + (y / 6) ** 2 <= 1 && (x + y) % 2 === 0) fireGlow.set(104 + x, GROUND - 3 + y, C.plum);
  const fire = g('fa', new Layer(P).sprite(FIRE[0], 100, GROUND - 8, firePal)) + g('fb', new Layer(P).sprite(FIRE[1], 100, GROUND - 8, firePal));

  let zs = '', flies = '';
  [[30, 22], [58, 26], [140, 24], [168, 20], [132, 18]].forEach(([x, y], k) => {
    flies += g(`fly fl${k}`, new Layer(P).set(x, y, C.yellow), ` style="animation-delay:-${k * 0.9}s"`);
  });
  const css = BASE_CSS + `.z{animation:z 3s infinite;opacity:0}.z1{animation-delay:-1s}.z2{animation-delay:-2s}
@keyframes z{0%{opacity:0;transform:translate(0,0);animation-timing-function:steps(6,end)}10%{opacity:1}90%{opacity:1}100%{opacity:0;transform:translate(14px,-8px)}}
.fly{animation:fly 4.5s steps(1) infinite}@keyframes fly{0%{transform:translate(0,0)}20%{transform:translate(4px,-4px);opacity:.3}40%{transform:translate(8px,0);opacity:1}60%{transform:translate(4px,4px)}80%{transform:translate(0,4px);opacity:.3}}
.glow{animation:halo 1.4s steps(2) infinite}@keyframes halo{0%,100%{opacity:.5}50%{opacity:.9}}` + REDUCED('.z{display:none}');
  writeSvg(out('assets/footer.svg'), W, H, 'Thanks for visiting!', css, L + g('tw0', stars[0]) + g('tw1', stars[1]) + title + at(16, 0, g('glow', fireGlow) + log + mascot + fire + zs) + flies);
}

function gameSprites() {
  const LANTERN = ['....kkkk....', '..kkkkkkkk..', '.rrrrrrrrrr.', 'rrwrrrrrrrrr', 'RRRRRRRRRRRR', 'rrwrrrrrrrrr', 'rrrrrrrrrrrr', 'RRRRRRRRRRRR', 'rrrrrrrrrrrr', 'rrrrrrrrrrrr', 'RRRRRRRRRRRR', '.rrrrrrrrrr.', '..kkkkkkkk..', '....kkkk....', '.....yy.....', '.....yy.....'];
  for (const [name, pal] of [['lantern-off', { k: C.stone, r: C.plum, R: '#4b1531', w: '#a8336f', y: '#a08a40' }], ['lantern-on', { k: C.stone, r: '#ffb347', R: '#e8862a', w: C.cream, y: C.yellow }]]) {
    const L = new Layer(4, 4, 4);
    for (const [k, c] of propCells(LANTERN, pal)) { const [a, b] = k.split(',').map(Number); L.set(a, b, c); }
    writeSvg(out(`play/${name}.svg`), 14 * 4, 18 * 4, name, '', L.toString());
  }
  for (const [key, place] of Object.entries({ ...MAIN, ...UAS })) {
    const d = drawLandmark(key, 6, 6, 6);
    writeSvg(out(`play/lm-${key}.svg`), d.w + 12, d.h + 12, place.label, BASE_CSS + ART_CSS, d.svg);
  }
  for (const kind of ['boy', 'girl']) for (const f of ['A', 'B'])
    writeSvg(out(`play/${kind}-${f.toLowerCase()}.svg`), 32, 40, kind, '', charLayer(kind, f, 2, 0, 0).toString());
  for (const f of ['A', 'B']) writeSvg(out(`play/cat-${f.toLowerCase()}.svg`), 20, 18, 'cat', '', catLayer(f, 2, 0, 0).toString());
}

header();
about();
useIsland(MAIN);
map({ withWalker: true });
const mainMap = map({ withWalker: false });
useIsland(UAS);
map({ withWalker: true });
const uasMap = map({ withWalker: false });
writeFileSync(out('play/stops.js'), `// Generated by scripts/generate.mjs: stops, the lake, and every object with its depth (z) and blocking box.\nwindow.MAP = ${JSON.stringify({ lake: LAKE, islands: { main: { map: 'map.svg', ...mainMap }, uas: { map: 'map-uas.svg', ...uasMap } } })};\n`);
ribbon('title-map.svg', 'WORLD MAP');
ribbon('title-quests.svg', 'PERSONAL PROJECTS');
ribbon('title-uas.svg', 'FINAL PROJECTS');
ribbon('title-stats.svg', 'STATS');
ribbon('title-contact.svg', 'FIND ME');
QUESTS.forEach(questCard);
UAS_QUESTS.forEach(questCard);
button('btn-play.svg', 'START', 300);
button('btn-instagram.svg', 'INSTAGRAM', 390);
button('btn-linkedin.svg', 'LINKEDIN', 390);
footer();
gameSprites();
