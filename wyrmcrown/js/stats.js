'use strict';
/* =====================================================================
   WYRMCROWN — Statistics: the realms of Aurath ranked by income,
   development, provinces, the size and strength of their armies, dragons
   ===================================================================== */

const STAT_COLS = [
  { k: 'income', name: 'Income', unit: 'gold a month', tip: 'Taxes and production each month, before upkeep.', fmt: v => fmt1(v) },
  { k: 'net', name: 'Balance', unit: 'gold a month', tip: 'What is left each month after the upkeep of armies, walls, dragons and debt.', fmt: v => signed(v) },
  { k: 'dev', name: 'Development', unit: '', tip: 'Tax, production and manpower development of every province held.', fmt: v => Math.round(v) },
  { k: 'provs', name: 'Provinces', unit: '', tip: 'Provinces owned.', fmt: v => Math.round(v) },
  { k: 'men', name: 'Army size', unit: 'men', tip: 'Soldiers under arms in every army and regiment.', fmt: v => fmtK(v) },
  { k: 'power', name: 'Army strength', unit: '', tip: 'Fighting strength of every army (men by type, mage circles counting most, scaled by morale) and of every bonded dragon.', fmt: v => Math.round(v) },
  { k: 'dragons', name: 'Dragons', unit: '', tip: 'Dragons with a rider (and all the realm\'s dragons, ridden or not).', fmt: (v, row) => `${v}<span class="dim"> / ${row.allDr}</span>` },
];
function realmStats(r) {
  const L = calcLedger(r.id);
  let men = 0, power = 0;
  for (const a of S.armies) if (a.owner === r.id) { men += armyMen(a); power += armyStrength(a); }
  const ds = realmDragons(r.id);
  for (const d of ds) if (d.army < 0 && d.rider >= 0) power += dragonValue(d);
  return { rid: r.id, income: L.income, net: L.total, dev: realmDev(r.id), provs: realmProvs(r.id).length, men, power, dragons: ds.filter(d => d.rider >= 0).length, allDr: ds.length };
}

const statsShown = () => UI.modalOpen && $('#modal').classList.contains('stats');
function statsModal() {
  if (!S || UI.screen !== 'game') return;
  if (statsShown()) return renderStats();
  UI.statSort = UI.statSort || 'income';
  showModal({ title: 'The Realms of Aurath', cls: 'stats', html: statsHtml(), opts: [{ label: 'Close', fn: () => {} }], esc: 0 });
}
function renderStats() { if (statsShown()) $('#modal .mbody').innerHTML = statsHtml(); }

function statsHtml() {
  const rows = S.realms.filter(r => r.alive && realmProvs(r.id).length).map(realmStats);
  const key = UI.statSort, col = STAT_COLS.find(c => c.k === key) || STAT_COLS[0];
  const rankIn = k => { const s = rows.slice().sort((a, b) => b[k] - a[k]); return s.findIndex(x => x.rid === S.player) + 1; };
  const max = {}; for (const c of STAT_COLS) max[c.k] = Math.max(1e-9, ...rows.map(x => Math.abs(x[c.k])));
  rows.sort((a, b) => b[col.k] - a[col.k] || b.dev - a.dev);
  const me = rows.find(x => x.rid === S.player);
  let h = '<div class="st-top">';
  if (me) h += STAT_COLS.map(c => { const k = rankIn(c.k); return `<div class="st-chip ${k === 1 ? 'first' : k <= 3 ? 'top' : ''} ${c.k === key ? 'on' : ''}" data-act="statSort:${c.k}" data-tip="<h4>${c.name}</h4>${esc(c.tip)}"><small>${c.name}</small><b>#${k}</b><span class="dim">of ${rows.length}</span></div>`; }).join('');
  else h += '<div class="muted">Your realm has fallen.</div>';
  h += '</div>';
  h += `<div class="st-scroll"><table class="st-table"><thead><tr><th class="rk">#</th><th>Realm</th>${STAT_COLS.map(c => `<th class="clickable ${c.k === key ? 'on' : ''}" data-act="statSort:${c.k}" data-tip="<h4>${c.name}${c.unit ? ` (${c.unit})` : ''}</h4>${esc(c.tip)}<div class=dim>Click to rank by it.</div>">${c.name}${c.k === key ? ' ▾' : ''}</th>`).join('')}</tr></thead><tbody>`;
  rows.forEach((x, i) => {
    const r = S.realms[x.rid], mine = x.rid === S.player;
    h += `<tr class="${mine ? 'me' : ''}"><td class="rk"><span class="medal ${i < 3 ? 'm' + (i + 1) : ''}">${i + 1}</span></td><td><span class="clickable" data-act="statRealm:${x.rid}">${herImg(x.rid, 20, 23)} <b>${esc(r.short)}</b></span> <span class="small">${mine ? '<span class="tag ally">You</span>' : relTags(x.rid)}</span></td>`
      + STAT_COLS.map(c => { const v = x[c.k], w = Math.max(0, v) / max[c.k]; return `<td class="${c.k === key ? 'on' : ''}"><div class="st-cell"><span class="num ${c.k === 'net' ? (v >= 0 ? 'good' : 'bad') : ''}">${c.fmt(v, x)}</span><div class="st-bar"><i style="width:${(w * 100).toFixed(1)}%"></i></div></div></td>`; }).join('') + '</tr>';
  });
  h += '</tbody></table></div><div class="small dim" style="margin-top:6px">Click a column, or one of your ranks above, to sort by it. Click a realm to open it in Diplomacy.</div>';
  return h;
}
ACT.stats = () => statsModal();
ACT.statSort = k => { UI.statSort = k; renderStats(); };
ACT.statRealm = rid => { closeModal(); if (+rid === S.player) { UI.panel = null; ACT.panel('court'); } else ACT.dipRealm(rid); };
