'use strict';
/* =====================================================================
   WYRMCROWN — world generation: the Sundered Lands
   Several continents shattered outward from the crater-sea of the Ashen
   Maw, archipelagos, straits and sea lanes. Deterministic.
   ===================================================================== */

// The lands are laid out on a 3600-wide design sheet; the world adds open ocean of MAP_PAD on either side, so that,
// with the map wrapping east–west, the far east and the far west lie a proper sea apart. Everything the generator
// draws from the design or from noise is measured on the design sheet (x - MAP_PAD), so the lands and provinces are
// exactly those of the narrower map, only moved east. MAP_PAD is a multiple of every grid and bin size used below.
const DESIGN_W = 3600, MAP_PAD = 300;
const MAP_W = DESIGN_W + 2 * MAP_PAD, MAP_H = 2250, CS = 5, GW = MAP_W / CS, GH = MAP_H / CS;
// the Ashen Maw: a flooded impact crater with a burning island at its heart
const MAW = { x: 1760, y: 1000, r: 84, sea: 300, rim: 338, ash: 470 };
const WORLD_SEED = 1104;

const DESIGN = {
  // continents as chains of capsules: [x, y, radius]
  spines: [
    { n: 'Aurath Major', pts: [[600, 890, 170], [840, 930, 235], [1080, 970, 235], [1300, 995, 185], [1470, 1010, 110]] },
    { n: 'Brennmoor', pts: [[640, 720, 120], [800, 690, 150], [990, 735, 140], [1160, 790, 105]] },
    { n: 'Sylvaine', pts: [[470, 690, 110], [500, 560, 135], [650, 495, 115], [780, 520, 80]] },
    { n: 'Ambervale', pts: [[960, 1130, 175], [910, 1300, 140], [800, 1430, 115], [690, 1520, 95]] },
    { n: 'Saltmarch', pts: [[690, 1520, 95], [570, 1620, 155], [495, 1780, 145], [585, 1920, 105], [745, 1965, 75]] },
    { n: 'Norrheim', pts: [[880, 450, 105], [1070, 345, 165], [1330, 300, 185], [1610, 320, 165], [1890, 365, 145], [2150, 460, 85]] },
    { n: 'Reach North', pts: [[2510, 570, 170], [2730, 480, 215], [2990, 505, 195], [3230, 610, 145]] },
    { n: 'Reach', pts: [[2150, 900, 165], [2430, 860, 270], [2770, 825, 305], [3100, 850, 260], [3330, 925, 135]] },
    { n: 'Reach South', pts: [[2370, 1140, 165], [2650, 1185, 180], [2950, 1145, 160]] },
    { n: 'Azhar', pts: [[1180, 1665, 185], [1470, 1615, 255], [1790, 1595, 270], [2110, 1665, 235], [2380, 1725, 165]] },
    { n: 'Sael', pts: [[1650, 1395, 145], [1870, 1375, 145]] },
    { n: 'Kesh', pts: [[1180, 1665, 185], [1100, 1525, 105]] },
    { n: 'Jade', pts: [[2565, 1625, 145], [2815, 1585, 215], [3065, 1675, 215], [3215, 1865, 175], [3025, 2010, 135]] },
    { n: 'Cape of Winds', pts: [[3330, 925, 110], [3400, 1080, 78], [3375, 1210, 52]] },
    { n: 'Hook of Azh', pts: [[1450, 1790, 95], [1420, 1950, 66], [1520, 2045, 48]] },
    { n: 'Kjell Tongue', pts: [[1450, 380, 92], [1490, 520, 58], [1440, 600, 38]] },
    { n: 'Serpent Tongue', pts: [[3200, 1850, 118], [3370, 1770, 72], [3470, 1690, 44]] },
    { n: 'Dunmar Head', pts: [[2740, 470, 118], [2700, 300, 72], [2760, 210, 42]] },
    { n: 'Saltmarch Heel', pts: [[495, 1780, 100], [330, 1830, 70], [250, 1760, 42]] },
  ],
  // islands: [x, y, rx, ry, weight]
  blobs: [
    [430, 215, 120, 70, 1], [625, 185, 80, 55, 1], [290, 315, 70, 48, 1], [770, 135, 52, 34, 1],                           // the Pale Isles
    [180, 790, 70, 50, 1], [272, 892, 95, 70, 1], [150, 1012, 60, 45, 1], [312, 1042, 55, 40, 1], [222, 1152, 72, 50, 1], [342, 742, 45, 34, 1], [100, 905, 40, 30, 1], // the Smoking Isles
    [930, 1995, 90, 58, 1], [1100, 2065, 100, 55, 1], [1252, 1985, 62, 45, 1], [840, 2105, 48, 34, 1],                    // the Drowned Isles
    [2480, 205, 52, 34, 1], [2622, 165, 40, 30, 1], [2732, 235, 46, 30, 1], [2382, 275, 36, 26, 1],                         // the Teeth
    [3392, 2045, 80, 50, 1], [3272, 2122, 55, 35, 1], [3482, 1935, 45, 30, 1],                                               // the Pearl Isles
  ],
  // islands inside the crater-sea, applied after it is carved
  post: [[1700, 805, 128, 62, 1], [MAW.x, MAW.y, 88, 84, 1.1]],
  archipelagos: [
    { x: 1500, y: 575, rx: 150, ry: 55, n: 6, min: 24, max: 34 },
    { x: 3430, y: 1320, rx: 110, ry: 190, n: 6, min: 26, max: 46 },
    { x: 2000, y: 2110, rx: 240, ry: 60, n: 7, min: 24, max: 40 },
    { x: 150, y: 1420, rx: 80, ry: 190, n: 5, min: 26, max: 42 },
    { x: 3330, y: 260, rx: 140, ry: 80, n: 5, min: 26, max: 44 },
  ],
  cutters: [
    [520, 905, 110, 80, 1.0],    // Gulf of Aurel
    [1185, 690, 125, 82, 1.0],   // Ostra Sound
    [700, 1265, 120, 98, 1.0],   // Ambervale Bay
    [1010, 1435, 125, 160, 1.0], // the Sunken Sea
    [1000, 170, 18, 90, 0.9], [1190, 140, 16, 100, 0.9], [1430, 130, 20, 95, 0.9], [1690, 150, 18, 90, 0.9], [1910, 195, 16, 80, 0.9], // fjords
    [2330, 450, 55, 110, 1.0],   // the Narrow Sea
    [815, 465, 62, 80, 1.1],     // the Kjell Narrows
    [2785, 1405, 300, 52, 1.0],  // the Jade Strait
    [3335, 525, 140, 108, 1.0],  // Glass Bay
    [2265, 1965, 130, 118, 1.0], // Bay of Sorrows
    [3470, 1130, 88, 130, 0.9],  // eastern inlet
    [2080, 1290, 120, 60, 0.9],  // Ember Strait
  ],
  lakes: [[560, 700, 46, 28], [1060, 880, 46, 26], [2900, 860, 56, 32], [3010, 1760, 58, 36], [1700, 1760, 36, 22]],
  ridges: [
    { name: 'Frostspine', pts: [[900, 420], [1150, 340], [1400, 305], [1660, 325], [1920, 370]], w: 62, h: 0.5 },
    { name: 'Dunmarrow Peaks', pts: [[2430, 570], [2660, 475], [2910, 485], [3160, 585]], w: 92, h: 0.6 },
    { name: 'Sundering Wall', pts: [[2310, 690], [2390, 890], [2350, 1110]], w: 52, h: 0.5 },
    { name: 'Spine of Azh', pts: [[1300, 1830], [1550, 1885], [1850, 1865], [2100, 1905]], w: 52, h: 0.45 },
    { name: 'Saltcrags', pts: [[480, 1650], [465, 1800], [560, 1905]], w: 46, h: 0.33 },
    { name: 'Greenspine', pts: [[470, 575], [580, 510], [700, 525]], w: 40, h: 0.32 },
    { name: 'Ixal Highlands', pts: [[2850, 1660], [3000, 1710], [3110, 1810]], w: 52, h: 0.35 },
    { name: 'Crown Hills', pts: [[980, 1060], [1160, 1110]], w: 48, h: 0.3 },
    { name: 'Reach Downs', pts: [[3000, 1000], [3200, 950]], w: 50, h: 0.3 },
  ],
  // [x, y, radius, height, volcano?]
  peaks: [[272, 892, 40, 0.62, 1], [MAW.x, MAW.y, 70, 0.62, 1], [1100, 2065, 32, 0.52, 1], [430, 215, 52, 0.72, 0], [3392, 2045, 30, 0.45, 0]],
  rivers: [
    { name: 'Aurel', pts: [[1040, 720], [980, 810], [880, 885], [760, 945], [640, 985], [470, 1010]] },
    { name: 'Glasswater', pts: [[1250, 1060], [1150, 1160], [1020, 1260], [985, 1400]] },
    { name: 'Hrothmere', pts: [[1310, 335], [1270, 255], [1240, 165], [1220, 80]] },
    { name: 'Varnflow', pts: [[2350, 1010], [2260, 1060], [2160, 1080], [2060, 1050]] },
    { name: 'Tamir', pts: [[2700, 690], [2800, 790], [2900, 860], [3050, 905], [3250, 960], [3440, 985]] },
    { name: 'Nahr', pts: [[1900, 1460], [1800, 1560], [1700, 1660], [1625, 1790], [1585, 1950], [1565, 2080]] },
    { name: 'Ixal', pts: [[2850, 1625], [2905, 1720], [3005, 1765], [3100, 1890], [3150, 2020], [3180, 2110]] },
    { name: 'Mossrun', pts: [[720, 610], [640, 670], [560, 705], [470, 730], [390, 760]] },
    { name: 'Dunwater', pts: [[2830, 560], [2790, 680], [2720, 780]] },
  ],
  // [x, y, radius, amount]
  moist: [
    [560, 650, 420, 0.32], [2950, 1760, 460, 0.42], [1700, 1720, 620, -0.55], [2800, 950, 560, -0.3], [MAW.x, MAW.y, 420, -0.12],
    [950, 960, 460, 0.06], [520, 1750, 300, -0.1], [1400, 310, 650, 0.06], [230, 950, 260, 0.12], [1110, 1560, 260, -0.2],
    [1000, 2020, 260, 0.1], [2800, 510, 360, 0.0], [3250, 720, 300, -0.15],
  ],
  // islands with no capital of their own go to the realm whose waters they lie in
  regions: [
    { key: 'brinehold', box: [40, 650, 470, 1260] }, { key: 'isvald', box: [150, 80, 840, 400] }, { key: 'oruun', box: [760, 1880, 1420, 2200] },
    { key: 'coatl', box: [3150, 1850, 3560, 2200] }, { key: 'dunmarrow', box: [2300, 100, 2860, 330] }, { key: 'merrowgate', box: [0, 1220, 360, 1700] },
    { key: 'saryk', box: [3150, 140, 3560, 400] }, { key: 'zirhan', box: [1700, 2000, 2300, 2200] }, { key: 'turvhal', box: [3280, 1080, 3580, 1560] },
  ],
  glassfields: [1310, 930],
};
// relative realm sizes (provinces are shared out in these proportions)
const REALM_SIZE = { caldria: 26, brennmoor: 8, sylvaine: 16, orreth: 13, ambervale: 8, merrowgate: 17, lanthorn: 3, hrothmark: 22, odrin: 11, isvald: 6,
  dunmarrow: 18, saryk: 18, varn: 15, turvhal: 26, sael: 12, azhadi: 22, kesh: 8, zirhan: 14, ixalmor: 20, coatl: 12, brinehold: 8, oruun: 6 };

(function expandArchipelagos() {
  const r = mulberry32(WORLD_SEED + 4242);
  for (const a of DESIGN.archipelagos) for (let i = 0; i < a.n; i++) {
    const ang = r() * TAU, rad = Math.sqrt(r());
    const s = a.min + r() * (a.max - a.min), asp = 0.65 + r() * 0.7;
    DESIGN.blobs.push([a.x + Math.cos(ang) * rad * a.rx, a.y + Math.sin(ang) * rad * a.ry, s * asp * 1.15, s / asp * 1.15, 0.85]);
  }
})();
// move everything drawn on the design sheet onto the wider world
(function padWorld() {
  const sx = p => { p[0] += MAP_PAD; };
  DESIGN.spines.forEach(s => s.pts.forEach(sx));
  [DESIGN.blobs, DESIGN.post, DESIGN.cutters, DESIGN.lakes, DESIGN.peaks, DESIGN.moist].forEach(l => l.forEach(sx));
  DESIGN.archipelagos.forEach(a => { a.x += MAP_PAD; });
  DESIGN.ridges.forEach(r => r.pts.forEach(sx));
  DESIGN.rivers.forEach(r => r.pts.forEach(sx));
  DESIGN.regions.forEach(r => { r.box[0] += MAP_PAD; r.box[2] += MAP_PAD; });
  sx(DESIGN.glassfields);
  MAW.x += MAP_PAD;
  REALM_DEFS.forEach(rd => sx(rd.cap));
  DRAGON_DEFS.forEach(dd => { if (dd.lair) sx(dd.lair); });
})();
const _spines = DESIGN.spines.map(s => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const [x, y, r] of s.pts) { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
  return { pts: s.pts, bb: [x0, y0, x1, y1] };
});

let M = null;

const cellIdx = (x, y) => clamp(Math.floor(y / CS), 0, GH - 1) * GW + clamp(Math.floor(x / CS), 0, GW - 1);
function provAt(x, y) { if (!M || x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return -1; return M.cells[cellIdx(x, y)]; }

function blobVal(list, wx, wy, v) {
  for (let i = 0; i < list.length; i++) {
    const b = list[i], dx = (wx - b[0]) / b[2], dy = (wy - b[1]) / b[3];
    const s = (1 - (dx * dx + dy * dy)) * b[4]; if (s > v) v = s;
  }
  return v;
}
function landField(x, y, N) {
  const u = x - MAP_PAD; // noise is read on the design sheet
  const wx = x + N.fbm(u * 0.0011, y * 0.0011, 3) * 165 + N.noise(u * 0.005 + 5, y * 0.005) * 48 + N.noise(u * 0.019 + 2, y * 0.019) * 15;
  const wy = y + N.fbm(u * 0.0011 + 17.3, y * 0.0011 - 9.1, 3) * 165 + N.noise(u * 0.005, y * 0.005 + 7) * 48 + N.noise(u * 0.019, y * 0.019 + 4) * 15;
  let v = -1;
  for (let si = 0; si < _spines.length; si++) {
    const sp = _spines[si]; if (wx < sp.bb[0] || wx > sp.bb[2] || wy < sp.bb[1] || wy > sp.bb[3]) continue;
    const pts = sp.pts;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      let t = ((wx - a[0]) * dx + (wy - a[1]) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const px = a[0] + dx * t - wx, py = a[1] + dy * t - wy, r = a[2] + (b[2] - a[2]) * t;
      const s = 1 - (px * px + py * py) / (r * r); if (s > v) v = s;
    }
  }
  v = blobVal(DESIGN.blobs, wx, wy, v);
  // realm seats are always on firm ground
  for (const rd of REALM_DEFS) { const dx = (x - rd.cap[0]) / 58, dy = (y - rd.cap[1]) / 58; const s = (1 - (dx * dx + dy * dy)) * 0.9; if (s > v) v = s; }
  const C = DESIGN.cutters;
  for (let i = 0; i < C.length; i++) {
    const c = C[i], dx = (wx - c[0]) / c[2], dy = (wy - c[1]) / c[3];
    const q = 1 - (dx * dx + dy * dy); if (q > 0) v -= q * c[4] * 1.6;
  }
  // the crater-sea
  const cd = Math.hypot(x - MAW.x, y - MAW.y) + N.noise(u * 0.01, y * 0.01) * 26;
  if (cd < MAW.sea + 50) v = Math.min(v, (cd - MAW.sea) / 50 * 0.6);
  v = blobVal(DESIGN.post, x + N.noise(u * 0.02, y * 0.02) * 12, y + N.noise(u * 0.02 + 3, y * 0.02) * 12, v);
  v = Math.min(v, 1.2) * 0.8 + N.fbm(u * 0.004, y * 0.004, 5) * 0.42 + N.fbm(u * 0.014 + 3.3, y * 0.014, 3) * 0.18 + N.noise(u * 0.04, y * 0.04) * 0.05 + 0.03;
  if (y < 520) v += N.fbm(u * 0.02, y * 0.011, 3) * 0.2 * (1 - y / 520);
  for (const lk of DESIGN.lakes) {
    const dx = (x - lk[0]) / lk[2], dy = (y - lk[1]) / lk[3];
    const q = dx * dx + dy * dy;
    if (q < 2) v = Math.min(v, (q - 1 + N.noise(u * 0.03, y * 0.03) * 0.3) * 0.5);
  }
  // the design sheet's edge sinks into deep water; beyond it, in the added ocean, it stays as deep as at the edge
  const e = Math.max(0, Math.min(u, DESIGN_W - u, y, MAP_H - y));
  if (e < 100) v -= (1 - e / 100) * (1 - e / 100) * 1.4;
  return v;
}

const _ridgeBox = DESIGN.ridges.map(r => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const p of r.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return [x0 - r.w - 30, y0 - r.w - 30, x1 + r.w + 30, y1 + r.w + 30];
});
function ridgeField(x, y, N) {
  const u = x - MAP_PAD; // noise is read on the design sheet
  const wx = x + N.noise(u * 0.01, y * 0.01) * 22, wy = y + N.noise(u * 0.01 + 7, y * 0.01 + 3) * 22;
  let r = 0;
  for (let i = 0; i < DESIGN.ridges.length; i++) {
    const bb = _ridgeBox[i]; if (wx < bb[0] || wx > bb[2] || wy < bb[1] || wy > bb[3]) continue;
    const rg = DESIGN.ridges[i]; let d = 1e9;
    for (let j = 0; j < rg.pts.length - 1; j++) d = Math.min(d, distToSeg(wx, wy, rg.pts[j][0], rg.pts[j][1], rg.pts[j + 1][0], rg.pts[j + 1][1]));
    if (d < rg.w) { const t = 1 - d / rg.w; r = Math.max(r, rg.h * t * t * (3 - 2 * t)); }
  }
  if (r > 0) r *= 0.5 + 0.75 * N.ridged(u * 0.012, y * 0.012, 4);
  // the crater rim
  const md = Math.hypot(x - MAW.x, y - MAW.y), rd = Math.abs(md - MAW.rim);
  if (rd < 48) {
    const th = Math.atan2(y - MAW.y, x - MAW.x);
    const m = 0.15 + 0.85 * Math.pow((Math.cos(4 * th + 0.7) + 1) / 2, 0.9);
    const t = 1 - rd / 48;
    r = Math.max(r, 0.58 * t * t * m * (0.65 + 0.6 * N.ridged(u * 0.02, y * 0.02, 3)));
  }
  for (const p of DESIGN.peaks) { const d = Math.hypot(x - p[0], y - p[1]); if (d < p[2]) { const t = 1 - d / p[2]; r = Math.max(r, p[3] * t * t); } }
  return r;
}

function buildRivers(N) {
  const out = [];
  DESIGN.rivers.forEach((rv, ri) => {
    const pts = [];
    let s = 0;
    for (let i = 0; i < rv.pts.length - 1; i++) {
      const [ax, ay] = rv.pts[i], [bx, by] = rv.pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay), steps = Math.max(2, Math.ceil(len / 6));
      const nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (let k = 0; k < steps; k++) {
        const t = k / steps; s += len / steps;
        const off = N.noise(s * 0.018 + ri * 13.1, ri * 3.7) * 26 + N.noise(s * 0.07 + ri * 5.3, 9.1) * 7;
        pts.push(ax + (bx - ax) * t + nx * off, ay + (by - ay) * t + ny * off);
      }
    }
    const last = rv.pts[rv.pts.length - 1]; pts.push(last[0], last[1]);
    out.push({ name: rv.name, pts: chaikin(pts, 2, false) });
  });
  return out;
}

async function generateWorld(progress) {
  const T0 = performance.now();
  const NS = new Noise2D(WORLD_SEED), NH = new Noise2D(WORLD_SEED + 11), NC = new Noise2D(WORLD_SEED + 23), NW = new Noise2D(WORLD_SEED + 37);
  const n = GW * GH, CA = CS * CS;
  const L = new Float32Array(n), H = new Float32Array(n), T = new Float32Array(n), MO = new Float32Array(n);
  const climate = new Uint8Array(n), biome = new Uint8Array(n);

  progress('Shattering the world-continent', 0.03); await tick();
  const rivers = buildRivers(NC);
  for (let j = 0; j < GH; j++) {
    if (j % 90 === 0) { progress('Shattering the world-continent', 0.03 + 0.07 * j / GH); await tick(); }
    const y = (j + 0.5) * CS; for (let i = 0; i < GW; i++) L[j * GW + i] = landField((i + 0.5) * CS, y, NS);
  }

  progress('Flooding the Ashen Maw', 0.1); await tick();
  for (const rv of rivers) {
    const p = rv.pts; let cut = p.length; let wasLand = false;
    for (let i = 0; i < p.length; i += 2) {
      const l = L[cellIdx(p[i], p[i + 1])];
      if (l > 0) wasLand = true; else if (wasLand) { cut = Math.min(p.length, i + 4); break; }
    }
    rv.pts = p.slice(0, cut);
  }
  const riverDist = new Float32Array(n).fill(999);
  {
    const q = [];
    for (const rv of rivers) for (let i = 0; i < rv.pts.length; i += 2) { const k = cellIdx(rv.pts[i], rv.pts[i + 1]); if (riverDist[k] > 0) { riverDist[k] = 0; q.push(k); } }
    let head = 0;
    while (head < q.length) {
      const k = q[head++], d = riverDist[k]; if (d >= 60) continue;
      const i = k % GW, j = (k / GW) | 0;
      const nb = [i > 0 ? k - 1 : -1, i < GW - 1 ? k + 1 : -1, j > 0 ? k - GW : -1, j < GH - 1 ? k + GW : -1];
      for (const m of nb) if (m >= 0 && riverDist[m] > d + CS) { riverDist[m] = d + CS; q.push(m); }
    }
  }

  for (let j = 0; j < GH; j++) {
    if (j % 90 === 0) { progress('Raising mountains and rivers', 0.1 + 0.08 * j / GH); await tick(); }
    const y = (j + 0.5) * CS;
    for (let i = 0; i < GW; i++) {
      const x = (i + 0.5) * CS, u = x - MAP_PAD, k = j * GW + i, l = L[k];
      const md = Math.hypot(x - MAW.x, y - MAW.y);
      let h = 0.16 + clamp(l, 0, 1) * 0.12 + ridgeField(x, y, NH) + 0.07 * NH.fbm(u * 0.008, y * 0.008, 4);
      h += 0.16 * Math.max(0, NH.fbm(u * 0.0035 + 50, y * 0.0035 + 50, 3) - 0.12) * 2.2;
      H[k] = l > 0 ? h : 0;
      T[k] = 0.06 + 0.92 * (y / MAP_H) - Math.max(0, h - 0.32) * 0.55 + NC.noise(u * 0.004, y * 0.004) * 0.05;
      let m = 0.5 + NC.fbm(u * 0.003 + 9, y * 0.003 - 4, 4) * 0.22;
      for (const s of DESIGN.moist) { const d = Math.hypot(x - s[0], y - s[1]) / s[2]; m += s[3] * Math.exp(-d * d * 1.6); }
      const rd = riverDist[k]; if (rd < 40) m += 0.22 * (1 - rd / 40);
      MO[k] = m;
      if (l <= 0) { climate[k] = 0; biome[k] = 0; continue; }
      if (md < MAW.r) { climate[k] = 13; biome[k] = 13; continue; }
      const t = T[k];
      let c;
      if (t < 0.2) c = 11;
      else if (t < 0.35 && m > 0.42) c = 4;
      else if (t > 0.62 && m > 0.72) c = 10;
      else if (t > 0.64 && m < 0.34) c = 7;
      else if (m > 0.8 && h < 0.3) c = 9;
      else if (m < 0.37) c = t > 0.6 ? 7 : 8;
      else if (m > 0.6) c = 3;
      else c = (rd < 26 || (m > 0.45 && NC.noise(u * 0.008, y * 0.008) > -0.05)) ? 2 : 1;
      if (c === 7 && rd < 16) c = 2;
      if (md < MAW.ash + NC.noise(u * 0.012, y * 0.012) * 40) c = 12;
      climate[k] = c;
      biome[k] = h > 0.6 ? 6 : h > 0.45 ? 5 : c;
    }
  }

  progress('Surveying the provinces', 0.2); await tick();
  /* ---------------- seeds ---------------- */
  const seeds = [];
  REALM_DEFS.forEach(rd => seeds.push({ x: rd.cap[0], y: rd.cap[1], cap: rd.key, fixed: true }));
  seeds.push({ x: DESIGN.glassfields[0], y: DESIGN.glassfields[1], special: 'glassfields', fixed: true });
  seeds.push({ x: MAW.x - 30, y: MAW.y - 8, waste: true, fixed: true, name: 'The Heart of the Maw' });
  seeds.push({ x: MAW.x + 38, y: MAW.y + 22, waste: true, fixed: true, name: 'The Black Glass' });
  const BIN = 60, BW = Math.ceil(MAP_W / BIN), BH = Math.ceil(MAP_H / BIN);
  const bins = Array.from({ length: BW * BH }, () => []);
  const binOf = (x, y) => clamp(Math.floor(y / BIN), 0, BH - 1) * BW + clamp(Math.floor(x / BIN), 0, BW - 1);
  for (const s of seeds) bins[binOf(s.x, s.y)].push(s);
  const prng = mulberry32(WORLD_SEED * 3 + 7);
  const radiusAt = k => {
    const c = climate[k], b = biome[k]; let r = 96;
    if (c === 7) r *= 1.34; else if (c === 8) r *= 1.24; else if (c === 11) r *= 1.32; else if (c === 4) r *= 1.12;
    else if (c === 2) r *= 0.9; else if (c === 1) r *= 0.95; else if (c === 10 || c === 9) r *= 1.05;
    if (b === 6) r *= 1.15;
    return r;
  };
  for (let a = 0; a < 170000; a++) {
    const x = MAP_PAD + 20 + prng() * (DESIGN_W - 40), y = 20 + prng() * (MAP_H - 40);
    const k = cellIdx(x, y); if (L[k] <= 0.0) continue;
    if (Math.hypot(x - MAW.x, y - MAW.y) < MAW.r + 24) continue;
    const r = radiusAt(k);
    const bx0 = Math.floor((x - r) / BIN), bx1 = Math.floor((x + r) / BIN), by0 = Math.floor((y - r) / BIN), by1 = Math.floor((y + r) / BIN);
    let ok = true;
    for (let by = Math.max(0, by0); by <= Math.min(BH - 1, by1) && ok; by++)
      for (let bx = Math.max(0, bx0); bx <= Math.min(BW - 1, bx1) && ok; bx++)
        for (const s of bins[by * BW + bx]) if ((s.x - x) ** 2 + (s.y - y) ** 2 < r * r * (s.waste ? 0.6 : 1)) { ok = false; break; }
    if (!ok) continue;
    const s = { x, y }; seeds.push(s); bins[binOf(x, y)].push(s);
  }

  /* ---------------- assignment ---------------- */
  const ABIN = 150, ABW = Math.ceil(MAP_W / ABIN), ABH = Math.ceil(MAP_H / ABIN);
  const abins = Array.from({ length: ABW * ABH }, () => []);
  const wasteIdx = [];
  seeds.forEach((s, i) => { if (s.waste) wasteIdx.push(i); else abins[clamp(Math.floor(s.y / ABIN), 0, ABH - 1) * ABW + clamp(Math.floor(s.x / ABIN), 0, ABW - 1)].push(i); });
  let cells = new Int32Array(n).fill(-1);
  for (let j = 0; j < GH; j++) {
    const y = (j + 0.5) * CS;
    for (let i = 0; i < GW; i++) {
      const k = j * GW + i; if (L[k] <= 0) continue;
      const x = (i + 0.5) * CS;
      const u = x - MAP_PAD, wx = x + NW.fbm(u * 0.011, y * 0.011, 3) * 28, wy = y + NW.fbm(u * 0.011 + 40, y * 0.011 + 40, 3) * 28;
      let best = -1, bd = 1e18;
      if (Math.hypot(x - MAW.x, y - MAW.y) < MAW.r) {
        for (const si of wasteIdx) { const s = seeds[si]; const d = (s.x - wx) ** 2 + (s.y - wy) ** 2; if (d < bd) { bd = d; best = si; } }
      } else {
        const bx = Math.floor(wx / ABIN), by = Math.floor(wy / ABIN);
        for (let rad = 2; rad <= 8 && best < 0; rad += 2)
          for (let yy = Math.max(0, by - rad); yy <= Math.min(ABH - 1, by + rad); yy++)
            for (let xx = Math.max(0, bx - rad); xx <= Math.min(ABW - 1, bx + rad); xx++)
              for (const si of abins[yy * ABW + xx]) { const s = seeds[si]; const d = (s.x - wx) ** 2 + (s.y - wy) ** 2; if (d < bd) { bd = d; best = si; } }
      }
      cells[k] = best;
    }
  }

  progress('Settling disputed borders', 0.28); await tick();
  const nbrs4 = (k, out) => { const i = k % GW, j = (k / GW) | 0; out[0] = i > 0 ? k - 1 : -1; out[1] = i < GW - 1 ? k + 1 : -1; out[2] = j > 0 ? k - GW : -1; out[3] = j < GH - 1 ? k + GW : -1; return out; };
  const NB = [0, 0, 0, 0];
  const sink = k => { cells[k] = -1; L[k] = -0.03; climate[k] = 0; biome[k] = 0; };
  {
    const comp = new Int32Array(n).fill(-1); const compSize = [], compProv = []; let nc = 0;
    const stack = [];
    for (let k = 0; k < n; k++) {
      if (cells[k] < 0 || comp[k] >= 0) continue;
      const p = cells[k]; let size = 0; comp[k] = nc; stack.push(k);
      while (stack.length) { const c = stack.pop(); size++; nbrs4(c, NB); for (const m of NB) if (m >= 0 && comp[m] < 0 && cells[m] === p) { comp[m] = nc; stack.push(m); } }
      compSize.push(size); compProv.push(p); nc++;
    }
    const main = new Int32Array(seeds.length).fill(-1);
    for (let c = 0; c < nc; c++) { const p = compProv[c]; if (main[p] < 0 || compSize[c] > compSize[main[p]]) main[p] = c; }
    seeds.forEach((s, p) => { if (s.fixed) { const sc = cellIdx(s.x, s.y); if (cells[sc] === p) main[p] = comp[sc]; } });
    let pending = 0;
    for (let k = 0; k < n; k++) if (cells[k] >= 0 && comp[k] !== main[cells[k]]) { cells[k] = -3; pending++; }
    let changed = true;
    while (changed && pending > 0) {
      changed = false;
      for (let k = 0; k < n; k++) {
        if (cells[k] !== -3) continue;
        nbrs4(k, NB); let bestP = -1, bestC = 0; const cnt = {};
        for (const m of NB) if (m >= 0 && cells[m] >= 0) { const p = cells[m]; cnt[p] = (cnt[p] || 0) + 1; if (cnt[p] > bestC) { bestC = cnt[p]; bestP = p; } }
        if (bestP >= 0) { cells[k] = bestP; pending--; changed = true; }
      }
    }
    if (pending > 0) {
      for (let k = 0; k < n; k++) {
        if (cells[k] !== -3) continue;
        const group = []; const st = [k]; cells[k] = -4;
        while (st.length) { const c = st.pop(); group.push(c); nbrs4(c, NB); for (const m of NB) if (m >= 0 && cells[m] === -3) { cells[m] = -4; st.push(m); } }
        if (group.length * CA >= 1150) {
          let sx = 0, sy = 0; for (const c of group) { sx += (c % GW + 0.5) * CS; sy += (((c / GW) | 0) + 0.5) * CS; }
          const id = seeds.length; seeds.push({ x: sx / group.length, y: sy / group.length });
          for (const c of group) cells[c] = id;
        } else for (const c of group) sink(c);
      }
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    const size = new Int32Array(seeds.length);
    for (let k = 0; k < n; k++) if (cells[k] >= 0) size[cells[k]]++;
    for (let p = 0; p < seeds.length; p++) {
      if (size[p] === 0 || size[p] * CA >= 2000 || seeds[p].fixed) continue;
      const shared = {};
      for (let k = 0; k < n; k++) if (cells[k] === p) { nbrs4(k, NB); for (const m of NB) if (m >= 0 && cells[m] >= 0 && cells[m] !== p && !seeds[cells[m]].waste) shared[cells[m]] = (shared[cells[m]] || 0) + 1; }
      let bp = -1, bc = 0; for (const q in shared) if (shared[q] > bc) { bc = shared[q]; bp = +q; }
      if (bp >= 0) { for (let k = 0; k < n; k++) if (cells[k] === p) cells[k] = bp; size[bp] += size[p]; size[p] = 0; }
      else if (size[p] * CA < 1150) { for (let k = 0; k < n; k++) if (cells[k] === p) sink(k); size[p] = 0; }
    }
  }
  const sizeF = new Int32Array(seeds.length);
  for (let k = 0; k < n; k++) if (cells[k] >= 0) sizeF[cells[k]]++;
  const newId = new Int32Array(seeds.length).fill(-1); const pseeds = [];
  seeds.forEach((s, i) => { if (sizeF[i] > 0) { newId[i] = pseeds.length; pseeds.push(s); } });
  for (let k = 0; k < n; k++) if (cells[k] >= 0) cells[k] = newId[cells[k]];
  const P = pseeds.length;

  progress('Measuring every valley', 0.34); await tick();
  const ocean = new Uint8Array(n);
  {
    const st = [];
    for (let i = 0; i < GW; i++) { st.push(i, (GH - 1) * GW + i); }
    for (let j = 0; j < GH; j++) { st.push(j * GW, j * GW + GW - 1); }
    while (st.length) { const k = st.pop(); if (ocean[k] || cells[k] >= 0) continue; ocean[k] = 1; nbrs4(k, NB); for (const m of NB) if (m >= 0 && !ocean[m] && cells[m] < 0) st.push(m); }
  }
  const landmass = new Int32Array(n).fill(-1); const lmSize = [];
  for (let k = 0; k < n; k++) {
    if (cells[k] < 0 || landmass[k] >= 0) continue;
    const id = lmSize.length; let size = 0; const st = [k]; landmass[k] = id;
    while (st.length) { const c = st.pop(); size++; nbrs4(c, NB); for (const m of NB) if (m >= 0 && cells[m] >= 0 && landmass[m] < 0) { landmass[m] = id; st.push(m); } }
    lmSize.push(size);
  }
  let mainLM = 0; lmSize.forEach((s, i) => { if (s > lmSize[mainLM]) mainLM = i; });

  const provs = [];
  for (let p = 0; p < P; p++) provs.push({ id: p, n: 0, sx: 0, sy: 0, bc: new Int32Array(14), cc: new Int32Array(14), x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, coastal: false, lakeside: false, river: false, landmass: -1, hsum: 0 });
  for (let k = 0; k < n; k++) {
    const p = cells[k]; if (p < 0) continue;
    const pr = provs[p], x = (k % GW + 0.5) * CS, y = (((k / GW) | 0) + 0.5) * CS;
    pr.n++; pr.sx += x; pr.sy += y; pr.bc[biome[k]]++; pr.cc[climate[k]]++; pr.hsum += H[k];
    if (x < pr.x0) pr.x0 = x; if (y < pr.y0) pr.y0 = y; if (x > pr.x1) pr.x1 = x; if (y > pr.y1) pr.y1 = y;
    if (riverDist[k] < 6) pr.river = true;
    pr.landmass = landmass[k];
    nbrs4(k, NB); for (const m of NB) if (m >= 0 && cells[m] < 0) { if (ocean[m]) pr.coastal = true; else pr.lakeside = true; }
  }
  const dt = new Int32Array(n).fill(-1);
  {
    const q = [];
    for (let k = 0; k < n; k++) {
      if (cells[k] < 0) continue;
      nbrs4(k, NB); let edge = false;
      for (const m of NB) if (m < 0 || cells[m] !== cells[k]) { edge = true; break; }
      if (edge) { dt[k] = 0; q.push(k); }
    }
    let head = 0;
    while (head < q.length) { const k = q[head++]; nbrs4(k, NB); for (const m of NB) if (m >= 0 && dt[m] < 0 && cells[m] === cells[k]) { dt[m] = dt[k] + 1; q.push(m); } }
  }
  const bestDt = new Float64Array(P).fill(-1e9), bestK = new Int32Array(P);
  for (let k = 0; k < n; k++) {
    const p = cells[k]; if (p < 0) continue;
    const pr = provs[p], x = (k % GW + 0.5) * CS, y = (((k / GW) | 0) + 0.5) * CS;
    const score = dt[k] * CS * 2.5 - Math.hypot(x - pr.sx / pr.n, y - pr.sy / pr.n) * 0.25;
    if (score > bestDt[p]) { bestDt[p] = score; bestK[p] = k; }
  }
  provs.forEach((pr, p) => {
    const s = pseeds[p];
    pr.cx = pr.sx / pr.n; pr.cy = pr.sy / pr.n;
    const k = bestK[p]; pr.x = (k % GW + 0.5) * CS; pr.y = (((k / GW) | 0) + 0.5) * CS;
    if (s.cap || s.special) { const sc = cellIdx(s.x, s.y); if (cells[sc] === p && dt[sc] >= 2) { pr.x = s.x; pr.y = s.y; } }
    pr.area = pr.n * CA;
    pr.waste = !!s.waste; pr.wasteName = s.name || null; pr.cap = s.cap || null; pr.special = s.special || null;
    pr.island = pr.landmass !== mainLM;
    const f = b => pr.bc[b] / pr.n, fc = c => pr.cc[c] / pr.n;
    let terr;
    if (pr.waste) terr = 'wasteland';
    else if (fc(12) > 0.35) terr = 'ashlands';
    else if (f(6) > 0.3) terr = 'mountains';
    else if (f(5) + f(6) > 0.42) terr = 'hills';
    else { let bc = 1, bv = -1; for (const c of [1, 2, 3, 4, 7, 8, 9, 10, 11]) if (pr.cc[c] > bv) { bv = pr.cc[c]; bc = c; } terr = BIOME_TERRAIN[bc]; }
    pr.terrain = terr;
    pr.emberglass = fc(12) > 0.3 && !pr.waste;
    pr.h = pr.hsum / pr.n;
    delete pr.sx; delete pr.sy; delete pr.hsum;
  });

  progress('Tracing coastlines and borders', 0.42); await tick();
  const VW = GW + 1;
  const groups = new Map();
  const addSeg = (a, b, v1, v2) => {
    let lo = a, hi = b; if (lo > hi) { lo = b; hi = a; }
    const key = (lo + 1) * 65536 + (hi + 1);
    let g = groups.get(key); if (!g) { g = []; groups.set(key, g); } g.push(v1, v2);
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, a = cells[k];
    if (i < GW - 1) { const b = cells[k + 1]; if (a !== b && (a >= 0 || b >= 0)) addSeg(a, b, j * VW + i + 1, (j + 1) * VW + i + 1); }
    if (j < GH - 1) { const b = cells[k + GW]; if (a !== b && (a >= 0 || b >= 0)) addSeg(a, b, (j + 1) * VW + i, (j + 1) * VW + i + 1); }
  }
  const chains = [];
  const adjLen = new Map();
  for (const [key, segs] of groups) {
    const lo = Math.floor(key / 65536) - 1, hi = (key % 65536) - 1;
    const ns = segs.length / 2;
    if (lo >= 0 && hi >= 0) adjLen.set(lo * 4096 + hi, ns);
    const vmap = new Map();
    for (let s = 0; s < ns; s++) for (const v of [segs[2 * s], segs[2 * s + 1]]) { let l = vmap.get(v); if (!l) { l = []; vmap.set(v, l); } l.push(s); }
    const used = new Uint8Array(ns);
    const walk = startV => {
      const verts = [startV]; let v = startV;
      for (;;) {
        const list = vmap.get(v); let nx = -1;
        for (const s of list) if (!used[s]) { nx = s; break; }
        if (nx < 0) break;
        used[nx] = 1; v = segs[2 * nx] === v ? segs[2 * nx + 1] : segs[2 * nx]; verts.push(v);
      }
      return verts;
    };
    for (const [v, list] of vmap) if (list.length === 1 && !used[list[0]]) chains.push({ a: lo, b: hi, verts: walk(v) });
    for (let s = 0; s < ns; s++) if (!used[s]) chains.push({ a: lo, b: hi, verts: walk(segs[2 * s]) });
  }
  for (const ch of chains) {
    const v = ch.verts; ch.closed = v.length > 3 && v[0] === v[v.length - 1];
    ch.v0 = v[0]; ch.v1 = v[v.length - 1];
    const raw = [];
    const cnt = ch.closed ? v.length - 1 : v.length;
    for (let i = 0; i < cnt; i++) raw.push((v[i] % VW) * CS, Math.floor(v[i] / VW) * CS);
    let pts;
    if (ch.closed) {
      const m = raw.length / 2; pts = [];
      for (let i = 0; i < m; i++) { const j = (i + 1) % m; pts.push((raw[i * 2] + raw[j * 2]) / 2, (raw[i * 2 + 1] + raw[j * 2 + 1]) / 2); }
      pts = chaikin(pts, 2, true);
      pts = rdp(pts.concat(pts[0], pts[1]), 0.5); pts.length -= 2;
    } else {
      const m = raw.length / 2; pts = [raw[0], raw[1]];
      for (let i = 0; i < m - 1; i++) pts.push((raw[i * 2] + raw[i * 2 + 2]) / 2, (raw[i * 2 + 1] + raw[i * 2 + 3]) / 2);
      pts.push(raw[raw.length - 2], raw[raw.length - 1]);
      pts = rdp(chaikin(pts, 2, false), 0.5);
    }
    ch.pts = pts;
    delete ch.verts;
  }
  const provChains = Array.from({ length: P }, () => []);
  chains.forEach((ch, ci) => { if (ch.a >= 0) provChains[ch.a].push(ci); if (ch.b >= 0) provChains[ch.b].push(ci); });
  provs.forEach((pr, p) => {
    const path = new Path2D(); const loops = [];
    const list = provChains[p]; const used = new Set();
    const byV = new Map();
    for (const ci of list) { const ch = chains[ci]; if (ch.closed) continue; for (const v of [ch.v0, ch.v1]) { let l = byV.get(v); if (!l) { l = []; byV.set(v, l); } l.push(ci); } }
    for (const ci of list) {
      if (used.has(ci)) continue;
      const ch = chains[ci]; used.add(ci);
      const loop = ch.pts.slice();
      if (!ch.closed) {
        const start = ch.v0; let cur = ch.v1; let guard = 0;
        while (cur !== start && guard++ < 500) {
          const cand = (byV.get(cur) || []).find(c => !used.has(c));
          if (cand == null) break;
          used.add(cand); const c2 = chains[cand];
          const fwd = c2.v0 === cur; const pp = c2.pts;
          if (fwd) { for (let i = 2; i < pp.length; i++) loop.push(pp[i]); cur = c2.v1; }
          else { for (let i = pp.length - 4; i >= 0; i -= 2) loop.push(pp[i], pp[i + 1]); cur = c2.v0; }
        }
      }
      loops.push(loop);
      path.moveTo(loop[0], loop[1]); for (let i = 2; i < loop.length; i += 2) path.lineTo(loop[i], loop[i + 1]); path.closePath();
    }
    pr.path = path; pr.loops = loops; pr.chains = list;
  });

  /* ---------------- adjacency ---------------- */
  provs.forEach(pr => { pr.adj = []; });
  for (const [key, len] of adjLen) {
    const a = Math.floor(key / 4096), b = key % 4096;
    if (len < 2) continue;
    const A = provs[a], B = provs[b];
    const d = Math.hypot(A.x - B.x, A.y - B.y);
    let river = false;
    for (const rv of rivers) { const p = rv.pts; for (let i = 0; i < p.length - 2 && !river; i += 2) if (segIntersect(A.x, A.y, B.x, B.y, p[i], p[i + 1], p[i + 2], p[i + 3])) river = true; if (river) break; }
    A.adj.push({ to: b, d, len, river, strait: false, lane: false }); B.adj.push({ to: a, d, len, river, strait: false, lane: false });
  }

  progress('Charting straits and sea lanes', 0.48); await tick();
  /* ---------------- straits & sea lanes between landmasses ---------------- */
  const lanes = [];
  {
    const coast = Array.from({ length: P }, () => []);
    for (let k = 0; k < n; k++) { const p = cells[k]; if (p < 0 || provs[p].waste) continue; nbrs4(k, NB); if (NB.some(m => m >= 0 && ocean[m])) coast[p].push(k); }
    for (let p = 0; p < P; p++) { const c = coast[p]; if (c.length > 28) { const step = c.length / 28; coast[p] = Array.from({ length: 28 }, (_, i) => c[Math.floor(i * step)]); } }
    const cxy = k => [(k % GW + 0.5) * CS, (((k / GW) | 0) + 0.5) * CS];
    const crossesLand = (ax, ay, bx, by, lmA, lmB) => {
      const len = Math.hypot(bx - ax, by - ay), steps = Math.floor(len / 12);
      for (let s = 2; s < steps - 1; s++) {
        const t = s / steps, k = cellIdx(ax + (bx - ax) * t, ay + (by - ay) * t);
        if (cells[k] >= 0 && landmass[k] !== lmA && landmass[k] !== lmB) return true;
        if (cells[k] >= 0 && s > 3 && s < steps - 4) return true;
      }
      return false;
    };
    const cand = [];
    for (let a = 0; a < P; a++) {
      if (!coast[a].length) continue;
      for (let b = a + 1; b < P; b++) {
        if (!coast[b].length || provs[a].landmass === provs[b].landmass) continue;
        if (Math.hypot(provs[a].cx - provs[b].cx, provs[a].cy - provs[b].cy) > 640) continue;
        let md = 1e18, ka = -1, kb = -1;
        for (const i of coast[a]) { const [xa, ya] = cxy(i); for (const j of coast[b]) { const [xb, yb] = cxy(j); const d = (xa - xb) ** 2 + (ya - yb) ** 2; if (d < md) { md = d; ka = i; kb = j; } } }
        md = Math.sqrt(md); if (md > 420) continue;
        const [ax, ay] = cxy(ka), [bx, by] = cxy(kb);
        if (crossesLand(ax, ay, bx, by, provs[a].landmass, provs[b].landmass)) continue;
        cand.push({ a, b, d: md, ax, ay, bx, by });
      }
    }
    cand.sort((x, y) => x.d - y.d);
    const perPair = new Map(), perProv = new Int32Array(P);
    for (const c of cand) {
      const la = provs[c.a].landmass, lb = provs[c.b].landmass, key = Math.min(la, lb) * 100000 + Math.max(la, lb);
      const got = perPair.get(key) || [];
      const limit = c.d < 140 ? 4 : 2;
      if (got.length >= limit) continue;
      if (got.length && c.d > got[0].d * 2.2 + 60) continue;
      if (got.some(g => Math.hypot(g.ax - c.ax, g.ay - c.ay) < 260 || Math.hypot(g.bx - c.bx, g.by - c.by) < 260)) continue;
      if (got.length && (perProv[c.a] >= 3 || perProv[c.b] >= 3)) continue;
      got.push(c); perPair.set(key, got); perProv[c.a]++; perProv[c.b]++;
      const strait = c.d < 140, d = Math.hypot(provs[c.a].x - provs[c.b].x, provs[c.a].y - provs[c.b].y);
      provs[c.a].adj.push({ to: c.b, d, len: 1, river: false, strait, lane: !strait });
      provs[c.b].adj.push({ to: c.a, d, len: 1, river: false, strait, lane: !strait });
      lanes.push({ a: c.a, b: c.b, ax: c.ax, ay: c.ay, bx: c.bx, by: c.by, strait, d: c.d });
    }
  }
  provs.forEach(pr => { pr.neighbors = pr.adj.map(e => e.to); pr.landNeighbors = pr.adj.filter(e => !e.lane).map(e => e.to); });

  progress('Dividing the world among the crowns', 0.52); await tick();
  /* ---------------- initial ownership ---------------- */
  let owner0 = new Int16Array(P).fill(-1);
  {
    const ri = key => REALM_DEFS.findIndex(r => r.key === key);
    const capOf = REALM_DEFS.map(rd => provs.findIndex(pr => pr.cap === rd.key));
    const fixed = new Int16Array(P).fill(-1);
    // landmasses with exactly one realm seat belong wholly to it
    const lmCaps = new Map();
    capOf.forEach((p, r) => { if (p < 0) return; const lm = provs[p].landmass; if (!lmCaps.has(lm)) lmCaps.set(lm, []); lmCaps.get(lm).push(r); });
    provs.forEach((pr, p) => {
      if (pr.waste) return;
      const caps = lmCaps.get(pr.landmass);
      if (caps && caps.length === 1) fixed[p] = caps[0];
      else if (!caps) for (const rg of DESIGN.regions) { const b = rg.box; if (pr.cx >= b[0] && pr.cx <= b[2] && pr.cy >= b[1] && pr.cy <= b[3]) { fixed[p] = ri(rg.key); break; } }
    });
    const gf = provs.findIndex(pr => pr.special === 'glassfields');
    if (gf >= 0) fixed[gf] = ri('orreth');
    let free = 0; for (let p = 0; p < P; p++) if (!provs[p].waste && fixed[p] < 0) free++;
    const flexR = REALM_DEFS.map((rd, r) => !provs.some((pr, p) => fixed[p] === r && pr.landmass === provs[capOf[r]].landmass && lmCaps.get(pr.landmass).length === 1));
    let shareSum = 0; REALM_DEFS.forEach((rd, r) => { if (flexR[r]) shareSum += REALM_SIZE[rd.key] || 10; });
    const target = REALM_DEFS.map((rd, r) => {
      let fixedCount = 0; for (let p = 0; p < P; p++) if (fixed[p] === r) fixedCount++;
      return flexR[r] ? fixedCount + free * (REALM_SIZE[rd.key] || 10) / shareSum : fixedCount;
    });
    const assign = W => {
      const own = new Int16Array(fixed);
      const best = new Float64Array(P).fill(Infinity); const heap = new Heap();
      capOf.forEach((p, r) => { if (p >= 0) { best[p] = 0; own[p] = r; heap.push([p, r, 0], 0); } });
      for (let p = 0; p < P; p++) if (fixed[p] >= 0 && capOf[fixed[p]] !== p) { best[p] = 1; heap.push([p, fixed[p], 1], 1); }
      while (heap.size) {
        const [p, r, c] = heap.pop(); if (c > best[p] || own[p] !== r) continue;
        for (const e of provs[p].adj) {
          const q = provs[e.to]; if (q.waste || fixed[e.to] >= 0) continue;
          const nc = c + e.d * TERRAIN[q.terrain].move * (e.lane ? 5 : e.strait ? 2.5 : 1) * (e.river ? 1.1 : 1) / W[r];
          if (nc < best[e.to]) { best[e.to] = nc; own[e.to] = r; heap.push([e.to, r, nc], nc); }
        }
      }
      provs.forEach((pr, p) => {
        if (pr.waste || own[p] >= 0) return;
        let bd = 1e9; REALM_DEFS.forEach((rd, r) => { const d = Math.hypot(rd.cap[0] - pr.x, rd.cap[1] - pr.y); if (d < bd) { bd = d; own[p] = r; } });
      });
      return own;
    };
    const W = REALM_DEFS.map(() => 1);
    let bestErr = Infinity;
    for (let it = 0; it < 80; it++) {
      const own = assign(W);
      const cnt = new Array(REALM_DEFS.length).fill(0); own.forEach(o => { if (o >= 0) cnt[o]++; });
      let err = 0; REALM_DEFS.forEach((rd, r) => { err += (cnt[r] - target[r]) ** 2; });
      if (err < bestErr) { bestErr = err; owner0 = own; }
      REALM_DEFS.forEach((rd, r) => { W[r] = clamp(W[r] * Math.pow(target[r] / Math.max(1, cnt[r]), 0.3), 0.15, 6); });
    }
  }

  M = { cells, L, H, T, MO, climate, biome, ocean, riverDist, rivers, provs, chains, P, owner0, mainLM, lanes };
  const pb = new Path2D();
  for (const ch of chains) if (ch.a >= 0 && ch.b >= 0) { const p = ch.pts; pb.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) pb.lineTo(p[i], p[i + 1]); if (ch.closed) pb.closePath(); }
  M.provBorderPath = pb;
  M.genMs = performance.now() - T0;
  console.log(`[worldgen] ${P} provinces, ${lanes.length} sea links, ${lmSize.length} landmasses in ${M.genMs.toFixed(0)} ms`);
  return M;
}
