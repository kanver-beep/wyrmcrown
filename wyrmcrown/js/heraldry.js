'use strict';
/* =====================================================================
   WYRMCROWN — procedural heraldry (shields drawn on canvas)
   ===================================================================== */

function shieldPath(ctx, x, y, w, h) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h * 0.48);
  ctx.bezierCurveTo(x + w, y + h * 0.78, x + w * 0.72, y + h * 0.9, x + w / 2, y + h);
  ctx.bezierCurveTo(x + w * 0.28, y + h * 0.9, x, y + h * 0.78, x, y + h * 0.48);
  ctx.closePath();
}

function drawCharge(ctx, type, cx, cy, s, col) {
  ctx.save();
  ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const P = pts => { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fill(); };
  switch (type) {
    case 'dragon': {
      // rampant dragon, simplified heraldic silhouette (unit box ~ -1..1)
      P([-0.15, 0.85, -0.05, 0.35, -0.35, 0.1, -0.55, -0.35, -0.3, -0.15, -0.25, -0.45, -0.05, -0.2, 0.05, -0.55, 0.25, -0.75, 0.45, -0.7, 0.35, -0.55, 0.5, -0.45, 0.28, -0.42, 0.18, -0.15, 0.4, 0.05, 0.25, 0.3, 0.35, 0.6, 0.15, 0.85]);
      // wing
      P([0.05, -0.2, 0.75, -0.85, 0.65, -0.45, 0.85, -0.4, 0.6, -0.1, 0.75, 0.0, 0.35, 0.05]);
      // tail
      ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(-0.1, 0.8); ctx.quadraticCurveTo(-0.7, 0.8, -0.65, 0.35); ctx.stroke();
      P([-0.65, 0.2, -0.78, 0.38, -0.55, 0.38]);
      break;
    }
    case 'tower':
      P([-0.42, 0.85, -0.42, -0.35, 0.42, -0.35, 0.42, 0.85]);
      P([-0.55, -0.35, -0.55, -0.7, -0.35, -0.7, -0.35, -0.5, -0.1, -0.5, -0.1, -0.7, 0.1, -0.7, 0.1, -0.5, 0.35, -0.5, 0.35, -0.7, 0.55, -0.7, 0.55, -0.35]);
      ctx.globalCompositeOperation = 'destination-out';
      P([-0.14, 0.85, -0.14, 0.45, 0, 0.3, 0.14, 0.45, 0.14, 0.85]);
      P([-0.08, -0.1, 0.08, -0.1, 0.08, 0.12, -0.08, 0.12]);
      break;
    case 'sun': {
      ctx.beginPath(); ctx.arc(0, 0, 0.36, 0, TAU); ctx.fill();
      for (let i = 0; i < 12; i++) { const a = i * TAU / 12, b = a + 0.13; const r1 = 0.44, r2 = i % 2 ? 0.72 : 0.86; P([Math.cos(a - 0.13) * r1, Math.sin(a - 0.13) * r1, Math.cos(a) * r2, Math.sin(a) * r2, Math.cos(b) * r1, Math.sin(b) * r1]); }
      break;
    }
    case 'star': {
      const pts = []; for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + i * TAU / 16; const r = i % 2 ? 0.26 : (i % 4 === 0 ? 0.85 : 0.5); pts.push(Math.cos(a) * r, Math.sin(a) * r); } P(pts);
      break;
    }
    case 'tree':
      P([-0.09, 0.85, -0.09, 0.3, 0.09, 0.3, 0.09, 0.85]);
      ctx.beginPath(); ctx.arc(0, -0.25, 0.48, 0, TAU); ctx.arc(-0.38, 0.05, 0.3, 0, TAU); ctx.arc(0.38, 0.05, 0.3, 0, TAU); ctx.fill();
      P([-0.55, 0.85, 0.55, 0.85, 0.35, 0.72, -0.35, 0.72]);
      break;
    case 'crescent':
      ctx.beginPath(); ctx.arc(0, 0, 0.7, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0.25, -0.15, 0.58, 0, TAU); ctx.fill();
      break;
    case 'flame':
      ctx.beginPath(); ctx.moveTo(0, 0.85); ctx.bezierCurveTo(-0.7, 0.75, -0.6, 0.0, -0.2, -0.3); ctx.bezierCurveTo(-0.25, 0.05, -0.05, 0.1, 0.0, -0.1);
      ctx.bezierCurveTo(-0.1, -0.5, 0.1, -0.7, 0.05, -0.9); ctx.bezierCurveTo(0.45, -0.55, 0.65, -0.1, 0.45, 0.2); ctx.bezierCurveTo(0.6, 0.15, 0.62, 0.0, 0.6, -0.1);
      ctx.bezierCurveTo(0.85, 0.35, 0.6, 0.8, 0, 0.85); ctx.fill();
      break;
    case 'wave':
      ctx.lineWidth = 0.16;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const x = -0.75 + i * 0.075; const y = k * 0.38 + Math.sin(i * 0.95) * 0.12; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke(); }
      break;
    case 'mountain':
      P([-0.85, 0.65, -0.25, -0.55, 0.05, -0.05, 0.3, -0.45, 0.85, 0.65]);
      ctx.globalCompositeOperation = 'destination-out'; P([-0.25, -0.55, -0.38, -0.3, -0.25, -0.38, -0.12, -0.3]);
      break;
    case 'eye':
      ctx.beginPath(); ctx.moveTo(-0.85, 0); ctx.quadraticCurveTo(0, -0.75, 0.85, 0); ctx.quadraticCurveTo(0, 0.75, -0.85, 0); ctx.fill();
      ctx.globalCompositeOperation = 'destination-out'; ctx.beginPath(); ctx.arc(0, 0, 0.3, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'source-over'; ctx.beginPath(); ctx.arc(0, 0, 0.15, 0, TAU); ctx.fill();
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.35; ctx.lineWidth = 0.07; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.45 - 0.05); ctx.lineTo(Math.cos(a) * 0.78, Math.sin(a) * 0.72 - 0.05); ctx.stroke(); }
      break;
    case 'crown':
      P([-0.7, 0.4, -0.75, -0.45, -0.38, -0.05, 0, -0.6, 0.38, -0.05, 0.75, -0.45, 0.7, 0.4]);
      P([-0.72, 0.5, 0.72, 0.5, 0.72, 0.68, -0.72, 0.68]);
      break;
    case 'hammer':
      P([-0.08, 0.85, -0.08, -0.25, 0.08, -0.25, 0.08, 0.85]);
      P([-0.6, -0.25, -0.6, -0.7, 0.6, -0.7, 0.6, -0.25]);
      break;
    case 'serpent':
      ctx.lineWidth = 0.2; ctx.beginPath(); ctx.moveTo(-0.5, 0.75); ctx.bezierCurveTo(0.6, 0.75, 0.6, 0.2, 0, 0.15); ctx.bezierCurveTo(-0.6, 0.1, -0.6, -0.45, 0.1, -0.45); ctx.stroke();
      P([0.05, -0.62, 0.45, -0.5, 0.05, -0.3]);
      break;
    case 'key':
      ctx.lineWidth = 0.16; ctx.beginPath(); ctx.arc(0, -0.45, 0.28, 0, TAU); ctx.stroke();
      P([-0.07, -0.18, 0.07, -0.18, 0.07, 0.85, -0.07, 0.85]);
      P([0.07, 0.5, 0.35, 0.5, 0.35, 0.62, 0.07, 0.62]); P([0.07, 0.7, 0.28, 0.7, 0.28, 0.82, 0.07, 0.82]);
      break;
    case 'lantern':
      P([-0.35, -0.45, 0.35, -0.45, 0.45, 0.55, -0.45, 0.55]);
      P([-0.2, -0.45, -0.2, -0.62, 0.2, -0.62, 0.2, -0.45]);
      ctx.lineWidth = 0.08; ctx.beginPath(); ctx.arc(0, -0.72, 0.13, 0, TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'destination-out'; P([-0.2, -0.28, 0.2, -0.28, 0.26, 0.4, -0.26, 0.4]);
      ctx.globalCompositeOperation = 'source-over'; ctx.beginPath(); ctx.moveTo(0, 0.32); ctx.quadraticCurveTo(-0.16, 0.1, 0, -0.18); ctx.quadraticCurveTo(0.16, 0.1, 0, 0.32); ctx.fill();
      break;
    case 'bolt':
      P([0.15, -0.9, -0.45, 0.1, -0.05, 0.1, -0.2, 0.9, 0.45, -0.15, 0.05, -0.15, 0.25, -0.9]);
      break;
    default:
      ctx.beginPath(); ctx.arc(0, 0, 0.5, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawHeraldry(ctx, her, x, y, w, h, opts = {}) {
  ctx.save();
  shieldPath(ctx, x, y, w, h);
  ctx.save(); ctx.clip();
  ctx.fillStyle = her.field; ctx.fillRect(x, y, w, h);
  const c2 = her.div2 || shadeHex(her.field, -0.3);
  ctx.fillStyle = c2;
  switch (her.div) {
    case 'pale': ctx.fillRect(x + w / 2, y, w / 2, h); break;
    case 'fess': ctx.fillRect(x, y + h * 0.5, w, h * 0.5); break;
    case 'chief': ctx.fillRect(x, y, w, h * 0.26); break;
    case 'bend': ctx.beginPath(); ctx.moveTo(x, y + h * 0.15); ctx.lineTo(x + w * 0.85, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h * 0.85); ctx.lineTo(x + w * 0.15, y); ctx.lineTo(x, y); ctx.closePath(); ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1; break;
    case 'quarterly': ctx.fillRect(x + w / 2, y, w / 2, h / 2); ctx.fillRect(x, y + h / 2, w / 2, h / 2); break;
    case 'chevron': ctx.beginPath(); ctx.moveTo(x, y + h * 0.78); ctx.lineTo(x + w / 2, y + h * 0.42); ctx.lineTo(x + w, y + h * 0.78); ctx.lineTo(x + w, y + h * 0.95); ctx.lineTo(x + w / 2, y + h * 0.6); ctx.lineTo(x, y + h * 0.95); ctx.closePath(); ctx.fill(); break;
  }
  // subtle sheen
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, 'rgba(255,255,255,0.22)'); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,0.28)');
  const s = Math.min(w, h) * 0.34;
  const cy = her.div === 'chief' ? y + h * 0.56 : her.div === 'chevron' ? y + h * 0.3 : y + h * 0.46;
  drawCharge(ctx, her.charge, x + w / 2, cy, her.div === 'chevron' ? s * 0.7 : s, her.tinc);
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.restore();
  shieldPath(ctx, x, y, w, h);
  ctx.lineWidth = opts.border || Math.max(1, w * 0.06);
  ctx.strokeStyle = opts.borderColor || '#c9a45c';
  ctx.stroke();
  ctx.restore();
}

const _heraldryCanvasCache = new Map();
function heraldryCanvas(her, w, h) {
  const key = JSON.stringify(her) + w + 'x' + h;
  let c = _heraldryCanvasCache.get(key);
  if (!c) { c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.scale(2, 2); drawHeraldry(x, her, 1, 1, w - 2, h - 2, { border: 1 }); _heraldryCanvasCache.set(key, c); }
  return c;
}
const _heraldryCache = new Map();
function heraldryDataURL(her, w = 48, h = 56) {
  const key = JSON.stringify(her) + w + 'x' + h;
  if (_heraldryCache.has(key)) return _heraldryCache.get(key);
  const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2;
  const x = c.getContext('2d'); x.scale(2, 2);
  drawHeraldry(x, her, 2, 2, w - 4, h - 4);
  const url = c.toDataURL(); _heraldryCache.set(key, url); return url;
}
