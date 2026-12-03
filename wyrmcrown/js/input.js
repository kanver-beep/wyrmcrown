'use strict';
/* =====================================================================
   WYRMCROWN — camera & input
   ===================================================================== */

const CAM = { x: MAP_W / 2, y: MAP_H / 2, zoom: 1, tz: 1, tx: null, ty: null, anchor: null };
const KEYS = {};
function minZoom() { return Math.max(R.cw / MAP_W, R.ch / MAP_H); }

function initInput() {
  const c = R.canvas; let down = null;
  // selection rectangle (left-drag in game); right- or middle-drag pans
  const box = document.createElement('div'); box.id = 'selbox';
  box.style.cssText = 'position:fixed;display:none;pointer-events:none;z-index:4;border:1.5px solid #f0c86a;background:rgba(240,200,106,0.12);box-shadow:0 0 8px rgba(240,200,106,0.4)';
  document.body.appendChild(box);
  c.addEventListener('mousedown', e => { down = { x: e.clientX, y: e.clientY, btn: e.button, cx: CAM.x, cy: CAM.y, moved: false, shift: e.shiftKey, boxing: e.button === 0 && UI.screen === 'game' && !UI.targeting }; if (e.button === 1) e.preventDefault(); });
  window.addEventListener('mousemove', e => {
    if (down) {
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (!down.moved && Math.hypot(dx, dy) > 5) down.moved = true;
      if (down.moved && down.boxing) {
        box.style.display = 'block'; box.style.left = Math.min(down.x, e.clientX) + 'px'; box.style.top = Math.min(down.y, e.clientY) + 'px';
        box.style.width = Math.abs(dx) + 'px'; box.style.height = Math.abs(dy) + 'px';
      } else if (down.moved) { CAM.x = down.cx - dx / CAM.zoom; CAM.y = down.cy - dy / CAM.zoom; CAM.tx = CAM.ty = null; c.style.cursor = 'grabbing'; }
    }
    if (e.target === c) onMapHover(e.clientX, e.clientY);
    else { if (R.hoverProv >= 0) R.hoverProv = -1; UI.mapHover = null; }
  });
  window.addEventListener('mouseup', e => {
    if (!down) return; const was = down; down = null; c.style.cursor = ''; box.style.display = 'none';
    if (was.boxing && was.moved) { boxSelect(was.x, was.y, e.clientX, e.clientY, was.shift || e.shiftKey); return; }
    if (e.target !== c || was.moved) return;
    if (was.btn === 0) leftClick(e.clientX, e.clientY, e.shiftKey); else if (was.btn === 2) rightClick(e.clientX, e.clientY);
  });
  c.addEventListener('contextmenu', e => e.preventDefault());
  c.addEventListener('wheel', e => { e.preventDefault(); const f = Math.exp(-e.deltaY * 0.0016); CAM.tz = clamp(CAM.tz * f, minZoom(), 2.8); CAM.anchor = [e.clientX, e.clientY]; CAM.tx = CAM.ty = null; }, { passive: false });
  c.addEventListener('mouseleave', () => { R.hoverProv = -1; UI.mapHover = null; if (UI.mapTipShown) { hideTip(); UI.mapTipShown = false; } });
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', e => { KEYS[e.key.toLowerCase()] = false; });
  window.addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; });
}

function hitSprite(list, x, y) { if (!list) return null; let best = null, bd = 1e9; for (const h of list) { const d = Math.hypot(h.x - x, h.y - y); if (d < h.r && d < bd) { bd = d; best = h; } } return best; }

function onMapHover(sx, sy) {
  const [wx, wy] = s2w(sx, sy); const p = provAt(wx, wy);
  if (p !== R.hoverProv) {
    R.hoverProv = p;
    if (UI.screen === 'game' && UI.sel && UI.sel.type === 'army' && p >= 0) {
      const a = armyById(UI.sel.id);
      if (a && a.owner === S.player && !a.retreat) { R.previewFor = p; const st = a.next >= 0 ? a.next : a.prov; const path = findPath(a.owner, st, p, { speed: armySpeed(a) }); R.previewPath = path ? [st, ...path] : null; R.previewDays = path ? pathDays(a.owner, st, path, armySpeed(a)) : null; }
    } else R.previewPath = null;
  }
  UI.mapHover = { sx, sy, t: performance.now(), p };
  if (UI.mapTipShown) { hideTip(); UI.mapTipShown = false; }
}
function mapTipTick() {
  const h = UI.mapHover; if (!h || UI.mapTipShown || UI.screen !== 'game' || UI.modalOpen) return;
  if (performance.now() - h.t < 420) return;
  let html = null;
  const dh = hitSprite(R.dragonHit, h.sx, h.sy), ah = hitSprite(R.armyHit, h.sx, h.sy), bh = hitSprite(R.battleHit, h.sx, h.sy);
  if (dh) { const d = dragonById(dh.id); if (d) html = `<h4>${esc(d.name)} ${esc(d.epithet)}</h4>${d.owner === WILD ? '<span class="bad">Wild dragon</span>' : esc(realmName(d.owner))} · ${dragonClassName(d)}<br>${dragonStateText(d)}<br>Health ${Math.round(d.hp / dragonMaxHp(d) * 100)}%`; }
  else if (ah) { const a = armyById(ah.id); if (a) html = `<h4>${esc(a.name)}</h4>${esc(realmName(a.owner))} · ${fmtK(armyMen(a))} men${armyCount(a, 'mage') ? ` · ${armyCount(a, 'mage') / 100} mage circles` : ''}<br>${armyStatus(a)}`; }
  else if (bh) html = '<h4>Battle</h4>Click to view the battle.';
  else if (h.p >= 0) html = provTip(h.p);
  if (html) { showTip(html); UI.mapTipShown = true; }
}
function provTip(p) {
  const P = S.provinces[p], pr = M.provs[p];
  if (pr.waste) return `<h4>${esc(P.name)}</h4>The Ashen Maw — impassable to armies. Dragons may fly over it.`;
  let h = `<h4>${esc(P.name)}</h4><div class="kv"><span>Owner</span><span>${esc(realmName(P.owner))}</span></div>`;
  if (P.controller !== P.owner) h += `<div class="kv"><span>Occupied by</span><span class="bad">${esc(realmName(P.controller))}</span></div>`;
  h += `<div class="kv"><span>Terrain</span><span>${TERRAIN[pr.terrain].name}${pr.river ? ', river' : ''}</span></div><div class="kv"><span>Development</span><span>${P.dev.tax} / ${P.dev.prod} / ${P.dev.mp}</span></div>
    <div class="kv"><span>Trade good</span><span>${GOODS[P.good].name}</span></div><div class="kv"><span>Walls · Wards</span><span>${P.b.walls ? BUILDINGS.walls.levels[P.b.walls - 1] : 'none'} · ${wardLevelAt(p)}</span></div>`;
  if (P.devastation > 1) h += `<div class="kv"><span>Devastation</span><span class="bad">${Math.round(P.devastation)}%</span></div>`;
  const sea = pr.adj.filter(e => e.lane || e.strait).map(e => S.provinces[e.to].name);
  if (sea.length) h += `<div class="kv"><span>Sea lanes to</span><span>${esc(sea.join(', '))}</span></div>`;
  if (!visible(p)) h += '<div class="dim small"><i>Fog of war: armies here are hidden.</i></div>';
  if (R.previewPath && R.previewDays != null && UI.sel && UI.sel.type === 'army') h += `<div class="sep"></div><span class="gold">March: ~${Math.round(R.previewDays)} days</span>`;
  else if (R.hoverProv === p && R.previewFor === p && UI.sel && UI.sel.type === 'army' && !R.previewPath) { const a = armyById(UI.sel.id); if (a && a.owner === S.player) h += `<div class="sep"></div><span class="bad">${canEnter(a.owner, p) ? 'No route (blocked by a zone of control?)' : 'No military access'}</span>`; }
  if (UI.sel && UI.sel.type === 'dragon') { const d = dragonById(UI.sel.id); if (d && canCommand(d, S.player)) h += `<div class="sep"></div><span class="gold">Flight: ~${Math.max(1, Math.round(Math.hypot(pr.x - d.x, pr.y - d.y) / dragonSpeed(d)))} days</span>`; }
  return h;
}

function currentGroup() {
  if (UI.multi) return { a: UI.multi.slice(), d: (UI.multiD || []).slice() };
  if (UI.sel && UI.sel.type === 'army') { const a = armyById(UI.sel.id); if (a && a.owner === S.player) return { a: [a.id], d: [] }; }
  if (UI.sel && UI.sel.type === 'dragon') { const d = dragonById(UI.sel.id); if (groupDragonOk(d)) return { a: [], d: [d.id] }; }
  return { a: [], d: [] };
}
function boxSelect(x0, y0, x1, y1, add) {
  const lx = Math.min(x0, x1), hx = Math.max(x0, x1), ly = Math.min(y0, y1), hy = Math.max(y0, y1);
  const inBox = h => h.x >= lx && h.x <= hx && h.y >= ly - 10 && h.y <= hy + 10;
  let aids = (R.armyHit || []).filter(inBox).map(h => armyById(h.id)).filter(a => a && a.owner === S.player).map(a => a.id);
  let dids = (R.dragonHit || []).filter(inBox).map(h => dragonById(h.id)).filter(groupDragonOk).map(d => d.id);
  if (add) { const g = currentGroup(); aids = [...new Set(g.a.concat(aids))]; dids = [...new Set(g.d.concat(dids))]; }
  if (aids.length + dids.length) selectGroup(aids, dids);
}
function toggleInGroup(kind, id) {
  const g = currentGroup(), l = g[kind];
  g[kind] = l.includes(id) ? l.filter(x => x !== id) : l.concat(id);
  selectGroup(g.a, g.d);
}
function leftClick(sx, sy, shift) {
  const [wx, wy] = s2w(sx, sy); const p = provAt(wx, wy);
  if (UI.screen === 'select') { if (p >= 0 && !M.provs[p].waste && S.provinces[p].owner >= 0) ACT.selRealm(S.provinces[p].owner); return; }
  if (UI.screen !== 'game') return;
  if (UI.targeting) { handleTarget(p); return; }
  const dh = hitSprite(R.dragonHit, sx, sy); if (dh) {
    if (shift && groupDragonOk(dragonById(dh.id))) { toggleInGroup('d', dh.id); return; }
    select('dragon', dh.id); return;
  }
  const ah = hitSprite(R.armyHit, sx, sy); if (ah) {
    const a = armyById(ah.id);
    // shift-click adds or removes an army from the selection
    if (shift && a && a.owner === S.player) { toggleInGroup('a', a.id); return; }
    select('army', ah.id); return;
  }
  const bh = hitSprite(R.battleHit, sx, sy); if (bh) { select('battle', bh.id); return; }
  if (R.mode === 'diplomacy' && p >= 0 && !M.provs[p].waste && S.provinces[p].owner >= 0) setDipFocus(S.provinces[p].owner === S.player ? null : S.provinces[p].owner);
  if (p >= 0) select('prov', p); else select(null);
}
function rightClick(sx, sy) {
  if (UI.screen !== 'game') return;
  const [wx, wy] = s2w(sx, sy); const p = provAt(wx, wy);
  if (UI.targeting) { handleTarget(p); return; }
  if (!UI.sel || p < 0 || S.observer) return;
  if (UI.multi) {
    let ok = 0, fail = 0, flew = 0, grounded = 0;
    const waste = M.provs[p].waste;
    for (const id of UI.multi) { const a = armyById(id); if (!a || a.owner !== S.player) continue; if (waste || a.retreat || a.battle >= 0 || !orderMove(a, p)) fail++; else ok++; }
    for (const id of UI.multiD || []) {
      const d = dragonById(id); if (!groupDragonOk(d)) continue;
      if (d.army >= 0 && UI.multi.includes(d.army)) continue; // rides along with its army
      if (!canCommand(d, S.player)) { grounded++; continue; }
      orderDragon(d, p, 'idle'); flew++;
    }
    if (ok || flew) { addParticle('spark', M.provs[p].x, M.provs[p].y + 10, 0, -10, 0.5, 6); R.previewPath = null; }
    const msg = [ok ? `${ok} arm${ok === 1 ? 'y' : 'ies'} marching` : '', flew ? `${flew} dragon${flew > 1 ? 's' : ''} flying` : ''].filter(Boolean).join(', ');
    toast(`${msg || 'Nobody moves'} to ${S.provinces[p].name}${fail ? ` · ${fail} arm${fail > 1 ? 'ies' : 'y'} could not go` : ''}${grounded ? ` · ${grounded} dragon${grounded > 1 ? 's' : ''} will not obey` : ''}.`, fail || grounded ? 'warn' : 'info');
    return;
  }
  if (UI.sel.type === 'army') {
    const a = armyById(UI.sel.id); if (!a || a.owner !== S.player) return;
    if (a.retreat) { toast('The army is retreating and will not obey.', 'warn'); return; }
    if (a.battle >= 0) { toast('The army is locked in battle.', 'warn'); return; }
    if (M.provs[p].waste) { toast('No army can cross the Ashen Maw.', 'warn'); return; }
    if (!orderMove(a, p)) toast(canEnter(a.owner, p) ? 'No route there — an enemy fort\'s zone of control blocks the way.' : `You have no military access to ${S.provinces[p].name}.`, 'warn');
    else { addParticle('spark', M.provs[p].x, M.provs[p].y + 10, 0, -10, 0.5, 6); R.previewPath = null; }
  } else if (UI.sel.type === 'dragon') {
    const d = dragonById(UI.sel.id); if (!d || d.owner !== S.player) return;
    if (!canCommand(d, S.player)) { toast(d.rider < 0 ? `${d.name} has no rider and will not obey.` : `${d.name} cannot be commanded right now.`, 'warn'); return; }
    const ah = hitSprite(R.armyHit, sx, sy); const target = ah ? armyById(ah.id) : null;
    if (target && target.owner === S.player) orderDragon(d, target.prov, 'attach', target.id);
    else orderDragon(d, target ? target.prov : p, 'idle');
  }
}
function handleTarget(p) {
  const t = UI.targeting; UI.targeting = null;
  if (p < 0) return;
  if (t.type === 'unleash') {
    const d = dragonById(t.dragon); if (!d) return;
    if (!atWar(S.player, S.provinces[p].controller)) { toast('You can only unleash a dragon on an enemy you are at war with.', 'warn'); return; }
    if (unleashDragon(S.player, d, p)) toast(`${d.name} is loosed upon ${S.provinces[p].name}!`, 'war');
  }
}

function onKey(e) {
  const k = e.key.toLowerCase();
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
  KEYS[k] = true;
  // Esc picks a dialog's safe option (Resume, Close, Cancel…); dialogs that ask for a real decision ignore it
  if (k === 'escape' && UI.modalOpen) { if (UI.modalEsc >= 0) ACT.modalOpt(UI.modalEsc); return; }
  if (UI.screen !== 'game') return;
  if (k === 'f5') { e.preventDefault(); saveGame(); return; }
  if (k === 'g' && UI.modalOpen && missionsShown()) { ACT.modalOpt(UI.modalEsc); return; } // G toggles the Missions screen
  if ((k === 'k' && ridersShown()) || (k === 'o' && statsShown()) || (k === 'v' && techShown())) { ACT.modalOpt(UI.modalEsc); return; } // so do K (Dragonriders) and O (Statistics)
  if (UI.modalOpen) return;
  if (k === ' ') { e.preventDefault(); S.paused = !S.paused; refreshUI(true); }
  else if (PANEL_KEYS[k]) { e.preventDefault(); ACT.panel(PANEL_KEYS[k]); refreshUI(true); }
  else if (k === '?' || k === '/') { e.preventDefault(); shortcutsModal(); }
  else if (k === 'home' || k === 'backspace') { e.preventDefault(); goCapital(); }
  else if (k === 'f') focusSelection();
  else if (k >= '1' && k <= '5') { S.speed = +k; S.paused = false; refreshUI(true); }
  else if (k === '+' || k === '=') { S.speed = Math.min(5, S.speed + 1); refreshUI(true); }
  else if (k === '-') { S.speed = Math.max(1, S.speed - 1); refreshUI(true); }
  else if (k === 'escape') { if (UI.targeting) { UI.targeting = null; toast('Cancelled.', 'info'); } else if (UI.sel) select(null); else if (UI.panel) ACT.closePanel(); else menuModal(); }
  else if (k === 'tab') {
    // cycle through your armies and active dragons
    e.preventDefault();
    const list = S.armies.filter(a => a.owner === S.player).map(a => ['army', a.id]).concat(realmDragons(S.player).filter(d => d.state !== 'eyrie').map(d => ['dragon', d.id]));
    if (!list.length) return;
    UI.cycle = ((UI.cycle || 0) + (e.shiftKey ? list.length - 1 : 1)) % list.length;
    const [type, id] = list[UI.cycle];
    if (type === 'army') ACT.selArmy(id, 'go'); else ACT.selDragon(id, 'go');
    refreshUI(true);
  }
  else if (k === 'h') { if (UI.multi) ACT.haltSel(); else if (UI.sel && UI.sel.type === 'army') { const a = armyById(UI.sel.id); if (a && a.owner === S.player) ACT.halt(a.id); } refreshUI(true); }
  else if (k === 'm') { const i = MAP_MODES.findIndex(m => m.key === R.mode); R.mode = MAP_MODES[(i + 1) % MAP_MODES.length].key; R.polDirty = true; refreshUI(true); }
}

function updateCamera(dt) {
  const z0 = CAM.zoom;
  const sp = 760 / CAM.zoom * dt; let mv = false;
  if (UI.screen === 'game' || UI.screen === 'select') {
    if (KEYS.w || KEYS.arrowup) { CAM.y -= sp; mv = true; } if (KEYS.s || KEYS.arrowdown) { CAM.y += sp; mv = true; }
    if (KEYS.a || KEYS.arrowleft) { CAM.x -= sp; mv = true; } if (KEYS.d || KEYS.arrowright) { CAM.x += sp; mv = true; }
  }
  if (mv) CAM.tx = CAM.ty = null;
  // Q / E (or Page Down / Page Up) zoom about the centre of the screen while held
  if (UI.screen === 'game' && !UI.modalOpen) {
    const zin = KEYS.e || KEYS.pageup, zout = KEYS.q || KEYS.pagedown;
    if (zin !== zout) { CAM.tz *= Math.exp((zin ? 1.6 : -1.6) * dt); CAM.anchor = null; }
  }
  CAM.tz = clamp(CAM.tz, minZoom(), 2.8);
  if (Math.abs(CAM.tz - CAM.zoom) > 1e-4) {
    const nz = Math.abs(CAM.tz - CAM.zoom) < 0.002 ? CAM.tz : lerp(CAM.zoom, CAM.tz, 1 - Math.exp(-dt * 12));
    if (CAM.anchor) { const [ax, ay] = CAM.anchor; const wx = (ax - R.cw / 2) / z0 + CAM.x, wy = (ay - R.ch / 2) / z0 + CAM.y; CAM.zoom = nz; CAM.x = wx - (ax - R.cw / 2) / nz; CAM.y = wy - (ay - R.ch / 2) / nz; }
    else CAM.zoom = nz;
  }
  if (CAM.tx != null) {
    // glide the short way round: the world wraps east–west, so the target may lie across the seam
    const f = 1 - Math.exp(-dt * 5), dx = wrapDX(CAM.tx - CAM.x); CAM.x += dx * f; CAM.y = lerp(CAM.y, CAM.ty, f);
    if (Math.hypot(dx * (1 - f), CAM.y - CAM.ty) < 1) CAM.tx = CAM.ty = null;
  }
  // east and west have no edge — the camera wraps round; north and south still stop at the map's edge
  CAM.x = wrapX(CAM.x);
  const hh = R.ch / 2 / CAM.zoom;
  CAM.y = clamp(CAM.y, Math.min(hh, MAP_H / 2), Math.max(MAP_H - hh, MAP_H / 2));
}
