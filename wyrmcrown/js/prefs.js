'use strict';
/* =====================================================================
   WYRMCROWN — comfort: settings, autosave, save slots, keyboard shortcuts
   ===================================================================== */

/* ------------------------------------------------------------ settings (kept in this browser) */
const PREFS = { uiScale: 1, autosave: 1 }; // autosave: every N months (1, 3 or 12); it also saves whenever you leave the page
const PREFS_KEY = 'wyrmcrown_prefs';
function loadPrefs() {
  try { const s = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null'); if (s) for (const k of Object.keys(PREFS)) if (s[k] != null) PREFS[k] = s[k]; } catch (e) {}
  applyUiScale();
}
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(PREFS)); } catch (e) {} }
// the whole interface (bars, panels, dialogs, tooltips) is drawn larger or smaller; the map is not affected
// a large size is held back to what the window can show (at normal size the top bar needs about 1180 px of width, the left bar 640 px of height)
function effectiveUiScale() { return Math.min(PREFS.uiScale || 1, Math.max(1, Math.min(innerWidth / 1180, innerHeight / 640))); }
function applyUiScale() {
  const z = UI.uiz = +effectiveUiScale().toFixed(3);
  document.documentElement.style.setProperty('--uiz', z); if ($('#tip')) hideTip();
}
const uiZoom = () => UI.uiz || 1;
window.addEventListener('resize', () => { if (effectiveUiScale().toFixed(3) !== (UI.uiz || 1).toFixed(3)) applyUiScale(); });

/* ------------------------------------------------------------ save slots */
const AUTO_KEY = 'wyrmcrown_autosave_v2';
const SLOTS = [{ key: 'wyrmcrown_save_v2', name: 'Your save' }, { key: AUTO_KEY, name: 'Autosave' }];
function writeSave(key) {
  const json = JSON.stringify(S, (k, v) => (k.startsWith('_') ? undefined : v));
  localStorage.setItem(key, json);
  localStorage.setItem(key + '_meta', JSON.stringify({ day: S.day, realm: S.realms[S.player].short, rid: S.player, t: Date.now() }));
}
function slotInfo(key) {
  try {
    if (!localStorage.getItem(key)) return null;
    const m = JSON.parse(localStorage.getItem(key + '_meta') || 'null');
    return m || { day: null, realm: null, t: 0 }; // a save made before slot details were recorded
  } catch (e) { return null; }
}
function savedSlots() { return SLOTS.map(s => ({ ...s, info: slotInfo(s.key) })).filter(s => s.info).sort((a, b) => b.info.t - a.info.t); }
function agoStr(t) {
  if (!t) return '';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
}
function slotLine(s) { const i = s.info; return i.day != null ? `${esc(i.realm || '')} · ${dateStr(i.day)}${i.t ? ` · saved ${agoStr(i.t)}` : ''}` : 'An older save'; }

function autosaveNow() {
  if (!S || UI.screen !== 'game' || S.ended || S.player == null || S.player < 0) return false;
  try { writeSave(AUTO_KEY); UI.lastAutosave = Date.now(); return true; } catch (e) { return false; }
}
// called on the first day of every month
function autosaveTick() { const m = dayToDate(S.day).m; if (m % (PREFS.autosave || 1) === 0) autosaveNow(); }
// closing the tab, reloading or quitting to the title keeps the chronicle
window.addEventListener('pagehide', () => autosaveNow());
document.addEventListener('visibilitychange', () => { if (document.hidden) autosaveNow(); });

function loadPicker() {
  const slots = savedSlots();
  if (!slots.length) { toast('No saved chronicle found.', 'warn'); return; }
  const inGame = UI.screen === 'game';
  showModal({ title: 'Load a Chronicle', html: inGame ? '<p class="muted" style="text-align:center">The game in progress will be replaced.</p>' : '',
    opts: slots.map(s => ({ label: s.name, sub: slotLine(s), fn: () => loadGame(s.key) })).concat({ label: inGame ? 'Back to the menu' : 'Cancel', fn: () => { if (inGame) menuModal(); } }),
    esc: slots.length });
}
function quitModal() {
  showModal({ title: 'Return to the Title?', html: '<p style="text-align:center">The chronicle is autosaved as you leave. <b>Continue</b> on the title screen picks it up where you left off.</p>',
    opts: [{ label: 'Quit to title', cls: 'danger', fn: () => location.reload() }, { label: 'Stay', fn: () => menuModal() }], esc: 1 });
}

/* ------------------------------------------------------------ settings page */
function settingsHtml() {
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="btn sm${PREFS[key] === v ? ' on' : ''}" data-act="pset:${key}:${v}">${l}</button>`).join('')}</div>`;
  const row = (label, ctl, hint) => `<div class="mlab">${label}</div><div>${ctl}${hint ? `<div class="mhint">${hint}</div>` : ''}</div>`;
  const auto = slotInfo(AUTO_KEY), capped = uiZoom() < PREFS.uiScale - 0.005;
  return `<div class="mset">
    ${row('Interface', seg('uiScale', [[0.9, 'Small'], [1, 'Normal'], [1.15, 'Large'], [1.3, 'Larger'], [1.5, 'Huge']]), `Size of the bars, panels, dialogs and tooltips. The map is not affected.${capped ? ` <span class="warn">This window has room for ${Math.round(uiZoom() * 100)}%; a bigger window or screen shows more.</span>` : ''}`)}
    ${row('Autosave', seg('autosave', [[1, 'Every month'], [3, 'Every season'], [12, 'Every year']]), `It also saves whenever you leave or close the page, in its own slot, so your own save is never overwritten.${auto && auto.day != null ? ` Last autosave: ${dateStr(auto.day)}.` : ''}`)}
    ${row('Music', '<button class="btn sm" data-act="openMusic">Music settings…</button>')}
    ${row('Keys', '<button class="btn sm" data-act="openKeys">Keyboard and mouse…</button>')}
  </div>`;
}
function settingsModal() {
  const inGame = UI.screen === 'game' && S;
  showModal({ title: 'Settings', html: settingsHtml(), opts: [{ label: inGame ? 'Back to the menu' : 'Done', cls: 'primary', fn: () => { if (inGame) menuModal(); } }], esc: 0 });
}
ACT.pset = (key, val) => {
  PREFS[key] = +val; savePrefs();
  if (key === 'uiScale') applyUiScale();
  const body = $('#modal .mbody'); if (body) body.innerHTML = settingsHtml();
};
// jump from one dialog to another without stacking them
const swapModal = fn => { if (UI.modalOpen) closeModal(); fn(); };
ACT.openMusic = () => swapModal(musicModal);
ACT.openKeys = () => swapModal(shortcutsModal);
ACT.openSettings = () => settingsModal();
ACT.titleSettings = () => settingsModal();

/* ------------------------------------------------------------ keyboard shortcuts */
// panel hotkeys (shown in the left bar's tooltips too)
const PANEL_KEYS = { c: 'court', t: 'economy', i: 'invest', r: 'military', l: 'wyrms', n: 'diplomacy', v: 'advances', g: 'missions', k: 'riders', o: 'stats', b: 'chronicle', f1: 'help' };
const panelKey = k => Object.keys(PANEL_KEYS).find(x => PANEL_KEYS[x] === k);
// two columns of groups; in a key name, "or" and "/" are separators, not keys
const KEY_HELP = [[
  ['Time', [['Space', 'Pause or resume'], ['1 – 5', 'Game speed'], ['+ / −', 'Faster / slower']]],
  ['Camera', [['W A S D or Arrows', 'Pan the map'], ['Q / E', 'Zoom out / in'], ['Wheel', 'Zoom at the pointer'], ['Right-drag', 'Drag the map'], ['Home', 'Your capital'], ['F', 'Centre on the selection'], ['M', 'Next map mode']]],
  ['Other', [['Esc', 'Deselect, close, or open the menu'], ['F5', 'Quick-save'], ['?', 'This list']]],
], [
  ['Command', [['Click', 'Select'], ['Drag', 'Select several'], ['Shift+Click', 'Add to or remove from the selection'], ['Right-click', 'March or fly there'], ['Tab / Shift+Tab', 'Next / previous army or dragon'], ['H', 'Halt']]],
  ['Panels', [['C', 'Court & Crown'], ['T', 'Treasury'], ['I', 'Investments'], ['R', 'Military'], ['L', 'The Wyrm Ledger'], ['K', 'The Dragonriders'], ['N', 'Diplomacy'], ['V', 'Advances'], ['G', 'Missions'], ['O', 'Statistics'], ['B', 'The Chronicle'], ['F1', 'How to Rule']]],
]];
function shortcutsHtml() {
  const keys = k => k.split(/ (or|\/) /).map((p, i) => i % 2 ? `<span class="dim">${p}</span>` : `<kbd>${esc(p)}</kbd>`).join(' ');
  return '<div class="keys">' + KEY_HELP.map(col => '<div>' + col.map(([g, rows]) => `<div class="kgroup"><h3>${g}</h3>${rows.map(([k, d]) => `<div class="krow"><span class="kk">${keys(k)}</span><span>${d}</span></div>`).join('')}</div>`).join('') + '</div>').join('') + '</div>';
}
function shortcutsModal() {
  showModal({ title: 'Keyboard and Mouse', wide: true, html: shortcutsHtml(), opts: [{ label: 'Close', cls: 'primary', fn: () => {} }], esc: 0 });
}
function goCapital() { const c = M.provs[S.realms[S.player].capital]; centerOn(c.x, c.y); }
function focusSelection() {
  const s = UI.sel; if (!s) return goCapital();
  if (s.type === 'prov') { const p = M.provs[s.id]; centerOn(p.x, p.y); }
  else if (s.type === 'army') { const a = armyById(s.id); if (a) { const [x, y] = armyPos(a); centerOn(x, y); } }
  else if (s.type === 'dragon') { const d = dragonById(s.id); if (d) centerOn(d.x, d.y); }
  else if (s.type === 'battle' && s.prov != null) { const p = M.provs[s.prov]; centerOn(p.x, p.y); }
}

loadPrefs();
