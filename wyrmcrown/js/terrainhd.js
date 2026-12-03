'use strict';
/* =====================================================================
   WYRMCROWN — high-detail terrain for close zoom
   The base map is a 1-px-per-unit raster and turns soft when you zoom
   in. Past ~1.15x the visible area is re-painted in tiles at 2.4–3 px
   per unit: textured ground per climate, field patchworks, crisp shores
   and rivers, dense shaded forests, faceted mountains, dunes, reeds,
   ash fissures. Placement is hashed from world position, so tiles join
   seamlessly. Tiles are cached and painted a few per frame.
   ===================================================================== */
// two levels of detail: a mid level (~1.3 px per unit) from 0.66x zoom, the fine level (~2.8) from 1.4x
const HD = { size: 200, pad: 2, levels: null, budget: 9, alpha: 0, hiAlpha: 0, ready: false, ms: 0, painted: 0, ver: 1, deadline: 0 };
const hdCell = (x, y) => clamp(Math.floor(y / CS), 0, GH - 1) * GW + clamp(Math.floor(x / CS), 0, GW - 1);

const HD_GROUND = [
  ['floor', 'f', 'rgba(18,36,16,0.24)'], ['lichen', 'f', 'rgba(118,128,96,0.32)'],
  ['screeD', 's', 'rgba(50,44,40,0.45)', 0.4], ['screeL', 's', 'rgba(235,230,220,0.38)', 0.35],
  ['hillLine', 's', 'rgba(70,60,40,0.2)', 0.35],
  ['grassD', 's', 'rgba(58,82,30,0.45)', 0.26], ['grassL', 's', 'rgba(214,224,140,0.36)', 0.24], ['steppe', 's', 'rgba(128,112,52,0.5)', 0.26],
  ['flowerY', 'f', 'rgba(246,220,90,0.9)'], ['flowerW', 'f', 'rgba(250,246,236,0.85)'], ['flowerR', 'f', 'rgba(214,84,70,0.85)'],
  ['rock', 'f', 'rgba(112,104,96,0.8)'], ['rockHi', 'f', 'rgba(224,218,204,0.6)'],
  ['sandD', 's', 'rgba(156,112,62,0.4)', 0.42], ['sandL', 's', 'rgba(255,242,206,0.55)', 0.42],
  ['pool', 'f', 'rgba(62,102,116,0.65)'], ['poolHi', 's', 'rgba(196,226,232,0.5)', 0.25], ['reed', 's', 'rgba(58,78,36,0.78)', 0.24],
  ['snowSh', 's', 'rgba(140,162,196,0.34)', 0.5], ['spark', 'f', 'rgba(255,255,255,0.95)'],
  ['crack', 's', 'rgba(24,16,14,0.78)', 0.6], ['ember', 's', 'rgba(255,124,40,0.75)', 0.24],
  ['crystalV', 'f', 'rgba(190,130,255,0.95)'], ['crystalO', 'f', 'rgba(255,156,72,0.95)'],
];
const HD_WATER = [['waveD', 'rgba(10,30,50,0.2)', 0.3], ['wave', 'rgba(255,255,255,0.14)', 0.3], ['lakeW', 'rgba(255,255,255,0.16)', 0.28], ['ashW', 'rgba(26,18,18,0.32)', 0.45]];
const HD_SHORES = [[-0.13, 'rgba(200,226,240,0.10)', 0.5], [-0.075, 'rgba(210,236,240,0.18)', 0.5], [-0.035, 'rgba(226,246,240,0.32)', 0.6], [-0.012, 'rgba(242,251,247,0.58)', 0.8], [0.016, 'rgba(236,220,170,0.38)', 0.5], [0, 'rgba(46,42,34,0.55)', 0.45]];
const HD_TREE_P = { 3: 0.8, 4: 0.74, 10: 0.88, 9: 0.12, 1: 0.03, 2: 0.018, 8: 0.006, 11: 0.03, 12: 0.025 };
const HD_CROPS = ['rgba(222,196,100,0.42)', 'rgba(130,160,62,0.4)', 'rgba(168,132,78,0.36)', 'rgba(196,206,112,0.38)', 'rgba(150,178,80,0.36)', 'rgba(210,170,90,0.38)'];
// the field patchwork through the farming year
const HD_CROP_SEASON = {
  winter: ['rgba(140,118,86,0.4)', 'rgba(120,100,74,0.4)', 'rgba(150,136,100,0.36)', 'rgba(110,112,80,0.34)', 'rgba(132,110,80,0.38)', 'rgba(146,128,94,0.36)'],
  sown: ['rgba(126,96,62,0.46)', 'rgba(110,84,56,0.44)', 'rgba(132,140,70,0.36)', 'rgba(118,92,60,0.42)', 'rgba(140,152,74,0.34)', 'rgba(104,80,54,0.42)'],
  young: ['rgba(132,174,70,0.42)', 'rgba(150,186,80,0.4)', 'rgba(118,96,62,0.4)', 'rgba(164,196,92,0.4)', 'rgba(124,166,66,0.4)', 'rgba(140,180,76,0.38)'],
  green: HD_CROPS,
  ripening: ['rgba(206,196,92,0.44)', 'rgba(168,176,70,0.42)', 'rgba(226,204,104,0.42)', 'rgba(150,170,66,0.4)', 'rgba(214,186,90,0.42)', 'rgba(190,190,84,0.4)'],
  ripe: ['rgba(236,198,92,0.5)', 'rgba(226,182,80,0.48)', 'rgba(244,212,110,0.46)', 'rgba(214,172,78,0.46)', 'rgba(168,132,78,0.36)', 'rgba(240,204,100,0.46)'],
  stubble: ['rgba(214,192,138,0.44)', 'rgba(196,170,116,0.42)', 'rgba(150,118,80,0.4)', 'rgba(222,204,150,0.42)', 'rgba(176,150,100,0.4)', 'rgba(132,104,70,0.42)'],
  ploughed: ['rgba(112,84,56,0.5)', 'rgba(96,74,50,0.48)', 'rgba(132,104,70,0.44)', 'rgba(120,128,76,0.36)', 'rgba(104,78,52,0.48)', 'rgba(140,112,76,0.42)'],
};

function hdInit() {
  const d = R.dpr || 1;
  HD.levels = [
    { sc: d > 1.3 ? 1.8 : 1.3, on: 0.66, full: 0.86, cache: new Map(), max: 64 },
    { sc: d > 1.3 ? 3 : 2.8, on: 1.4, full: 1.85, cache: new Map(), max: 64 }, // crisp at the closest zoom
  ];
  HD.nz = new Noise2D(WORLD_SEED + 909);
  // grain texture
  const nc = document.createElement('canvas'); nc.width = nc.height = 128; const nx = nc.getContext('2d'); const id = nx.createImageData(128, 128);
  for (let i = 0; i < 128 * 128; i++) { const v = 128 + (Math.random() - 0.5) * 90; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
  nx.putImageData(id, 0, 0); HD.noiseCv = nc;
  // river bounding boxes
  for (const rv of M.rivers) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < rv.pts.length; i += 2) { a = Math.min(a, rv.pts[i]); b = Math.min(b, rv.pts[i + 1]); c = Math.max(c, rv.pts[i]); d = Math.max(d, rv.pts[i + 1]); } rv._bb = [a, b, c, d]; }
  // the Maw's fissures and lava pools
  const rng = mulberry32(WORLD_SEED + 556); HD.maw = { fis: [], pools: [] };
  for (let i = 0; i < 40; i++) { let a = rng() * TAU, r = 6 + rng() * 22; const f = [MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r]; while (r < MAW.r - 4) { r += 4 + rng() * 5; a += (rng() - 0.5) * 0.3; f.push(MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r); } HD.maw.fis.push(f); }
  for (let i = 0; i < 12; i++) { const a = rng() * TAU, r = rng() * 72; HD.maw.pools.push([MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r, 4 + rng() * 9]); }
  HD.ready = true;
  if (typeof worldInit === 'function') worldInit();
}

/* ------------------------------------------------------------ frame hook */
function hdRange() {
  const S = HD.size, [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(R.cw, R.ch);
  const tx0 = Math.max(0, Math.floor(wx0 / S)), ty0 = Math.max(0, Math.floor(wy0 / S));
  const tx1 = Math.min(Math.ceil(MAP_W / S) - 1, Math.floor(wx1 / S)), ty1 = Math.min(Math.ceil(MAP_H / S) - 1, Math.floor(wy1 / S));
  // nv: tiles the whole view spans, whichever copies of the wrapped map they fall on — the cache must hold them all at once
  const nv = (Math.floor(wx1 / S) - Math.floor(wx0 / S) + 2) * (ty1 - ty0 + 1);
  return { tx0, ty0, tx1, ty1, cx: (wx0 + wx1) / 2, cy: (wy0 + wy1) / 2, n: (tx1 - tx0 + 1) * (ty1 - ty0 + 1), nv };
}
// draws one level's cached tiles; tiles that are missing or out of date go on the paint list
function hdLevel(ctx, Lv, rg, a, todo) {
  const S = HD.size, P = HD.pad, sc = Lv.sc, now = performance.now(), e = 0.35;
  for (let ty = rg.ty0; ty <= rg.ty1; ty++) for (let tx = rg.tx0; tx <= rg.tx1; tx++) {
    const key = ty * 1000 + tx, t = Lv.cache.get(key), d = Math.hypot((tx + 0.5) * S - rg.cx, (ty + 0.5) * S - rg.cy);
    if (!t) { if (todo) todo.push([Lv, tx, ty, d, false]); continue; }
    if (t._ver !== HD.ver && todo) todo.push([Lv, tx, ty, d + 1e5, true]); // the old tile stays up until its repaint is ready
    Lv.cache.delete(key); Lv.cache.set(key, t); // LRU touch
    ctx.globalAlpha = a * clamp((now - t._born) / 260, 0, 1);
    ctx.drawImage(t, (P - e) * sc, (P - e) * sc, (S + 2 * e) * sc, (S + 2 * e) * sc, tx * S - e, ty * S - e, S + 2 * e, S + 2 * e);
  }
  ctx.globalAlpha = 1;
  Lv.max = Math.max(48, Math.max(rg.n, rg.nv) + 24);
  while (Lv.cache.size > Lv.max) { const k = Lv.cache.keys().next().value; const c = Lv.cache.get(k); Lv.cache.delete(k); c.width = c.height = 0; }
}
function drawHDTerrain(ctx, z) {
  if (!R.terrainBase || !M) return;
  if (!HD.ready) hdInit();
  const [lo, hi] = HD.levels;
  const aLo = clamp((z - lo.on) / (lo.full - lo.on), 0, 1), aHi = clamp((z - hi.on) / (hi.full - hi.on), 0, 1);
  HD.alpha = aLo; HD.hiAlpha = aHi;
  if (aLo <= 0) return;
  if (!R.wrapPass) HD.deadline = performance.now() + HD.budget; // one painting budget a frame, shared by every copy of the wrapped map
  const rg = hdRange(), todoHi = [], todoLo = [];
  if (aHi > 0) {
    let missHi = 0; for (let ty = rg.ty0; ty <= rg.ty1; ty++) for (let tx = rg.tx0; tx <= rg.tx1; tx++) if (!hi.cache.has(ty * 1000 + tx)) missHi++;
    if (aHi < 1 || missHi) hdLevel(ctx, lo, rg, aLo, aHi < 1 ? todoLo : null); // the mid level shows beneath until fine tiles are ready
    hdLevel(ctx, hi, rg, aHi, todoHi);
  } else hdLevel(ctx, lo, rg, aLo, todoLo);
  // paint: the level being looked at first, nearest the centre first, at least one tile a frame
  let done = 0;
  for (const list of [todoHi, todoLo]) {
    list.sort((p, q) => p[3] - q[3]);
    for (const [Lv, tx, ty, , stale] of list) {
      if (done && performance.now() > HD.deadline) return;
      const cv = hdPaintTile(tx, ty, Lv.sc); if (stale) cv._born = 0;
      const key = ty * 1000 + tx, old = Lv.cache.get(key); Lv.cache.set(key, cv); if (old && old !== cv) old.width = old.height = 0;
      done++;
    }
  }
}
// marks every cached tile touching a world rectangle as out of date
function hdInvalidate(x0, y0, x1, y1) {
  if (!HD.levels) return;
  const S = HD.size;
  for (const Lv of HD.levels) for (let ty = Math.floor(y0 / S); ty <= Math.floor(y1 / S); ty++) for (let tx = Math.floor(x0 / S); tx <= Math.floor(x1 / S); tx++) { const t = Lv.cache.get(ty * 1000 + tx); if (t) t._ver = -1; }
}

/* ------------------------------------------------------------ one tile */
function hdPaintTile(tx, ty, sc) {
  const t0 = performance.now();
  const S = HD.size, P = HD.pad, x0 = tx * S, y0 = ty * S, W = Math.ceil((S + 2 * P) * sc);
  const cv = document.createElement('canvas'); cv.width = cv.height = W; cv._born = performance.now(); cv._ver = HD.ver;
  const ctx = cv.getContext('2d');
  try {
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    const ts = R.tscale;
    ctx.drawImage(R.terrainBase, (x0 - P) * ts, (y0 - P) * ts, (S + 2 * P) * ts, (S + 2 * P) * ts, 0, 0, W, W);
    ctx.setTransform(sc, 0, 0, sc, (P - x0) * sc, (P - y0) * sc);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const bx0 = x0 - P, by0 = y0 - P, bx1 = x0 + S + P, by1 = y0 + S + P;
    const i0 = clamp(Math.floor(bx0 / CS) - 1, 0, GW - 1), i1 = clamp(Math.floor(bx1 / CS) + 1, 0, GW - 1);
    const j0 = clamp(Math.floor(by0 / CS) - 1, 0, GH - 1), j1 = clamp(Math.floor(by1 / CS) + 1, 0, GH - 1);
    const towns = typeof townsNear === 'function' ? townsNear(tx, ty) : [];
    hdWater(ctx, i0, j0, i1, j1);
    hdGround(ctx, i0, j0, i1, j1);
    hdFields(ctx, bx0, by0, bx1, by1);
    if (typeof hdSnow === 'function') {
      hdSnow(ctx, i0, j0, i1, j1);
      hdScorch(ctx, i0, j0, i1, j1);
      hdRoads(ctx, bx0, by0, bx1, by1);
    }
    hdShores(ctx, i0, j0, i1, j1);
    hdRivers(ctx, bx0, by0, bx1, by1);
    if (typeof hdBridges === 'function') { hdBridges(ctx, bx0, by0, bx1, by1); for (const tw of towns) paintTown(ctx, tw); }
    hdMaw(ctx, bx0, by0, bx1, by1);
    hdItems(ctx, bx0, by0, bx1, by1, towns);
    hdVolcanoes(ctx, bx0, by0, bx1, by1);
    // painterly grain
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.1; ctx.fillStyle = ctx.createPattern(HD.noiseCv, 'repeat'); ctx.fillRect(0, 0, W, W);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    // the same old-map vignette as the base layer
    ctx.setTransform(sc, 0, 0, sc, (P - x0) * sc, (P - y0) * sc);
    const vg = ctx.createRadialGradient(MAP_W / 2, MAP_H / 2, MAP_H * 0.35, MAP_W / 2, MAP_H / 2, MAP_W * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,12,24,0.38)');
    ctx.fillStyle = vg; ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
  } catch (e) { if (!HD.err) { HD.err = true; console.error('HD terrain tile failed', e); } }
  HD.ms += performance.now() - t0; HD.painted++;
  return cv;
}

/* ------------------------------------------------------------ layers */
function hdWater(ctx, i0, j0, i1, j1) {
  const L = M.L, paths = {}; const P = k => paths[k] || (paths[k] = new Path2D());
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * GW + i, l = L[k]; if (l >= -0.015) continue;
    const h = s => hash2(i * 61 + s * 997, j * 113 + s * 271);
    const lake = !M.ocean[k], x0 = i * CS, y0 = j * CS;
    const dens = lake ? 0.28 : l < -0.35 ? 0.07 : l < -0.12 ? 0.13 : 0.22;
    if (h(1) > dens) continue;
    const ash = !lake && Math.hypot(x0 - MAW.x, y0 - MAW.y) < MAW.sea + 40;
    const x = x0 + h(2) * CS, y = y0 + h(3) * CS, len = 1.1 + h(4) * 1.5;
    const p = P(ash ? 'ashW' : lake ? 'lakeW' : h(5) < 0.7 ? 'wave' : 'waveD');
    p.moveTo(x - len, y); p.quadraticCurveTo(x, y - len * 0.45, x + len, y);
  }
  for (const [n, col, lw] of HD_WATER) if (paths[n]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(paths[n]); }
}

function hdGround(ctx, i0, j0, i1, j1) {
  const L = M.L, CL = M.climate, BI = M.biome, T = M.T, paths = {};
  const P = k => paths[k] || (paths[k] = new Path2D());
  const rock = (x, y, r) => { const p = P('rock'); p.moveTo(x + r, y); p.ellipse(x, y, r, r * 0.65, 0, 0, TAU); const q = P('rockHi'); q.moveTo(x - r * 0.2 + r * 0.45, y - r * 0.25); q.ellipse(x - r * 0.2, y - r * 0.25, r * 0.45, r * 0.25, 0, 0, TAU); };
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * GW + i; if (L[k] < 0.012) continue;
    const c = CL[k], b = BI[k], cx = i * CS, cy = j * CS;
    const n = s => hash2(i * 73 + s * 1013, j * 151 + s * 337);
    const X = s => cx + n(s) * CS, Y = s => cy + n(s + 50) * CS;
    if (b === 6) { for (let q = 0; q < 4; q++) { const x = X(q), y = Y(q), p = P(n(q + 90) < 0.6 ? 'screeD' : 'screeL'); p.moveTo(x, y); p.lineTo(x + 0.8, y + 0.5); } continue; }
    if (b === 5 && n(80) < 0.45) { const x = X(81), y = Y(81), rr = 1.8 + n(82); const p = P('hillLine'); p.moveTo(x - rr, y); p.quadraticCurveTo(x, y - rr * 0.6, x + rr, y); }
    switch (c) {
      case 1: case 2: case 8: {
        const cnt = c === 2 ? 1 : 3;
        for (let q = 0; q < cnt; q++) { const x = X(q), y = Y(q), p = P(c === 8 ? 'steppe' : n(q + 20) < 0.55 ? 'grassD' : 'grassL'); p.moveTo(x - 0.45, y); p.lineTo(x - 0.75, y - 1.2); p.moveTo(x, y); p.lineTo(x + 0.05, y - 1.5); p.moveTo(x + 0.45, y); p.lineTo(x + 0.8, y - 1.15); }
        if (c === 1 && n(30) < 0.12) { const x = X(31), y = Y(31), p = P(['flowerY', 'flowerW', 'flowerR'][Math.floor(n(32) * 3)]); for (let f = 0; f < 3; f++) { const fx = x + (n(33 + f) - 0.5) * 2, fy = y + (n(36 + f) - 0.5) * 1.4; p.moveTo(fx + 0.32, fy); p.arc(fx, fy, 0.32, 0, TAU); } }
        if (c === 8 && n(40) < 0.05) rock(X(41), Y(41), 0.7 + n(42) * 0.6);
        break;
      }
      case 3: case 4: case 10: { const x = X(1), y = Y(1), p = P('floor'); p.moveTo(x + 2, y); p.ellipse(x, y, 2, 1.2, 0, 0, TAU); break; }
      case 7: {
        // crescent dunes gathered into dune fields, all facing the same wind
        const field = HD.nz.noise(cx * 0.018 + 40, cy * 0.018 - 13);
        if (field > -0.05 && n(2) < 0.35 + field * 0.6) {
          const x = X(0), y = Y(0), rx = 2.6 + n(5) * 2.4, ry = rx * (0.38 + n(6) * 0.12), a0 = Math.PI * 1.08, a1 = Math.PI * 1.92;
          let p = P('sandL'); p.moveTo(x + rx * Math.cos(a0), y + ry * Math.sin(a0)); p.ellipse(x, y, rx, ry, 0, a0, a1);
          p = P('sandD'); p.moveTo(x + rx * 0.9 * Math.cos(a0 + 0.1), y + 0.5 + ry * 0.9 * Math.sin(a0 + 0.1)); p.ellipse(x, y + 0.5, rx * 0.9, ry * 0.9, 0, a0 + 0.1, a1 - 0.1);
        }
        if (n(9) < 0.025) rock(X(9), Y(9), 0.6 + n(10) * 0.8);
        break;
      }
      case 9: {
        if (n(5) < 0.4) { const x = X(5), y = Y(5), rx = 1.2 + n(6) * 1.6; const p = P('pool'); p.moveTo(x + rx, y); p.ellipse(x, y, rx, rx * 0.45, 0, 0, TAU); const ph = P('poolHi'); ph.moveTo(x - rx * 0.5, y - rx * 0.15); ph.lineTo(x + rx * 0.2, y - rx * 0.18); }
        for (let q = 0; q < 3; q++) { const x = X(q + 10), y = Y(q + 10), p = P('reed'); p.moveTo(x, y); p.lineTo(x - 0.3, y - 1.6); p.moveTo(x + 0.4, y); p.lineTo(x + 0.6, y - 1.9); p.moveTo(x + 0.8, y); p.lineTo(x + 1.2, y - 1.4); }
        break;
      }
      case 11: {
        for (let q = 0; q < 2; q++) P('spark').rect(X(q), Y(q), 0.32, 0.32);
        if (n(7) < 0.5) { const x = X(7), y = Y(7), p = P('snowSh'); p.moveTo(x - 1.4, y); p.quadraticCurveTo(x, y + 0.5, x + 1.4, y); }
        if (T[k] > 0.13 && n(8) < 0.4) { const x = X(8), y = Y(8), p = P('lichen'); p.moveTo(x + 0.8, y); p.ellipse(x, y, 0.8, 0.45, 0, 0, TAU); }
        break;
      }
      case 12: case 13: {
        if (n(3) < (c === 13 ? 0.55 : 0.22)) {
          let x = X(3), y = Y(3), a = n(4) * TAU; const p1 = P('crack'), p2 = P('ember'); p1.moveTo(x, y); p2.moveTo(x, y);
          for (let s = 0; s < 3; s++) { a += (n(s + 11) - 0.5) * 1.4; x += Math.cos(a) * 2.2; y += Math.sin(a) * 2.2; p1.lineTo(x, y); p2.lineTo(x, y); }
        }
        if (n(14) < (c === 13 ? 0.12 : 0.06)) for (let q = 0; q < 3; q++) {
          const x = X(15 + q), y = Y(15 + q), hh = 1.2 + n(18 + q) * 1.6, lean = (n(21 + q) - 0.5) * 0.8, p = P(n(24 + q) < 0.6 ? 'crystalV' : 'crystalO');
          p.moveTo(x - 0.45, y); p.lineTo(x + Math.sin(lean) * hh, y - hh); p.lineTo(x + 0.45, y); p.closePath();
        }
        break;
      }
    }
  }
  for (const [n, kind, col, lw] of HD_GROUND) {
    const p = paths[n]; if (!p) continue;
    if (kind === 'f') { ctx.fillStyle = col; ctx.fill(p); } else { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(p); }
  }
}

/* farmland: estates of rotated field strips with hedgerows and farmsteads */
function hdFields(ctx, bx0, by0, bx1, by1) {
  const E = 40, CL = M.climate, BI = M.biome, L = M.L, RD = M.riverDist;
  const farm = (x, y) => { const k = hdCell(x, y); return CL[k] === 2 && BI[k] === 2 && L[k] > 0.03 && RD[k] >= 2; };
  for (let ej = Math.floor(by0 / E); ej <= Math.floor(by1 / E); ej++) for (let ei = Math.floor(bx0 / E); ei <= Math.floor(bx1 / E); ei++) {
    const ex = ei * E, ey = ej * E;
    let any = false; for (let q = 0; q < 3 && !any; q++) for (let r = 0; r < 3; r++) if (farm(ex + (q + 0.5) * E / 3, ey + (r + 0.5) * E / 3)) { any = true; break; }
    if (!any) continue;
    const h = s => hash2(ei * 31 + s * 7, ej * 17 + s * 13);
    const ang = (h(1) - 0.5) * 1.1, fw = 6 + h(2) * 4, fh = 3.6 + h(3) * 2.2, ca = Math.cos(ang), sa = Math.sin(ang);
    const CROPS = (typeof seasonNow === 'function' && HD_CROP_SEASON[seasonNow().crop]) || HD_CROPS;
    const fills = CROPS.map(() => new Path2D()), furrow = new Path2D(), hedge = new Path2D(), houses = [];
    const R2 = E * 0.75;
    for (let v = -R2, row = 0; v < R2; v += fh, row++) {
      const off = (hash2(ei * 5 + row, ej * 3 + 1) - 0.5) * fw;
      for (let u = -R2 + off; u < R2; u += fw) {
        const lx = u + fw / 2, ly = v + fh / 2, wx = ex + E / 2 + lx * ca - ly * sa, wy = ey + E / 2 + lx * sa + ly * ca;
        if (!farm(wx, wy)) continue;
        const hh = hash2(Math.floor(wx * 3), Math.floor(wy * 3));
        if (hh < 0.08) continue; // fallow
        fills[Math.floor(hh * 977) % CROPS.length].rect(u + 0.25, v + 0.25, fw - 0.5, fh - 0.5);
        hedge.rect(u, v, fw, fh);
        if (hh > 0.3) for (let f = 1; f < 4; f++) { const yy = v + fh * f / 4; furrow.moveTo(u + 0.5, yy); furrow.lineTo(u + fw - 0.5, yy); }
        if (hh > 0.965) houses.push([u + fw * 0.5, v + fh * 0.5]);
      }
    }
    ctx.save(); ctx.beginPath(); ctx.rect(ex, ey, E, E); ctx.clip();
    ctx.translate(ex + E / 2, ey + E / 2); ctx.rotate(ang);
    fills.forEach((p, i) => { ctx.fillStyle = CROPS[i]; ctx.fill(p); });
    ctx.strokeStyle = 'rgba(90,80,40,0.17)'; ctx.lineWidth = 0.18; ctx.stroke(furrow);
    ctx.strokeStyle = 'rgba(56,72,30,0.48)'; ctx.lineWidth = 0.42; ctx.stroke(hedge);
    for (const [hx, hy] of houses) {
      ctx.fillStyle = 'rgba(20,20,10,0.3)'; ctx.fillRect(hx - 0.5, hy - 0.1, 1.6, 0.9);
      ctx.fillStyle = '#d8c8a8'; ctx.fillRect(hx - 0.7, hy - 0.5, 1.4, 1);
      ctx.fillStyle = '#8a3a24'; ctx.beginPath(); ctx.moveTo(hx - 0.85, hy - 0.45); ctx.lineTo(hx, hy - 1.2); ctx.lineTo(hx + 0.85, hy - 0.45); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function hdContour(field, iso, i0, j0, i1, j1) {
  const p = new Path2D();
  for (let j = j0; j < Math.min(j1, GH - 1); j++) for (let i = i0; i < Math.min(i1, GW - 1); i++) {
    const k = j * GW + i;
    const a = field[k], b = field[k + 1], c = field[k + GW + 1], d = field[k + GW];
    const idx = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const x0 = (i + 0.5) * CS, y0 = (j + 0.5) * CS;
    const T = [x0 + CS * (iso - a) / (b - a), y0], Rr = [x0 + CS, y0 + CS * (iso - b) / (c - b)], B = [x0 + CS * (iso - d) / (c - d), y0 + CS], Lf = [x0, y0 + CS * (iso - a) / (d - a)];
    const seg = (u, v) => { p.moveTo(u[0], u[1]); p.lineTo(v[0], v[1]); };
    switch (idx) {
      case 1: case 14: seg(Lf, B); break; case 2: case 13: seg(B, Rr); break; case 3: case 12: seg(Lf, Rr); break;
      case 4: case 11: seg(T, Rr); break; case 5: seg(Lf, T); seg(B, Rr); break; case 6: case 9: seg(T, B); break;
      case 7: case 8: seg(Lf, T); break; case 10: seg(Lf, B); seg(T, Rr); break;
    }
  }
  return p;
}
function hdShores(ctx, i0, j0, i1, j1) {
  for (const [iso, col, lw] of HD_SHORES) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(hdContour(M.L, iso, i0, j0, i1, j1)); }
}

function hdRivers(ctx, bx0, by0, bx1, by1) {
  const passes = [[3.2, 'rgba(60,92,44,0.24)', 0], [1.5, 'rgba(38,58,64,0.78)', 0], [0, 'rgb(84,138,166)', 0], [-1, 'rgba(205,235,250,0.5)', 1]];
  for (const rv of M.rivers) {
    const bb = rv._bb; if (bb[2] < bx0 - 8 || bb[0] > bx1 + 8 || bb[3] < by0 - 8 || bb[1] > by1 + 8) continue;
    const p = rv.pts, N = p.length / 2; if (N < 2) continue;
    for (const [extra, col, hi] of passes) {
      ctx.strokeStyle = col;
      for (let i = 0; i < N; i++) {
        const w = 1.0 + (i / (N - 1)) * 3.4;
        const sx = i ? (p[i * 2 - 2] + p[i * 2]) / 2 : p[0], sy = i ? (p[i * 2 - 1] + p[i * 2 + 1]) / 2 : p[1];
        const ex = i < N - 1 ? (p[i * 2] + p[i * 2 + 2]) / 2 : p[i * 2], ey = i < N - 1 ? (p[i * 2 + 1] + p[i * 2 + 3]) / 2 : p[i * 2 + 1];
        if (Math.max(sx, ex) < bx0 - 8 || Math.min(sx, ex) > bx1 + 8 || Math.max(sy, ey) < by0 - 8 || Math.min(sy, ey) > by1 + 8) continue;
        const o = hi ? -0.25 * w : 0;
        ctx.lineWidth = hi ? w * 0.3 : w + extra;
        ctx.beginPath(); ctx.moveTo(sx + o, sy + o); ctx.quadraticCurveTo(p[i * 2] + o, p[i * 2 + 1] + o, ex + o, ey + o); ctx.stroke();
      }
    }
  }
}

function hdMaw(ctx, bx0, by0, bx1, by1) {
  const r = MAW.r + 12; if (MAW.x + r < bx0 || MAW.x - r > bx1 || MAW.y + r < by0 || MAW.y - r > by1) return;
  const g = ctx.createRadialGradient(MAW.x, MAW.y, 0, MAW.x, MAW.y, MAW.r + 10);
  g.addColorStop(0, 'rgba(255,120,30,0.4)'); g.addColorStop(0.35, 'rgba(160,40,10,0.24)'); g.addColorStop(0.8, 'rgba(20,8,6,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(MAW.x, MAW.y, MAW.r + 10, 0, TAU); ctx.fill();
  const path = new Path2D(); for (const f of HD.maw.fis) { path.moveTo(f[0], f[1]); for (let i = 2; i < f.length; i += 2) path.lineTo(f[i], f[i + 1]); }
  ctx.strokeStyle = 'rgba(20,8,4,0.7)'; ctx.lineWidth = 1.1; ctx.stroke(path);
  ctx.strokeStyle = 'rgba(255,130,36,0.7)'; ctx.lineWidth = 0.4; ctx.stroke(path);
  ctx.strokeStyle = 'rgba(255,226,150,0.45)'; ctx.lineWidth = 0.14; ctx.stroke(path);
  for (const [x, y, s] of HD.maw.pools) {
    const lg = ctx.createRadialGradient(x, y, 0, x, y, s); lg.addColorStop(0, 'rgba(255,236,140,0.95)'); lg.addColorStop(0.4, 'rgba(255,110,20,0.8)'); lg.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
  }
}
function hdVolcanoes(ctx, bx0, by0, bx1, by1) {
  for (const pk of DESIGN.peaks) {
    if (!pk[4]) continue; const vx = pk[0], vy = pk[1] - 14;
    if (vx < bx0 - 20 || vx > bx1 + 20 || vy < by0 - 20 || vy > by1 + 20) continue;
    const g = ctx.createRadialGradient(vx, vy, 0, vx, vy, 11); g.addColorStop(0, 'rgba(255,210,90,0.95)'); g.addColorStop(0.5, 'rgba(255,90,20,0.6)'); g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(vx, vy, 11, 0, TAU); ctx.fill();
  }
}

/* ------------------------------------------------------------ forests, hills, mountains */
function hdItems(ctx, bx0, by0, bx1, by1, towns = []) {
  const L = M.L, CL = M.climate, BI = M.biome, T = M.T, H = M.H, RD = M.riverDist, NZ = HD.nz;
  const SN = typeof seasonNow === 'function' ? seasonNow() : null, RC = typeof WORLD !== 'undefined' ? WORLD.roadCells : null;
  const items = [];
  const inTown = (x, y, pad) => { for (const tw of towns) { const dx = x - tw.x, dy = (y - tw.y) / 0.8, r = tw.r + pad; if (dx * dx + dy * dy < r * r) return true; } return false; };
  const scorch = k => (typeof provScorch === 'function' ? provScorch(M.cells[k]) : 0);
  // each kind is gathered with margins as wide as its largest glyph, so nothing is cut at tile seams
  let rx0 = bx0 - 8, ry0 = by0 - 3, rx1 = bx1 + 8, ry1 = by1 + 10;
  const TS = 3.3;
  for (let gj = Math.floor(ry0 / TS); gj <= Math.floor(ry1 / TS); gj++) for (let gi = Math.floor(rx0 / TS); gi <= Math.floor(rx1 / TS); gi++) {
    const x = (gi + hash2(gi * 3 + 11, gj * 7 + 5)) * TS, y = (gj + hash2(gi * 5 + 3, gj * 3 + 17)) * TS;
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
    const k = hdCell(x, y); if (L[k] < 0.03 || RD[k] < 3) continue;
    if (RC && RC[k]) continue; // roads are cut through the woods
    const c = CL[k], b = BI[k]; if (c === 13) continue;
    const h4 = hash2(gi * 17 + 2, gj * 19 + 9), t = T[k];
    const snowy = t < 0.3 || (SN && t < SN.snowT + NZ.noise(x * 0.05, y * 0.05) * 0.03);
    if (b === 6) {
      // a treeline: conifers climb the lower slopes of temperate ranges and thin out with height
      if (c > 4 || t < 0.2 || H[k] > 0.69) continue;
      if (hash2(gi * 11 + 7, gj * 13 + 1) > 0.5 * smoothstep(0.69, 0.61, H[k]) * clamp(0.8 + NZ.noise(x * 0.03, y * 0.03), 0.3, 1.2)) continue;
      if (towns.length && inTown(x, y, 2)) continue;
      items.push({ y, x, k: 0, kind: 'conifer', s: 0.5 + h4 * 0.28, tone: Math.floor(hash2(gi * 23 + 4, gj * 29 + 6) * 3), snow: snowy || t < 0.34 });
      continue;
    }
    if (c === 11 && T[k] < 0.14) continue;
    let p = HD_TREE_P[c] || 0; if (!p) continue;
    if (b === 5) p *= 0.55;
    const g = NZ.noise(x * 0.022, y * 0.022);
    p *= (c === 1 || c === 2 || c === 8) ? (g > 0.28 ? 7 : 0.4) : clamp(0.75 + g * 1.3, 0.12, 1.15);
    if (hash2(gi * 11 + 7, gj * 13 + 1) > p) continue;
    if (towns.length && inTown(x, y, 2)) continue;
    let kind = c === 10 ? 'jungle' : c === 12 ? 'dead' : (c === 4 || c === 11 || t < 0.4 || (t < 0.46 && h4 < 0.4)) ? 'conifer' : 'leaf';
    let bloom = false;
    // the seasons turn the broadleaf woods of the cooler lands
    if (kind === 'leaf' && SN && t < 0.64) {
      if (SN.leaf === 'bare' || (SN.leaf === 'late' && h4 < 0.55)) kind = 'bare';
      else if (SN.leaf === 'gold' || SN.leaf === 'autumn' || SN.leaf === 'late') kind = 'fall';
      else if (SN.leaf === 'blossom') bloom = h4 > 0.62;
    }
    // dragonfire and war leave charred stumps behind
    const sc = scorch(k); if (sc && hash2(gi * 31 + 5, gj * 37 + 2) < sc / 110) kind = 'char';
    items.push({ y, x, k: 0, kind, bloom, s: 0.6 + h4 * 0.32, tone: Math.floor(hash2(gi * 23 + 4, gj * 29 + 6) * 3), snow: snowy && kind !== 'jungle' });
  }
  // mountains: a sparse lattice of big peaks with smaller ones between, sized by elevation
  const MS = 12;
  rx0 = bx0 - 88; ry0 = by0 - 11; rx1 = bx1 + 70; ry1 = by1 + 52;
  for (let gj = Math.floor(ry0 / MS); gj <= Math.floor(ry1 / MS); gj++) for (let gi = Math.floor(rx0 / MS); gi <= Math.floor(rx1 / MS); gi++) {
    const x = (gi + 0.05 + hash2(gi * 7 + 1, gj * 3 + 2) * 0.9) * MS, y = (gj + 0.05 + hash2(gi * 3 + 5, gj * 11 + 3) * 0.9) * MS;
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
    const k = hdCell(x, y); if (BI[k] !== 6 || L[k] < 0.03) continue;
    const r = hash2(gi * 13 + 9, gj * 5 + 4); if (r > 0.82) continue;
    const h = H[k], v = hash2(gi * 19 + 3, gj * 23 + 7);
    const big = r < 0.3;
    // the highest ground raises towering summits above the rest of the range
    const e = clamp((h - 0.6) / 0.38, 0, 1);
    const s = Math.min(48, big ? 12 + e * 16 + Math.pow(e, 2.2) * 22 + v * 6 : 7.5 + e * 13 + v * 4);
    // mountain towns sit in a valley, and roads find a pass
    if (RC && RC[k]) continue;
    if (towns.length && inTown(x, y, 3 + s * 0.45)) continue;
    // snow: how far the peak rises above its snowline sets how far down the cap reaches; winter brings it lower
    const sth = T[k] < 0.3 ? 0.7 : big ? 0.74 : 0.8;
    let snow = h > sth ? clamp((h - sth) / 0.14 + (0.3 - T[k]) * 1.5 + 0.2, 0.12, 1) : 0;
    if (SN && SN.snowT > 0.22) { const ws = SN.snowT + 0.12 - T[k]; if (ws > 0) snow = Math.max(snow, clamp(0.2 + ws * 3, 0.12, 0.85)); }
    items.push({ y, x, k: 1, s, snow, c: CL[k], v, v2: hash2(gi * 29 + 1, gj * 31 + 8), tint: hash2(gi * 37 + 2, gj * 41 + 5) });
  }
  const HS = 9;
  rx0 = bx0 - 16; ry0 = by0 - 4; rx1 = bx1 + 16; ry1 = by1 + 12;
  for (let gj = Math.floor(ry0 / HS); gj <= Math.floor(ry1 / HS); gj++) for (let gi = Math.floor(rx0 / HS); gi <= Math.floor(rx1 / HS); gi++) {
    const x = (gi + hash2(gi * 41 + 1, gj * 43 + 2)) * HS, y = (gj + hash2(gi * 47 + 5, gj * 53 + 3)) * HS;
    if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
    const k = hdCell(x, y); if (BI[k] !== 5 || L[k] < 0.03) continue;
    if (hash2(gi * 59 + 9, gj * 61 + 4) > 0.5) continue;
    items.push({ y, x, k: 2, s: 4.5 + hash2(gi * 67 + 3, gj * 71 + 7) * 2.8, c: CL[k] });
  }
  items.sort((a, b) => a.y - b.y);
  let batch = [], by = -1e9;
  const flush = () => { if (batch.length) hdTrees(ctx, batch); batch = []; };
  for (const it of items) {
    if (it.k === 0) { if (it.y - by > 5) { flush(); by = it.y; } batch.push(it); }
    else { flush(); by = -1e9; if (it.k === 1) hdMountain(ctx, it); else hdHill(ctx, it); }
  }
  flush();
}

const HD_TONES = {
  conifer: ['#2c563a', '#356340', '#284e34'], leaf: ['#4d7834', '#5b893a', '#44702f'], jungle: ['#2b6833', '#33783a', '#275e2d'],
};
// broadleaf crowns through the year
const HD_FALL = {
  gold: ['#8f8a2c', '#b09028', '#6f8030'], autumn: ['#c06a26', '#a8412a', '#c8962e'], late: ['#8a5226', '#7a4424', '#9a6a2c'],
};
const HD_SPRING = ['#62923e', '#74a446', '#5a8a3a'];
const HD_BUD = ['#7f9a4a', '#93a856', '#6e8c44']; // the first pale green of spring
function hdTrees(ctx, list) {
  const shadow = new Path2D(), trunk = new Path2D(), dead = new Path2D(), shade = new Path2D(), hi = new Path2D(), snow = new Path2D();
  const twigs = new Path2D(), crownB = new Path2D(), bloom = new Path2D(), charP = new Path2D();
  const tones = { conifer: [new Path2D(), new Path2D(), new Path2D()], leaf: [new Path2D(), new Path2D(), new Path2D()], jungle: [new Path2D(), new Path2D(), new Path2D()], fall: [new Path2D(), new Path2D(), new Path2D()] };
  const circ = (p, x, y, r) => { p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); };
  const SN = typeof seasonNow === 'function' ? seasonNow() : null;
  for (const t of list) {
    const { x, y, s } = t;
    shadow.moveTo(x + 0.9 * s + 2.2 * s, y + 0.25); shadow.ellipse(x + 0.9 * s, y + 0.25, 2.2 * s, 0.7 * s, 0, 0, TAU);
    if (t.kind === 'bare') {
      // a winter tree: trunk, branching twigs and a faint haze of fine branches
      trunk.rect(x - 0.26 * s, y - 2.2 * s, 0.52 * s, 2.2 * s);
      twigs.moveTo(x, y - 2 * s); twigs.lineTo(x, y - 4.6 * s); twigs.moveTo(x, y - 2.6 * s); twigs.lineTo(x - 1.6 * s, y - 4.2 * s);
      twigs.moveTo(x, y - 3 * s); twigs.lineTo(x + 1.7 * s, y - 4.4 * s); twigs.moveTo(x - 0.8 * s, y - 3.4 * s); twigs.lineTo(x - 1.1 * s, y - 5 * s);
      circ(crownB, x, y - 3.8 * s, 2.2 * s);
      if (t.snow) { snow.moveTo(x - 1.8 * s, y - 4.3 * s); snow.lineTo(x - 0.4 * s, y - 4.6 * s); snow.lineTo(x - 0.4 * s, y - 4.2 * s); snow.closePath(); }
      continue;
    }
    if (t.kind === 'char') {
      charP.moveTo(x, y); charP.lineTo(x + 0.15 * s, y - 3.4 * s); charP.moveTo(x + 0.1 * s, y - 2 * s); charP.lineTo(x - 1 * s, y - 2.9 * s);
      continue;
    }
    if (t.kind === 'conifer') {
      const p = tones.conifer[t.tone];
      trunk.rect(x - 0.25 * s, y - 0.9 * s, 0.5 * s, 0.9 * s);
      p.moveTo(x, y - 5.2 * s); p.lineTo(x - 2.3 * s, y - 0.6 * s); p.lineTo(x + 2.3 * s, y - 0.6 * s); p.closePath();
      p.moveTo(x, y - 7.4 * s); p.lineTo(x - 1.7 * s, y - 3.3 * s); p.lineTo(x + 1.7 * s, y - 3.3 * s); p.closePath();
      shade.moveTo(x, y - 5.2 * s); shade.lineTo(x + 2.3 * s, y - 0.6 * s); shade.lineTo(x + 0.2 * s, y - 0.6 * s); shade.closePath();
      shade.moveTo(x, y - 7.4 * s); shade.lineTo(x + 1.7 * s, y - 3.3 * s); shade.lineTo(x + 0.15 * s, y - 3.3 * s); shade.closePath();
      if (t.snow) { snow.moveTo(x, y - 7.4 * s); snow.lineTo(x - 0.7 * s, y - 5.8 * s); snow.lineTo(x + 0.7 * s, y - 5.8 * s); snow.closePath(); snow.moveTo(x - 0.6 * s, y - 3.9 * s); snow.lineTo(x - 1.5 * s, y - 2.2 * s); snow.lineTo(x - 0.1 * s, y - 2.6 * s); snow.closePath(); }
    } else if (t.kind === 'dead') {
      dead.moveTo(x, y); dead.lineTo(x, y - 4 * s); dead.moveTo(x, y - 2.4 * s); dead.lineTo(x - 1.3 * s, y - 3.6 * s); dead.moveTo(x, y - 3 * s); dead.lineTo(x + 1.2 * s, y - 4.2 * s);
    } else {
      const big = t.kind === 'jungle', p = tones[t.kind][t.tone];
      trunk.rect(x - 0.3 * s, y - 1.9 * s, 0.6 * s, 1.9 * s);
      if (big) { circ(p, x - 1.4 * s, y - 2.9 * s, 2.2 * s); circ(p, x + 1.5 * s, y - 3.1 * s, 2.1 * s); circ(p, x, y - 4.5 * s, 2.4 * s); }
      else { circ(p, x, y - 3.5 * s, 2.4 * s); circ(p, x - 1.2 * s, y - 2.7 * s, 1.7 * s); circ(p, x + 1.3 * s, y - 2.8 * s, 1.7 * s); }
      circ(shade, x + 1.1 * s, y - 2.6 * s, 1.6 * s);
      circ(hi, x - 0.8 * s, y - (big ? 5.2 : 4.3) * s, 0.9 * s);
      if (t.bloom) for (let q = 0; q < 5; q++) circ(bloom, x + (hash2(x * 9 + q | 0, y * 7 | 0) - 0.5) * 3.6 * s, y - 2.4 * s - hash2(x * 5 | 0, y * 11 + q | 0) * 2.6 * s, 0.38 * s);
      if (t.snow) { snow.moveTo(x - 2.2 * s, y - 3.8 * s); snow.quadraticCurveTo(x - 0.6 * s, y - 6.2 * s, x + 1.4 * s, y - 4.8 * s); snow.quadraticCurveTo(x - 0.4 * s, y - 5 * s, x - 2.2 * s, y - 3.8 * s); }
    }
  }
  ctx.fillStyle = 'rgba(14,24,10,0.3)'; ctx.fill(shadow);
  ctx.fillStyle = 'rgba(112,96,80,0.36)'; ctx.fill(crownB);
  ctx.fillStyle = '#4a3424'; ctx.fill(trunk);
  ctx.strokeStyle = '#3a2a22'; ctx.lineWidth = 0.32; ctx.stroke(dead);
  ctx.strokeStyle = '#4e3c2e'; ctx.lineWidth = 0.26; ctx.stroke(twigs);
  ctx.strokeStyle = '#1c1612'; ctx.lineWidth = 0.4; ctx.stroke(charP);
  const leafT = SN && SN.leaf === 'blossom' ? HD_SPRING : SN && SN.leaf === 'bud' ? HD_BUD : HD_TONES.leaf, fallT = HD_FALL[SN && HD_FALL[SN.leaf] ? SN.leaf : 'autumn'];
  for (const kind of ['jungle', 'leaf', 'fall', 'conifer']) tones[kind].forEach((p, i) => { ctx.fillStyle = kind === 'leaf' ? leafT[i] : kind === 'fall' ? fallT[i] : HD_TONES[kind][i]; ctx.fill(p); });
  ctx.fillStyle = 'rgba(8,24,12,0.42)'; ctx.fill(shade);
  ctx.fillStyle = 'rgba(226,246,162,0.26)'; ctx.fill(hi);
  ctx.fillStyle = 'rgba(250,214,232,0.95)'; ctx.fill(bloom);
  ctx.fillStyle = 'rgba(246,250,255,0.92)'; ctx.fill(snow);
}

function hdMountain(ctx, m) { paintMountain(ctx, m); }

/* ------------------------------------------------------------ the mountain painter
   A jagged silhouette built from a main summit and side peaks; a warm sunlit west face and a cool
   shadowed east face split by a ridge spur; lit facets on side peaks; gullies with highlights;
   rock strata; a ragged snowline with streaks down the couloirs; a cast shadow and dark foot.
   Every random choice is seeded from the position, so a peak spanning two tiles is drawn the same
   in both, and the zoomed-out map uses the very same mountains. */
function paintMountain(ctx, m) {
  const { x, y, s, snow, c } = m, v = m.v != null ? m.v : 0.5, v2 = m.v2 != null ? m.v2 : 0.5, tint = m.tint != null ? m.tint : 0.5;
  const rnd = mulberry32(((Math.floor(x * 37) * 73856093) ^ (Math.floor(y * 53) * 19349663)) >>> 0);
  const h = s, w = s * (0.92 + v * 0.5), lw = Math.max(0.2, s * 0.024);
  const b0 = c === 7 ? [172, 134, 98] : (c === 12 || c === 13) ? [86, 74, 68] : (c === 11 || c === 4) ? [112, 108, 108] : [136, 120, 100];
  const tv = (tint - 0.5) * 26, B = [b0[0] + tv, b0[1] + tv * 0.85, b0[2] + tv * 0.7];
  const col = (d, a = 1, warm = 0) => `rgba(${clamp(B[0] + d + warm, 0, 255) | 0},${clamp(B[1] + d + warm * 0.4, 0, 255) | 0},${clamp(B[2] + d - warm, 0, 255) | 0},${a})`;

  // ---- silhouette: the highest of several "tent" peaks, concave slopes, jagged crest
  const u0 = (v2 - 0.5) * 0.45;
  const peaks = [[u0, 1, 1.0 + rnd() * 0.25]];
  const nSub = rnd() < 0.8 ? (rnd() < 0.45 ? 2 : 1) : 0;
  for (let i = 0; i < nSub; i++) { const side = (i === 0 ? rnd() < 0.5 : peaks[1][0] < u0) ? -1 : 1; peaks.push([clamp(u0 + side * (0.38 + rnd() * 0.32), -0.8, 0.8), 0.48 + rnd() * 0.3, 0.38 + rnd() * 0.25]); }
  const N = 24, pts = [];
  for (let i = 0; i <= N; i++) {
    const u = -1 + 2 * i / N;
    let p = 0; for (const [pu, ph, pr] of peaks) p = Math.max(p, ph * Math.pow(Math.max(0, 1 - Math.abs(u - pu) / pr), 1.3));
    p *= Math.min(1, (1 - Math.abs(u)) * 4);
    const jag = i === 0 || i === N ? 0 : (rnd() - 0.5) * 0.11 * Math.min(1, p * 3);
    pts.push([x + u * w, y - clamp(p + jag, 0, 1.04) * h]);
  }
  let ip = 0; for (let i = 1; i <= N; i++) if (pts[i][1] < pts[ip][1]) ip = i;
  const top = pts[ip];
  const sil = new Path2D(); sil.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= N; i++) sil.lineTo(pts[i][0], pts[i][1]); sil.closePath();
  // the ridge spur that splits light from shadow, running from the summit down toward the viewer
  const spur = [top]; const sb = top[0] + w * (0.1 + rnd() * 0.1);
  for (let t = 1; t <= 5; t++) { const f = t / 5; spur.push([lerp(top[0], sb, f) + (t < 5 ? (rnd() - 0.4) * w * 0.07 : 0), lerp(top[1], y, f)]); }
  const lit = new Path2D(); lit.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= ip; i++) lit.lineTo(pts[i][0], pts[i][1]); for (let t = 1; t < spur.length; t++) lit.lineTo(spur[t][0], spur[t][1]); lit.closePath();

  // ---- cast shadow on the ground, falling to the lower right
  ctx.fillStyle = 'rgba(18,14,10,0.2)'; ctx.beginPath();
  ctx.moveTo(x - w * 0.6, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w + h * 0.35, y + h * 0.14); ctx.lineTo(x + h * 0.15, y + h * 0.2); ctx.closePath(); ctx.fill();

  // ---- faces
  const sg = ctx.createLinearGradient(0, y - h, 0, y); sg.addColorStop(0, col(-40, 1, -10)); sg.addColorStop(1, col(-66, 1, -8));
  ctx.fillStyle = sg; ctx.fill(sil);
  const lg = ctx.createLinearGradient(x - w, y - h, x, y); lg.addColorStop(0, col(52, 1, 12)); lg.addColorStop(0.6, col(26, 1, 8)); lg.addColorStop(1, col(6, 1, 4));
  ctx.fillStyle = lg; ctx.fill(lit);

  ctx.save(); ctx.clip(sil);
  // lit facets on side peaks that stand in the shadow, dark facets on those in the light
  for (let i = 1; i < N; i++) {
    if (i === ip || !(pts[i][1] < pts[i - 1][1] && pts[i][1] <= pts[i + 1][1]) || y - pts[i][1] < h * 0.3) continue;
    const pk = pts[i], fb = pk[0] + w * 0.09;
    if (i > ip) {
      let sd = i; while (sd > ip && pts[sd - 1][1] >= pts[sd][1] - 0.01) sd--; // walk left to the saddle
      while (sd > ip + 1 && pts[sd - 1][1] > pts[sd][1]) sd--;
      ctx.beginPath(); ctx.moveTo(pts[sd][0], pts[sd][1]); for (let q = sd + 1; q <= i; q++) ctx.lineTo(pts[q][0], pts[q][1]);
      ctx.lineTo(lerp(pk[0], fb, 0.5) + w * 0.02, lerp(pk[1], y, 0.5)); ctx.lineTo(fb, y); ctx.lineTo(pts[sd][0] + w * 0.04, y); ctx.closePath();
      ctx.fillStyle = col(-8, 0.92, 6); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(pk[0], pk[1]); for (let q = i + 1; q <= Math.min(ip, i + 4); q++) ctx.lineTo(pts[q][0], pts[q][1]);
      ctx.lineTo(pts[Math.min(ip, i + 4)][0] + w * 0.05, y); ctx.lineTo(fb, y); ctx.closePath();
      ctx.fillStyle = col(-30, 0.55, -6); ctx.fill();
    }
  }
  // gullies: tapered clefts falling from the crest and fanning out down the slope,
  // each with a sunlit lip on its west edge
  const gul = new Path2D(), lip = new Path2D(), rib = new Path2D();
  for (let i = 2; i < N - 1; i += 2 + (rnd() < 0.3 ? 1 : 0)) {
    const p0 = pts[i], ht = y - p0[1]; if (ht < h * 0.26 || Math.abs(i - ip) < 1) continue;
    const side = i < ip ? -1 : 1, steps = 6, len = ht * (0.42 + rnd() * 0.38), wd0 = lw * (1.5 + rnd() * 1.3);
    let gx = p0[0] + (rnd() - 0.5) * w * 0.03, gy = p0[1] + ht * (0.04 + rnd() * 0.05);
    const Lt = [], Rt = [];
    for (let t = 0; t <= steps; t++) {
      const f = t / steps, wd = wd0 * Math.sin(Math.PI * (0.12 + f * 0.88)) + lw * 0.15;
      Lt.push([gx - wd * 0.55, gy]); Rt.push([gx + wd * 0.45, gy]);
      gx += side * w * 0.03 * (0.4 + rnd()) + (rnd() - 0.5) * w * 0.035; gy += len / steps;
    }
    gul.moveTo(Lt[0][0], Lt[0][1]); for (let t = 1; t <= steps; t++) gul.lineTo(Lt[t][0], Lt[t][1]);
    for (let t = steps; t >= 0; t--) gul.lineTo(Rt[t][0], Rt[t][1]); gul.closePath();
    lip.moveTo(Lt[0][0] - lw * 0.5, Lt[0][1]); for (let t = 1; t < steps; t++) lip.lineTo(Lt[t][0] - lw * 0.5, Lt[t][1]);
    rib.moveTo(Rt[0][0] + lw * 0.6, Rt[0][1]); for (let t = 1; t < steps; t++) rib.lineTo(Rt[t][0] + lw * 0.6, Rt[t][1]);
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = col(-78, 0.5, -8); ctx.fill(gul);
  // sunlit lips on the lit face; faint ribs of reflected light on the shadowed face
  ctx.strokeStyle = col(-6, 0.38, -4); ctx.lineWidth = lw * 0.7; ctx.stroke(rib);
  ctx.save(); ctx.clip(lit); ctx.strokeStyle = col(84, 0.42, 12); ctx.lineWidth = lw * 0.75; ctx.stroke(lip); ctx.restore();
  // rock strata on the lit face
  const strata = new Path2D();
  for (let q = 0; q < 6; q++) { const sy = y - h * (0.12 + rnd() * 0.55), sx = x - w * (0.15 + rnd() * 0.6), len = w * (0.12 + rnd() * 0.18); strata.moveTo(sx, sy); strata.lineTo(sx + len, sy - len * 0.18); }
  ctx.strokeStyle = col(-30, 0.32); ctx.lineWidth = lw * 0.7; ctx.stroke(strata);
  // snow: a ragged snowline with fingers reaching down the couloirs
  let snowP = null;
  if (snow) {
    const sa = typeof snow === 'number' ? snow : 0.6, sf = lerp(0.78, 0.46, sa) + rnd() * 0.1, line = [];
    for (let i = 0; i <= N; i++) { const finger = rnd() < 0.32 ? 0.06 + rnd() * 0.16 : 0; line.push([pts[i][0] + (rnd() - 0.5) * w * 0.04, y - h * (sf - finger) + (rnd() - 0.5) * h * 0.04]); }
    snowP = new Path2D(); snowP.moveTo(x - w * 1.1, y - h * 1.3); snowP.lineTo(x + w * 1.1, y - h * 1.3);
    for (let i = N; i >= 0; i--) snowP.lineTo(line[i][0], line[i][1]); snowP.closePath();
    ctx.save(); ctx.clip(snowP);
    ctx.fillStyle = 'rgb(150,168,202)'; ctx.fill(sil);
    ctx.fillStyle = 'rgb(248,250,255)'; ctx.fill(lit);
    const sh = ctx.createLinearGradient(0, y - h, 0, y - h * sf); sh.addColorStop(0, 'rgba(255,250,240,0)'); sh.addColorStop(1, 'rgba(176,196,226,0.4)'); ctx.fillStyle = sh; ctx.fill(lit);
    // couloirs read as soft blue clefts in the snow
    ctx.fillStyle = 'rgba(112,134,176,0.42)'; ctx.fill(gul);
    ctx.restore();
  }
  // shade gathers at the foot of the slope
  const ao = ctx.createLinearGradient(0, y - h * 0.3, 0, y); ao.addColorStop(0, 'rgba(12,10,8,0)'); ao.addColorStop(1, 'rgba(12,10,8,0.3)');
  ctx.fillStyle = ao; ctx.fillRect(x - w, y - h * 0.3, w * 2, h * 0.3);
  ctx.restore();

  // ---- crest: sunlit rim on the west, dark outline on the east
  const rim = new Path2D(); rim.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= ip; i++) rim.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = col(90, 0.6, 12); ctx.lineWidth = lw * 1.1; ctx.stroke(rim);
  if (snowP) { ctx.save(); ctx.clip(snowP); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke(rim); ctx.restore(); }
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i <= N; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = 'rgba(30,24,20,0.5)'; ctx.lineWidth = lw * 1.25; ctx.stroke();
}
function hdHill(ctx, it) {
  const { x, y, s, c } = it;
  const col = c === 7 ? [196, 160, 110] : c === 12 ? [100, 86, 80] : c === 11 ? [168, 174, 176] : c === 8 ? [160, 148, 94] : [124, 130, 82];
  ctx.fillStyle = 'rgba(30,24,16,0.16)'; ctx.beginPath(); ctx.ellipse(x + s * 0.3, y + 0.3, s * 1.05, s * 0.16, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.bezierCurveTo(x - s * 0.55, y - s * 0.62, x + s * 0.25, y - s * 0.7, x + s, y); ctx.closePath();
  const g = ctx.createLinearGradient(x - s * 0.6, y - s * 0.7, x + s * 0.7, y);
  g.addColorStop(0, `rgba(${col[0] + 26},${col[1] + 26},${col[2] + 22},0.7)`); g.addColorStop(1, `rgba(${col[0] - 40},${col[1] - 40},${col[2] - 34},0.75)`);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(50,40,28,0.28)'; ctx.lineWidth = 0.3; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.bezierCurveTo(x - s * 0.55, y - s * 0.62, x + s * 0.25, y - s * 0.7, x + s, y); ctx.stroke();
}
