'use strict';
/* =====================================================================
   WYRMCROWN — the living map
   Roads between neighbouring provinces and towns that grow with
   development (painted into the close-zoom tiles), the turning seasons
   (winter snow, blossom, harvest fields, autumn woods), land scorched by
   war and dragonfire, and moving water with surf. Tiles are repainted in the background when what they show
   changes: a new month, a town growing, a province burned.
   ===================================================================== */

// one entry per month; snowT: land colder than this lies under snow
const SEASONS = [
  { snowT: 0.46, leaf: 'bare', crop: 'winter' },     // Frostwane
  { snowT: 0.38, leaf: 'bud', crop: 'winter' },      // Thawmonth
  { snowT: 0.28, leaf: 'blossom', crop: 'sown' },    // Seedmoon
  { snowT: 0.22, leaf: 'blossom', crop: 'young' },   // Bloomtide
  { snowT: 0.2, leaf: 'green', crop: 'green' },      // Highsun
  { snowT: 0.2, leaf: 'green', crop: 'ripening' },   // Emberwake
  { snowT: 0.2, leaf: 'green', crop: 'ripe' },       // Harvestfall
  { snowT: 0.22, leaf: 'gold', crop: 'stubble' },    // Goldleaf
  { snowT: 0.27, leaf: 'autumn', crop: 'stubble' },  // Mistmoon
  { snowT: 0.33, leaf: 'late', crop: 'ploughed' },   // Duskfall
  { snowT: 0.4, leaf: 'bare', crop: 'winter' },      // Ironfrost
  { snowT: 0.46, leaf: 'bare', crop: 'winter' },     // Longnight
];
const WORLD = { ready: false, roads: [], roadCells: null, pgrid: new Map(), waves: new Map(), foam: new Map(), month: -1, S: null, keys: null, lastCheck: 0, snowCv: null, snowDirty: true };

function seasonNow() { return SEASONS[typeof S !== 'undefined' && S && S.day != null ? dayToDate(S.day).m : 4]; }
function provScorch(p) { const P = p >= 0 && typeof S !== 'undefined' && S && S.provinces ? S.provinces[p] : null; return P ? Math.floor((P.devastation || 0) / 20) * 20 : 0; }

/* ------------------------------------------------------------ setup */
function worldInit() {
  if (WORLD.ready || typeof M === 'undefined' || !M) return;
  WORLD.ready = true;
  WORLD.roadCells = new Uint8Array(GW * GH);
  const TS = HD.size;
  // provinces whose town may reach into each tile
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p]; if (pr.waste) continue; const r = 36;
    for (let ty = Math.floor((pr.y - r) / TS); ty <= Math.floor((pr.y + r) / TS); ty++) for (let tx = Math.floor((pr.x - r) / TS); tx <= Math.floor((pr.x + r) / TS); tx++) {
      const key = ty * 1000 + tx; let a = WORLD.pgrid.get(key); if (!a) WORLD.pgrid.set(key, a = []); a.push(p);
    }
  }
  // a road between every pair of neighbouring provinces that land can join
  for (let p = 0; p < M.P; p++) {
    const A = M.provs[p]; if (A.waste) continue;
    for (const e of A.adj) {
      if (e.lane || e.strait || e.to <= p || M.provs[e.to].waste) continue;
      const rd = buildRoad(p, e.to); if (rd) WORLD.roads.push(rd);
    }
  }
  // wave crests on the open sea, bucketed by tile (the Ashen Sea stays dark and still)
  const tmp = new Map();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i; if (M.L[k] > -0.03 || !M.ocean[k]) continue;
    const h = hash2(i * 17 + 3, j * 29 + 7); if (h > 0.42) continue;
    const x = (i + hash2(i * 5 + 1, j * 11 + 2)) * CS, y = (j + hash2(i * 13 + 4, j * 3 + 9)) * CS;
    if (Math.hypot(x - MAW.x, y - MAW.y) < MAW.sea + 30) continue;
    const key = Math.floor(y / TS) * 1000 + Math.floor(x / TS); let a = tmp.get(key); if (!a) tmp.set(key, a = []);
    a.push(x, y, 0.9 + hash2(i * 7, j * 7) * 1.5, hash2(i * 3, j * 19) * TAU, 0.5 + hash2(i * 23, j * 5) * 0.9, h / 0.42);
  }
  for (const [key, a] of tmp) WORLD.waves.set(key, new Float32Array(a));
}

function buildRoad(a, b) {
  const A = M.provs[a], B = M.provs[b], dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy);
  if (len < 10 || len > 280) return null;
  const nx = -dy / len, ny = dx / len, rng = mulberry32((a * 7919 + b * 104729) >>> 0);
  const steps = Math.max(6, Math.round(len / 5)), amp = len * (0.04 + rng() * 0.06), f1 = 1 + rng() * 1.4, ph = rng() * TAU;
  const pts = []; let mount = 0;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, w = Math.sin(Math.PI * u), off = w * (amp * Math.sin(u * Math.PI * f1 + ph) + (rng() - 0.5) * 1.4);
    const x = A.x + dx * u + nx * off, y = A.y + dy * u + ny * off, k = cellIdx(x, y);
    if (M.L[k] < 0.012) return null; // no road across water
    if (M.biome[k] === 6) mount++;
    pts.push(x, y);
  }
  if (mount > steps * 0.5) return null;
  const sm = chaikin(pts, 2, false);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < sm.length; i += 2) { x0 = Math.min(x0, sm[i]); y0 = Math.min(y0, sm[i + 1]); x1 = Math.max(x1, sm[i]); y1 = Math.max(y1, sm[i + 1]); WORLD.roadCells[cellIdx(sm[i], sm[i + 1])] = 1; }
  // a bridge wherever the road crosses a river
  const bridges = [];
  for (const rv of M.rivers) {
    const bb = rv._bb || (rv._bb = riverBB(rv)); if (bb[2] < x0 || bb[0] > x1 || bb[3] < y0 || bb[1] > y1) continue;
    const q = rv.pts;
    for (let i = 0; i < sm.length - 2; i += 2) for (let r = 0; r < q.length - 2; r += 2) {
      const X = segCross(sm[i], sm[i + 1], sm[i + 2], sm[i + 3], q[r], q[r + 1], q[r + 2], q[r + 3]);
      if (X && !bridges.some(o => Math.hypot(o[0] - X[0], o[1] - X[1]) < 6)) bridges.push([X[0], X[1], Math.atan2(sm[i + 3] - sm[i + 1], sm[i + 2] - sm[i])]);
    }
  }
  return { pts: sm, bb: [x0, y0, x1, y1], trail: mount > steps * 0.15, bridges };
}
function riverBB(rv) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < rv.pts.length; i += 2) { a = Math.min(a, rv.pts[i]); b = Math.min(b, rv.pts[i + 1]); c = Math.max(c, rv.pts[i]); d = Math.max(d, rv.pts[i + 1]); } return [a, b, c, d]; }
function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx); if (!d) return null;
  const u = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d, v = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [ax + (bx - ax) * u, ay + (by - ay) * u] : null;
}

/* ------------------------------------------------------------ change tracking */
function worldKey(p) {
  const P = S.provinces[p];
  return Math.round(Math.sqrt(Math.max(1, provDev(P))) * 3) * 1000 + Math.min(4, P.b.walls || 0) * 10 + provScorch(p) / 20;
}
function worldTick() {
  if (typeof M === 'undefined' || !M) return;
  if (!WORLD.ready) worldInit();
  if (WORLD.S !== S) { WORLD.S = S; WORLD.keys = null; WORLD.month = -1; HD.ver++; }
  const m = S && S.day != null ? dayToDate(S.day).m : 4;
  if (m !== WORLD.month) { if (WORLD.month >= 0) HD.ver++; WORLD.month = m; WORLD.snowDirty = true; } // a new month repaints the land in the background
  if (!S || !S.provinces) return;
  const now = performance.now(); if (now - WORLD.lastCheck < 600) return; WORLD.lastCheck = now;
  const first = !WORLD.keys; if (first) WORLD.keys = new Int32Array(M.P);
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p]; if (pr.waste) continue;
    const key = worldKey(p);
    if (!first && WORLD.keys[p] !== key) hdInvalidate(Math.min(pr.x0, pr.x - 40), Math.min(pr.y0, pr.y - 40), Math.max(pr.x1, pr.x + 40), Math.max(pr.y1, pr.y + 40));
    WORLD.keys[p] = key;
  }
}

/* ------------------------------------------------------------ towns */
function townInfo(p) {
  const pr = M.provs[p], P = typeof S !== 'undefined' && S && S.provinces ? S.provinces[p] : null;
  const rq = Math.round(Math.sqrt(Math.max(1, P ? provDev(P) : 6)) * 3) / 3, realm = P && S.realms[P.owner];
  const cap = !!(realm && realm.capital === p);
  return { p, x: pr.x, y: pr.y - 1, rq, r: (4 + rq * 2.1) * (cap ? 1.15 : 1), n: Math.round((6 + rq * rq * 3.5) * (cap ? 1.3 : 1)), walls: P ? Math.min(4, P.b.walls || 0) : 0, sc: provScorch(p) };
}
function townsNear(tx, ty) { return WORLD.ready ? (WORLD.pgrid.get(ty * 1000 + tx) || []).map(townInfo) : []; }

const TOWN_STYLE = {
  tile: { wall: '#dccbaa', roofs: ['#a44a30', '#8c3e2a', '#b4623a'] },
  timber: { wall: '#b49a76', roofs: ['#5a5e68', '#6c6258', '#4c5460'] },
  thatch: { wall: '#ccb48a', roofs: ['#b8954e', '#a4823e', '#c6a45e'] },
  adobe: { wall: '#d8b886', roofs: ['#ead0a0', '#e2c492', '#f2d8aa'] },
};
function paintTown(ctx, tw) {
  const rnd = mulberry32(Math.imul(tw.p + 1, 2654435761) >>> 0);
  const k0 = hdCell(tw.x, tw.y), c0 = M.climate[k0], T0 = M.T[k0], SN = seasonNow();
  const snowy = T0 < 0.3 || T0 < SN.snowT;
  const style = c0 === 7 ? 'adobe' : c0 === 10 || c0 === 9 ? 'thatch' : T0 < 0.38 ? 'timber' : 'tile', ST = TOWN_STYLE[style];
  const R0 = tw.r, n = tw.n, ok = (x, y) => { const k = hdCell(x, y); return M.L[k] > 0.03 && M.riverDist[k] >= 1; };
  // trodden ground
  ctx.fillStyle = snowy ? 'rgba(206,204,198,0.4)' : c0 === 7 ? 'rgba(196,164,112,0.38)' : 'rgba(146,124,88,0.34)';
  ctx.beginPath(); ctx.ellipse(tw.x, tw.y, R0 * 1.02, R0 * 0.8, 0, 0, TAU); ctx.fill();
  // town walls: a palisade, or stone with towers
  if (tw.walls >= 1) {
    const wr = R0 + 1.4;
    ctx.beginPath(); ctx.ellipse(tw.x, tw.y, wr, wr * 0.8, 0, 0, TAU);
    if (tw.walls === 1) { ctx.setLineDash([0.45, 0.3]); ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 0.7; ctx.stroke(); ctx.setLineDash([]); }
    else {
      ctx.strokeStyle = 'rgba(36,28,22,0.55)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.strokeStyle = '#cdbfa2'; ctx.lineWidth = 0.85; ctx.stroke();
      const nt = 6 + tw.walls * 2;
      for (let i = 0; i < nt; i++) { const a = i / nt * TAU + 0.3, x = tw.x + Math.cos(a) * wr, y = tw.y + Math.sin(a) * wr * 0.8; ctx.fillStyle = '#b8aa8e'; ctx.fillRect(x - 0.8, y - 1.6, 1.6, 1.8); ctx.fillStyle = '#ddd2b8'; ctx.fillRect(x - 0.8, y - 1.6, 0.8, 1.8); ctx.fillStyle = '#5a4a3a'; ctx.fillRect(x - 0.9, y - 1.9, 1.8, 0.35); }
    }
  }
  // houses on a sunflower spiral, the centre left open as the market square
  const H = [];
  for (let q = 0; q < n; q++) {
    const a = q * 2.39996 + rnd() * 0.6, rad = R0 * Math.sqrt((q + 3) / (n + 3)) * (0.82 + rnd() * 0.3);
    const x = tw.x + Math.cos(a) * rad, y = tw.y + Math.sin(a) * rad * 0.8, w = 0.85 + rnd() * 0.6, d = 0.6 + rnd() * 0.35, tone = Math.floor(rnd() * 3), burn = rnd() < tw.sc / 150;
    if (ok(x, y)) H.push([x, y, w, d, tone, burn]);
  }
  // a church or hall with a tower in bigger towns
  if (tw.rq >= 3.3) { const a = rnd() * TAU, x = tw.x + Math.cos(a) * R0 * 0.42, y = tw.y + Math.sin(a) * R0 * 0.3; if (ok(x, y)) H.push([x, y, 1.5, 1.4, -1, false]); }
  H.sort((a, b) => a[1] - b[1]);
  let i = 0;
  while (i < H.length) {
    // houses are batched in rows so nearer roofs overlap farther walls
    const y0 = H[i][1], row = []; while (i < H.length && H[i][1] - y0 < 1.4) row.push(H[i++]);
    const sh = new Path2D(), wall = new Path2D(), side = new Path2D(), roofs = [new Path2D(), new Path2D(), new Path2D()], roofS = new Path2D(), burnt = new Path2D(), snowP = new Path2D(), stone = new Path2D(), spire = new Path2D();
    for (const [x, y, w, d, tone, burn] of row) {
      sh.rect(x - w + 0.35, y - 0.1, w * 2 + 0.5, 0.55);
      if (tone < 0) { // church: nave plus a tall tower and spire
        stone.rect(x - w, y - d, w * 2, d); stone.rect(x - w - 0.2, y - d - 3.4, 1.4, 3.4);
        spire.moveTo(x - w - 0.4, y - d - 3.4); spire.lineTo(x - w + 0.5, y - d - 5.8); spire.lineTo(x - w + 1.4, y - d - 3.4); spire.closePath();
        spire.moveTo(x - w + 1.1, y - d); spire.lineTo(x + 0.3, y - d - 1.3); spire.lineTo(x + w + 0.2, y - d); spire.closePath();
        side.rect(x + w * 0.4, y - d, w * 0.6, d);
        continue;
      }
      if (style === 'adobe') {
        wall.rect(x - w, y - d * 1.3, w * 2, d * 1.3); side.rect(x + w * 0.35, y - d * 1.3, w * 0.65, d * 1.3);
        (burn ? burnt : roofs[tone]).rect(x - w, y - d * 1.3 - w * 0.5, w * 2, w * 0.5);
        continue;
      }
      wall.rect(x - w, y - d, w * 2, d); side.rect(x + w * 0.4, y - d, w * 0.6, d);
      const top = y - d - w * 0.95, rp = burn ? burnt : roofs[tone];
      rp.moveTo(x - w - 0.2, y - d); rp.lineTo(x, top); rp.lineTo(x + w + 0.2, y - d); rp.closePath();
      roofS.moveTo(x, top); roofS.lineTo(x + w + 0.2, y - d); roofS.lineTo(x + 0.12, y - d); roofS.closePath();
      if (snowy && !burn) { snowP.moveTo(x - w * 0.8, y - d - w * 0.18); snowP.lineTo(x, top); snowP.lineTo(x + w * 0.25, top + w * 0.25); snowP.lineTo(x - w * 0.35, y - d - w * 0.05); snowP.closePath(); }
    }
    ctx.fillStyle = 'rgba(20,16,10,0.3)'; ctx.fill(sh);
    ctx.fillStyle = ST.wall; ctx.fill(wall); ctx.fillStyle = '#d4c8b0'; ctx.fill(stone);
    ctx.fillStyle = 'rgba(50,34,20,0.3)'; ctx.fill(side);
    roofs.forEach((p, k) => { ctx.fillStyle = ST.roofs[k]; ctx.fill(p); });
    ctx.fillStyle = '#4a4650'; ctx.fill(spire);
    ctx.fillStyle = '#2a2220'; ctx.fill(burnt);
    ctx.fillStyle = 'rgba(30,14,8,0.3)'; ctx.fill(roofS);
    ctx.fillStyle = 'rgba(248,250,255,0.92)'; ctx.fill(snowP);
  }
}

/* ------------------------------------------------------------ tile layers */
function hdRoads(ctx, bx0, by0, bx1, by1) {
  if (!WORLD.ready) return;
  const main = new Path2D(), trail = new Path2D(); let any = false;
  for (const rd of WORLD.roads) {
    const b = rd.bb; if (b[2] < bx0 - 3 || b[0] > bx1 + 3 || b[3] < by0 - 3 || b[1] > by1 + 3) continue;
    const p = rd.trail ? trail : main, q = rd.pts; p.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) p.lineTo(q[i], q[i + 1]); any = true;
  }
  if (!any) return;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(66,50,30,0.26)'; ctx.lineWidth = 1.9; ctx.stroke(main);
  ctx.strokeStyle = 'rgba(206,182,134,0.88)'; ctx.lineWidth = 1.0; ctx.stroke(main);
  ctx.strokeStyle = 'rgba(146,120,84,0.42)'; ctx.lineWidth = 0.28; ctx.stroke(main);
  ctx.setLineDash([1.4, 1.0]); ctx.strokeStyle = 'rgba(188,164,120,0.85)'; ctx.lineWidth = 0.62; ctx.stroke(trail); ctx.setLineDash([]);
}
function hdBridges(ctx, bx0, by0, bx1, by1) {
  if (!WORLD.ready) return;
  for (const rd of WORLD.roads) for (const [x, y, a] of rd.bridges) {
    if (x < bx0 - 4 || x > bx1 + 4 || y < by0 - 4 || y > by1 + 4) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = 'rgba(16,14,10,0.35)'; ctx.fillRect(-2.6, -0.5, 5.6, 1.8);
    ctx.fillStyle = '#b2a386'; ctx.fillRect(-2.9, -0.9, 5.8, 1.8);
    ctx.fillStyle = '#ddd0b2'; ctx.fillRect(-2.9, -0.9, 5.8, 0.34); ctx.fillStyle = '#7a6a54'; ctx.fillRect(-2.9, 0.62, 5.8, 0.28);
    ctx.strokeStyle = 'rgba(60,48,36,0.8)'; ctx.lineWidth = 0.2; ctx.strokeRect(-2.9, -0.9, 5.8, 1.8);
    ctx.restore();
  }
}
// winter snow lying on the ground: a coverage mask at cell resolution, smoothly stretched so it
// thins out into soft drifts, with blue-shadowed hollows from the noise
function hdSnow(ctx, i0, j0, i1, j1) {
  const sT = seasonNow().snowT; if (sT <= 0.21) return;
  const L = M.L, T = M.T, CL = M.climate, NZ = HD.nz, w = i1 - i0 + 1, h = j1 - j0 + 1;
  const cv = HD.snowCv || (HD.snowCv = document.createElement('canvas')); cv.width = w; cv.height = h;
  const x = cv.getContext('2d'), img = x.createImageData(w, h), D = img.data; let any = false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * GW + i, c = CL[k]; if (L[k] < 0.005 || c === 7 || c === 10 || c === 11 || c === 12 || c === 13) continue;
    const px = (i + 0.5) * CS, py = (j + 0.5) * CS, m = sT - T[k] + NZ.noise(px * 0.04, py * 0.04) * 0.035;
    if (m <= -0.01) continue;
    const a = smoothstep(-0.01, 0.045, m), sh = NZ.noise(px * 0.11 + 7, py * 0.11 - 3), o = ((j - j0) * w + (i - i0)) * 4;
    D[o] = 238 + sh * 10; D[o + 1] = 242 + sh * 8; D[o + 2] = 250; D[o + 3] = 236 * a; any = true;
  }
  if (!any) return;
  x.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.drawImage(cv, i0 * CS, j0 * CS, w * CS, h * CS);
}
// scorched earth where war and dragonfire have passed
function hdScorch(ctx, i0, j0, i1, j1) {
  if (typeof S === 'undefined' || !S || !S.provinces) return;
  const C = M.cells, a = new Path2D(), b = new Path2D(); let any = false;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const k = j * GW + i, p = C[k]; if (p < 0 || M.L[k] < 0.02) continue;
    const sc = provScorch(p); if (!sc) continue;
    if (hash2(i * 13 + 5, j * 17 + 3) > sc / 115) continue;
    const x = (i + hash2(i * 3, j * 9)) * CS, y = (j + hash2(i * 9, j * 3)) * CS, r = 1.4 + hash2(i * 5, j * 5) * 2.4;
    a.moveTo(x + r, y); a.ellipse(x, y, r, r * 0.7, 0, 0, TAU);
    b.moveTo(x + r * 0.45, y); b.ellipse(x, y, r * 0.45, r * 0.3, 0, 0, TAU); any = true;
  }
  if (!any) return;
  ctx.fillStyle = 'rgba(30,22,16,0.42)'; ctx.fill(a);
  ctx.fillStyle = 'rgba(96,88,80,0.36)'; ctx.fill(b);
}

/* ------------------------------------------------------------ zoomed-out snow */
function buildSnowOverlay() {
  WORLD.snowDirty = false;
  const sT = seasonNow().snowT;
  if (!WORLD.snowCv) { WORLD.snowCv = document.createElement('canvas'); WORLD.snowCv.width = GW; WORLD.snowCv.height = GH; WORLD.nz = new Noise2D(WORLD_SEED + 4242); }
  const x = WORLD.snowCv.getContext('2d'), img = x.createImageData(GW, GH), D = img.data;
  if (sT > 0.21) for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, c = M.climate[k]; if (M.L[k] < 0.01 || c === 7 || c === 10 || c === 11 || c === 12 || c === 13) continue;
    const m = sT - M.T[k] + WORLD.nz.noise(i * 0.25, j * 0.25) * 0.03; if (m <= 0) continue;
    const o = k * 4; D[o] = 244; D[o + 1] = 247; D[o + 2] = 252; D[o + 3] = 200 * smoothstep(0, 0.05, m);
  }
  x.putImageData(img, 0, 0);
}
function drawSeasonOverlay(ctx, z) {
  const a = 1 - (HD.alpha || 0); if (a <= 0 || seasonNow().snowT <= 0.21) return;
  if (WORLD.snowDirty || !WORLD.snowCv) buildSnowOverlay();
  ctx.globalAlpha = a; ctx.drawImage(WORLD.snowCv, 0, 0, MAP_W, MAP_H); ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------ moving water */
function drawLivingWater(ctx, z) {
  if (!WORLD.ready || z < 0.55) return;
  const t = R.t, TS = HD.size, rg = hdRange(), dens = clamp((z - 0.45) / 0.9, 0.2, 1);
  const P3 = [new Path2D(), new Path2D(), new Path2D()];
  for (let ty = rg.ty0; ty <= rg.ty1; ty++) for (let tx = rg.tx0; tx <= rg.tx1; tx++) {
    const a = WORLD.waves.get(ty * 1000 + tx); if (!a) continue;
    for (let o = 0; o < a.length; o += 6) {
      if (a[o + 5] > dens) continue;
      const s = Math.sin(t * a[o + 4] + a[o + 3]); if (s < 0.15) continue;
      const p = P3[s > 0.75 ? 2 : s > 0.45 ? 1 : 0], x = a[o] + Math.sin(t * 0.3 + a[o + 3]) * 1.3, y = a[o + 1], l = a[o + 2];
      p.moveTo(x - l, y); p.quadraticCurveTo(x, y - l * 0.42, x + l, y);
    }
  }
  ctx.lineCap = 'round'; ctx.lineWidth = Math.max(0.32, 0.85 / z);
  const al = [0.1, 0.2, 0.32];
  P3.forEach((p, i) => { ctx.strokeStyle = `rgba(236,246,255,${al[i]})`; ctx.stroke(p); });
  // surf: foam crawling along every shore, breathing in and out
  if (z < 0.8) return;
  const fa = clamp((z - 0.8) / 0.4, 0, 1);
  for (let ty = rg.ty0; ty <= rg.ty1; ty++) for (let tx = rg.tx0; tx <= rg.tx1; tx++) {
    const key = ty * 1000 + tx; let f = WORLD.foam.get(key);
    if (!f) {
      const i0 = Math.floor(tx * TS / CS), j0 = Math.floor(ty * TS / CS), i1 = Math.floor((tx + 1) * TS / CS), j1 = Math.floor((ty + 1) * TS / CS);
      f = [hdContour(M.L, -0.02, i0, j0, i1, j1), hdContour(M.L, -0.048, i0, j0, i1, j1)]; WORLD.foam.set(key, f);
    }
    ctx.lineWidth = Math.max(0.45, 1.1 / z);
    ctx.setLineDash([2.2, 3.2]); ctx.lineDashOffset = -t * 1.7;
    ctx.strokeStyle = `rgba(250,253,255,${fa * (0.34 + 0.2 * Math.sin(t * 1.25))})`; ctx.stroke(f[0]);
    ctx.setLineDash([1.3, 4]); ctx.lineDashOffset = t * 1.2;
    ctx.strokeStyle = `rgba(240,250,255,${fa * (0.2 + 0.16 * Math.sin(t * 1.25 + 2.2))})`; ctx.stroke(f[1]);
  }
  ctx.setLineDash([]); ctx.lineDashOffset = 0;
}
