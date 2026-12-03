'use strict';
/* =====================================================================
   WYRMCROWN — fog of war
   You see your own lands and their borders, your allies' and
   co-belligerents' lands, the country around your armies, and a wide
   circle beneath every dragon you command. Everything else is mist.
   ===================================================================== */

const FOG = { cell: 50, gw: 0, gh: 0, grid: null };

function friendsOfPlayer() {
  const pl = S.player; const f = new Set();
  if (pl == null || pl < 0 || !S.realms[pl]) return f;
  f.add(pl);
  for (const a of S.realms[pl].allies) if (S.realms[a] && S.realms[a].alive) f.add(a);
  for (const w of warsOf(pl)) (w.att.includes(pl) ? w.att : w.def).forEach(r => f.add(r));
  return f;
}
function computeVision() {
  const P = M.P, vis = new Uint8Array(P);
  // an observer sees the whole world
  if (S.observer) { vis.fill(1); return { vis, friends: new Set() }; }
  const friends = friendsOfPlayer();
  if (!friends.size) { vis.fill(1); return { vis, friends }; }
  const ring = p => { vis[p] = 1; for (const q of M.provs[p].landNeighbors) vis[q] = 1; };
  for (let p = 0; p < P; p++) { const Q = S.provinces[p]; if (friends.has(Q.owner) || friends.has(Q.controller)) ring(p); }
  for (const a of S.armies) if (friends.has(a.owner)) { ring(a.prov); if (a.next >= 0) ring(a.next); }
  for (const d of S.dragons) {
    if (d.state === 'dead' || !friends.has(d.owner)) continue;
    if (d.state === 'eyrie') { vis[d.prov] = 1; continue; }
    const rad = 300;
    for (let p = 0; p < P; p++) { const pr = M.provs[p]; if ((pr.x - d.x) ** 2 + (pr.y - d.y) ** 2 < rad * rad) vis[p] = 1; }
  }
  for (let p = 0; p < P; p++) { const Q = S.provinces[p]; if (Q.b.wards > 0 && friends.has(Q.controller)) for (const q of M.provs[p].neighbors) vis[q] = 1; }
  for (const ex of (S.expeditions || [])) if (ex.rid === S.player) { const d = dragonById(ex.dragon); if (d && d.lair >= 0) vis[d.lair] = 1; }
  for (const b of S.battles) if (b.sides.some(s => s.realms.some(r => friends.has(r)))) vis[b.prov] = 1;
  return { vis, friends };
}
function updateVision() {
  if (!S || !M) return;
  const { vis, friends } = computeVision();
  const old = S._vis; let changed = !old || old.length !== vis.length;
  if (!changed) for (let i = 0; i < vis.length; i++) if (vis[i] !== old[i]) { changed = true; break; }
  S._vis = vis; S._friends = friends;
  if (changed) {
    // coarse grid so that the seas next to visible coasts are visible too
    FOG.gw = Math.ceil(MAP_W / FOG.cell); FOG.gh = Math.ceil(MAP_H / FOG.cell);
    const g = new Uint8Array(FOG.gw * FOG.gh);
    for (let p = 0; p < M.P; p++) {
      if (!vis[p]) continue; const pr = M.provs[p];
      const x0 = Math.max(0, Math.floor((pr.x0 - 90) / FOG.cell)), x1 = Math.min(FOG.gw - 1, Math.floor((pr.x1 + 90) / FOG.cell));
      const y0 = Math.max(0, Math.floor((pr.y0 - 90) / FOG.cell)), y1 = Math.min(FOG.gh - 1, Math.floor((pr.y1 + 90) / FOG.cell));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y * FOG.gw + x] = 1;
    }
    for (const d of S.dragons) if (d.state !== 'dead' && friends.has(d.owner) && d.state !== 'eyrie') {
      const r = 6; const cx = Math.floor(d.x / FOG.cell), cy = Math.floor(d.y / FOG.cell);
      for (let y = Math.max(0, cy - r); y <= Math.min(FOG.gh - 1, cy + r); y++) for (let x = Math.max(0, cx - r); x <= Math.min(FOG.gw - 1, cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) g[y * FOG.gw + x] = 1;
    }
    FOG.grid = g;
    R.fogDirty = true; R.miniDirty = true;
  }
}
function isFriend(rid) { return !S || !S._friends || S._friends.size === 0 || S._friends.has(rid); }
function visible(p) { return !S || !S._vis || p < 0 || S._vis[p] === 1; }
function visibleAt(x, y) {
  const p = provAt(x, y);
  if (p >= 0) return visible(p);
  if (!FOG.grid) return true;
  const gx = clamp(Math.floor(x / FOG.cell), 0, FOG.gw - 1), gy = clamp(Math.floor(y / FOG.cell), 0, FOG.gh - 1);
  return FOG.grid[gy * FOG.gw + gx] === 1;
}
function armyVisible(a) { return isFriend(a.owner) || visible(a.prov) || (a.next >= 0 && visible(a.next)); }
function dragonVisible(d) {
  if (d.state === 'dead') return false;
  if (d.owner !== WILD && isFriend(d.owner)) return true;
  if (d.owner === WILD && d.wild === 'hidden' && !d.known[S.player] && !S.observer) return false;
  return visibleAt(d.x, d.y);
}

function makeFogTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d'); const img = x.createImageData(256, 256); const N = new Noise2D(777);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    // tileable noise by sampling on a torus
    const a = i / 256 * TAU, b = j / 256 * TAU;
    const n = N.fbm(Math.cos(a) * 1.6 + 7, Math.sin(a) * 1.6 + Math.cos(b) * 1.6, 4) * 0.5 + N.noise(Math.sin(b) * 2.4 + 3, Math.cos(b) * 2.4) * 0.5;
    const v = clamp(0.5 + n * 0.9, 0, 1);
    const o = (j * 256 + i) * 4;
    img.data[o] = 46 + v * 58; img.data[o + 1] = 50 + v * 58; img.data[o + 2] = 62 + v * 60; img.data[o + 3] = 205 + v * 45;
  }
  x.putImageData(img, 0, 0);
  return c;
}
function bakeFog() {
  R.fogDirty = false;
  const c = R.fog; if (!c) return;
  const x = c.getContext('2d'); const s = c.width / MAP_W;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, c.width, c.height);
  if (!S || !S._vis || S.player < 0) return;
  const tmp = R._fogTmp || (R._fogTmp = document.createElement('canvas')); tmp.width = c.width; tmp.height = c.height;
  const t = tmp.getContext('2d'); t.setTransform(s, 0, 0, s, 0, 0); t.fillStyle = '#fff'; t.strokeStyle = '#fff'; t.lineWidth = 10; t.lineJoin = 'round';
  for (let p = 0; p < M.P; p++) if (!S._vis[p]) { t.fill(M.provs[p].path, 'evenodd'); t.stroke(M.provs[p].path); }
  x.filter = 'blur(3px)'; x.drawImage(tmp, 0, 0); x.filter = 'none';
  if (!R.fogTex) R.fogTex = makeFogTexture();
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = x.createPattern(R.fogTex, 'repeat'); x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-over';
}
function drawFog(ctx) {
  if (!R.fog || !S || S.player < 0 || UI.screen !== 'game') return;
  if (R.fogDirty) bakeFog();
  const t = R.t;
  ctx.globalAlpha = 0.7; ctx.drawImage(R.fog, 0, 0, MAP_W, MAP_H);
  ctx.globalAlpha = 0.25; ctx.drawImage(R.fog, Math.sin(t * 0.21) * 16, Math.cos(t * 0.17) * 12, MAP_W, MAP_H);
  ctx.globalAlpha = 1;
}
