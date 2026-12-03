'use strict';
/* =====================================================================
   WYRMCROWN — renderer: baked terrain, map modes, sprites, particles
   ===================================================================== */

const FONT_T = '"Cinzel", "Trajan Pro", Georgia, serif';
const FONT_B = '"Cormorant Garamond", Georgia, serif';

const R = {
  canvas: null, ctx: null, dpr: 1, cw: 0, ch: 0,
  tscale: 1.0, ps: 0.6, terrain: null, landMask: null, pol: null, polCtx: null, polDirty: true, fog: null, fogDirty: true,
  mode: 'political', dayFrac: 0, t: 0,
  particles: [], clouds: [], glints: [], sprites: {}, realmLabels: [], realmBorderPath: null,
  mini: null, miniDirty: true, hoverProv: -1, previewPath: null,
};

function initRenderer(canvas) {
  R.canvas = canvas; R.ctx = canvas.getContext('2d');
  const resize = () => {
    R.dpr = Math.min(window.devicePixelRatio || 1, 2);
    R.cw = window.innerWidth; R.ch = window.innerHeight;
    canvas.width = Math.round(R.cw * R.dpr); canvas.height = Math.round(R.ch * R.dpr);
    canvas.style.width = R.cw + 'px'; canvas.style.height = R.ch + 'px';
  };
  window.addEventListener('resize', resize); resize();
  makeSprites();
}

/* ------------------------------------------------------------ sprites */
function radialSprite(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [o, col] of stops) g.addColorStop(o, col);
  x.fillStyle = g; x.fillRect(0, 0, size, size); return c;
}
function makeSprites() {
  const S_ = R.sprites;
  S_.fire = radialSprite(64, [[0, 'rgba(255,250,210,1)'], [0.25, 'rgba(255,190,70,0.95)'], [0.55, 'rgba(240,90,20,0.55)'], [1, 'rgba(160,20,0,0)']]);
  S_.smoke = radialSprite(64, [[0, 'rgba(70,64,60,0.55)'], [0.6, 'rgba(60,55,52,0.25)'], [1, 'rgba(50,46,44,0)']]);
  S_.steam = radialSprite(64, [[0, 'rgba(220,214,210,0.6)'], [0.6, 'rgba(190,184,182,0.25)'], [1, 'rgba(170,166,164,0)']]);
  S_.ember = radialSprite(32, [[0, 'rgba(255,240,180,1)'], [0.3, 'rgba(255,150,40,0.9)'], [1, 'rgba(255,80,0,0)']]);
  S_.spark = radialSprite(32, [[0, 'rgba(255,255,240,1)'], [0.35, 'rgba(255,230,140,0.8)'], [1, 'rgba(255,200,80,0)']]);
  S_.magic = radialSprite(48, [[0, 'rgba(245,230,255,1)'], [0.3, 'rgba(180,120,255,0.85)'], [1, 'rgba(110,50,220,0)']]);
  S_.glow = radialSprite(128, [[0, 'rgba(255,170,60,0.9)'], [0.4, 'rgba(255,100,20,0.35)'], [1, 'rgba(200,40,0,0)']]);
  S_.vglow = radialSprite(128, [[0, 'rgba(200,160,255,0.75)'], [0.45, 'rgba(140,90,255,0.25)'], [1, 'rgba(90,40,200,0)']]);
  S_.frost = radialSprite(48, [[0, 'rgba(240,255,255,1)'], [0.35, 'rgba(160,220,255,0.8)'], [1, 'rgba(80,160,255,0)']]);
  S_.dust = radialSprite(48, [[0, 'rgba(176,150,110,0.55)'], [0.6, 'rgba(160,136,100,0.22)'], [1, 'rgba(150,128,96,0)']]);
  S_.flake = radialSprite(16, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(250,252,255,0.7)'], [1, 'rgba(240,246,255,0)']]);
}

/* ------------------------------------------------------------ terrain */
const PAL = {
  1: [168, 172, 100], 2: [172, 172, 98], 3: [86, 116, 62], 4: [84, 104, 84], 7: [226, 198, 140], 8: [190, 178, 112],
  9: [106, 120, 86], 10: [66, 118, 64], 11: [208, 212, 206], 12: [98, 86, 80], 13: [52, 40, 36],
};

async function bakeTerrain(progress) {
  const sc = R.tscale, PW = Math.round(MAP_W * sc), PH = Math.round(MAP_H * sc);
  const n = GW * GH, L = M.L, H = M.H, T = M.T, MO = M.MO, CL = M.climate, BI = M.biome;
  const NT = new Noise2D(WORLD_SEED + 101);
  const LR = new Float32Array(n), LG = new Float32Array(n), LB = new Float32Array(n), SH = new Float32Array(n);
  const WR = new Float32Array(n), WG = new Float32Array(n), WB = new Float32Array(n);
  progress('Painting the land', 0.58); await tick();
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, x = (i + 0.5) * CS, y = (j + 0.5) * CS;
    const nz = NT.fbm(x * 0.01, y * 0.01, 3), nz2 = NT.noise(x * 0.05, y * 0.05);
    if (L[k] > 0) {
      const c = CL[k], b = BI[k], h = H[k], t = T[k], m = MO[k];
      let col = (PAL[c] || PAL[1]).slice();
      if (c === 1) { const w = clamp((m - 0.4) * 3, 0, 1); col = [lerp(178, 132, w), lerp(174, 160, w), lerp(104, 84, w)]; }
      if (c === 8) { const w = clamp((0.36 - m) * 4, 0, 1); col = [lerp(178, 198, w), lerp(176, 180, w), lerp(104, 120, w)]; }
      if (c === 7) { col = [226 + nz * 14, 196 + nz * 16, 138 + nz * 12]; }
      if (c === 11 && t < 0.13) col = [236, 240, 244];
      if (c === 12) { const d = Math.hypot(x - MAW.x, y - MAW.y); const w = clamp((d - MAW.r) / 110, 0, 1); col = [lerp(70, 112, w), lerp(58, 100, w), lerp(54, 88, w)]; }
      if (c === 13) { col = [46 + nz * 12, 34 + nz * 8, 30 + nz * 6]; }
      if (b === 5) { const w = 0.38; col = [lerp(col[0], 150, w), lerp(col[1], 136, w), lerp(col[2], 104, w)]; }
      if (b === 6) {
        let rock = c === 7 ? [170, 140, 110] : c === 12 ? [86, 74, 70] : t < 0.35 ? [132, 132, 136] : [140, 128, 114];
        const hi = clamp((h - 0.6) * 4, 0, 1); rock = [lerp(rock[0], rock[0] + 26, hi), lerp(rock[1], rock[1] + 24, hi), lerp(rock[2], rock[2] + 24, hi)];
        if (h > 0.8 || (t < 0.36 && h > 0.68)) rock = [236, 238, 242];
        col = rock;
      }
      const v = 1 + nz * 0.09 + nz2 * 0.035;
      LR[k] = col[0] * v; LG[k] = col[1] * v; LB[k] = col[2] * v;
      // hillshade
      const hx = (H[j * GW + Math.min(GW - 1, i + 1)] - H[j * GW + Math.max(0, i - 1)]) / (2 * CS);
      const hy = (H[Math.min(GH - 1, j + 1) * GW + i] - H[Math.max(0, j - 1) * GW + i]) / (2 * CS);
      const K = 78, nx = -hx * K, ny = -hy * K, nl = Math.hypot(nx, ny, 1);
      const lx = -0.55, ly = -0.62, lz = 0.56;
      const dot = (nx * lx + ny * ly + lz) / nl;
      SH[k] = clamp(1 + (dot - lz) * 2.2, 0.5, 1.45);
      WR[k] = 92; WG[k] = 160; WB[k] = 160;
    } else {
      const d = -L[k], lake = !M.ocean[k];
      let col;
      if (lake) col = [64 + nz * 8, 122 + nz * 10, 140 + nz * 8];
      else {
        const a = smoothstep(0, 0.07, d), b2 = smoothstep(0.07, 0.5, d);
        col = [lerp(lerp(88, 42, a), 18, b2), lerp(lerp(158, 104, a), 46, b2), lerp(lerp(158, 134, a), 82, b2)];
        col = [col[0] + nz * 6, col[1] + nz * 8, col[2] + nz * 10];
        // the Ashen Sea: ash-laden black water, glowing near the Heart
        const md = Math.hypot(x - MAW.x, y - MAW.y);
        if (md < MAW.sea + 60) {
          const w = 1 - smoothstep(MAW.sea - 80, MAW.sea + 60, md);
          col = [lerp(col[0], 46 + nz * 10, w * 0.75), lerp(col[1], 42 + nz * 8, w * 0.75), lerp(col[2], 50 + nz * 8, w * 0.75)];
          const hw = 1 - smoothstep(MAW.r, MAW.r + 110, md);
          if (hw > 0) col = [lerp(col[0], 150, hw * 0.55), lerp(col[1], 60, hw * 0.55), lerp(col[2], 30, hw * 0.55)];
        }
      }
      WR[k] = col[0]; WG[k] = col[1]; WB[k] = col[2]; SH[k] = 1;
    }
  }
  // dilate land colours into adjacent water cells (for bilinear sampling at the coast)
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i; if (L[k] > 0) continue;
    let r = 0, g = 0, b = 0, c = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= GW || jj >= GH) continue;
      const m = jj * GW + ii; if (L[m] > 0) { r += LR[m]; g += LG[m]; b += LB[m]; c++; }
    }
    if (c) { LR[k] = r / c; LG[k] = g / c; LB[k] = b / c; } else { LR[k] = 200; LG[k] = 190; LB[k] = 150; }
  }

  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(PW, PH), D = img.data;
  for (let py = 0; py < PH; py++) {
    if (py % 240 === 0) { progress('Painting the land', 0.6 + 0.18 * py / PH); await tick(); }
    const gy = (py + 0.5) / sc / CS - 0.5; let j0 = Math.floor(gy); let fy = gy - j0;
    if (j0 < 0) { j0 = 0; fy = 0; } if (j0 > GH - 2) { j0 = GH - 2; fy = 1; }
    for (let px = 0; px < PW; px++) {
      const gx = (px + 0.5) / sc / CS - 0.5; let i0 = Math.floor(gx); let fx = gx - i0;
      if (i0 < 0) { i0 = 0; fx = 0; } if (i0 > GW - 2) { i0 = GW - 2; fx = 1; }
      const k00 = j0 * GW + i0, k10 = k00 + 1, k01 = k00 + GW, k11 = k01 + 1;
      const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
      const l = L[k00] * w00 + L[k10] * w10 + L[k01] * w01 + L[k11] * w11;
      const gr = (hash2(px, py) - 0.5) * 10;
      let r, g, b;
      if (l > 0) {
        const sh = SH[k00] * w00 + SH[k10] * w10 + SH[k01] * w01 + SH[k11] * w11;
        r = (LR[k00] * w00 + LR[k10] * w10 + LR[k01] * w01 + LR[k11] * w11) * sh;
        g = (LG[k00] * w00 + LG[k10] * w10 + LG[k01] * w01 + LG[k11] * w11) * sh;
        b = (LB[k00] * w00 + LB[k10] * w10 + LB[k01] * w01 + LB[k11] * w11) * sh;
        if (l < 0.03) { const tt = M.T[k00]; const bw = (1 - l / 0.03) * 0.75; const sand = tt < 0.3 ? [150, 150, 146] : [218, 200, 152]; r = lerp(r, sand[0], bw); g = lerp(g, sand[1], bw); b = lerp(b, sand[2], bw); }
      } else {
        r = WR[k00] * w00 + WR[k10] * w10 + WR[k01] * w01 + WR[k11] * w11;
        g = WG[k00] * w00 + WG[k10] * w10 + WG[k01] * w01 + WG[k11] * w11;
        b = WB[k00] * w00 + WB[k10] * w10 + WB[k01] * w01 + WB[k11] * w11;
        if (l > -0.014) { const fw = (1 + l / 0.014) * 0.45; r = lerp(r, 200, fw); g = lerp(g, 228, fw); b = lerp(b, 222, fw); }
      }
      const o = (py * PW + px) * 4;
      D[o] = r + gr; D[o + 1] = g + gr; D[o + 2] = b + gr; D[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // undecorated copy: the base for the high-detail tiles used when zoomed in (terrainhd.js)
  R.terrainBase = document.createElement('canvas'); R.terrainBase.width = PW; R.terrainBase.height = PH;
  R.terrainBase.getContext('2d').drawImage(cv, 0, 0);

  progress('Planting forests and raising peaks', 0.8); await tick();
  ctx.setTransform(sc, 0, 0, sc, 0, 0);
  decorateTerrain(ctx);
  progress('Drawing rivers and shores', 0.9); await tick();
  // vignette for an old-map feel
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const vg = ctx.createRadialGradient(PW / 2, PH / 2, PH * 0.35, PW / 2, PH / 2, PW * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(5,12,24,0.38)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, PW, PH);
  R.terrain = cv;

  // land mask (at map-mode layer resolution)
  const PS = R.ps, MW = Math.round(MAP_W * PS), MH = Math.round(MAP_H * PS);
  const mk = document.createElement('canvas'); mk.width = MW; mk.height = MH;
  const mx = mk.getContext('2d'); const mi = mx.createImageData(MW, MH); const MD = mi.data;
  for (let py = 0; py < MH; py++) {
    const gy = (py + 0.5) / PS / CS - 0.5; let j0 = clamp(Math.floor(gy), 0, GH - 2); const fy = clamp(gy - j0, 0, 1);
    for (let px = 0; px < MW; px++) {
      const gx = (px + 0.5) / PS / CS - 0.5; let i0 = clamp(Math.floor(gx), 0, GW - 2); const fx = clamp(gx - i0, 0, 1);
      const k = j0 * GW + i0;
      const l = L[k] * (1 - fx) * (1 - fy) + L[k + 1] * fx * (1 - fy) + L[k + GW] * (1 - fx) * fy + L[k + GW + 1] * fx * fy;
      MD[(py * MW + px) * 4 + 3] = l > 0.004 ? 255 : l > -0.004 ? 128 : 0;
    }
  }
  mx.putImageData(mi, 0, 0);
  R.landMask = mk;
  R.pol = document.createElement('canvas'); R.pol.width = MW; R.pol.height = MH; R.polCtx = R.pol.getContext('2d');
  R.fog = document.createElement('canvas'); R.fog.width = Math.round(MAP_W / 4); R.fog.height = Math.round(MAP_H / 4);
  // water glints
  const gr2 = mulberry32(31);
  for (let i = 0; i < 2400; i++) { const x = gr2() * MAP_W, y = gr2() * MAP_H; const k = cellIdx(x, y); if (M.L[k] < -0.04 && M.ocean[k]) R.glints.push([x, y, gr2() * TAU, 0.6 + gr2()]); }
}

function contourSegments(field, iso, ctx) {
  ctx.beginPath();
  for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) {
    const k = j * GW + i;
    const a = field[k], b = field[k + 1], c = field[k + GW + 1], d = field[k + GW];
    const idx = (a > iso ? 8 : 0) | (b > iso ? 4 : 0) | (c > iso ? 2 : 0) | (d > iso ? 1 : 0);
    if (idx === 0 || idx === 15) continue;
    const x0 = (i + 0.5) * CS, y0 = (j + 0.5) * CS;
    const top = () => [x0 + CS * (iso - a) / (b - a), y0];
    const right = () => [x0 + CS, y0 + CS * (iso - b) / (c - b)];
    const bottom = () => [x0 + CS * (iso - d) / (c - d), y0 + CS];
    const left = () => [x0, y0 + CS * (iso - a) / (d - a)];
    const seg = (p, q) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
    switch (idx) {
      case 1: case 14: seg(left(), bottom()); break;
      case 2: case 13: seg(bottom(), right()); break;
      case 3: case 12: seg(left(), right()); break;
      case 4: case 11: seg(top(), right()); break;
      case 5: seg(left(), top()); seg(bottom(), right()); break;
      case 6: case 9: seg(top(), bottom()); break;
      case 7: case 8: seg(left(), top()); break;
      case 10: seg(left(), bottom()); seg(top(), right()); break;
    }
  }
}

function decorateTerrain(ctx) {
  const L = M.L, CL = M.climate, BI = M.biome, H = M.H, T = M.T;
  const rng = mulberry32(WORLD_SEED + 555);
  const cellAt = (x, y) => cellIdx(x, y);
  // ---- shore contours
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const shoreIsos = [[-0.035, 'rgba(225,245,240,0.32)', 1.1], [-0.075, 'rgba(210,235,240,0.2)', 1.0], [-0.13, 'rgba(200,225,240,0.1)', 0.9]];
  for (const [iso, col, lw] of shoreIsos) { contourSegments(L, iso, ctx); ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); }
  contourSegments(L, 0, ctx); ctx.strokeStyle = 'rgba(38,46,40,0.55)'; ctx.lineWidth = 0.9; ctx.stroke();

  // ---- farmland patchwork
  const NF = new Noise2D(WORLD_SEED + 7);
  for (let y = 6; y < MAP_H; y += 11) for (let x = 6; x < MAP_W; x += 11) {
    const k = cellAt(x, y); if (CL[k] !== 2 || BI[k] !== 2 || L[k] < 0.03) continue;
    if (rng() > 0.8) continue;
    const ang = NF.noise(x * 0.004, y * 0.004) * 1.2;
    const cols = ['rgba(214,190,96,0.28)', 'rgba(120,150,60,0.24)', 'rgba(150,120,70,0.2)', 'rgba(190,200,110,0.22)'];
    ctx.save(); ctx.translate(x + (rng() - 0.5) * 4, y + (rng() - 0.5) * 4); ctx.rotate(ang);
    ctx.fillStyle = cols[Math.floor(rng() * 4)]; ctx.fillRect(-5, -3.5, 10, 7);
    ctx.strokeStyle = 'rgba(80,70,40,0.12)'; ctx.lineWidth = 0.4; ctx.strokeRect(-5, -3.5, 10, 7);
    ctx.restore();
  }
  // ---- rivers
  for (const rv of M.rivers) {
    const p = rv.pts, N = p.length / 2;
    for (const pass of [0, 1]) {
      for (let i = 0; i < N - 1; i++) {
        const t = i / (N - 1), w = 1.0 + t * 3.4;
        ctx.beginPath(); ctx.moveTo(p[i * 2], p[i * 2 + 1]); ctx.lineTo(p[i * 2 + 2], p[i * 2 + 3]);
        ctx.strokeStyle = pass ? 'rgb(92,148,176)' : 'rgba(46,78,92,0.75)'; ctx.lineWidth = pass ? w : w + 1.6; ctx.stroke();
      }
    }
    ctx.beginPath(); for (let i = 0; i < N; i++) i ? ctx.lineTo(p[i * 2] - 0.4, p[i * 2 + 1] - 0.4) : ctx.moveTo(p[0], p[1]);
    ctx.strokeStyle = 'rgba(190,225,240,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
  }
  // ---- ground details: dunes, grass, marsh, snow, ash
  for (let y = 4; y < MAP_H; y += 9) for (let x = 4; x < MAP_W; x += 9) {
    const jx = x + (rng() - 0.5) * 8, jy = y + (rng() - 0.5) * 8; const k = cellAt(jx, jy);
    if (L[k] < 0.02) continue;
    const c = CL[k], b = BI[k], r = rng();
    if (c === 7 && b === 7 && r < 0.22) {
      ctx.beginPath(); ctx.arc(jx, jy + 4, 6 + rng() * 3, Math.PI * 1.15, Math.PI * 1.85); ctx.strokeStyle = 'rgba(255,240,200,0.45)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.arc(jx + 0.6, jy + 5.2, 6 + rng() * 3, Math.PI * 1.2, Math.PI * 1.8); ctx.strokeStyle = 'rgba(150,110,60,0.3)'; ctx.lineWidth = 0.9; ctx.stroke();
    } else if ((c === 8 || c === 1) && b === c && r < 0.12) {
      ctx.strokeStyle = c === 8 ? 'rgba(120,110,50,0.4)' : 'rgba(70,100,40,0.35)'; ctx.lineWidth = 0.6; ctx.beginPath();
      for (let q = -1; q <= 1; q++) { ctx.moveTo(jx + q * 1.2, jy); ctx.lineTo(jx + q * 2, jy - 2.5); } ctx.stroke();
    } else if (c === 9 && r < 0.45) {
      if (rng() < 0.4) { ctx.fillStyle = 'rgba(70,110,120,0.45)'; ctx.beginPath(); ctx.ellipse(jx, jy, 3.5, 1.6, 0, 0, TAU); ctx.fill(); }
      ctx.strokeStyle = 'rgba(60,80,40,0.6)'; ctx.lineWidth = 0.6; ctx.beginPath();
      for (let q = -1; q <= 1; q++) { ctx.moveTo(jx + q * 1.4, jy); ctx.lineTo(jx + q * 1.4 + q * 0.6, jy - 3.5); } ctx.stroke();
    } else if (c === 11 && T[k] < 0.16 && r < 0.3) {
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(jx, jy, 1.4, 1.4);
    }
  }
  // ---- ash cracks & emberglass
  for (let y = 0; y < MAP_H; y += 20) for (let x = 0; x < MAP_W; x += 20) {
    const jx = x + rng() * 20, jy = y + rng() * 20; const k = cellAt(jx, jy);
    if (CL[k] !== 12 && CL[k] !== 13) continue; if (L[k] < 0.02) continue;
    if (rng() < 0.55) {
      ctx.beginPath(); let px = jx, py = jy; ctx.moveTo(px, py); let a = rng() * TAU;
      for (let s = 0; s < 4; s++) { a += (rng() - 0.5) * 1.4; px += Math.cos(a) * 6; py += Math.sin(a) * 6; ctx.lineTo(px, py); }
      ctx.strokeStyle = 'rgba(30,20,18,0.7)'; ctx.lineWidth = 1.3; ctx.stroke();
      ctx.strokeStyle = CL[k] === 13 ? 'rgba(255,110,30,0.75)' : 'rgba(255,120,40,0.35)'; ctx.lineWidth = 0.6; ctx.stroke();
    }
    if (rng() < (CL[k] === 12 ? 0.3 : 0.15)) {
      for (let q = 0; q < 3; q++) {
        const cx = jx + (rng() - 0.5) * 6, cy = jy + (rng() - 0.5) * 6, h = 3 + rng() * 4, a = (rng() - 0.5) * 0.8;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(-1.3, 0); ctx.lineTo(0, -h); ctx.lineTo(1.3, 0); ctx.closePath();
        ctx.fillStyle = rng() < 0.6 ? 'rgba(186,120,255,0.95)' : 'rgba(255,150,70,0.95)'; ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-0.4, -h * 0.8, 0.5, h * 0.5);
        ctx.restore();
      }
    }
  }
  // ---- the Ashen Maw: crater floor glow and fissures
  {
    const g = ctx.createRadialGradient(MAW.x, MAW.y, 0, MAW.x, MAW.y, MAW.r + 10);
    g.addColorStop(0, 'rgba(255,120,30,0.38)'); g.addColorStop(0.35, 'rgba(160,40,10,0.22)'); g.addColorStop(0.8, 'rgba(20,8,6,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(MAW.x, MAW.y, MAW.r + 10, 0, TAU); ctx.fill();
    for (let i = 0; i < 34; i++) {
      let a = rng() * TAU, r = 8 + rng() * 20; ctx.beginPath(); ctx.moveTo(MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r);
      while (r < MAW.r - 6) { r += 6 + rng() * 6; a += (rng() - 0.5) * 0.25; ctx.lineTo(MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r); }
      ctx.strokeStyle = 'rgba(20,8,4,0.8)'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,140,40,0.8)'; ctx.lineWidth = 0.9; ctx.stroke();
    }
    for (let i = 0; i < 9; i++) {
      const a = rng() * TAU, r = rng() * 70, x = MAW.x + Math.cos(a) * r, y = MAW.y + Math.sin(a) * r, s = 5 + rng() * 9;
      const lg = ctx.createRadialGradient(x, y, 0, x, y, s); lg.addColorStop(0, 'rgba(255,230,120,0.95)'); lg.addColorStop(0.4, 'rgba(255,110,20,0.8)'); lg.addColorStop(1, 'rgba(120,20,0,0)');
      ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill();
    }
  }
  // ---- trees, hills, mountains (sorted for overlap)
  const items = [];
  for (let y = 3; y < MAP_H; y += 7) for (let x = 3; x < MAP_W; x += 7) {
    const jx = x + (rng() - 0.5) * 7, jy = y + (rng() - 0.5) * 7; const k = cellAt(jx, jy);
    if (L[k] < 0.035 || M.riverDist[k] < 4) continue;
    const c = CL[k], b = BI[k];
    if (b === 6 || b === 13) continue;
    let p = 0; if (c === 3) p = 0.62; else if (c === 4) p = 0.55; else if (c === 10) p = 0.75; else if (c === 9) p = 0.1; else if (c === 1) p = 0.025; else if (c === 2) p = 0.015; else if (c === 8) p = 0.006;
    if (b === 5) p *= 0.6;
    if (rng() > p) continue;
    const kind = c === 10 ? 'jungle' : (c === 4 || T[k] < 0.4) ? 'conifer' : (T[k] < 0.46 && rng() < 0.4) ? 'conifer' : 'leaf';
    items.push({ y: jy, x: jx, type: kind, s: 0.8 + rng() * 0.45, v: rng() });
  }
  for (let y = 4; y < MAP_H; y += 14) for (let x = 4; x < MAP_W; x += 14) {
    const jx = x + (rng() - 0.5) * 12, jy = y + (rng() - 0.5) * 12; const k = cellAt(jx, jy);
    if (L[k] < 0.03) continue;
    const b = BI[k], h = H[k];
    if (b === 6 && rng() < 0.85) items.push({ y: jy, x: jx, type: 'mountain', s: 12 + (h - 0.6) * 55 + rng() * 5, v: rng(), c: CL[k], snow: h > 0.74 || (T[k] < 0.36 && h > 0.64) });
    else if (b === 5 && rng() < 0.42) items.push({ y: jy, x: jx, type: 'hill', s: 7 + rng() * 3, v: rng(), c: CL[k] });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) {
    if (it.type === 'mountain') drawMountainGlyph(ctx, it.x, it.y, it.s, it.snow, it.c, it.v);
    else if (it.type === 'hill') drawHillGlyph(ctx, it.x, it.y, it.s, it.c);
    else drawTreeGlyph(ctx, it.x, it.y, it.s, it.type, it.v);
  }
  // Brinehold volcano
  {
    const [vx, vy] = DESIGN.peaks[0];
    const g = ctx.createRadialGradient(vx, vy - 14, 0, vx, vy - 14, 10); g.addColorStop(0, 'rgba(255,200,80,0.95)'); g.addColorStop(0.5, 'rgba(255,90,20,0.6)'); g.addColorStop(1, 'rgba(120,20,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(vx, vy - 14, 10, 0, TAU); ctx.fill();
  }
}

function drawMountainGlyph(ctx, x, y, s, snow, c, v) {
  if (typeof paintMountain === 'function') { paintMountain(ctx, { x, y, s, snow, c, v, v2: hash2(x * 7 | 0, y * 7 | 0), tint: hash2(x * 13 | 0, y * 11 | 0) }); return; }
  const w = s * (0.85 + v * 0.3), h = s, px = x + (v - 0.5) * s * 0.3;
  const base = c === 7 ? [176, 138, 104] : c === 12 ? [92, 78, 72] : c === 11 || c === 4 ? [136, 138, 144] : [142, 128, 112];
  const lit = `rgb(${base[0] + 40},${base[1] + 38},${base[2] + 36})`, dark = `rgb(${base[0] - 52},${base[1] - 50},${base[2] - 44})`;
  ctx.fillStyle = 'rgba(30,24,20,0.22)'; ctx.beginPath(); ctx.ellipse(x + w * 0.3, y + 1, w * 0.95, h * 0.16, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(px, y - h); ctx.lineTo(px + w * 0.12, y); ctx.closePath(); ctx.fillStyle = lit; ctx.fill();
  ctx.beginPath(); ctx.moveTo(px, y - h); ctx.lineTo(x + w, y); ctx.lineTo(px + w * 0.12, y); ctx.closePath(); ctx.fillStyle = dark; ctx.fill();
  ctx.strokeStyle = `rgba(${base[0] - 70},${base[1] - 70},${base[2] - 64},0.5)`; ctx.lineWidth = 0.5;
  ctx.beginPath(); ctx.moveTo(px, y - h); ctx.lineTo(px - w * 0.3, y - h * 0.45); ctx.lineTo(px - w * 0.15, y - h * 0.2); ctx.moveTo(px + w * 0.05, y - h * 0.7); ctx.lineTo(px + w * 0.35, y - h * 0.3); ctx.stroke();
  if (snow) {
    ctx.beginPath(); ctx.moveTo(px, y - h); ctx.lineTo(px - w * 0.36, y - h * 0.62); ctx.lineTo(px - w * 0.18, y - h * 0.66); ctx.lineTo(px - w * 0.05, y - h * 0.56); ctx.lineTo(px + w * 0.1, y - h * 0.66); ctx.lineTo(px + w * 0.32, y - h * 0.6); ctx.closePath();
    ctx.fillStyle = 'rgba(248,250,255,0.95)'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(px, y - h); ctx.lineTo(px + w * 0.32, y - h * 0.6); ctx.lineTo(px + w * 0.1, y - h * 0.66); ctx.lineTo(px + w * 0.06, y - h * 0.62); ctx.closePath(); ctx.fillStyle = 'rgba(180,196,214,0.9)'; ctx.fill();
  }
  ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(px, y - h); ctx.lineTo(x + w, y); ctx.strokeStyle = 'rgba(40,32,28,0.55)'; ctx.lineWidth = 0.7; ctx.stroke();
}
function drawHillGlyph(ctx, x, y, s, c) {
  const col = c === 7 ? [196, 160, 110] : c === 12 ? [100, 86, 80] : c === 11 ? [190, 194, 190] : [146, 136, 96];
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.95, x + s, y); ctx.closePath();
  const g = ctx.createLinearGradient(x - s, y - s, x + s, y);
  g.addColorStop(0, `rgba(${col[0] + 34},${col[1] + 32},${col[2] + 30},0.95)`); g.addColorStop(1, `rgba(${col[0] - 40},${col[1] - 40},${col[2] - 34},0.95)`);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(50,40,30,0.4)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.2, y - s * 0.95, x + s, y); ctx.stroke();
}
function drawTreeGlyph(ctx, x, y, s, type, v) {
  ctx.fillStyle = 'rgba(20,30,15,0.28)'; ctx.beginPath(); ctx.ellipse(x + 1.2 * s, y + 0.4, 2.6 * s, 0.9 * s, 0, 0, TAU); ctx.fill();
  if (type === 'conifer') {
    const g = 30 + v * 25;
    ctx.fillStyle = `rgb(${38 + v * 12},${68 + g * 0.6},${52 + v * 14})`;
    ctx.beginPath(); ctx.moveTo(x, y - 7.5 * s); ctx.lineTo(x - 2.6 * s, y); ctx.lineTo(x + 2.6 * s, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(16,34,26,0.55)`; ctx.beginPath(); ctx.moveTo(x, y - 7.5 * s); ctx.lineTo(x + 2.6 * s, y); ctx.lineTo(x + 0.3 * s, y); ctx.closePath(); ctx.fill();
  } else if (type === 'jungle') {
    ctx.fillStyle = `rgb(${34 + v * 18},${92 + v * 30},${44 + v * 14})`;
    ctx.beginPath(); ctx.arc(x - 1.4 * s, y - 2.6 * s, 2.6 * s, 0, TAU); ctx.arc(x + 1.6 * s, y - 2.8 * s, 2.4 * s, 0, TAU); ctx.arc(x, y - 4.4 * s, 2.5 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(14,40,20,0.4)'; ctx.beginPath(); ctx.arc(x + 1.8 * s, y - 2.2 * s, 2 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(200,240,150,0.25)'; ctx.beginPath(); ctx.arc(x - 1 * s, y - 5 * s, 1.1 * s, 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = 'rgb(70,52,36)'; ctx.fillRect(x - 0.4 * s, y - 2 * s, 0.8 * s, 2 * s);
    ctx.fillStyle = `rgb(${62 + v * 30},${100 + v * 34},${48 + v * 16})`;
    ctx.beginPath(); ctx.arc(x, y - 3.6 * s, 2.8 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(20,44,18,0.42)'; ctx.beginPath(); ctx.arc(x + 1.1 * s, y - 3.0 * s, 2.0 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(220,240,160,0.3)'; ctx.beginPath(); ctx.arc(x - 1.0 * s, y - 4.6 * s, 1.1 * s, 0, TAU); ctx.fill();
  }
}

/* ------------------------------------------------------------ map modes */
const MAP_MODES = [
  { key: 'political', name: 'Political', alpha: 0.56 },
  { key: 'terrain', name: 'Terrain', alpha: 0 },
  { key: 'development', name: 'Development', alpha: 0.7 },
  { key: 'diplomacy', name: 'Diplomacy', alpha: 0.62 },
  { key: 'wards', name: 'Wards & Aether', alpha: 0.66 },
  { key: 'dragons', name: 'Dragon Threat', alpha: 0.6 },
  { key: 'faith', name: 'Faith', alpha: 0.6 },
  { key: 'control', name: 'Control & Revolts', alpha: 0.66 },
];

function modeColor(p) {
  const P = S.provinces[p]; if (!P || M.provs[p].waste) return null;
  const pl = S.player;
  switch (R.mode) {
    case 'political': return S.realms[P.owner] ? S.realms[P.owner].color : '#888';
    case 'development': {
      const d = provDev(P); const t = clamp((d - 3) / 24, 0, 1);
      return t < 0.5 ? mixHex('#7a1f1a', '#e0c040', t * 2) : mixHex('#e0c040', '#3aa04a', (t - 0.5) * 2);
    }
    case 'diplomacy': {
      // relations of the focused realm (yours unless you clicked another nation)
      const o = P.owner, f = R.dipFocus != null && S.realms[R.dipFocus] && S.realms[R.dipFocus].alive !== false ? R.dipFocus : pl;
      if (o === f) return '#3fae4a';
      if (atWar(f, o)) return '#c0281e';
      if (S.realms[f].allies.includes(o)) return '#3d7fd0';
      if (S.realms[f].truces[o] > S.day) return '#8c8c8c';
      const op = opinion(o, f);
      return op >= 0 ? mixHex('#d8d2b8', '#8ec4e8', clamp(op / 100, 0, 1)) : mixHex('#d8d2b8', '#e07830', clamp(-op / 100, 0, 1));
    }
    case 'wards': {
      const w = wardLevelAt(p);
      if (w <= 0) return M.provs[p].emberglass ? '#6a4a2a' : '#4a4640';
      return ['#4a4640', '#6a54a8', '#8c66e0', '#c49cff'][Math.min(3, Math.ceil(w))];
    }
    case 'dragons': {
      let threat = 0;
      for (const d of S.dragons) {
        if (d.state === 'dead' || d.owner !== WILD || d.lair < 0) continue;
        if (d.wild === 'hidden' && !d.known[pl]) continue;
        const L2 = M.provs[d.lair]; const dd = Math.hypot(L2.x - M.provs[p].x, L2.y - M.provs[p].y);
        threat = Math.max(threat, (d.wild === 'raider' ? 1 : 0.55) * clamp(1 - dd / 520, 0, 1));
      }
      if (P.b.eyrie > 0) return '#e8b84a';
      return threat > 0.02 ? mixHex('#5a5048', '#e0301c', threat) : '#5a5048';
    }
    case 'faith': return FAITHS[P.faith] ? FAITHS[P.faith].color : '#888';
    case 'control': {
      // how firmly each province is held; revolts burn bright red, brewing unrest darkens toward it
      if (P.owner < 0) return null;
      if (P.revolt) return '#ff2a1a';
      if (P.controller !== P.owner) return '#6a5e52';
      const c = ctrlColor(P.ctrl);
      return P.rebels > 0 ? mixHex(c, '#8a1a10', clamp(P.rebels / 130, 0, 0.75)) : c;
    }
  }
  return null;
}

function bakeMapMode() {
  const x = R.polCtx; R.polDirty = false; R.miniDirty = true;
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, R.pol.width, R.pol.height);
  rebuildRealmBorders();
  if (R.mode === 'terrain') return;
  x.setTransform(R.ps, 0, 0, R.ps, 0, 0);
  x.lineJoin = 'round';
  for (let p = 0; p < M.P; p++) {
    const col = modeColor(p); if (!col) continue;
    x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 1.2;
    x.fill(M.provs[p].path, 'evenodd'); x.stroke(M.provs[p].path);
  }
  if (R.mode === 'political') {
    // inner glow along realm borders
    for (const r of S.realms) {
      if (!r.alive || !r._border) continue;
      x.save(); x.clip(r._clip, 'nonzero');
      x.strokeStyle = shadeHex(r.color, -0.35); x.globalAlpha = 0.55; x.lineWidth = 11; x.stroke(r._border);
      x.strokeStyle = shadeHex(r.color, -0.15); x.globalAlpha = 0.5; x.lineWidth = 5; x.stroke(r._border);
      x.restore();
    }
    // occupation stripes
    for (let p = 0; p < M.P; p++) {
      const P = S.provinces[p]; if (P.controller === P.owner || P.controller < 0 || M.provs[p].waste) continue;
      x.save(); x.clip(M.provs[p].path, 'evenodd');
      const c = S.realms[P.controller]; x.strokeStyle = c ? c.color : '#000'; x.lineWidth = 5; x.globalAlpha = 0.95;
      const pr = M.provs[p]; x.beginPath();
      for (let s = pr.x0 - pr.y1; s < pr.x1 + 200; s += 13) { x.moveTo(s, pr.y0 - 20); x.lineTo(s + (pr.y1 - pr.y0) + 40, pr.y1 + 20); }
      x.stroke(); x.restore();
    }
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(R.landMask, 0, 0); x.globalCompositeOperation = 'source-over';
}

/* close-zoom realm identity: a band of the realm's colour inside its border, fading inward, with a bright edge */
function drawRealmBands(ctx, a) {
  const [wx0, wy0] = s2w(0, 0), [wx1, wy1] = s2w(R.cw, R.ch);
  ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  for (const r of S.realms) {
    if (!r.alive || !r._border || !r._bb) continue;
    const b = r._bb; if (b[2] < wx0 || b[0] > wx1 || b[3] < wy0 || b[1] > wy1) continue;
    ctx.save(); ctx.clip(r._clip, 'nonzero');
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = 0.34 * a; ctx.lineWidth = 16; ctx.stroke(r._border);
    ctx.globalAlpha = 0.42 * a; ctx.lineWidth = 8; ctx.stroke(r._border);
    ctx.globalAlpha = 0.95 * a; ctx.strokeStyle = shadeHex(r.color, 0.2); ctx.lineWidth = 2.4; ctx.stroke(r._border);
    ctx.restore();
  }
  ctx.restore();
}
function rebuildRealmBorders() {
  const path = new Path2D();
  for (const r of S.realms) { r._border = new Path2D(); r._clip = new Path2D(); r._bb = [1e9, 1e9, -1e9, -1e9]; }
  const own = p => (p < 0 ? -9 : M.provs[p].waste ? -5 : S.provinces[p].owner);
  for (const ch of M.chains) {
    if (ch.a < 0 || ch.b < 0) continue;
    const oa = own(ch.a), ob = own(ch.b); if (oa === ob) continue;
    const p = ch.pts; const add = P2 => { P2.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) P2.lineTo(p[i], p[i + 1]); if (ch.closed) P2.closePath(); };
    add(path);
    if (oa >= 0) add(S.realms[oa]._border); if (ob >= 0) add(S.realms[ob]._border);
  }
  for (let p = 0; p < M.P; p++) {
    const o = own(p); if (o < 0) continue; const r = S.realms[o], pr = M.provs[p], b = r._bb;
    r._clip.addPath(pr.path);
    b[0] = Math.min(b[0], pr.x0); b[1] = Math.min(b[1], pr.y0); b[2] = Math.max(b[2], pr.x1); b[3] = Math.max(b[3], pr.y1);
  }
  R.realmBorderPath = path;
  computeRealmLabels();
}

function computeRealmLabels() {
  R.realmLabels = [];
  for (const r of S.realms) {
    if (!r.alive) continue;
    const ps = realmProvs(r.id); if (!ps.length) continue;
    // use the largest connected group of provinces (skip tiny exclaves)
    const set = new Set(ps); const seen = new Set(); let bestG = [];
    for (const p of ps) {
      if (seen.has(p)) continue; const g = []; const st = [p]; seen.add(p);
      while (st.length) { const q = st.pop(); g.push(q); for (const nb of M.provs[q].neighbors) if (set.has(nb) && !seen.has(nb)) { seen.add(nb); st.push(nb); } }
      if (g.length > bestG.length) bestG = g;
    }
    let sw = 0, mx = 0, my = 0;
    for (const p of bestG) { const w = M.provs[p].n; sw += w; mx += M.provs[p].cx * w; my += M.provs[p].cy * w; }
    mx /= sw; my /= sw;
    let sxx = 0, syy = 0, sxy = 0;
    for (const p of bestG) { const w = M.provs[p].n, dx = M.provs[p].cx - mx, dy = M.provs[p].cy - my; sxx += w * dx * dx; syy += w * dy * dy; sxy += w * dx * dy; }
    let ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    ang = clamp(ang, -0.42, 0.42);
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let lo = 1e9, hi = -1e9, wlo = 1e9, whi = -1e9;
    for (const p of bestG) {
      const pr = M.provs[p]; const rad = Math.sqrt(pr.area) * 0.42;
      const u = (pr.cx - mx) * ca + (pr.cy - my) * sa, v = -(pr.cx - mx) * sa + (pr.cy - my) * ca;
      lo = Math.min(lo, u - rad); hi = Math.max(hi, u + rad); wlo = Math.min(wlo, v - rad); whi = Math.max(whi, v + rad);
    }
    const text = r.short.toUpperCase();
    const cu = (hi + lo) / 2, cv = (whi + wlo) / 2 * 0.3;
    const lx = mx + ca * cu - sa * cv, ly = my + sa * cu + ca * cv;
    let len = (hi - lo) * 0.72, size = 0, ok = false;
    for (let tries = 0; tries < 8 && !ok; tries++) {
      size = clamp(Math.min(len / (text.length * 0.9), (whi - wlo) * 0.36), 11, 64);
      len = Math.min(len, text.length * size * 0.95);
      // every letter should sit on the realm's own soil
      let inside = 0;
      for (let i = 0; i < text.length; i++) {
        const u = (i - (text.length - 1) / 2) * (len / Math.max(1, text.length - 1));
        const q = provAt(lx + ca * u, ly + sa * u);
        if (q >= 0 && S.provinces[q].owner === r.id) inside++;
      }
      ok = inside >= text.length - (text.length > 6 ? 1 : 0);
      if (!ok) len *= 0.82;
    }
    if (!ok && size < 14) continue;
    R.realmLabels.push({ r: r.id, text, x: lx, y: ly, ang, size, len });
  }
}

/* ------------------------------------------------------------ frame */
function worldT(ctx) { const z = CAM.zoom, d = R.dpr; ctx.setTransform(z * d, 0, 0, z * d, (R.cw / 2 - CAM.x * z) * d, (R.ch / 2 - CAM.y * z) * d); }
function screenT(ctx) { ctx.setTransform(R.dpr, 0, 0, R.dpr, 0, 0); }
/* The world wraps east–west: CAM.x lives in [0, MAP_W), the map is painted once for every copy the view touches,
   and screen-space things (icons, armies, dragons) are placed on whichever copy lies nearest the camera.
   While a copy is being painted R.wrapRaw is set and the camera is shifted onto that copy, so the helpers go plain. */
const wrapX = x => ((x % MAP_W) + MAP_W) % MAP_W;
const wrapDX = dx => dx - MAP_W * Math.round(dx / MAP_W);
function w2s(x, y) { const dx = R.wrapRaw ? x - CAM.x : wrapDX(x - CAM.x); return [dx * CAM.zoom + R.cw / 2, (y - CAM.y) * CAM.zoom + R.ch / 2]; }
function s2w(x, y) { const wx = (x - R.cw / 2) / CAM.zoom + CAM.x; return [R.wrapRaw ? wx : wrapX(wx), (y - R.ch / 2) / CAM.zoom + CAM.y]; }
function inView(x, y, m = 60) { const [sx, sy] = w2s(x, y); return sx > -m && sy > -m && sx < R.cw + m && sy < R.ch + m; }
// which copies of the map (…, -1 = the one to the west, 0, 1 = to the east) the view overlaps
function wrapCopies() {
  const hw = R.cw / 2 / CAM.zoom, ks = [];
  for (let k = -1; k <= 1; k++) if (k * MAP_W < CAM.x + hw && (k + 1) * MAP_W > CAM.x - hw) ks.push(k);
  return ks;
}
// paints fn() once per copy, in world space, with the camera moved onto that copy
function eachCopy(ctx, ks, fn) {
  const cx = CAM.x; R.wrapRaw = true;
  try { ks.forEach((k, i) => { CAM.x = cx - k * MAP_W; R.wrapPass = i; worldT(ctx); fn(); }); }
  finally { CAM.x = cx; R.wrapRaw = false; R.wrapPass = 0; }
}

function renderFrame(dt) {
  const ctx = R.ctx; R.t += dt; const t = R.t, z = CAM.zoom;
  if (R.polDirty) bakeMapMode();
  screenT(ctx); ctx.fillStyle = '#0d2236'; ctx.fillRect(0, 0, R.cw, R.ch);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  if (typeof worldTick === 'function') worldTick();
  const ks = wrapCopies();
  // ground: land, sea, tint, borders and fog — every copy before anything goes on top, so nothing near the seam is painted over
  eachCopy(ctx, ks, () => drawGround(ctx, t, z));
  // overlays: highlights, wards, names and paths
  eachCopy(ctx, ks, () => drawOverlays(ctx, t, z));
  // particles under units (smoke/fire on ground)
  emitAmbient(dt);
  updateParticles(dt);
  eachCopy(ctx, ks, () => drawParticles(ctx, 0));
  // ----- screen-space icons
  screenT(ctx);
  drawProvinceIcons(ctx);
  drawArmies(ctx);
  drawBattles(ctx);
  // dragons (shadows, then bodies)
  drawDragons(ctx);
  eachCopy(ctx, ks, () => drawParticles(ctx, 1));
  screenT(ctx);
  if (R.miniDirty) updateMinimap();
}

function drawGround(ctx, t, z) {
  ctx.drawImage(R.terrain, 0, 0, MAP_W, MAP_H);
  if (typeof drawSeasonOverlay === 'function') drawSeasonOverlay(ctx, z);
  if (typeof drawHDTerrain === 'function') drawHDTerrain(ctx, z);
  if (typeof drawLivingWater === 'function') drawLivingWater(ctx, z);
  // water glints
  if (z > 0.55) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1 / z; ctx.beginPath();
    for (const g of R.glints) { const a = Math.sin(t * 1.3 * g[3] + g[2]); if (a < 0.93) continue; ctx.moveTo(g[0] - 2.5, g[1]); ctx.lineTo(g[0] + 2.5, g[1]); }
    ctx.stroke();
  }
  const mm = MAP_MODES.find(m => m.key === R.mode);
  // close up, the political tint thins so the terrain shows through
  if (mm.alpha > 0) { ctx.globalAlpha = mm.alpha * (R.mode === 'political' ? 1 - 0.18 * (HD.alpha || 0) - 0.22 * (HD.hiAlpha || 0) : 1); ctx.drawImage(R.pol, 0, 0, MAP_W, MAP_H); ctx.globalAlpha = 1; }
  // ...while sharp bands of realm colour along every border keep the realms easy to tell apart
  if (R.mode === 'political' && HD.alpha > 0) drawRealmBands(ctx, HD.alpha);
  drawSeaLanes(ctx);
  // Maw glow (animated)
  {
    const pulse = 0.75 + 0.25 * Math.sin(t * 0.9) + 0.1 * Math.sin(t * 2.7);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.33 * pulse;
    ctx.drawImage(R.sprites.glow, MAW.x - 150, MAW.y - 150, 300, 300);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  // borders
  const bf = clamp((z - 0.45) / 0.35, 0, 1);
  if (bf > 0) { ctx.strokeStyle = `rgba(35,26,18,${0.3 * bf})`; ctx.lineWidth = 0.9 / z; ctx.stroke(M.provBorderPath); }
  if (R.realmBorderPath) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(22,16,10,0.72)'; ctx.lineWidth = Math.max(2.2, 3.2 / z * Math.min(1, z)) / z * Math.max(1, z * 0.8); ctx.stroke(R.realmBorderPath);
    ctx.strokeStyle = 'rgba(255,238,200,0.22)'; ctx.lineWidth = 1 / z; ctx.stroke(R.realmBorderPath);
  }
  drawFog(ctx);
}

function drawOverlays(ctx, t, z) {
  // hover & selection
  if (R.hoverProv >= 0 && !M.provs[R.hoverProv].waste) {
    ctx.fillStyle = 'rgba(255,250,230,0.1)'; ctx.fill(M.provs[R.hoverProv].path, 'evenodd');
    ctx.strokeStyle = 'rgba(255,250,235,0.55)'; ctx.lineWidth = 1.4 / z; ctx.stroke(M.provs[R.hoverProv].path);
  }
  if (UI.sel && UI.sel.type === 'prov') {
    const pp = M.provs[UI.sel.id]; const a = 0.55 + 0.35 * Math.sin(t * 4);
    ctx.fillStyle = 'rgba(255,230,160,0.14)'; ctx.fill(pp.path, 'evenodd');
    ctx.strokeStyle = `rgba(255,214,120,${a})`; ctx.lineWidth = 2.6 / z; ctx.stroke(pp.path);
  }
  // ward domes in wards mode
  if (R.mode === 'wards') {
    for (let p = 0; p < M.P; p++) {
      const w = S.provinces[p].b.wards; if (!w) continue; const pr = M.provs[p];
      const rr = 60 + w * 45 + Math.sin(t * 2 + p) * 3;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.drawImage(R.sprites.vglow, pr.x - rr, pr.y - rr, rr * 2, rr * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = 'rgba(200,170,255,0.5)'; ctx.setLineDash([6 / z, 5 / z]); ctx.lineWidth = 1.4 / z; ctx.beginPath(); ctx.arc(pr.x, pr.y, rr * 0.8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // realm labels (world space)
  const la = clamp((1.12 - z) / 0.4, 0, 1);
  if (la > 0 && R.mode !== 'terrain') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const hw = R.cw / 2 / z;
    for (const lb of R.realmLabels) if (Math.abs(lb.x - CAM.x) < hw + lb.len) drawCurvedLabel(ctx, lb, la);
  }
  // movement path previews
  drawPaths(ctx);
}

function drawSeaLanes(ctx) {
  if (!M.lanes) return;
  const z = CAM.zoom, t = R.t;
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < M.lanes.length; i++) {
    const ln = M.lanes[i];
    if (!inView((ln.ax + ln.bx) / 2, (ln.ay + ln.by) / 2, 300 * z + 200)) continue;
    ctx.beginPath(); ctx.moveTo(ln.ax, ln.ay); ctx.lineTo(ln.bx, ln.by);
    ctx.setLineDash(ln.strait ? [] : [9 / z, 7 / z]);
    ctx.strokeStyle = 'rgba(8,20,36,0.35)'; ctx.lineWidth = (ln.strait ? 4.5 : 3) / z; ctx.stroke();
    ctx.strokeStyle = ln.strait ? 'rgba(236,244,252,0.45)' : 'rgba(236,244,252,0.5)'; ctx.lineWidth = (ln.strait ? 2.4 : 1.4) / z; ctx.stroke();
    ctx.setLineDash([]);
    for (const [hx, hy] of [[ln.ax, ln.ay], [ln.bx, ln.by]]) { ctx.fillStyle = 'rgba(240,226,180,0.85)'; ctx.beginPath(); ctx.arc(hx, hy, 2.6 / z, 0, TAU); ctx.fill(); }
    // merchant sails plying the lane
    if (!ln.strait && z > 0.7 && i % 2 === 0) {
      const L = Math.hypot(ln.bx - ln.ax, ln.by - ln.ay); const f = ((t * 9 / L) + i * 0.37) % 1; const back = Math.floor((t * 9 / L) + i * 0.37) % 2 === 1;
      const u = back ? 1 - f : f; const x = lerp(ln.ax, ln.bx, u), y = lerp(ln.ay, ln.by, u);
      const s = 1 / z * 1.1;
      ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(0, 3, 9, 1.8, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5a3a20'; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(8, 0); ctx.lineTo(5, 3); ctx.lineTo(-5, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#efe6d0'; ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(6, -1); ctx.lineTo(0, -1); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-1, -9); ctx.lineTo(-6, -1); ctx.lineTo(-1, -1); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawCurvedLabel(ctx, lb, alpha) {
  const r = S.realms[lb.r]; const n = lb.text.length;
  const size = lb.size; ctx.font = `600 ${size}px ${FONT_T}`;
  const spacing = lb.len / Math.max(1, n - 1);
  const bend = 0.00022 * lb.len; // gentle arc
  ctx.save(); ctx.translate(lb.x, lb.y); ctx.rotate(lb.ang);
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) / 2) * (n > 1 ? spacing : 0);
    const v = (u * u) * bend / Math.max(1, lb.len) * 2.2 - lb.len * bend * 0.3;
    const a = Math.atan(u * bend * 4.4 / Math.max(1, lb.len));
    ctx.save(); ctx.translate(u, v); ctx.rotate(a);
    ctx.globalAlpha = alpha * 0.85; ctx.lineWidth = size * 0.08; ctx.strokeStyle = 'rgba(255,245,220,0.25)'; ctx.strokeText(lb.text[i], 0, 0);
    ctx.fillStyle = r && lum(r.color) < 0.35 ? 'rgba(10,8,6,0.62)' : 'rgba(22,14,8,0.6)'; ctx.fillText(lb.text[i], 0, 0);
    ctx.restore();
  }
  ctx.restore(); ctx.globalAlpha = 1;
}

function drawPaths(ctx) {
  const z = CAM.zoom;
  const drawLine = (pts, col, dash) => {
    if (pts.length < 4) return;
    ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
    ctx.setLineDash(dash ? [7 / z, 5 / z] : []); ctx.lineDashOffset = -R.t * 18 / z;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4 / z; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 2.2 / z; ctx.stroke(); ctx.setLineDash([]);
    const n = pts.length; const ax = pts[n - 2], ay = pts[n - 1], bx = pts[n - 4], by = pts[n - 3]; const a = Math.atan2(ay - by, ax - bx);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(ax + Math.cos(a) * 7 / z, ay + Math.sin(a) * 7 / z); ctx.lineTo(ax + Math.cos(a + 2.5) * 7 / z, ay + Math.sin(a + 2.5) * 7 / z); ctx.lineTo(ax + Math.cos(a - 2.5) * 7 / z, ay + Math.sin(a - 2.5) * 7 / z); ctx.fill();
  };
  // selected army path
  if (UI.sel && UI.sel.type === 'army') {
    const a = S.armies.find(x => x.id === UI.sel.id);
    if (a && (a.next >= 0 || a.path.length)) {
      const [x0, y0] = armyPos(a); const pts = [x0, y0];
      if (a.next >= 0) pts.push(M.provs[a.next].x, M.provs[a.next].y + 10);
      for (const p of a.path) pts.push(M.provs[p].x, M.provs[p].y + 10);
      drawLine(pts, a.retreat ? 'rgba(220,120,90,0.9)' : 'rgba(255,220,130,0.95)', true);
    }
    if (R.previewPath && R.previewPath.length > 1) {
      const pts = []; for (const p of R.previewPath) pts.push(M.provs[p].x, M.provs[p].y + 10);
      ctx.globalAlpha = 0.55; drawLine(pts, 'rgba(255,255,255,0.9)', false); ctx.globalAlpha = 1;
    }
  }
  if (UI.sel && UI.sel.type === 'dragon') {
    const d = S.dragons.find(x => x.id === UI.sel.id);
    if (d && d.dest >= 0 && (d.state === 'flying' || d.state === 'returning')) {
      const dp = dragonPos(d); drawLine([dp.x, dp.y, M.provs[d.dest].x, M.provs[d.dest].y], 'rgba(255,150,80,0.95)', true);
    }
  }
}

/* ------------------------------------------------------------ icons */
function drawProvinceIcons(ctx) {
  const z = CAM.zoom, t = R.t;
  const s = clamp(0.55 + z * 0.4, 0.62, 1.35);
  const showMinor = z > 0.62, showNames = z > 1.3;
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p]; if (pr.waste) continue;
    if (!inView(pr.x, pr.y, 80)) continue;
    const P = S.provinces[p]; const [sx, sy] = w2s(pr.x, pr.y);
    const realm = S.realms[P.owner]; const isCap = realm && realm.capital === p;
    if (isCap) drawCapitalIcon(ctx, sx, sy, s, realm, P);
    else if (showMinor && (HD.hiAlpha || 0) < 0.5) drawTownIcon(ctx, sx, sy, s * 0.8, provDev(P)); // close up, the painted town takes its place
    if (P.b.walls > 0 && (showMinor || P.b.walls >= 3)) drawFortIcon(ctx, sx - 15 * s, sy - 2 * s, s * 0.85, P.b.walls, P.controller !== P.owner);
    if (P.b.wards > 0) drawSpireIcon(ctx, sx + 15 * s, sy - 3 * s, s * 0.9, P.b.wards, t + p);
    if (P.b.eyrie > 0 && showMinor) drawEyrieIcon(ctx, sx + 2 * s, sy - 20 * s, s * 0.85, P.b.eyrie, dragonsInEyrie(p).length);
    if (P.siege && visible(p)) {
      drawSiegeRing(ctx, sx, sy, s, P.siege.progress / 100, t);
      // stones lobbed at the walls, and smoke from the fires they start
      for (let k = 0; k < 2; k++) {
        const ph = (t * 0.55 + k * 0.5 + p * 0.17) % 1, dir = k ? 1 : -1;
        const qx = sx + dir * lerp(70, 4, ph) * s, qy = sy - 6 * s + lerp(16, 0, ph) * s - Math.sin(ph * Math.PI) * 44 * s;
        ctx.fillStyle = '#3a322a'; ctx.beginPath(); ctx.arc(qx, qy, 2.2 * s, 0, TAU); ctx.fill();
      }
      if (!S.paused && Math.random() < 0.06) addParticle('smoke', pr.x + randf(-9, 9), pr.y - 3 + randf(-4, 4), randf(1, 4), randf(-8, -4), randf(3, 5), randf(6, 11));
      if (!S.paused && Math.random() < 0.03) addParticle('fire', pr.x + randf(-7, 7), pr.y - 2 + randf(-3, 3), randf(-2, 2), randf(-10, -4), randf(0.5, 0.9), randf(3, 6));
    }
    if (P.revolt && visible(p)) {
      drawRevoltIcon(ctx, sx, sy - 30 * s, s, P.revolt.men, t + p);
      if (!S.paused && Math.random() < 0.025) addParticle('smoke', pr.x + randf(-9, 9), pr.y - 3 + randf(-4, 4), randf(1, 4), randf(-8, -4), randf(3, 5), randf(6, 11));
    }
    if (P.build && P.owner === S.player && showMinor) { ctx.fillStyle = '#e8c870'; ctx.font = `${10 * s}px ${FONT_T}`; ctx.textAlign = 'center'; ctx.fillText('⚒', sx - 2, sy + 22 * s); }
    if (showNames) {
      ctx.font = `600 ${Math.round(clamp(9.5 * z * 0.75, 10, 15))}px ${FONT_B}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,14,8,0.75)'; ctx.strokeText(P.name, sx, sy + 9 * s);
      ctx.fillStyle = '#f2e6c8'; ctx.fillText(P.name, sx, sy + 9 * s);
    }
  }
  // wild dragon lairs known to the player
  for (const d of S.dragons) {
    if (d.state === 'dead' || d.owner !== WILD || d.lair < 0) continue;
    const pr = M.provs[d.lair]; if (!inView(pr.x, pr.y, 50)) continue;
    const [sx, sy] = w2s(pr.x + 18, pr.y - 16);
    if (d.known[S.player]) { if (d.state === 'lair') drawLairIcon(ctx, sx, sy, s, d, t); }
    else if (d.rumor && d.rumor[S.player] != null) { const rp = M.provs[d.rumor[S.player]]; const [rx, ry] = w2s(rp.x, rp.y - 18); drawRumorIcon(ctx, rx, ry, s, t); }
  }
}

function drawCapitalIcon(ctx, x, y, s, realm, P) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(1, 3, 15, 4.5, 0, 0, TAU); ctx.fill();
  const wall = '#d8ccb0', dark = '#8a7a60', roof = shadeHex(realm.color, -0.1);
  // keep
  ctx.fillStyle = dark; ctx.fillRect(-11, -6, 22, 9);
  ctx.fillStyle = wall; ctx.fillRect(-11, -7, 20, 9);
  ctx.fillStyle = wall; ctx.fillRect(-4, -18, 8, 13); ctx.fillStyle = dark; ctx.fillRect(2, -18, 2, 13);
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(0, -27); ctx.lineTo(6, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = wall; ctx.fillRect(-13, -12, 5, 8); ctx.fillRect(8, -12, 5, 8);
  ctx.fillStyle = roof; ctx.beginPath(); ctx.moveTo(-14, -12); ctx.lineTo(-10.5, -17); ctx.lineTo(-7, -12); ctx.fill(); ctx.beginPath(); ctx.moveTo(7, -12); ctx.lineTo(10.5, -17); ctx.lineTo(14, -12); ctx.fill();
  ctx.fillStyle = '#2a2016'; ctx.fillRect(-1.5, -2, 3, 4); ctx.fillRect(-1, -14, 2, 3);
  ctx.strokeStyle = 'rgba(40,30,20,0.8)'; ctx.lineWidth = 0.8; ctx.strokeRect(-11, -7, 20, 9);
  // banner
  ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, -27); ctx.lineTo(0, -36); ctx.stroke();
  const wv = Math.sin(R.t * 3) * 1.2;
  ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(0, -36); ctx.quadraticCurveTo(5, -36 + wv, 10, -35); ctx.lineTo(10, -30); ctx.quadraticCurveTo(5, -31 - wv, 0, -31); ctx.fill();
  // crown
  ctx.fillStyle = '#f0c860'; ctx.beginPath(); ctx.moveTo(-5, 6); ctx.lineTo(-5, 10); ctx.lineTo(5, 10); ctx.lineTo(5, 6); ctx.lineTo(2.5, 8); ctx.lineTo(0, 5); ctx.lineTo(-2.5, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawTownIcon(ctx, x, y, s, dev) {
  const n = dev > 18 ? 3 : dev > 9 ? 2 : 1;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * 6, oy = i % 2 ? 1.5 : 0;
    ctx.fillStyle = '#d6c8a8'; ctx.fillRect(ox - 2.6, oy - 3, 5.2, 4.2);
    ctx.fillStyle = '#9a4a32'; ctx.beginPath(); ctx.moveTo(ox - 3.4, oy - 3); ctx.lineTo(ox, oy - 6.2); ctx.lineTo(ox + 3.4, oy - 3); ctx.fill();
    ctx.strokeStyle = 'rgba(30,20,10,0.6)'; ctx.lineWidth = 0.6; ctx.strokeRect(ox - 2.6, oy - 3, 5.2, 4.2);
  }
  ctx.restore();
}
function drawFortIcon(ctx, x, y, s, lvl, occupied) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const c = lvl >= 4 ? '#e6e0d0' : lvl >= 3 ? '#cfc6b0' : lvl >= 2 ? '#b8ad94' : '#8a6a44';
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(1, 2, 8, 2.5, 0, 0, TAU); ctx.fill();
  if (lvl === 1) {
    ctx.fillStyle = c; for (let i = -3; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(i * 2 - 1, 1); ctx.lineTo(i * 2 - 1, -6); ctx.lineTo(i * 2, -8); ctx.lineTo(i * 2 + 1, -6); ctx.lineTo(i * 2 + 1, 1); ctx.fill(); }
  } else {
    ctx.fillStyle = c; ctx.fillRect(-7, -7, 14, 8);
    for (let i = 0; i < 4; i++) ctx.fillRect(-7 + i * 4, -9, 2, 2);
    ctx.fillRect(-3, -13, 6, 6); ctx.fillRect(-3, -15, 2, 2); ctx.fillRect(1, -15, 2, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(3, -7, 4, 8);
    ctx.fillStyle = '#2a2016'; ctx.fillRect(-1.2, -3, 2.4, 4);
  }
  // level pips
  for (let i = 0; i < lvl; i++) { ctx.fillStyle = occupied ? '#e05040' : '#f0d070'; ctx.beginPath(); ctx.arc(-4.5 + i * 3, 4.5, 1.1, 0, TAU); ctx.fill(); }
  ctx.restore();
}
function drawSpireIcon(ctx, x, y, s, lvl, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const pulse = 0.6 + 0.4 * Math.sin(t * 2.2);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * pulse; ctx.drawImage(R.sprites.vglow, -14, -30, 28, 28); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#4a3e62'; ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-1.6, -12 - lvl * 2); ctx.lineTo(1.6, -12 - lvl * 2); ctx.lineTo(3, 2); ctx.fill();
  ctx.fillStyle = '#6a5a8a'; ctx.beginPath(); ctx.moveTo(-3, 2); ctx.lineTo(-1.6, -12 - lvl * 2); ctx.lineTo(0, -12 - lvl * 2); ctx.lineTo(0, 2); ctx.fill();
  ctx.fillStyle = `rgba(220,190,255,${0.75 + 0.25 * pulse})`; ctx.beginPath(); ctx.arc(0, -16 - lvl * 2, 2.6, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawEyrieIcon(ctx, x, y, s, lvl, count) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#6a4a2a'; ctx.beginPath(); ctx.ellipse(0, 0, 9, 4, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b08850'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(0, -0.5, 9, 4, 0, Math.PI, TAU); ctx.stroke();
  ctx.strokeStyle = '#3a2818'; ctx.lineWidth = 0.8; for (let i = -6; i <= 6; i += 3) { ctx.beginPath(); ctx.moveTo(i, -2); ctx.lineTo(i + 2, 2); ctx.stroke(); }
  for (let i = 0; i < count; i++) {
    const ox = (i - (count - 1) / 2) * 6;
    ctx.fillStyle = '#e8b84a'; ctx.beginPath(); ctx.moveTo(ox - 2.5, -1); ctx.lineTo(ox, -6); ctx.lineTo(ox + 2.5, -1); ctx.fill();
  }
  ctx.restore();
}
// a province in revolt: a ragged red banner, a torch, and how many rebels are under arms
function drawRevoltIcon(ctx, x, y, s, men, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const pulse = 0.6 + 0.4 * Math.sin(t * 3.1);
  ctx.fillStyle = `rgba(255,60,30,${0.22 * pulse})`; ctx.beginPath(); ctx.arc(0, -5, 17, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#2a1c10'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-5, 7); ctx.lineTo(-2, -15); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, 7); ctx.lineTo(2, -13); ctx.stroke();
  const wv = Math.sin(t * 4) * 1.4;
  ctx.fillStyle = '#c8261a'; ctx.beginPath(); ctx.moveTo(-2, -15); ctx.quadraticCurveTo(-8, -15 + wv, -15, -13); ctx.lineTo(-11.5, -10); ctx.lineTo(-15, -7); ctx.quadraticCurveTo(-8, -9 - wv, -2.7, -9); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,8,4,0.7)'; ctx.lineWidth = 0.7; ctx.stroke();
  ctx.fillStyle = '#ffa82a'; ctx.beginPath(); ctx.ellipse(2, -16.5, 2.5, 4.2 + Math.sin(t * 9) * 0.8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff0a0'; ctx.beginPath(); ctx.ellipse(2, -15.5, 1.1, 2, 0, 0, TAU); ctx.fill();
  ctx.font = `700 10px ${FONT_T}`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const txt = fmtK(men);
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,8,4,0.9)'; ctx.strokeText(txt, 0, 8); ctx.fillStyle = '#ff9a7a'; ctx.fillText(txt, 0, 8);
  ctx.restore();
}
function drawSiegeRing(ctx, x, y, s, f, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.lineWidth = 3.2 * s; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.beginPath(); ctx.arc(0, -6 * s, 19 * s, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#f0c050'; ctx.lineWidth = 2.2 * s; ctx.beginPath(); ctx.arc(0, -6 * s, 19 * s, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(f, 0, 1)); ctx.stroke();
  const a = t * 2.4; ctx.fillStyle = '#d8d0c0'; ctx.beginPath(); ctx.arc(Math.cos(a) * 19 * s, -6 * s + Math.sin(a) * 19 * s, 2 * s, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawLairIcon(ctx, x, y, s, d, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 3, 13, 4, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4a3c34'; ctx.beginPath(); ctx.moveTo(-13, 3); ctx.quadraticCurveTo(-8, -14, 0, -14); ctx.quadraticCurveTo(8, -14, 13, 3); ctx.fill();
  ctx.fillStyle = '#120c0a'; ctx.beginPath(); ctx.moveTo(-6, 3); ctx.quadraticCurveTo(-5, -8, 0, -8); ctx.quadraticCurveTo(5, -8, 6, 3); ctx.fill();
  ctx.fillStyle = d.colors[3]; ctx.globalAlpha = 0.6 + 0.4 * Math.sin(t * 1.5); ctx.beginPath(); ctx.arc(-2, -2, 1, 0, TAU); ctx.arc(2, -2, 1, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.font = `italic 9px ${FONT_B}`; ctx.fillStyle = '#e8dcc0'; ctx.textAlign = 'left';
  const zz = (t * 0.8) % 1; ctx.globalAlpha = 1 - zz; ctx.fillText('z', 8 + zz * 6, -12 - zz * 8); ctx.globalAlpha = 1;
  ctx.restore();
}
function drawRumorIcon(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.globalAlpha = 0.65 + 0.3 * Math.sin(t * 2);
  ctx.fillStyle = 'rgba(40,10,6,0.75)'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#e06a3a'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#ffb080'; ctx.font = `700 12px ${FONT_T}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 1);
  ctx.restore(); ctx.globalAlpha = 1;
}

/* ------------------------------------------------------------ armies */
function armyPos(a) {
  const p = M.provs[a.prov];
  if (a.next >= 0 && a.need > 0) {
    const q = M.provs[a.next]; const f = clamp((a.prog + R.dayFrac * (S.paused ? 0 : 1)) / a.need, 0, 1);
    const e = edgeBetween(a.prov, a.next); let sea = false;
    let x = lerp(p.x, q.x, f), y = lerp(p.y, q.y, f) + 10;
    if (e && (e.lane || e.strait)) {
      // sail along the sea lane between the two harbours
      const ln = M.lanes.find(l => (l.a === a.prov && l.b === a.next) || (l.b === a.prov && l.a === a.next));
      if (ln) {
        const [hx0, hy0, hx1, hy1] = ln.a === a.prov ? [ln.ax, ln.ay, ln.bx, ln.by] : [ln.bx, ln.by, ln.ax, ln.ay];
        const pts = [[p.x, p.y + 10], [hx0, hy0], [hx1, hy1], [q.x, q.y + 10]];
        const lens = [Math.hypot(hx0 - p.x, hy0 - p.y), Math.hypot(hx1 - hx0, hy1 - hy0), Math.hypot(q.x - hx1, q.y - hy1)];
        let d = f * (lens[0] + lens[1] + lens[2]);
        for (let i = 0; i < 3; i++) { if (d <= lens[i] || i === 2) { const t = lens[i] ? clamp(d / lens[i], 0, 1) : 1; x = lerp(pts[i][0], pts[i + 1][0], t); y = lerp(pts[i][1], pts[i + 1][1], t); sea = i === 1; break; } d -= lens[i]; }
      }
    }
    return [x, y, true, sea];
  }
  return [p.x, p.y + 10, false, false];
}
function armyScreenPositions() {
  // offset stacked armies in the same province
  const groups = new Map(); const out = new Map();
  for (const a of S.armies) {
    const [x, y, moving, sea] = armyPos(a);
    if (moving) { out.set(a.id, [x, y, true, sea]); continue; }
    let g = groups.get(a.prov); if (!g) { g = []; groups.set(a.prov, g); } g.push(a);
  }
  for (const [p, list] of groups) {
    list.forEach((a, i) => { const [x, y] = armyPos(a); out.set(a.id, [x + (i - (list.length - 1) / 2) * 52 / CAM.zoom, y, false, false]); });
  }
  return out;
}
function drawArmies(ctx) {
  const z = CAM.zoom, s = clamp(0.6 + z * 0.3, 0.72, 1.15);
  R.armyHit = [];
  const pos = armyScreenPositions();
  const list = S.armies.filter(a => a.battle < 0 && armyVisible(a)).sort((a, b) => pos.get(a.id)[1] - pos.get(b.id)[1]);
  for (const a of list) {
    const [wx, wy, moving, sea] = pos.get(a.id);
    if (!inView(wx, wy, 80)) continue;
    const [x, y] = w2s(wx, wy);
    const sel = (UI.sel && UI.sel.type === 'army' && UI.sel.id === a.id) || (UI.multi && UI.multi.includes(a.id));
    drawArmyIcon(ctx, x, y, s, a, moving, sel, sea);
    R.armyHit.push({ id: a.id, x, y: y - 14 * s, r: 28 * s });
    // a marching host raises dust; a sailing one leaves a wake
    if (moving && !S.paused && z > 0.7) {
      if (sea) { if (Math.random() < 0.25) addParticle('wake', wx + randf(-14, 6) / z, wy + randf(2, 6) / z, 0, 0, randf(1.2, 1.8), randf(1.5, 2.5) / Math.max(1, z * 0.5)); }
      else if (Math.random() < 0.18) addParticle('dust', wx + randf(-18, 18) / z, wy + randf(0, 6) / z, randf(-4, 4), randf(-3, -1), randf(1.1, 1.8), randf(5, 8) / Math.max(1, z * 0.6));
    }
  }
}
function drawSoldier(ctx, kind, realm, t, bob, step = 0) {
  const dark = shadeHex(realm.color, -0.4), light = shadeHex(realm.color, 0.15);
  ctx.save(); ctx.translate(0, -bob);
  if (kind === 'cav') {
    // legs swing in a gallop while the host is on the move
    ctx.strokeStyle = '#3e2818'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
    ctx.moveTo(-6, -3); ctx.lineTo(-6.2 - step * 2.4, 3 + bob * 0.5); ctx.moveTo(-4.6, -3); ctx.lineTo(-4.6 + step * 2, 3 + bob * 0.5);
    ctx.moveTo(5.6, -3); ctx.lineTo(5.8 + step * 2.4, 3 + bob * 0.5); ctx.moveTo(4.2, -3); ctx.lineTo(4.2 - step * 2, 3 + bob * 0.5); ctx.stroke();
    ctx.fillStyle = '#4e3420'; ctx.beginPath(); ctx.ellipse(0, -5, 8, 4, 0, 0, TAU); ctx.fill();
    ctx.fillRect(6, -11, 3, 7);
    ctx.fillStyle = '#2e1e12'; ctx.beginPath(); ctx.moveTo(8, -11); ctx.lineTo(11, -9); ctx.lineTo(9, -7); ctx.fill();
    ctx.fillStyle = dark; ctx.fillRect(-2.5, -16, 5, 8); ctx.fillStyle = light; ctx.fillRect(-2.5, -16, 5, 3);
    ctx.fillStyle = '#c8ccd2'; ctx.beginPath(); ctx.arc(0, -18.5, 2.8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6a5034'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(3, -10); ctx.lineTo(9, -26); ctx.stroke();
    ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(9, -26); ctx.lineTo(15, -24); ctx.lineTo(8.5, -22); ctx.fill();
  } else if (kind === 'mage') {
    ctx.fillStyle = '#3e2868'; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-1.5, -15); ctx.lineTo(1.5, -15); ctx.lineTo(5, 0); ctx.fill();
    ctx.fillStyle = '#5a3c94'; ctx.beginPath(); ctx.moveTo(-1.5, -15); ctx.lineTo(0, -21); ctx.lineTo(1.5, -15); ctx.fill();
    ctx.fillStyle = '#d8c0a0'; ctx.beginPath(); ctx.arc(0, -16.5, 2.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(6.5, -20); ctx.stroke();
    const g = 0.6 + 0.4 * Math.sin(t * 5);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = g; ctx.drawImage(R.sprites.magic, 1.5, -25.5, 10, 10); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  } else {
    // marching legs stride in turn
    ctx.strokeStyle = '#2a2018'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-1.6 + step * 1.8, bob); ctx.lineTo(-1.4, -5); ctx.moveTo(1.6 - step * 1.8, bob); ctx.lineTo(1.4, -5); ctx.stroke();
    ctx.fillStyle = dark; ctx.fillRect(-3.5, -14, 7, 10); ctx.fillStyle = light; ctx.fillRect(-3.5, -14, 7, 4);
    ctx.fillStyle = '#c8ccd2'; ctx.beginPath(); ctx.arc(0, -16.5, 3, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a8e96'; ctx.fillRect(-3, -17, 6, 1.4);
    ctx.strokeStyle = '#6a5034'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(5, 1); ctx.lineTo(5, -26); ctx.stroke();
    ctx.fillStyle = '#e8e8e8'; ctx.beginPath(); ctx.moveTo(4, -26); ctx.lineTo(5, -30); ctx.lineTo(6, -26); ctx.fill();
    ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(-7.5, -13); ctx.lineTo(-2.5, -13); ctx.lineTo(-2.5, -7); ctx.quadraticCurveTo(-5, -4.5, -7.5, -7); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.fillStyle = realm.her.tinc; ctx.beginPath(); ctx.arc(-5, -9.5, 1.1, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawArmyIcon(ctx, x, y, s, a, moving, sel, sea) {
  const realm = S.realms[a.owner]; const t = R.t;
  const men = armyMen(a), hostile = a.owner !== S.player && atWar(S.player, a.owner);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  if (sel) {
    const pr = 1 + 0.07 * Math.sin(t * 5);
    ctx.strokeStyle = 'rgba(255,215,110,0.95)'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.ellipse(0, 2, 30 * pr, 9 * pr, 0, 0, TAU); ctx.stroke();
  }
  if (sea) {
    // a transport ship carries the host across the sea lane
    const bob = Math.sin(t * 2.5 + a.id) * 1.5;
    ctx.translate(0, bob);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(-4, 4, 26, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#5a3a20'; ctx.beginPath(); ctx.moveTo(-22, -4); ctx.lineTo(20, -4); ctx.quadraticCurveTo(16, 4, 8, 5); ctx.lineTo(-16, 5); ctx.quadraticCurveTo(-21, 2, -22, -4); ctx.fill();
    ctx.fillStyle = '#7a5230'; ctx.fillRect(-20, -6, 38, 2.5);
    ctx.strokeStyle = '#3a2614'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-2, -5); ctx.lineTo(-2, -34); ctx.stroke();
    const sw = Math.sin(t * 2 + a.id) * 1.5;
    ctx.fillStyle = '#efe6d0'; ctx.beginPath(); ctx.moveTo(-1, -32); ctx.quadraticCurveTo(12 + sw, -22, -1, -8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(-3, -32); ctx.quadraticCurveTo(-16 - sw, -21, -3, -9); ctx.closePath(); ctx.fill();
    ctx.drawImage(heraldryCanvas(realm.her, 12, 14), -12, -26, 9, 10.5);
    ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(-2, -34); ctx.lineTo(7, -32); ctx.lineTo(-2, -30); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(2, 2, 24, 7, 0, 0, TAU); ctx.fill();
    const n = men > 30000 ? 5 : men > 14000 ? 4 : 3;
    const kinds = [];
    const hasMage = a.regs.some(r => r.t === 'mage'), cavShare = armyCount(a, 'cav') / Math.max(1, men);
    for (let i = 0; i < n; i++) kinds.push(hasMage && i === n - 1 ? 'mage' : (cavShare > 0.25 && i === 0) || cavShare > 0.6 ? 'cav' : 'inf');
    for (let i = 0; i < n; i++) {
      const ph = t * 9 + i * 1.7, ox = (i - (n - 1) / 2) * 10, bob = moving ? Math.abs(Math.sin(ph)) * 2 : 0;
      ctx.save(); ctx.translate(ox, (i % 2) * 2); drawSoldier(ctx, kinds[i], realm, t + i, bob, moving ? Math.sin(ph) : 0); ctx.restore();
    }
    // standard
    const bx = -(n - 1) * 5 - 12;
    ctx.strokeStyle = '#2a1e14'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(bx, 2); ctx.lineTo(bx, -40); ctx.stroke();
    ctx.fillStyle = '#d8b060'; ctx.beginPath(); ctx.arc(bx, -41, 1.8, 0, TAU); ctx.fill();
    const w1 = Math.sin(t * 4 + a.id) * 2, w2 = Math.sin(t * 4 + a.id + 1.5) * 2;
    ctx.fillStyle = realm.color; ctx.beginPath(); ctx.moveTo(bx, -39); ctx.quadraticCurveTo(bx + 10, -39 + w1, bx + 22, -38 + w2); ctx.lineTo(bx + 22, -25 + w2); ctx.quadraticCurveTo(bx + 10, -26 + w1, bx, -26); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.drawImage(heraldryCanvas(realm.her, 14, 16), bx + 5, -37 + (w1 + w2) / 4, 11, 12.5);
  }
  // plaque
  const txt = fmtK(men);
  ctx.font = `700 12.5px ${FONT_T}`; const tw = Math.max(40, ctx.measureText(txt).width + 30);
  ctx.fillStyle = 'rgba(14,10,7,0.9)'; roundRect(ctx, -tw / 2, 6, tw, 17, 4); ctx.fill();
  ctx.strokeStyle = hostile ? '#ff4a30' : a.owner === S.player ? '#f0c86a' : shadeHex(realm.color, 0.2); ctx.lineWidth = hostile ? 2 : 1.4; roundRect(ctx, -tw / 2, 6, tw, 17, 4); ctx.stroke();
  ctx.drawImage(heraldryCanvas(realm.her, 14, 16), -tw / 2 + 3, 7.5, 12, 14);
  ctx.fillStyle = '#f6ead0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 8, 15);
  const mr = clamp(a.morale / maxMorale(a.owner), 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(-tw / 2 + 2, 24, tw - 4, 4);
  ctx.fillStyle = a.retreat ? '#d05030' : '#74c84e'; ctx.fillRect(-tw / 2 + 2, 24, (tw - 4) * mr, 4);
  if (a.dragons.length) {
    ctx.save(); ctx.translate(tw / 2 + 9, 14); ctx.fillStyle = '#ff9a40'; ctx.beginPath(); ctx.moveTo(-6, 4); ctx.quadraticCurveTo(-2, -8, 7, -7); ctx.lineTo(3, -3); ctx.lineTo(8, 0); ctx.lineTo(2, 1); ctx.quadraticCurveTo(0, 5, -6, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `700 9px ${FONT_T}`; ctx.fillText(a.dragons.length, 0, 10); ctx.restore();
  }
  const P = S.provinces[a.prov];
  if (P.siege && P.siege.armies && P.siege.armies.includes(a.id)) { ctx.fillStyle = '#f0c050'; ctx.font = `700 12px ${FONT_T}`; ctx.fillText('⛬', -tw / 2 - 8, 15); }
  ctx.restore();
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

function drawBattles(ctx) {
  const z = CAM.zoom, s = clamp(0.65 + z * 0.3, 0.78, 1.2), t = R.t;
  R.battleHit = [];
  for (const b of S.battles) {
    const pr = M.provs[b.prov]; if (!inView(pr.x, pr.y, 90) || !visible(b.prov)) continue;
    const [x, y] = w2s(pr.x, pr.y + 8);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    const pulse = 1 + 0.06 * Math.sin(t * 8);
    ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.beginPath(); ctx.ellipse(0, 8, 32, 9, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(R.sprites.glow, -40, -48, 80, 80); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.scale(pulse * 1.35, pulse * 1.35);
    for (const sgn of [-1, 1]) {
      ctx.save(); ctx.rotate(sgn * 0.75);
      ctx.fillStyle = '#dfe3e8'; ctx.beginPath(); ctx.moveTo(-1.8, 6); ctx.lineTo(-1.8, -16); ctx.lineTo(0, -20); ctx.lineTo(1.8, -16); ctx.lineTo(1.8, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.fillStyle = '#9a7a30'; ctx.fillRect(-5, 6, 10, 2.2); ctx.fillStyle = '#4a3020'; ctx.fillRect(-1.2, 8, 2.4, 6);
      ctx.restore();
    }
    ctx.restore();
    // volleys of arrows arcing over the field from both sides
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.strokeStyle = 'rgba(34,24,16,0.85)'; ctx.lineWidth = 1.1; ctx.lineCap = 'round'; ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const dir = k % 2 ? 1 : -1, ph = (t * 0.9 + k * 0.23 + b.id * 0.13) % 1;
      const ax = dir * (-50 + 100 * ph), ay = -Math.sin(ph * Math.PI) * 30 - 6 + (k % 3) * 3, dx = dir * 100, dy = -Math.cos(ph * Math.PI) * 30 * Math.PI, l = Math.hypot(dx, dy);
      ctx.moveTo(ax - dx / l * 3.6, ay - dy / l * 3.6); ctx.lineTo(ax + dx / l * 3.6, ay + dy / l * 3.6);
    }
    ctx.stroke(); ctx.restore();
    if (!S.paused && Math.random() < 0.3) addParticle('dust', pr.x + randf(-20, 20), pr.y + randf(0, 16), randf(-7, 7), randf(-5, -1), randf(1.5, 2.6), randf(6, 10));
    const sides = b.sides.map(sd => sd.armies.reduce((m, id) => { const a = armyById(id); return m + (a ? armyMen(a) : 0); }, 0));
    ctx.font = `700 ${12 * s}px ${FONT_T}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    b.sides.forEach((sd, i) => {
      const rc = S.realms[sd.realms[0]];
      const ox = (i ? 1 : -1) * 48 * s, txt = fmtK(sides[i]) + (sd.dragons.length ? ' 🜂' : '');
      const w = 56 * s, h = 18 * s;
      ctx.fillStyle = 'rgba(14,10,7,0.9)'; roundRect(ctx, x + ox - w / 2, y - 2 * s, w, h, 4); ctx.fill();
      ctx.strokeStyle = rc ? rc.color : '#ff6a2a'; ctx.lineWidth = 2; roundRect(ctx, x + ox - w / 2, y - 2 * s, w, h, 4); ctx.stroke();
      if (rc) ctx.drawImage(heraldryCanvas(rc.her, 14, 16), x + ox - w / 2 + 3 * s, y, 11 * s, 13 * s);
      ctx.fillStyle = '#f6ead0'; ctx.fillText(txt, x + ox + 6 * s, y + 7 * s);
    });
    R.battleHit.push({ id: b.id, x, y: y - 6, r: 34 * s });
    if (Math.random() < 0.35) addParticle('spark', pr.x + randf(-12, 12), pr.y + randf(-6, 12), randf(-24, 24), randf(-34, 5), 0.4, 3);
    if (Math.random() < 0.1) addParticle('smoke', pr.x + randf(-16, 16), pr.y + randf(-4, 14), randf(-3, 3), -6, 2.5, 12);
  }
}

/* ------------------------------------------------------------ dragons */
function dragonPos(d) {
  const f = S.paused ? R.dayFrac : R.dayFrac;
  let x = lerp(d.px, d.x, f), y = lerp(d.py, d.y, f);
  let ang = Math.atan2(d.y - d.py, d.x - d.px), hover = false;
  const st = d.state;
  if (st === 'army' && d.army >= 0) { const a = S.armies.find(q => q.id === d.army); if (a) { const p = armyPos(a); x = p[0]; y = p[1] - 12; } }
  if (st === 'idle' || st === 'scorch' || st === 'battle' || st === 'siege' || st === 'raid' || st === 'army' || st === 'hunt') {
    hover = true;
    const r = st === 'army' ? 16 : 24 + (d.id % 3) * 5, dir = d.id % 2 ? 1 : -1;
    const a = R.t * (st === 'battle' || st === 'raid' || st === 'scorch' ? 1.4 : 0.55) * dir + d.id * 1.7;
    x += Math.cos(a) * r; y += Math.sin(a) * r * 0.65;
    ang = a + dir * Math.PI / 2;
  } else if (Math.hypot(d.x - d.px, d.y - d.py) < 0.01 && d.dest >= 0) {
    ang = Math.atan2(M.provs[d.dest].y - y, M.provs[d.dest].x - x);
  }
  return { x, y, ang, hover };
}
// wingbeats: a flying dragon beats, then glides a while on spread wings; a circling one flaps slowly
function dragonFlap(d, t) {
  if (d.state !== 'flying' && d.state !== 'returning') return 0.7 + 0.3 * Math.cos(t * 3 + d.id);
  const cyc = (t * 0.16 + d.id * 0.37) % 1, g = smoothstep(0.55, 0.63, cyc) * (1 - smoothstep(0.94, 1, cyc));
  return lerp(0.55 + 0.45 * Math.cos(t * 7 + d.id), 0.93 + 0.05 * Math.sin(t * 1.8 + d.id), g);
}
function dragonSize(d) { const c = dragonClass(d); return { hatchling: 34, young: 52, adult: 68, elder: 82, ancient: 96 }[c]; }

function drawDragons(ctx) {
  const z = CAM.zoom, t = R.t;
  R.dragonHit = []; R._plates = [];
  const vis = [];
  for (const d of S.dragons) {
    if (d.state === 'dead' || d.state === 'eyrie' || d.state === 'lair' || d.state === 'egg') continue;
    if (!dragonVisible(d)) continue;
    const p = dragonPos(d);
    if (d._ang == null) d._ang = p.ang;
    d._ang = angleLerp(d._ang, p.ang, 0.12);
    if (!inView(p.x, p.y, 120)) continue;
    vis.push([d, p]);
  }
  const sz = clamp(0.5 + z * 0.55, 0.55, 1.6);
  for (const [d, p] of vis) { // shadows and the ownership ring on the ground beneath
    const [sx, sy] = w2s(p.x, p.y); const size = dragonSize(d) * sz;
    const flap = dragonFlap(d, t);
    const col = d.owner === WILD ? '#ff3a1a' : S.realms[d.owner].color;
    const gx = sx + 26 * sz, gy = sy + 36 * sz, pr = 1 + 0.05 * Math.sin(t * 3 + d.id);
    ctx.fillStyle = rgba(col, 0.16); ctx.beginPath(); ctx.ellipse(gx, gy, size * 0.5 * pr, size * 0.22 * pr, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = 2.6; ctx.setLineDash(d.owner === WILD ? [6, 4] : []); ctx.stroke(); ctx.setLineDash([]);
    drawDragon(ctx, gx, gy, d._ang, size, d.colors, flap, { shadow: true, phase: t * 3 + d.id });
  }
  for (const [d, p] of vis) {
    const [sx, sy] = w2s(p.x, p.y); const size = dragonSize(d) * sz;
    const flap = dragonFlap(d, t);
    const sel = (UI.sel && UI.sel.type === 'dragon' && UI.sel.id === d.id) || (UI.multiD && UI.multiD.includes(d.id));
    if (d.owner === WILD) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.15 * Math.sin(t * 3); ctx.drawImage(R.sprites.glow, sx - size, sy - size, size * 2, size * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (sel) { ctx.strokeStyle = 'rgba(255,215,110,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, size * 0.62 + Math.sin(t * 5) * 2, 0, TAU); ctx.stroke(); }
    const rr = S.realms[d.owner];
    const rider = d.rider >= 0 && rr ? rr.color : null;
    drawDragon(ctx, sx, sy, d._ang, size, d.colors, flap, { phase: t * 3 + d.id, rider, tinc: rr ? rr.her.tinc : null, banner: rr && d.rider < 0 ? rr.color : null });
    R.dragonHit.push({ id: d.id, x: sx, y: sy, r: size * 0.45 });
    drawDragonPlate(ctx, d, sx, sy + size * 0.42 + 6, z, sel);
    // breath
    const breathing = d.state === 'scorch' || d.state === 'raid' || (d.state === 'battle' && Math.sin(t * 1.7 + d.id) > 0.2) || (d.state === 'siege' && Math.sin(t * 1.3 + d.id) > 0.5);
    if (breathing && Math.random() < 0.85) {
      const hx = p.x + Math.cos(d._ang) * dragonSize(d) * 0.42 / z * sz, hy = p.y + Math.sin(d._ang) * dragonSize(d) * 0.42 / z * sz;
      const ba = d._ang + (d.state === 'battle' || d.state === 'raid' || d.state === 'scorch' ? (d.id % 2 ? 1 : -1) * 0.9 : 0);
      for (let k = 0; k < 2; k++) addParticle(d.key === 'hrimfang' ? 'frost' : 'fire', hx, hy, Math.cos(ba + randf(-0.25, 0.25)) * randf(50, 90), Math.sin(ba + randf(-0.25, 0.25)) * randf(50, 90), randf(0.35, 0.6), randf(4, 7));
    }
  }
}

function drawDragonPlate(ctx, d, x, y, z, sel) {
  const wild = d.owner === WILD, r = S.realms[d.owner];
  const col = wild ? '#e0401c' : r.color;
  if (z < 0.5 && !sel) {
    // zoomed far out: just the shield (or a red mark for wild beasts)
    if (wild) { ctx.fillStyle = '#e0401c'; ctx.beginPath(); ctx.arc(x, y + 4, 4, 0, TAU); ctx.fill(); }
    else ctx.drawImage(heraldryCanvas(r.her, 14, 16), x - 7, y - 2, 14, 16);
    return;
  }
  const name = d.name + (wild ? ' · wild' : '');
  ctx.font = `700 11.5px ${FONT_T}`; const w = ctx.measureText(name).width + (wild ? 14 : 28), h = 17;
  // keep plates of dragons circling together from piling on top of each other
  const placed = R._plates || (R._plates = []);
  for (let k = 0; k < 6; k++) { if (!placed.some(q => Math.abs(q.x - x) < (q.w + w) / 2 + 2 && Math.abs(q.y - y) < h + 6)) break; y += h + 7; }
  placed.push({ x, y, w });
  ctx.fillStyle = wild ? 'rgba(60,8,4,0.9)' : 'rgba(14,10,7,0.88)'; roundRect(ctx, x - w / 2, y, w, h, 4); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = sel ? 2.4 : 1.6; roundRect(ctx, x - w / 2, y, w, h, 4); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (!wild) { ctx.drawImage(heraldryCanvas(r.her, 14, 16), x - w / 2 + 3, y + 1.5, 12, 14); ctx.fillStyle = '#f6ead0'; ctx.fillText(name, x + 7, y + h / 2 + 0.5); }
  else { ctx.fillStyle = '#ffb090'; ctx.fillText(name, x, y + h / 2 + 0.5); }
  // health bar
  const hp = clamp(d.hp / dragonMaxHp(d), 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(x - w / 2 + 3, y + h + 1, w - 6, 3);
  ctx.fillStyle = hp > 0.5 ? '#e07a3a' : '#c02a1a'; ctx.fillRect(x - w / 2 + 3, y + h + 1, (w - 6) * hp, 3);
}
function drawDragon(ctx, x, y, ang, size, colors, flap, opts = {}) {
  const sc = size / 100;
  const [cb, cw, cbel, ceye] = colors;
  const sh = !!opts.shadow;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(sc, sc);
  const f = clamp(flap, 0.15, 1), fx = (1 - f) * 8;
  const ph = opts.phase || 0;
  const fillC = c => (sh ? 'rgba(0,0,0,0.22)' : c);
  // wings
  for (const S2 of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(8, 5 * S2);
    ctx.quadraticCurveTo(2, 22 * S2 * f, 14 + fx, 34 * S2 * f);
    ctx.quadraticCurveTo(0, 52 * S2 * f, -10 + fx, 66 * S2 * f);
    ctx.quadraticCurveTo(-12, 52 * S2 * f, -24 + fx * 0.5, 58 * S2 * f);
    ctx.quadraticCurveTo(-24, 42 * S2 * f, -35, 45 * S2 * f);
    ctx.quadraticCurveTo(-27, 28 * S2 * f, -34, 25 * S2 * f);
    ctx.quadraticCurveTo(-22, 14 * S2, -16, 5 * S2);
    ctx.closePath();
    if (sh) { ctx.fillStyle = fillC(); ctx.fill(); continue; }
    const g = ctx.createLinearGradient(0, 0, 0, 60 * S2 * f);
    g.addColorStop(0, shadeHex(cw, -0.15)); g.addColorStop(1, shadeHex(cw, 0.12));
    ctx.fillStyle = g; ctx.globalAlpha = 0.95; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = shadeHex(cb, -0.35); ctx.lineWidth = 1.2; ctx.stroke();
    // bones
    ctx.strokeStyle = shadeHex(cb, -0.2); ctx.lineCap = 'round';
    ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(8, 5 * S2); ctx.quadraticCurveTo(2, 22 * S2 * f, 14 + fx, 34 * S2 * f); ctx.stroke();
    ctx.lineWidth = 1.3; ctx.beginPath();
    for (const tip of [[-10 + fx, 66], [-24 + fx * 0.5, 58], [-35, 45], [-34, 25]]) { ctx.moveTo(14 + fx, 34 * S2 * f); ctx.lineTo(tip[0], tip[1] * S2 * f); }
    ctx.stroke();
  }
  // tail
  const N = 14, up = [], dn = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, tx = -14 - t * 50, ty = Math.sin(ph - t * 3.2) * 7 * t;
    const t2 = Math.min(1, t + 0.05), ty2 = Math.sin(ph - t2 * 3.2) * 7 * t2;
    const dxs = -2.5, dys = ty2 - ty, l = Math.hypot(dxs, dys) || 1, nx = -dys / l, ny = dxs / l;
    const w = 6.5 * (1 - t) + 0.9;
    up.push(tx + nx * w, ty + ny * w); dn.push(tx - nx * w, ty - ny * w);
  }
  ctx.beginPath(); ctx.moveTo(up[0], up[1]);
  for (let i = 2; i < up.length; i += 2) ctx.lineTo(up[i], up[i + 1]);
  for (let i = dn.length - 2; i >= 0; i -= 2) ctx.lineTo(dn[i], dn[i + 1]);
  ctx.closePath(); ctx.fillStyle = fillC(shadeHex(cb, -0.08)); ctx.fill();
  const tipx = -64, tipy = Math.sin(ph - 3.2) * 7;
  ctx.beginPath(); ctx.moveTo(tipx + 3, tipy); ctx.lineTo(tipx - 4, tipy - 5); ctx.lineTo(tipx - 9, tipy); ctx.lineTo(tipx - 4, tipy + 5); ctx.closePath(); ctx.fillStyle = fillC(shadeHex(cb, -0.25)); ctx.fill();
  // body
  ctx.beginPath(); ctx.moveTo(20, 0); ctx.bezierCurveTo(16, -11, -6, -11.5, -17, -5); ctx.quadraticCurveTo(-22, 0, -17, 5); ctx.bezierCurveTo(-6, 11.5, 16, 11, 20, 0);
  if (sh) { ctx.fillStyle = fillC(); ctx.fill(); }
  else { const g = ctx.createLinearGradient(0, -11, 0, 11); g.addColorStop(0, shadeHex(cb, 0.25)); g.addColorStop(0.5, cb); g.addColorStop(1, shadeHex(cb, -0.4)); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = shadeHex(cb, -0.5); ctx.lineWidth = 0.8; ctx.stroke(); }
  // neck + head
  const nk = Math.sin(ph * 0.5) * 1.5;
  ctx.beginPath(); ctx.moveTo(15, -4.5); ctx.quadraticCurveTo(24, -3 + nk, 32, -2.6 + nk); ctx.lineTo(32, 2.6 + nk); ctx.quadraticCurveTo(24, 3 + nk, 15, 4.5); ctx.closePath();
  ctx.fillStyle = fillC(cb); ctx.fill();
  ctx.beginPath(); ctx.moveTo(47, nk); ctx.lineTo(39, -4.2 + nk); ctx.lineTo(31, -5 + nk); ctx.lineTo(28.5, nk); ctx.lineTo(31, 5 + nk); ctx.lineTo(39, 4.2 + nk); ctx.closePath();
  ctx.fillStyle = fillC(shadeHex(cb, 0.08)); ctx.fill();
  if (!sh) {
    ctx.strokeStyle = shadeHex(cb, -0.5); ctx.lineWidth = 0.7; ctx.stroke();
    ctx.strokeStyle = shadeHex(cbel, -0.1); ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(33, -3.6 + nk); ctx.lineTo(25, -8.5 + nk); ctx.moveTo(33, 3.6 + nk); ctx.lineTo(25, 8.5 + nk); ctx.stroke();
    ctx.fillStyle = ceye; ctx.beginPath(); ctx.arc(38, -2.5 + nk, 1.3, 0, TAU); ctx.arc(38, 2.5 + nk, 1.3, 0, TAU); ctx.fill();
    // spine ridges
    ctx.fillStyle = shadeHex(cbel, -0.05);
    for (let i = 0; i < 9; i++) { const sx = 22 - i * 5.5, sy = i > 5 ? Math.sin(ph - ((i - 5) / 9) * 3.2) * 2 : 0; ctx.beginPath(); ctx.moveTo(sx + 2, sy); ctx.lineTo(sx - 1.5, sy - 1.6); ctx.lineTo(sx - 1.5, sy + 1.6); ctx.closePath(); ctx.fill(); }
    if (opts.rider) {
      // the rider's pennant streams behind in the colours of the realm
      const w1 = Math.sin(ph * 2.2) * 3, w2 = Math.sin(ph * 2.2 + 1.4) * 4;
      ctx.strokeStyle = '#3a2a1a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(11, 2); ctx.lineTo(-4, -9); ctx.stroke();
      ctx.fillStyle = opts.rider; ctx.beginPath(); ctx.moveTo(-4, -9);
      ctx.quadraticCurveTo(-16, -12 + w1, -30, -9 + w2); ctx.lineTo(-24, -6 + w2 * 0.8); ctx.lineTo(-31, -3 + w2);
      ctx.quadraticCurveTo(-16, -5 + w1, -4, -3); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 0.6; ctx.stroke();
      if (opts.tinc) { ctx.strokeStyle = opts.tinc; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-6, -6); ctx.quadraticCurveTo(-16, -8.5 + w1, -26, -6 + w2); ctx.stroke(); }
      ctx.fillStyle = '#2a2018'; ctx.beginPath(); ctx.arc(9, 0, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = opts.rider; ctx.beginPath(); ctx.moveTo(8, -3.4); ctx.lineTo(1, -5.5); ctx.lineTo(1, 5.5); ctx.lineTo(8, 3.4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d8c0a0'; ctx.beginPath(); ctx.arc(10.5, 0, 1.8, 0, TAU); ctx.fill();
    } else if (opts.banner) {
      // an unridden dragon of a realm wears its colours as a collar
      ctx.strokeStyle = opts.banner; ctx.lineWidth = 3.2; ctx.beginPath(); ctx.moveTo(22, -5.5); ctx.lineTo(22, 5.5); ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------ particles */
function addParticle(type, x, y, vx, vy, life, size) {
  if (R.particles.length > 2400) return;
  R.particles.push({ type, x, y, vx, vy, life, max: life, size });
}
function emitAmbient(dt) {
  if (!S) return;
  // the Maw breathes embers
  const n = Math.random() < dt * 22 ? 1 : 0;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * MAW.r; addParticle('ember', MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r, randf(-4, 4), randf(-16, -6), randf(1.5, 3), randf(1.5, 3)); }
  if (Math.random() < dt * 1.6) { const a = Math.random() * TAU, r = Math.random() * 80; addParticle('smoke', MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r, randf(2, 6), randf(-6, -3), 5, randf(14, 24)); }
  // volcanoes
  for (const pk of DESIGN.peaks) if (pk[4] && Math.random() < dt * 1.2) addParticle('smoke', pk[0], pk[1] - 14, randf(4, 9), randf(-9, -5), 6, randf(8, 14));
  // steam rising off the Ashen Sea
  if (Math.random() < dt * 4) { const a = Math.random() * TAU, r = MAW.r + Math.random() * (MAW.sea - MAW.r - 20); addParticle('steam', MAW.x + Math.cos(a) * r, MAW.y + Math.sin(a) * r, randf(2, 6), randf(-5, -2), randf(4, 7), randf(16, 30)); }
  // burning & devastated provinces
  for (let p = 0; p < M.P; p++) {
    const P = S.provinces[p]; if (P.devastation < 25 && !P.burning) continue;
    const pr = M.provs[p];
    const rate = (P.burning ? 18 : 0) + P.devastation / 60;
    let n = Math.floor(dt * rate) + (Math.random() < (dt * rate) % 1 ? 1 : 0);
    while (n-- > 0) {
      const x = randf(pr.x0, pr.x1), y = randf(pr.y0, pr.y1); if (provAt(x, y) !== p) continue;
      if (P.burning && visible(p)) {
        addParticle('blaze', x, y, randf(-2, 2), randf(-6, -2), randf(1.2, 2.2), randf(9, 16));
        addParticle('fire', x, y, randf(-3, 3), randf(-12, -5), randf(0.6, 1.2), randf(4, 8));
        addParticle('ember', x, y, randf(-6, 6), randf(-24, -10), 1.6, 2.2);
      }
      addParticle('smoke', x, y, randf(2, 6), randf(-8, -3), randf(3, 6), randf(12, 22));
    }
  }
}
function updateParticles(dt) {
  const P = R.particles;
  for (let i = P.length - 1; i >= 0; i--) {
    const p = P[i]; p.life -= dt; if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.type === 'fire' || p.type === 'frost') { p.vx *= 0.93; p.vy *= 0.93; }
    if (p.type === 'smoke' || p.type === 'steam') { p.vx *= 0.99; p.size += dt * 6; }
    else if (p.type === 'dust') { p.vx *= 0.96; p.vy *= 0.96; p.size += dt * 4; }
    else if (p.type === 'wake') p.size += dt * 2.5;
  }
}
const GROUND_PARTICLES = new Set(['smoke', 'steam', 'dust', 'wake']);
function drawParticles(ctx, layer) {
  const S_ = R.sprites;
  for (const p of R.particles) {
    const top = !GROUND_PARTICLES.has(p.type);
    if ((layer === 1) !== top) continue;
    const a = p.life / p.max; let spr, alpha, sz = p.size;
    switch (p.type) {
      case 'fire': spr = S_.fire; alpha = a; sz = p.size * (1.4 - a * 0.6); break;
      case 'blaze': spr = S_.glow; alpha = Math.sin(a * Math.PI) * 0.55; sz = p.size * (1.2 - a * 0.3); break;
      case 'frost': spr = S_.frost; alpha = a; sz = p.size * (1.4 - a * 0.6); break;
      case 'ember': spr = S_.ember; alpha = a; break;
      case 'spark': spr = S_.spark; alpha = a; break;
      case 'magic': spr = S_.magic; alpha = a; break;
      case 'steam': spr = S_.steam; alpha = Math.sin(a * Math.PI) * 0.35; break;
      case 'dust': spr = S_.dust; alpha = Math.sin(a * Math.PI) * 0.7; break;
      case 'wake': spr = S_.flake; alpha = a * 0.5; break;
      default: spr = S_.smoke; alpha = a * 0.8; break;
    }
    ctx.globalAlpha = alpha; if (top) ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(spr, p.x - sz, p.y - sz, sz * 2, sz * 2);
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
  // magic bolts (stored as transient lines)
  if (layer === 1 && R.bolts) {
    for (let i = R.bolts.length - 1; i >= 0; i--) {
      const b = R.bolts[i]; if (!R.wrapPass) b.life -= 1 / 60; if (b.life <= 0) { R.bolts.splice(i, 1); continue; } // ages once a frame, however many copies are painted
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = b.life / b.max;
      ctx.strokeStyle = b.col; ctx.lineWidth = 2 / CAM.zoom; ctx.beginPath(); ctx.moveTo(b.x0, b.y0);
      const segs = 6; for (let k = 1; k <= segs; k++) { const tt = k / segs; ctx.lineTo(lerp(b.x0, b.x1, tt) + (k < segs ? randf(-5, 5) : 0), lerp(b.y0, b.y1, tt) + (k < segs ? randf(-5, 5) : 0)); }
      ctx.stroke(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }
  }
}
function addBolt(x0, y0, x1, y1, col) { (R.bolts = R.bolts || []).push({ x0, y0, x1, y1, col: col || 'rgba(200,160,255,1)', life: 0.35, max: 0.35 }); }


/* ------------------------------------------------------------ minimap */
function updateMinimap() {
  R.miniDirty = false;
  const c = document.getElementById('minimap'); if (!c) return;
  if (!R.miniBase) { R.miniBase = document.createElement('canvas'); }
  const w = c.width, h = c.height; R.miniBase.width = w; R.miniBase.height = h;
  const x = R.miniBase.getContext('2d');
  x.drawImage(R.terrain, 0, 0, w, h);
  if (R.mode !== 'terrain') { x.globalAlpha = 0.6; x.drawImage(R.pol, 0, 0, w, h); x.globalAlpha = 1; }
  if (R.fog && S && S.player >= 0 && UI.screen === 'game') { if (R.fogDirty) bakeFog(); x.globalAlpha = 0.75; x.drawImage(R.fog, 0, 0, w, h); x.globalAlpha = 1; }
}
function drawMinimap() {
  const c = document.getElementById('minimap'); if (!c || !R.miniBase) return;
  const x = c.getContext('2d'); x.drawImage(R.miniBase, 0, 0);
  const sx = c.width / MAP_W, sy = c.height / MAP_H;
  // the view frame; where it runs over an edge of the world, the rest of it shows at the other edge
  const hw = R.cw / 2 / CAM.zoom, hh = R.ch / 2 / CAM.zoom, x0 = CAM.x - hw, y0 = CAM.y - hh;
  x.strokeStyle = '#f0d890'; x.lineWidth = 1.5;
  for (const k of [-1, 0, 1]) if (x0 + k * MAP_W < MAP_W && x0 + 2 * hw + k * MAP_W > 0) x.strokeRect((x0 + k * MAP_W) * sx, y0 * sy, 2 * hw * sx, 2 * hh * sy);
  for (const d of S.dragons) { if (d.state === 'dead' || d.state === 'eyrie' || d.state === 'lair' || !dragonVisible(d)) continue; x.fillStyle = d.owner === WILD ? '#ff5020' : S.realms[d.owner].color; x.strokeStyle = '#000'; x.lineWidth = 1; x.beginPath(); x.arc(d.x * sx, d.y * sy, 2.6, 0, TAU); x.fill(); x.stroke(); }
  for (const a of S.armies) { if (!armyVisible(a)) continue; const [ax, ay] = armyPos(a); const own = a.owner === S.player; x.fillStyle = own ? '#ffe08a' : S.realms[a.owner].color; x.fillRect(ax * sx - (own ? 2 : 1.5), ay * sy - (own ? 2 : 1.5), own ? 4 : 3, own ? 4 : 3); }
  for (const b of S.battles) { if (!visible(b.prov)) continue; const p = M.provs[b.prov]; x.fillStyle = '#fff'; x.beginPath(); x.arc(p.x * sx, p.y * sy, 2.5, 0, TAU); x.fill(); }
}
