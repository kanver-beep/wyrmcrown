'use strict';
/* =====================================================================
   WYRMCROWN — observer mode
   The AI rules every realm and you watch. You follow one realm at a time
   (the top bar, the panels and the messages are its), the whole map is
   open, and you can take that realm's throne whenever you like.
   ===================================================================== */

// what a watcher may not do: everything that gives an order or spends a realm's means
const ORDER_ACTS = ['adv', 'bondModal', 'build', 'charter', 'dAttach', 'dHome', 'dHunt', 'dScorch', 'dSiege', 'dTrain', 'detachDragon', 'detachType', 'dev', 'dig', 'dipAct',
  'disband', 'enforce', 'halt', 'haltSel', 'harsh', 'leaveWar', 'merc', 'merge', 'mergeSel', 'misClaim', 'misSkip', 'peace', 'proclaim', 'raiseStab', 'recruit',
  'ridBond', 'ridDoc', 'tech', 'ridFavor', 'ridLaw', 'ridTrain', 'rtpl', 'rtplAuto', 'split', 'storm', 'tameModal', 'unleash'];
const observing = () => !!(S && S.observer && UI.screen === 'game');
for (const k of ORDER_ACTS) {
  const f = ACT[k]; if (!f) continue;
  ACT[k] = (...a) => { if (observing()) { toast('You are only watching. Take control to give orders.', 'warn'); return; } return f(...a); };
}

function refreshWorldView() {
  S._vis = null; updateVision();
  R.polDirty = true; R.fogDirty = true; R.miniDirty = true;
  select(null); UI.panelDirty = true; refreshUI(true);
}
/* watch from here on: the AI takes over every realm, the player's too */
function startObserving() {
  S.observer = true; S.realms.forEach(r => { r.ai = true; });
  refreshWorldView();
  toast(`Observer mode. The AI now rules ${S.realms[S.player].short} too.`, 'info');
}
/* the realm whose top bar, panels and messages you see */
function observerFollow(rid, quiet) {
  const r = S.realms[rid]; if (!r || r.alive === false) return;
  S.player = rid; R.dipFocus = null;
  const cap = r.capital >= 0 && S.provinces[r.capital].owner === rid ? r.capital : realmProvs(rid)[0];
  if (cap != null && cap >= 0) { CAM.tx = M.provs[cap].x; CAM.ty = M.provs[cap].y; }
  refreshWorldView();
  if (!quiet) toast(`Following ${r.short}.`, 'info');
}
function takeControl() {
  const r = S.realms[S.player]; if (!r || r.alive === false) return;
  S.observer = false; S.realms.forEach(x => { x.ai = x.id !== S.player; });
  refreshWorldView();
  toast(`You rule ${r.short} from this day on.`, 'good');
}
/* the realm you followed has fallen: follow the greatest one left */
function observerLostRealm(r) {
  const next = S.realms.filter(x => x.alive !== false && x.id !== r.id).sort((a, b) => realmDev(b.id) - realmDev(a.id))[0];
  if (!next) return;
  toast(`${r.short} is no more. Now following ${next.short}.`, 'world');
  observerFollow(next.id, true);
}

/* the strip under the top bar: who you follow, and the way back to the throne */
function updateObsBar() {
  let bar = $('#obsbar');
  if (!bar) { bar = el('div', 'frame'); bar.id = 'obsbar'; $('#hud').appendChild(bar); }
  const on = observing();
  document.body.classList.toggle('observer', on);
  if (!on) { bar.style.display = 'none'; return; }
  const r = S.realms[S.player];
  const html = `<span class="ob-eye">${icon('dread')}</span><span class="ob-l">Observer</span>
    <button class="ob-follow" data-act="obsPick" data-tip="<div class='tip1'><h4>Follow another realm</h4></div>">${herImg(r.id, 22, 26)}<b>${esc(r.short)}</b><span class="ob-arrow">▾</span></button>
    <button class="btn sm primary" data-act="obsTake" data-tip="<h4>Take control</h4>Rule ${esc(r.short)} yourself from this day on. You can go back to watching from the menu.">Take control</button>`;
  if (bar._html !== html) { bar.innerHTML = html; bar._html = html; }
  bar.style.display = '';
}

function obsPickModal() {
  const rs = S.realms.filter(r => r.alive !== false).sort((a, b) => realmDev(b.id) - realmDev(a.id));
  const row = r => {
    const wars = warsOf(r.id).length, wings = realmDragons(r.id).length;
    return `<button class="obs-r ${r.id === S.player ? 'on' : ''}" data-act="obsFollow:${r.id}"><img src="${heraldryDataURL(r.her, 52, 60)}" alt=""><span class="t"><b>${esc(r.short)}</b>
      <small>${realmProvs(r.id).length} provinces${wings ? ` · ${icon('dragon')}${wings}` : ''}${wars ? ` · <span class="bad">at war</span>` : ''}</small></span></button>`;
  };
  showModal({ title: 'Follow a Realm', cls: 'obs-pick', html: `<div class="obs-grid">${rs.map(row).join('')}</div>`, opts: [{ label: 'Close', fn: () => {} }], esc: 0 });
}

ACT.obsPick = () => obsPickModal();
ACT.obsFollow = rid => { if (UI.modalOpen) closeModal(); observerFollow(+rid); };
ACT.obsTake = () => {
  const r = S.realms[S.player];
  showModal({ title: `Rule ${esc(r.short)}?`, html: `<p style="text-align:center">You take the throne of <b>${esc(r.name)}</b> from this day on. Every other realm stays in the AI's hands.</p>`,
    opts: [{ label: 'Take the throne', cls: 'primary', fn: () => takeControl() }, { label: 'Keep watching', fn: () => {} }], esc: 1 });
};
/* from the realm list: watch the world, following the realm picked there */
ACT.beginObserve = () => {
  S.player = UI.pick; S.observer = true; S.realms.forEach(r => { r.ai = true; });
  $('#select-screen').classList.add('hidden');
  enterGame();
  S.paused = false; // the world starts moving once the note below is closed
  showModal({ title: 'Observer Mode', art: 'dragon', html: `<p>The AI rules every realm of Aurath, and you watch. The whole map is open to you; you give no orders.</p>
    <p class="muted">You follow <b>${esc(S.realms[S.player].name)}</b>: the top bar, the panels and the messages are its. Follow another realm from the strip at the top or from Diplomacy. <b>Take control</b> puts you on the followed realm's throne at any moment.</p>`,
    opts: [{ label: 'Watch', cls: 'primary', fn: () => {} }] });
};
