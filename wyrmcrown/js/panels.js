'use strict';
/* =====================================================================
   WYRMCROWN — side panels, player actions, title & nation selection
   ===================================================================== */

/* ------------------------------------------------------------ actions */
const ACT = {
  closePanel: () => { UI.panel = null; $('#panel').classList.add('hidden'); },
  panel: k => { if (k === 'missions') return missionsModal(); if (k === 'riders') return ridersModal(); if (k === 'stats') return statsModal(); if (UI.panel === k) return ACT.closePanel(); UI.panel = k; if (k === 'diplomacy') UI.dipRealm = null; $('#panel').classList.remove('hidden'); renderPanel(); },
  mode: k => { R.mode = k; R.polDirty = true; },
  speed: d => { S.speed = clamp(S.speed + (d === '+' ? 1 : -1), 1, 5); },
  setSpeed: i => { S.speed = +i; S.paused = false; },
  togglePause: () => { if (!UI.modalOpen) S.paused = !S.paused; },
  deselect: () => select(null),
  goProv: p => { centerOn(M.provs[+p].x, M.provs[+p].y); select('prov', +p); },
  selArmy: (id, go) => { const a = armyById(+id); if (!a) return; select('army', +id); if (go === 'go') { const [x, y] = armyPos(a); centerOn(x, y); } },
  selDragon: (id, go) => { const d = dragonById(+id); if (!d) return; select('dragon', +id); if (go === 'go' || (d.owner === WILD && d.state === 'lair')) centerOn(d.x, d.y); },
  dipRealm: rid => { UI.dipRealm = +rid; UI.panel = 'diplomacy'; $('#panel').classList.remove('hidden'); renderPanel(); },
  build: (p, k) => { if (startBuild(S.player, +p, k)) toast(`Construction of ${BUILDINGS[k].levels[S.provinces[+p].b[k]]} begins in ${S.provinces[+p].name}.`, 'good'); },
  dev: (p, k) => develop(S.player, +p, k),
  recruit: (p, t) => recruit(S.player, +p, t),
  rtpl: (p, k) => { if (recruitTemplate(S.player, +p, k)) toast(`A ${ARMY_TEMPLATES.find(x => x.key === k).name} begins mustering in ${S.provinces[+p].name}.`, 'good'); },
  rtplAuto: k => { const p = musterProvince(S.player); if (p < 0) return toast(`No province with ${CTRL.recruit}+ control can take more recruits.`, 'warn'); const v = canRecruitTemplate(S.player, p, ARMY_TEMPLATES.find(x => x.key === k)); if (!v.ok) return toast(v.why, 'warn'); ACT.rtpl(p, k); },
  mergeSel: () => { const list = (UI.multi || []).map(armyById).filter(a => a && a.battle < 0 && !a.retreat); const byProv = {}; for (const a of list) (byProv[a.prov] = byProv[a.prov] || []).push(a); for (const g of Object.values(byProv)) if (g.length > 1) mergeArmies(g); selectGroup((UI.multi || []).filter(id => armyById(id)), UI.multiD || []); },
  haltSel: () => { let n = 0; for (const id of UI.multi || []) { const a = armyById(id); if (a && haltArmy(a)) n++; } if (n) toast(`${n} arm${n > 1 ? 'ies' : 'y'} halted.`, 'info'); },
  dipFocusReset: () => setDipFocus(null),
  enforce: p => { if (enforceRule(S.player, +p)) toast(`Royal officers ride into ${S.provinces[+p].name}: +20 control.`, 'good'); },
  harsh: p => { const P = S.provinces[+p]; showModal({ title: 'Harsh Measures?', art: 'fire', html: `<p>Hang the ringleaders of <b>${esc(P.name)}</b> and quarter soldiers in every village. For two years its control target rises by 20 and its unrest falls at once${P.revolt ? ', and a quarter of the rebels die' : ''}.</p><p class="muted">Costs ${harshCost(P)} Sword points. The province is ravaged: +15 devastation.</p>`, opts: [{ label: 'Do it', cls: 'danger', fn: () => { if (harshMeasures(S.player, +p)) toast(`Harsh measures in ${P.name}.`, 'war'); } }, { label: 'Not now', fn: () => {} }], esc: 1 }); },
  charter: p => { const P = S.provinces[+p], had = P.charter; if (toggleCharter(S.player, +p)) toast(had ? `The charter of ${P.name} is revoked: −15 control.` : `${P.name} receives a charter of liberties.`, had ? 'warn' : 'good'); },
  dig: () => { const r = digForCrown(S.player); if (r === false) toast('Nothing yet. The diggers will try again in a few months.', 'info'); },
  storm: p => stormWalls(+p, S.player),
  split: id => { const a = armyById(+id); const b = a && splitArmy(a); if (b) select('army', b.id); },
  merge: id => { const a = armyById(+id); if (!a) return; mergeArmies([a, ...S.armies.filter(x => x !== a && x.owner === a.owner && x.prov === a.prov && x.battle < 0 && !x.retreat)]); },
  detachType: (id, t) => { const a = armyById(+id); const b = a && detachRegs(a, t); if (b) select('army', b.id); },
  halt: id => { const a = armyById(+id); if (a && haltArmy(a)) toast(`${a.name} halts in ${S.provinces[a.prov].name}.`, 'info'); },
  disband: id => { const a = armyById(+id); if (!a) return; showModal({ title: 'Disband Army?', html: `<p>Disband the <b>${esc(a.name)}</b> (${fmtK(armyMen(a))} men)? Its soldiers go home and cannot be recalled.</p>`, opts: [{ label: 'Disband', cls: 'danger', fn: () => { destroyArmy(a); } }, { label: 'Keep them', fn: () => {} }], esc: 1 }); },
  detachDragon: id => { const d = dragonById(+id); if (d) { detachFromArmy(d); d.state = 'idle'; } },
  dScorch: id => { const d = dragonById(+id); if (d) orderDragon(d, d.prov, 'scorch'); },
  dSiege: id => { const d = dragonById(+id); if (d) orderDragon(d, d.prov, 'siege'); },
  dAttach: (id, aid) => { const d = dragonById(+id); if (d) orderDragon(d, d.prov, 'attach', +aid); },
  dHome: id => { const d = dragonById(+id); if (d) sendHome(d); },
  dHunt: (id, wid) => { const d = dragonById(+id), w = dragonById(+wid); if (d && w) { orderDragon(d, w.state === 'lair' ? w.lair : w.prov, 'hunt', w.id); toast(`${d.name} flies to hunt ${w.name}.`, 'war'); } },
  bondModal: id => bondModal(dragonById(+id)),
  tameModal: id => tameModal(dragonById(+id)),
  unleash: id => { UI.targeting = { type: 'unleash', dragon: +id }; toast('Choose an enemy province: right-click it on the map. Esc to cancel.', 'warn'); },
  modalOpt: i => { const fn = UI.modalFns[+i]; closeModal(); if (fn) fn(); refreshUI(true); },
  toggleOutliner: () => { UI.olCollapsed = !UI.olCollapsed; renderOutliner(); },
  raiseStab: () => raiseStability(S.player),
  adv: t => buyAdvance(S.player, t),
  merc: () => { if (hireMercenaries(S.player)) toast('A mercenary company marches to your capital.', 'good'); },
  dipAct: (act, rid) => dipAction(act, +rid),
  peace: wid => peaceModal(S.wars.find(w => w.id === +wid)),
  leaveWar: wid => { const w = S.wars.find(x => x.id === +wid); if (!w) return; const side = w.att.includes(S.player) ? 'att' : 'def'; w[side] = w[side].filter(x => x !== S.player); for (const e of (side === 'att' ? w.def : w.att)) { S.realms[S.player].truces[e] = S.day + TRUCE_DAYS; S.realms[e].truces[S.player] = S.day + TRUCE_DAYS; } S.realms[S.player].prestige -= 5; for (const P of S.provinces) if (P.controller === S.player && (side === 'att' ? w.def : w.att).includes(P.owner)) P.controller = P.owner; ownershipChanged(); cleanupAfterPeace(); log(`You leave the ${w.name}.`, 'info', [S.player]); },
  chronTab: k => { UI.chronTab = k; renderPanel(); },
  proclaim: () => { if (concordProgress(S.player).ok) gameOver(true); },
  menu: () => menuModal(),
  save: () => saveGame(),
  load: () => loadPicker(),
  titleNew: () => openSelect(),
  titleContinue: () => { const last = savedSlots()[0]; if (last) loadGame(last.key); },
  titleLore: () => loreModal(),
  titleHelp: () => helpModal(),
  titleMusic: () => musicModal(),
  selRealm: rid => { UI.pick = +rid; renderSelect(); const c = M.provs[S.realms[+rid].capital]; centerOn(c.x, c.y, 0.75); },
  beginGame: () => beginGame(),
  backToTitle: () => { $('#select-screen').classList.add('hidden'); showTitle(); },
};
function centerOn(x, y, z) { CAM.tx = x; CAM.ty = y; if (z) CAM.tz = z; }

/* ------------------------------------------------------------ panel framework */
const PANELS = {
  court: { title: 'Court & Crown', render: panelCourt },
  economy: { title: 'The Treasury', render: panelEconomy },
  invest: { title: 'Investments', render: panelInvest },
  military: { title: 'Military', render: panelMilitary },
  wyrms: { title: 'The Wyrm Ledger', render: panelWyrms },
  diplomacy: { title: 'Diplomacy', render: panelDiplomacy },
  advances: { title: 'Advances', render: panelAdvances },
  chronicle: { title: 'The Chronicle', render: panelChronicle },
  help: { title: 'How to Rule', render: panelHelp },
};
function renderPanel() {
  const f = PANELS[UI.panel]; if (!f) return;
  const body = $('#panel-body'); const st = body.scrollTop;
  $('#panel-title').textContent = f.title;
  let html; try { html = f.render(); } catch (e) { console.error(e); html = '<p class="bad">Error rendering panel.</p>'; }
  if (body._html !== html) { body.innerHTML = html; body._html = html; body.scrollTop = st; }
  $$('canvas[data-dp]', body).forEach(c => { const d = dragonById(+c.dataset.dp); if (d) drawPortrait(c, d, false); });
  UI.lastPanel = performance.now();
}
function sec(title, inner) { return `<div class="sec"><h3>${title}</h3>${inner}</div>`; }

function charCard(c, label) {
  if (!c) return '';
  const d = c.dragon >= 0 ? dragonById(c.dragon) : null;
  return `<div class="card"><div class="row sp"><b>${esc(charName(c))}</b><span class="small dim">${label} · age ${c.age}</span></div>
    <div class="statline">${icon('crown')} ${c.adm} ${icon('envoy')} ${c.dip} ${icon('sword')} ${c.mil}${d ? ` · <span class="clickable gold" data-act="selDragon:${d.id}:go">${icon('dragon')} rides ${esc(d.name)}</span>` : ''}</div></div>`;
}
function panelCourt() {
  const r = S.realms[S.player];
  let h = `<div class="row" style="margin-bottom:8px"><img src="${heraldryDataURL(r.her, 96, 112)}" width="56" height="65"><div><h3 style="color:var(--gold-2);font-size:16px">${esc(r.name)}</h3><div class="muted">${esc(r.gov)} · ${FAITHS[r.faith].name} · ${CULTURES[r.culture].name}</div></div></div>`;
  h += charCard(charById(r.ruler), 'Ruler') + charCard(charById(r.heir), 'Heir');
  h += sec('Stability & Prestige', `<div class="row sp"><span>Stability <b>${r.stability > 0 ? '+' : ''}${r.stability}</b></span><button class="btn sm" data-act="raiseStab" ${r.stability >= 3 || r.crown < stabilityCost(r.id) ? 'disabled' : ''}>Raise (${stabilityCost(r.id)} Crown)</button></div>
    <div class="kv"><span>Prestige</span><span>${Math.round(r.prestige)}</span></div><div class="kv"><span>War exhaustion</span><span class="${r.warExh > 5 ? 'bad' : ''}">${fmt1(r.warExh)}</span></div>`);
  const cands = r.candidates.map(charById).filter(c => c && c.alive);
  h += sec('Candidates for the Kindling', cands.length ? cands.map(c => `<div class="listrow"><span>${esc(charName(c))}</span><span class="small dim">${RANKS[charRank(c)].name.toLowerCase()}, age ${c.age}</span><span style="margin-left:auto" class="small">skill <b>${c.skill}</b>${c.away ? ' · <i>away</i>' : ''}</span></div>`).join('') : '<div class="muted">None.</div>')
    + `<div class="small dim">Law of the wing: <b>${RIDER_LAWS[riderLaw(r)].name}</b>. Candidates may face an unbonded dragon in the Rite of Kindling, or set out to tame a wild one. New candidates come forward each year.</div><div class="btnrow"><button class="btn sm" data-act="riders">The Dragonriders (K)…</button></div>`;
  const riders = realmDragons(r.id);
  h += sec('Dragons of the Realm', riders.length ? riders.map(d => { const c = riderOf(d); const L = c && c.id !== r.ruler ? loyalty(c) : null; return `<div class="listrow clickable" data-act="selDragon:${d.id}:go">${icon('dragon')}<span>${esc(d.name)}</span><span class="small dim" style="margin-left:auto">${c ? esc(charName(c)) : '<span class="warn">unbonded</span>'}${L != null ? ` · <span style="color:${loyaltyColor(L)}">loyalty ${Math.round(L)}</span>` : ''}</span></div>`; }).join('') : '<div class="muted">You command no dragons.</div>');
  const cp = concordProgress(r.id), g = glassfields();
  const ck = b => (b ? '<span class="good">✔</span>' : '<span class="bad">✘</span>');
  h += sec('The Wyrmcrown', `<p class="small">The lost crown of the Concord lies somewhere beneath ${provLink(g)}. Whoever holds the Glassfields may dig for it.</p>
    <div class="kv"><span>${ck(cp.crown)} Possess the Wyrmcrown</span><span>${S.flags.crownFound != null ? 'Found by ' + esc(realmName(S.flags.crownFound)) : 'Lost'}</span></div>
    <div class="kv"><span>${ck(cp.share >= 0.33)} Hold a third of Aurath's wealth</span><span>${Math.round(cp.share * 100)}% / 33%</span></div>
    <div class="kv"><span>${ck(cp.wings >= 3)} Command three bonded dragons</span><span>${cp.wings} / 3</span></div>
    <div class="btnrow">${canDigCrown(r.id) ? '<button class="btn sm" data-act="dig">Dig in the Glassfields (100 gold)</button>' : ''}<button class="btn primary" data-act="proclaim" ${cp.ok ? '' : 'disabled'}>Proclaim the Concord Reborn</button></div>`);
  // the provinces slipping from your grip, worst first
  const rest = realmProvs(r.id).map(p => S.provinces[p]).filter(P => P.revolt || P.rebels > 0 || P.ctrl < 50)
    .sort((a, b) => (b.revolt ? 1000 : 0) + (b.rebels || 0) - (a.revolt ? 1000 : 0) - (a.rebels || 0) || a.ctrl - b.ctrl);
  if (rest.length) h += sec(`Restless Provinces (${rest.length})`, rest.slice(0, 14).map(P => {
    const st = P.revolt ? `<span class="bad">Revolt · ${revoltMonthsLeft(P)} mo</span>` : P.rebels > 0 ? `<span class="${P.rebels >= 60 ? 'bad' : 'warn'}">Unrest ${Math.round(P.rebels)}%</span>` : '';
    const v = canEnforce(r.id, P.id);
    return `<div class="listrow"><span>${provLink(P.id)}</span><span class="small" data-tipf="ctrl:${P.id}" style="margin-left:6px">${ctrlBadge({ ctrl: P.ctrl })}</span><span class="small" style="margin-left:auto">${st}</span>${P.revolt ? '' : `<button class="btn sm" data-act="enforce:${P.id}" ${v.ok ? '' : 'disabled'} data-tip="<h4>Enforce Rule</h4>+20 control at once, −30 unrest. Once a year.${v.ok ? '' : `<div class=bad>${esc(v.why)}</div>`}">Enforce ${enforceCost(P)}</button>`}</div>`;
  }).join('') + '<div class="small dim">Below 50 control a province yields less, below 40 it raises no troops, below 35 unrest gathers toward revolt. Hover a control value for its causes.</div>');
  return h;
}
function panelEconomy() {
  const r = S.realms[S.player], L = calcLedger(r.id);
  const kv = (k, v, c) => `<div class="kv"><span>${k}</span><span class="${c || ''}">${v}</span></div>`;
  let h = sec('Monthly Ledger', kv('Taxes', '+' + fmt1(L.tax), 'good') + kv('Production', '+' + fmt1(L.prod), 'good') + kv('Army upkeep', '−' + fmt1(L.armyUp), 'bad') + kv('Fortifications', '−' + fmt1(L.fortUp), 'bad') + kv('Dragon upkeep', '−' + fmt1(L.dragonUp), 'bad') + (L.trainUp ? kv('Dragon training', '−' + fmt1(L.trainUp), 'bad') : '') + (L.interest ? kv('Interest on debt', '−' + fmt1(L.interest), 'bad') : '') + '<div class="sep"></div>' + kv('<b>Balance</b>', signed(L.total), L.total >= 0 ? 'good' : 'bad'));
  h += sec('Aether', kv('Emberglass, arcana & mines', '+' + fmt1(L.aeIn), 'good') + kv('Ward-spires', '−' + fmt1(L.wardAe), 'bad') + kv('Mage circles', '−' + fmt1(L.mageAe), 'bad') + kv('<b>Balance</b>', signed(L.aeTotal), L.aeTotal >= 0 ? 'good' : 'bad'));
  h += sec('Manpower', kv('Available', fmtK(r.manpower)) + kv('Maximum', fmtK(maxManpower(r.id))) + kv('Recovery', '+' + fmtK(L.mpIn) + '/month', 'good'));
  const ps = realmProvs(r.id).slice().sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]));
  h += sec(`Provinces (${ps.length}) — development ${realmDev(r.id)}`, ps.map(p => { const P = S.provinces[p]; return `<div class="listrow clickable" data-act="goProv:${p}"><span>${esc(P.name)}</span><span class="small dim">${GOODS[P.good].name}</span><span style="margin-left:auto" class="small">${P.dev.tax}/${P.dev.prod}/${P.dev.mp}</span>${P.build ? ' ⚒' : ''}${P.controller !== P.owner ? ' <span class="tag war">occ.</span>' : ''}</div>`; }).join(''));
  return h;
}
/* ranks your provinces by return on investment, using the same formulas as calcLedger */
function panelInvest() {
  const r = S.realms[S.player];
  const taxM = 1 + r.stability * 0.05 + r.adv.state * 0.04, prodM = (1 + r.adv.commerce * 0.05) * (r.key === 'merrowgate' ? 1.15 : 1);
  const ps = realmProvs(r.id).map(p => S.provinces[p]).filter(P => P.controller === r.id && !M.provs[P.id].waste);
  const f = P => ctrlF(P) * devastF(P);
  const g = {
    tax: P => 0.28 * (P.b.temple ? 1.4 : 1) * f(P) * taxM,
    prod: P => GOODS[P.good].v * 0.1 * (P.b.market ? 1.5 : 1) * f(P) * prodM,
    mp: P => 55 * (P.b.barracks ? 1.5 : 1) * f(P),
  };
  const yrs = m => (m > 1200 ? '100+ yrs' : m >= 24 ? `${fmt1(m / 12)} yrs` : `${Math.round(m)} mo`);
  const note = P => `${P.build ? ' <span class="small dim">⚒</span>' : ''}${ctrlF(P) < 0.99 ? ` <span class="small warn" data-tipf="ctrl:${P.id}">${Math.round(ctrlF(P) * 100)}%</span>` : ''}${P.devastation > 5 ? ' <span class="small bad">ravaged</span>' : ''}`;
  // buildings: gold per month gained, payback time
  const bl = [];
  for (const P of ps) {
    if (!P.b.temple) bl.push({ P, k: 'temple', gain: P.dev.tax * 0.28 * 0.4 * f(P) * taxM });
    if (!P.b.market) bl.push({ P, k: 'market', gain: P.dev.prod * GOODS[P.good].v * 0.1 * 0.5 * f(P) * prodM });
  }
  for (const x of bl) { x.cost = buildCost(r.id, x.k, 0).gold; x.pay = x.gain > 0 ? x.cost / x.gain : 1e9; }
  bl.sort((a, b) => a.pay - b.pay);
  const bRow = x => { const v = canBuild(r.id, x.P.id, x.k); return `<div class="listrow">${icon(BUILDINGS[x.k].icon)}<span class="clickable" data-act="goProv:${x.P.id}">${esc(x.P.name)}</span>${note(x.P)}<span class="small dim" style="margin-left:auto" data-tip="Extra gold per month · time to pay back the cost">+${fmt1(x.gain)}/mo · ${yrs(x.pay)}</span><button class="btn sm" data-act="build:${x.P.id}:${x.k}" ${v.ok ? '' : `disabled data-tip="${esc(v.why)}"`}>${BUILDINGS[x.k].name} ${x.cost}g</button></div>`; };
  let h = `<p class="small dim">Your provinces ranked by return. Gains already include your stability, advances, control and devastation. Click a name to go there.</p>`;
  h += sec('Best Buildings (gold)', bl.slice(0, 10).map(bRow).join('') || '<div class="muted">Every temple and market is built.</div>');
  const extra = [];
  for (const P of ps) {
    if (M.provs[P.id].emberglass && !P.b.mine) extra.push(`<div class="listrow">${icon('mine')}<span class="clickable" data-act="goProv:${P.id}">${esc(P.name)}</span>${note(P)}<span class="small violet" style="margin-left:auto">+1.2 aether/mo</span><button class="btn sm" data-act="build:${P.id}:mine" ${canBuild(r.id, P.id, 'mine').ok ? '' : 'disabled'}>Mine ${buildCost(r.id, 'mine', 0).gold}g</button></div>`);
  }
  const bar2 = ps.filter(P => !P.b.barracks).map(P => ({ P, gain: P.dev.mp * 55 * 0.5 * f(P) })).sort((a, b) => b.gain - a.gain).slice(0, 4);
  for (const x of bar2) extra.push(`<div class="listrow">${icon('barracks')}<span class="clickable" data-act="goProv:${x.P.id}">${esc(x.P.name)}</span>${note(x.P)}<span class="small dim" style="margin-left:auto">+${Math.round(x.gain)} men/mo, +1 limit</span><button class="btn sm" data-act="build:${x.P.id}:barracks" ${canBuild(r.id, x.P.id, 'barracks').ok ? '' : 'disabled'}>Barracks ${buildCost(r.id, 'barracks', 0).gold}g</button></div>`);
  if (extra.length) h += sec('Aether & Manpower', extra.join(''));
  // development: gain per point spent
  const devSec = (k, title, unit, pts) => {
    const list = ps.map(P => { const c = devCost(P, k); return { P, c, gain: g[k](P), eff: g[k](P) / c }; }).sort((a, b) => b.eff - a.eff).slice(0, 6);
    return sec(`${title} <span class="small dim">(${r[pts]} ${ADV_PTS_NAME[pts]} points)</span>`, list.map(x => `<div class="listrow"><span class="clickable" data-act="goProv:${x.P.id}">${esc(x.P.name)}</span>${note(x.P)}<span class="small dim" style="margin-left:6px">${x.P.dev[k]}</span><span class="small dim" style="margin-left:auto">+${k === 'mp' ? Math.round(x.gain) : fmt1(x.gain)} ${unit}/mo</span><button class="btn sm" data-act="dev:${x.P.id}:${k}" ${r[pts] < x.c ? 'disabled' : ''}>+1 for ${x.c}</button></div>`).join(''));
  };
  h += devSec('tax', 'Develop Tax', 'gold', 'crown') + devSec('prod', 'Develop Production', 'gold', 'envoy') + devSec('mp', 'Develop Manpower', 'men', 'sword');
  return h;
}
const ADV_PTS_NAME = { crown: 'Crown', envoy: 'Envoy', sword: 'Sword' };
function panelMilitary() {
  const r = S.realms[S.player];
  let h = sec('Forces', `<div class="kv"><span>Regiments</span><span>${realmRegs(r.id)} / ${forceLimit(r.id)}</span></div><div class="kv"><span>Mage circles</span><span class="violet">${realmMageCircles(r.id)}</span></div><div class="kv"><span>Manpower</span><span>${fmtK(r.manpower)}</span></div><div class="kv"><span>Overall strength</span><span>${Math.round(realmMilitary(r.id))}</span></div>
    <div class="btnrow"><button class="btn sm" data-act="merc" ${r.gold < mercCost(r.id) ? 'disabled' : ''} data-tip="4 infantry and 2 cavalry, ready at once in your capital. No manpower needed, but upkeep is high.">Hire mercenaries (${mercCost(r.id)} gold)</button></div>`);
  const mp = musterProvince(r.id);
  h += sec('Raise an Army', `<div class="small dim" style="margin-bottom:6px">Every regiment trains at the same time and musters as one army${mp >= 0 ? ` in ${provLink(mp)}` : ''}. To raise one elsewhere, select one of your provinces.</div><div class="btnrow">` + ARMY_TEMPLATES.map(tpl => { const c = templateCost(tpl), v = mp >= 0 ? canRecruitTemplate(r.id, mp, tpl) : { ok: false, why: 'No province available' }; return `<button class="btn sm" data-act="rtplAuto:${tpl.key}" ${v.ok ? '' : 'disabled'} data-tip="<h4>${tpl.name}</h4>${Object.entries(tpl.regs).map(([t, k]) => `${k} ${UNITS[t].name}`).join(', ')}<br>${c.gold} gold · ${fmtK(c.men)} men · ${c.days} days${v.ok ? '' : `<div class=bad>${v.why}</div>`}">${tpl.name} <span class="small dim">${c.gold}g</span></button>`; }).join('') + '</div>');
  const armies = S.armies.filter(a => a.owner === r.id);
  h += sec('Armies', armies.length ? armies.map(a => `<div class="card clickable" data-act="selArmy:${a.id}:go"><div class="row sp"><b>${esc(a.name)}</b><span>${fmtK(armyMen(a))}</span></div><div class="small dim">${armyStatus(a)}</div>${bar(a.morale / maxMorale(a.owner), 'morale')}</div>`).join('') : '<div class="muted">No armies. Recruit regiments from a province.</div>');
  const ns = neighborsOf(r.id).concat(enemiesOf(r.id)).filter((v, i, a) => a.indexOf(v) === i);
  const me = realmMilitary(r.id);
  h += sec('Neighbours\' Strength', ns.map(n => { const s = realmMilitary(n); return `<div class="listrow clickable" data-act="dipRealm:${n}">${herImg(n, 20, 24)}<span>${esc(realmName(n))}</span>${atWar(r.id, n) ? '<span class="tag war">war</span>' : ''}<span style="margin-left:auto" class="${s > me ? 'bad' : 'good'}">${Math.round(s)}</span><span class="small dim">${icon('dragon')}${realmDragons(n).filter(d => d.rider >= 0).length}</span></div>`; }).join(''));
  h += sec('The Bastion & Ward System', `<p class="small">Walls stop armies; wards stop dragons. A fort with walls 2+ projects a <b>Zone of Control</b>: enemies cannot march between two provinces next to it without first taking it. Ward-spires weaken dragonfire in their province by up to 85% and wound dragons that fight, burn or besiege there; a Greater Spire also shelters every neighbouring province you hold.</p>`);
  return h;
}
function dragonRow(d, showOwner = true) {
  const known = d.owner !== WILD || d.known[S.player];
  if (!known && d.state !== 'dead') {
    const rum = d.rumor && d.rumor[S.player] != null ? `Rumoured near ${provLink(d.rumor[S.player])}` : 'Somewhere in Aurath…';
    return `<div class="card"><div class="row"><div style="width:72px;height:52px;display:flex;align-items:center;justify-content:center;font-family:var(--fT);font-size:22px;color:#6a5a40;border:1px solid var(--line-2);border-radius:5px">?</div><div><b class="dim">An unknown wyrm</b><div class="small dim">${rum}</div></div></div></div>`;
  }
  const mh = dragonMaxHp(d);
  return `<div class="card clickable" data-act="selDragon:${d.id}:go"><div class="row"><canvas class="portrait" data-dp="${d.id}" width="144" height="104" style="width:72px;height:52px"></canvas>
    <div style="flex:1;min-width:0"><div class="row sp"><b>${esc(d.name)}</b><span class="small dim">${dragonClassName(d)}, ${d.age}</span></div><div class="small" style="font-style:italic;color:#c8b898">${esc(d.epithet)}</div>
    <div class="small dim">${showOwner ? (d.owner === WILD ? '<span class="bad">Wild</span> · ' : esc(realmName(d.owner)) + ' · ') : ''}${d.state === 'dead' ? esc(d.diedHow || 'dead') : dragonStateText(d)}</div>${d.state !== 'dead' ? bar(d.hp / mh, 'hp') : ''}</div></div></div>`;
}
function panelWyrms() {
  const alive = livingDragons(), eggs = (S.eggs || []).length;
  let h = `<div class="card hl" style="text-align:center"><div style="font-family:var(--fT);font-size:30px;color:var(--gold-2)">${alive.length}</div><div class="muted">dragons remain in Aurath${eggs ? ` · ${eggs} egg${eggs > 1 ? 's' : ''} in the warmth` : ''}</div><div class="btnrow" style="justify-content:center"><button class="btn sm primary" data-act="riders">The Dragonriders: riders, loyalty, training (K)</button></div></div>`;
  const mine = alive.filter(d => d.owner === S.player);
  h += sec('Your Dragons', mine.length ? mine.map(d => dragonRow(d, false)).join('') : '<div class="muted">None. Tame a wild dragon, seize an eyrie, or find an egg.</div>');
  const others = alive.filter(d => d.owner >= 0 && d.owner !== S.player).sort((a, b) => a.owner - b.owner);
  h += sec('Dragons of Other Realms', others.map(d => dragonRow(d)).join(''));
  const wild = alive.filter(d => d.owner === WILD).sort((a, b) => (b.known[S.player] ? 1 : 0) - (a.known[S.player] ? 1 : 0));
  h += sec('Wild Dragons', wild.map(d => dragonRow(d)).join('') || '<div class="muted">None remain.</div>');
  const dead = S.dragons.filter(d => d.state === 'dead');
  if (dead.length) h += sec('The Fallen', dead.map(d => `<div class="listrow">${icon('skull')}<span>${esc(d.name)} ${esc(d.epithet)}</span><span class="small dim" style="margin-left:auto">${shortDate(d.diedDay || S.day)}</span></div>`).join(''));
  return h;
}
function relTags(rid) {
  const t = [];
  if (atWar(S.player, rid)) t.push('<span class="tag war">At war</span>');
  if (isAlly(S.player, rid)) t.push('<span class="tag ally">Ally</span>');
  if (S.realms[S.player].truces[rid] > S.day) t.push('<span class="tag truce">Truce</span>');
  if (S.realms[rid].access.includes(S.player)) t.push('<span class="tag truce">Access</span>');
  if ((S.realms[rid].dread[S.player] || 0) > 55) t.push('<span class="tag coal">Fears you</span>');
  return t.join(' ');
}
function panelDiplomacy() {
  const me = S.player;
  if (UI.dipRealm != null && UI.dipRealm !== me && S.realms[UI.dipRealm]) return panelRealm(UI.dipRealm);
  let h = '';
  const wars = warsOf(me);
  if (wars.length) h += sec('Your Wars', wars.map(w => { const ws = warScore(w, me); const lead = w.aLead === me || w.dLead === me; return `<div class="card"><div class="row sp"><b>${esc(w.name)}</b><span class="${ws >= 0 ? 'good' : 'bad'}">${signed(ws, 0)}</span></div>
    <div class="small dim">${w.att.map(realmName).join(', ')} <i>vs</i> ${w.def.map(realmName).join(', ')} · since ${shortDate(w.start)}</div>
    <div class="btnrow">${lead ? `<button class="btn sm primary" data-act="peace:${w.id}">Negotiate peace</button>` : `<button class="btn sm" data-act="leaveWar:${w.id}">Leave the war</button>`}</div></div>`; }).join(''));
  const list = S.realms.filter(r => r.alive && r.id !== me).sort((a, b) => opinion(b.id, me) - opinion(a.id, me));
  h += sec('Realms of Aurath', list.map(r => { const op = opinion(r.id, me); return `<div class="listrow clickable" data-act="dipRealm:${r.id}">${herImg(r.id, 26, 30)}<div style="min-width:0"><div>${esc(r.short)} ${relTags(r.id)}</div><div class="small dim">${esc(r.gov)} · ${icon('dragon')}${realmDragons(r.id).filter(d => d.rider >= 0).length}</div></div><span style="margin-left:auto" class="${op >= 0 ? 'good' : 'bad'}" data-tipf="opinion:${r.id}:${me}">${signed(op, 0)}</span></div>`; }).join(''));
  const others = S.wars.filter(w => !w.att.includes(me) && !w.def.includes(me));
  if (others.length) h += sec('Wars Elsewhere', others.map(w => `<div class="small">${esc(w.name)}: ${w.att.map(realmName).join(', ')} vs ${w.def.map(realmName).join(', ')}</div>`).join(''));
  return h;
}
function panelRealm(rid) {
  const r = S.realms[rid], me = S.player, M_ = S.realms[me];
  const op = opinion(rid, me), myop = opinion(me, rid), cb = casusBelli(me, rid);
  let h = `<div class="btnrow" style="margin:0 0 8px"><button class="btn sm" data-act="dipRealm:-1">← All realms</button></div>`;
  h += `<div class="row"><img src="${heraldryDataURL(r.her, 96, 112)}" width="60" height="70"><div><h3 style="color:var(--gold-2);font-size:16px">${esc(r.name)}</h3><div class="muted">${esc(r.gov)} · ${FAITHS[r.faith].name}</div><div>${relTags(rid)}</div></div></div>`;
  h += `<div class="card" style="margin-top:8px"><div class="kv"><span>Ruler</span><span>${esc(charName(charById(r.ruler)))}</span></div>
    <div class="kv"><span>Their opinion of you</span><span class="${op >= 0 ? 'good' : 'bad'}" data-tipf="opinion:${rid}:${me}">${signed(op, 0)} ⓘ</span></div>
    <div class="kv"><span>Your opinion of them</span><span data-tipf="opinion:${me}:${rid}">${signed(myop, 0)} ⓘ</span></div>
    <div class="kv"><span>Their dread of you</span><span class="${(r.dread[me] || 0) > 50 ? 'bad' : ''}">${Math.round(r.dread[me] || 0)}</span></div>
    <div class="kv"><span>Provinces / development</span><span>${realmProvs(rid).length} / ${realmDev(rid)}</span></div>
    <div class="kv"><span>Military strength</span><span class="${realmMilitary(rid) > realmMilitary(me) ? 'bad' : 'good'}">${Math.round(realmMilitary(rid))} <span class="dim">(you ${Math.round(realmMilitary(me))})</span></span></div>
    <div class="kv"><span>Allies</span><span>${r.allies.map(realmName).join(', ') || '—'}</span></div></div>`;
  const ds = realmDragons(rid);
  if (ds.length) h += sec('Their Dragons', ds.map(d => dragonRow(d, false)).join(''));
  const atw = atWar(me, rid), ally = isAlly(me, rid), truce = M_.truces[rid] > S.day;
  const btn = (act, label, ok, tip, cls = '') => `<button class="btn sm ${cls}" data-act="dipAct:${act}:${rid}" ${ok ? '' : 'disabled'} ${tip ? `data-tip="${esc(tip)}"` : ''}>${label}</button>`;
  h += sec('Diplomacy', `<div class="btnrow">
    ${btn('improve', `Improve relations (${DIP.improve.cost} Envoy)`, !atw && M_.envoy >= DIP.improve.cost, '+25 opinion, fading over time.')}
    ${btn('gift', `Send gift (${giftCost(me)} gold)`, !atw && M_.gold >= giftCost(me), '+30 opinion, fading over time.')}
    ${ally ? btn('break', 'Break alliance', !friendlySide(me, rid) || !atw, '', 'danger') : btn('ally', 'Propose alliance', !atw && M_.allies.length < 4, 'They will accept if they like you (opinion 25+) and see value in it.')}
    ${r.access.includes(me) ? '' : btn('access', 'Request military access', !atw, 'Lets your armies march through their lands.')}
    ${btn('claim', `Fabricate claim (${DIP.claim.cost} Envoy)`, !atw && M_.envoy >= DIP.claim.cost && sharesBorder(me, rid), 'Forge a claim on a bordering province — gives a casus belli.')}
  </div>`);
  if (!atw) h += sec('War', `<p class="small">Casus belli: <b>${cb.name}</b>${cb.key === 'none' ? ' <span class="bad">(−1 stability, Dread with every realm)</span>' : ''}${truce ? ' <span class="bad">— breaking the truce costs 2 stability</span>' : ''}</p>${btn('war', 'Declare war…', !ally && r.alive, '', 'danger')}`);
  else { const w = warBetween(me, rid); if (w && (w.aLead === me || w.dLead === me) && (w.aLead === rid || w.dLead === rid)) h += `<div class="btnrow"><button class="btn primary" data-act="peace:${w.id}">Negotiate peace</button></div>`; }
  h += `<p class="small dim" style="margin-top:10px"><i>${esc(REALM_DEFS[rid].desc)}</i></p>`;
  return h;
}
function dipAction(act, rid) {
  const me = S.player, r = S.realms[rid];
  switch (act) {
    case 'improve': if (improveRelations(me, rid)) toast(`Envoys depart for ${r.short}.`, 'good'); break;
    case 'gift': if (sendGift(me, rid)) toast(`${r.short} receives your gifts.`, 'good'); break;
    case 'ally': if (aiAcceptAlliance(rid, me)) { formAlliance(me, rid); toast(`${r.short} accepts your alliance!`, 'good'); } else toast(`${r.short} declines the alliance.`, 'bad'); break;
    case 'break': breakAlliance(me, rid); break;
    case 'access': if (aiAcceptAccess(rid, me)) { grantAccess(rid, me); toast(`${r.short} grants military access.`, 'good'); } else toast(`${r.short} refuses military access.`, 'bad'); break;
    case 'claim': { const p = realmProvs(rid).filter(q => M.provs[q].neighbors.some(k => S.provinces[k].owner === me) && !S.realms[me].claims.includes(q)).sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]))[0]; if (p != null && fabricateClaim(me, p)) toast(`You now claim ${S.provinces[p].name}.`, 'good'); break; }
    case 'war': declareWarModal(rid); break;
  }
}

function panelAdvances() {
  const r = S.realms[S.player];
  const eff = { state: l => `+${l * 4}% tax, −${l * 3}% building cost`, commerce: l => `+${l * 5}% production, −${l * 3}% Dread`, war: l => `+${l * 5}% damage, +${fmt1(l * 0.15)} morale, +${l * 3}% siege speed`, arcana: l => `+${l * 10}% mage power, +${l * 5}% ward strength` };
  let h = '<p class="small dim">Advances are bought with your ruler\'s points — and Arcana with Aether.</p>';
  for (const t of ['state', 'commerce', 'war', 'arcana']) {
    const A = ADVANCES[t], l = r.adv[t], c = advCost(r.id, t), pt = A.pts;
    const unlocks = Object.entries(BUILDINGS).flatMap(([k, B]) => B.reqTrack === t ? B.req.map((q, i) => [q, B.levels[i]]).filter(x => x[0] === l + 1) : []).map(x => x[1]);
    h += `<div class="card"><div class="row sp"><b>${A.name}</b><span class="gold" style="font-family:var(--fT)">${l}/10</span></div>${bar(l / 10, 'gold')}
      <div class="small" style="margin-top:4px">${A.desc}</div><div class="small dim">Now: ${eff[t](l)}</div>${unlocks.length ? `<div class="small violet">Next level unlocks: ${unlocks.join(', ')}</div>` : ''}
      <div class="btnrow"><button class="btn sm" data-act="adv:${t}" ${l >= 10 || r[pt] < c ? 'disabled' : ''}>Advance (${c} ${{ crown: 'Crown', envoy: 'Envoy', sword: 'Sword', aether: 'Aether' }[pt]})</button></div></div>`;
  }
  return h;
}
function panelChronicle() {
  const tabs = [['age', 'This Age'], ['lore', 'Lore'], ['realms', 'Realms'], ['log', 'Events']];
  let h = `<div class="tabs">${tabs.map(([k, n]) => `<button class="btn sm ${UI.chronTab === k ? 'on' : ''}" data-act="chronTab:${k}">${n}</button>`).join('')}</div>`;
  if (UI.chronTab === 'age') h += ageHtml();
  else if (UI.chronTab === 'lore') h += '<div class="lore">' + LORE.map(c => `<h3>${c.title}</h3>${c.text.map(p => `<p>${p}</p>`).join('')}`).join('') + '</div>';
  else if (UI.chronTab === 'realms') h += '<div class="lore">' + S.realms.map(r => `<div class="row clickable" data-act="dipRealm:${r.id}">${herImg(r.id, 26, 30)}<h3 style="margin:0">${esc(r.name)}</h3></div><p class="small">${esc(REALM_DEFS[r.id].desc)}</p>`).join('') + '</div>';
  else h += S.log.slice(0, 160).map(l => `<div class="logline"><span class="d">${shortDate(l.day)}</span><span class="${l.kind === 'bad' ? 'bad' : l.kind === 'good' ? 'good' : l.kind === 'world' ? 'gold' : ''}">${esc(l.text)}</span></div>`).join('');
  return h;
}
function panelHelp() { return HOW_TO_PLAY.map(([t, x]) => `<div class="card"><b>${t}</b><p class="small" style="margin:4px 0 0">${x}</p></div>`).join('') + '<p class="small dim">Keys: Space pause · 1–5 speed · WASD/arrows pan · Q/E zoom · Home capital · Esc close · M map mode · F5 quick-save.</p><div class="btnrow"><button class="btn sm" data-act="openKeys">All keyboard shortcuts (?)</button></div>'; }

/* ------------------------------------------------------------ modal flows */
function bondModal(d) {
  if (!d) return; const r = S.realms[S.player];
  const people = kindlingPeople(S.player, d);
  const death = Math.round((KINDLING_DEATH[d.temper] || 0.07) * 100);
  const role = c => c.id === r.ruler ? 'Your ruler! ' : c.id === r.heir ? 'Your heir. ' : RANKS[charRank(c)].name + '. ';
  showModal({ title: 'The Rite of Kindling', art: 'dragon', artDragon: d.key,
    html: `<p>${esc(d.name)} ${esc(d.epithet)} waits in the eyrie, eyes like coals. Who will stand before it and offer their blood? If the dragon accepts, a rider is born. Most of those it refuses walk out of the fire scarred but alive; about ${death} in a hundred burn.</p><p class="muted">The rite costs ${RITE_COST} gold. After a refusal ${esc(d.name)} will not sit for another rite for ${RITE_REST} days, and never again for the same candidate. ${d.refusals ? `It has refused ${d.refusals} candidate${d.refusals > 1 ? 's' : ''} before.` : ''} Under ${RIDER_LAWS[riderLaw(r)].name}, only ${RIDER_LAWS[riderLaw(r)].short.toLowerCase()} may come forward.</p>`,
    opts: people.map(c => ({ label: `${esc(charName(c))} — ${Math.round(bondChance(d, c) * 100)}% chance`, sub: `${role(c)}Skill ${c.skill}, age ${c.age}.`, cls: c.id === r.ruler ? 'danger' : '',
      fn: () => {
        const ok = attemptBond(S.player, d, c.id); if (ok == null) return;
        const res = ok === true ? { t: 'A Rider Is Born', art: 'dragon', x: `${esc(charName(c))} walks out of the fire with ember-scars along both arms and ${esc(d.name)}'s mind settling into theirs like a second heartbeat. The eyrie erupts in cheers.`, b: 'Glory to the Bond' }
          : ok === 'spurned' ? { t: 'The Dragon Refuses', art: 'fire', x: `${esc(d.name)} looks at ${esc(charName(c))} for a long moment, then turns its head away with a blast of heat that sets their cloak alight. They walk out of the eyrie scarred, but alive. The dragon will not look at them again.`, b: 'Another time' }
          : { t: 'The Dragon Refuses', art: 'fire', x: `${esc(d.name)} looks at ${esc(charName(c))} for a long moment, and opens its jaws. There is not enough left to bury.`, b: 'So it goes' };
        setTimeout(() => showModal({ title: res.t, art: res.art, artDragon: d.key, html: `<p>${res.x}</p>`, opts: [{ label: res.b, fn: () => {} }] }), 200);
      } }))
      .concat([{ label: people.length ? 'Not today' : 'No one may face it now', fn: () => {} }]) });
}
function tameModal(d) {
  if (!d) return; const r = S.realms[S.player];
  const people = [charById(r.heir), ...r.candidates.map(charById)].filter(c => c && c.alive && c.dragon < 0 && !c.away && !(c.hurtUntil > S.day) && lawAllows(r, c));
  const cp = M.provs[r.capital], lp = M.provs[d.lair]; const days = Math.round(15 + Math.hypot(cp.x - lp.x, cp.y - lp.y) / 14);
  const death = Math.round((TAMING_DEATH[d.temper] || 0.55) * 100);
  showModal({ title: `Taming ${d.name}`, art: 'dragon', artDragon: d.key,
    html: `<p>To tame a wild dragon, a candidate must walk into its lair alone and survive long enough to be heard. Wounded and younger dragons are easier. If it will not be tamed, about ${death} in a hundred who try it die there. The expedition costs ${tamingCost()} gold and takes about ${days} days.</p><p class="muted">${esc(d.name)}: ${dragonClassName(d)}, ${TEMPERS[d.temper].name.toLowerCase()}, health ${Math.round(d.hp / dragonMaxHp(d) * 100)}%.${d.renegade != null && (charById(d.renegade) || {}).alive ? ' Its renegade rider will not give it up easily: half the usual chance.' : ''}</p>`,
    opts: people.map(c => ({ label: `${esc(charName(c))} — ${Math.round(tameChance(d, c) * 100)}% chance`, sub: `${c.id === r.heir ? 'Your heir! ' : RANKS[charRank(c)].name + '. '}Skill ${c.skill}, age ${c.age}.`, fn: () => startTaming(S.player, d, c.id) }))
      .concat([{ label: 'Leave it be', fn: () => {} }]) });
}
function declareWarModal(rid) {
  const me = S.player, r = S.realms[rid]; const cb = casusBelli(me, rid);
  const theirAllies = r.allies.filter(a => a !== me && S.realms[a].alive), myAllies = S.realms[me].allies.filter(a => S.realms[a].alive && a !== rid);
  showModal({ title: `War with ${r.short}?`, art: 'fire',
    html: `<p>Casus belli: <b>${cb.name}</b>.${cb.key === 'none' ? ' <span class="bad">Without a just cause your stability will fall and every realm will dread you.</span>' : ''}</p>
      <div class="kv"><span>Your strength</span><span>${Math.round(realmMilitary(me))}</span></div><div class="kv"><span>Their strength</span><span>${Math.round(realmMilitary(rid))}</span></div>
      <div class="kv"><span>Their allies who may join</span><span>${theirAllies.map(realmName).join(', ') || '—'}</span></div><div class="kv"><span>Your allies who may join</span><span>${myAllies.map(realmName).join(', ') || '—'}</span></div>
      <div class="kv"><span>Their dragons</span><span>${realmDragons(rid).filter(d => d.rider >= 0).map(d => d.name).join(', ') || 'none'}</span></div>`,
    opts: [{ label: 'Declare war', cls: 'danger', fn: () => { declareWar(me, rid, cb.key); } }, { label: 'Not yet', fn: () => {} }] });
}
function peaceModal(w) {
  if (!w) return;
  const me = S.player; const ws = warScore(w, me);
  const mySide = w.att.includes(me) ? w.att : w.def, foeSide = mySide === w.att ? w.def : w.att;
  const foeLead = mySide === w.att ? w.dLead : w.aLead;
  const occ = []; for (let p = 0; p < M.P; p++) { const P = S.provinces[p]; if (foeSide.includes(P.owner) && mySide.includes(P.controller)) occ.push(p); }
  const maxGold = Math.max(0, Math.floor(S.realms[foeLead].gold));
  const rows = occ.map(p => `<label><input type="checkbox" data-pp="${p}"> ${esc(S.provinces[p].name)} <span class="dim small">(${esc(realmName(S.provinces[p].owner))}, dev ${provDev(S.provinces[p])})</span><span style="margin-left:auto" class="small">${Math.round(provPeaceCost(w, p, foeSide))}%</span></label>`).join('');
  const readTerms = () => { const provs = $$('#modal input[data-pp]').filter(i => i.checked).map(i => +i.dataset.pp); const gold = +($('#modal #pgold') ? $('#modal #pgold').value : 0); return { winner: me, provs, gold }; };
  showModal({ title: `Peace: ${w.name}`, art: 'court', wide: true,
    html: `<p>War score: <b class="${ws >= 0 ? 'good' : 'bad'}">${signed(ws, 0)}</b>. ${esc(realmName(foeLead))} will accept demands costing no more than the war score.</p>
      ${occ.length ? `<div class="peace-list">${rows}</div>` : '<p class="muted">You occupy none of their provinces.</p>'}
      <div class="row" style="margin-top:8px"><span>Gold</span><input type="range" id="pgold" min="0" max="${maxGold}" step="10" value="0" style="flex:1"><span id="pgold-v" style="width:60px">0</span></div>
      <div class="row sp" style="margin-top:6px"><span>Cost of demands</span><b id="pcost">0%</b></div>`,
    onOpen: m => { const upd = () => { const t = readTerms(); $('#pgold-v').textContent = t.gold; const c = peaceTermsCost(w, t); const pc = $('#pcost'); pc.textContent = c + '%'; pc.className = c <= ws ? 'good' : 'bad'; }; m.addEventListener('input', upd); m.addEventListener('change', upd); },
    opts: [
      { label: 'Send our demands', cls: 'primary', fn: () => { const t = readTerms(); if (!t.provs.length && !t.gold) { toast('Choose something to demand.', 'warn'); return; } if (aiAcceptPeace(foeLead, w, t)) makePeace(w, t); else toast(`${realmName(foeLead)} rejects your demands.`, 'bad'); } },
      { label: 'Offer white peace', sub: 'Everyone returns what they hold.', fn: () => { const t = { winner: null, provs: [], gold: 0 }; if (aiAcceptPeace(foeLead, w, t)) makePeace(w, t); else toast(`${realmName(foeLead)} refuses white peace.`, 'bad'); } },
      { label: 'Ask for their terms', sub: 'Hear what they would demand of you.', fn: () => { const t = theirTerms(w, foeLead); setTimeout(() => showModal({ title: 'Their Terms', art: 'court', html: describeTerms(w, t), opts: [{ label: 'Accept these terms', cls: 'danger', fn: () => makePeace(w, t) }, { label: 'Never', fn: () => {} }] }), 150); } },
      { label: 'Back', fn: () => {} }] });
}
function theirTerms(w, foe) {
  const ws = warScore(w, foe); const foeSide = w.att.includes(foe) ? w.att : w.def, mySide = foeSide === w.att ? w.def : w.att;
  const t = { winner: foe, provs: [], gold: 0 };
  if (ws <= 0) return { winner: null, provs: [], gold: 0 };
  const occ = []; for (let p = 0; p < M.P; p++) { const P = S.provinces[p]; if (mySide.includes(P.owner) && foeSide.includes(P.controller)) occ.push(p); }
  for (const p of occ.sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]))) { const t2 = { ...t, provs: t.provs.concat(p) }; if (peaceTermsCost(w, t2) <= ws) t.provs = t2.provs; }
  if (!t.provs.length) t.gold = Math.round(Math.max(0, S.realms[S.player].gold) * 0.5);
  return t;
}
function menuModal() {
  const auto = slotInfo(AUTO_KEY), mine = slotInfo(SAVE_KEY);
  showModal({ title: 'Wyrmcrown', art: 'maw', html: `<p class="muted" style="text-align:center">${dateStr(S.day)} · ${esc(S.realms[S.player].name)}</p>`,
    opts: [{ label: 'Resume', cls: 'primary', fn: () => {} },
      { label: 'Save the chronicle', sub: mine && mine.day != null ? `Your save: ${dateStr(mine.day)}, ${agoStr(mine.t)}. Autosave keeps a slot of its own.` : 'Kept in this browser. Autosave keeps a slot of its own.', fn: () => saveGame() },
      { label: 'Load a chronicle', sub: auto && auto.day != null ? `Last autosave: ${dateStr(auto.day)}.` : '', fn: () => loadPicker() },
      { label: 'Settings', sub: 'Interface size, autosave, music, keys.', fn: () => settingsModal() },
      { label: 'Music', fn: () => musicModal() },
      { label: 'How to rule', fn: () => { ACT.panel('help'); } },
      { label: 'Quit to title', cls: 'danger', fn: () => quitModal() }], esc: 0 });
}

/* ------------------------------------------------------------ music settings */
const MUSIC_INST = [['pad', 'Strings', 'the slow chords under everything'], ['drone', 'Low drone', 'the deep bass note'], ['lead', 'Flute and horn', 'the melody'], ['harp', 'Harp', 'peacetime arpeggios'], ['choir', 'Choir', 'sings while you are at war'], ['drums', 'War drums', 'a slow beat in peace, a march in war']];
function musicSettingsHtml() {
  const C = MUSIC.cfg, on = MUSIC.on;
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="btn sm${C[key] === v ? ' on' : ''}" data-act="mset:${key}:${v}">${l}</button>`).join('')}</div>`;
  const row = (label, ctl, hint) => `<div class="mlab">${label}</div><div>${ctl}${hint ? `<div class="mhint">${hint}</div>` : ''}</div>`;
  const rng = (key, v) => `<div class="rngrow"><input type="range" class="rng" data-m="${key}" min="0" max="100" step="1" value="${Math.round(v * 100)}"><span class="rngval" data-mv="${key}">${Math.round(v * 100)}%</span></div>`;
  const live = !MUSIC.started && on ? '<p class="mhint" style="text-align:center;margin:0 0 8px">The score begins at your first click on the map.</p>' : '';
  return `${live}<div class="mset${on ? '' : ' off'}">
    ${row('Music', `<div class="seg"><button class="btn sm${on ? ' on' : ''}" data-act="mset:on:1">On</button><button class="btn sm${on ? '' : ' on'}" data-act="mset:on:0">Off</button></div>`)}
    ${row('Volume', rng('vol', C.vol))}
    ${row('Mood', seg('mood', [['auto', 'Follow my wars'], ['peace', 'Always peaceful'], ['war', 'Always martial']]), 'By default the score darkens and the war drums march while you are at war.')}
    ${row('Tempo', seg('tempo', [[0.8, 'Slow'], [1, 'Stately'], [1.25, 'Lively']]))}
    ${row('Key', seg('key', [[-5, 'A minor'], [-2, 'C minor'], [0, 'D minor'], [2, 'E minor']]), 'Lower keys sound darker and heavier.')}
    ${row('Melody', seg('melody', [[0.4, 'Rare'], [1, 'Now and then'], [1.8, 'Often']]), 'How often the flute or horn plays a phrase.')}
    ${row('Hall', rng('hall', C.hall), 'How much the music echoes, from a small room to a great cathedral.')}
    ${row('Instruments', `<div class="seg wrap">${MUSIC_INST.map(([k, l, tip]) => `<button class="btn sm${C.inst[k] ? ' on' : ''}" data-act="mset:inst:${k}" data-tip="<h4>${l}</h4>${tip}.">${C.inst[k] ? '✓ ' : ''}${l}</button>`).join('')}</div>`)}
  </div>`;
}
function bindMusicSliders(m) {
  for (const el of m.querySelectorAll('input.rng')) el.addEventListener('input', () => {
    const k = el.dataset.m, v = +el.value / 100;
    setMusicCfg(k, v); const lab = m.querySelector(`[data-mv="${k}"]`); if (lab) lab.textContent = `${el.value}%`;
  });
}
function musicModal() {
  const inGame = UI.screen === 'game' && S;
  showModal({ title: 'Music', html: musicSettingsHtml(), onOpen: bindMusicSliders, esc: 0,
    opts: [{ label: inGame ? 'Back to the menu' : 'Done', cls: 'primary', fn: () => { if (inGame) menuModal(); } }, { label: 'Restore defaults', fn: () => { musicDefaults(); musicModal(); } }] });
}
function musicDefaults() {
  const C = MUSIC.cfg;
  Object.assign(C, { mood: 'auto', tempo: 1, key: 0, melody: 1 }); for (const k in C.inst) C.inst[k] = true;
  setMusicCfg('vol', 0.5); setMusicCfg('hall', 0.6); setMusicCfg('tempo', 1);
}
// one music setting changed in the menu: the score follows at the next bar
ACT.mset = (key, val) => {
  if (key === 'on') { if ((val === '1') !== MUSIC.on) toggleMusic(); if (MUSIC.on) startMusic(); }
  else if (key === 'inst' || key === 'mood') setMusicCfg(key, val);
  else setMusicCfg(key, +val);
  const m = $('#modal'), body = m && m.querySelector('.mbody');
  if (body) { body.innerHTML = musicSettingsHtml(); bindMusicSliders(m); }
};
function loreModal() {
  showModal({ title: 'The Chronicle of Aurath', art: 'maw', wide: true, html: '<div class="lore">' + LORE.map(c => `<h3>${c.title}</h3>${c.text.map(p => `<p>${p}</p>`).join('')}`).join('') + '</div>', opts: [{ label: 'Close the book', fn: () => {} }] });
}
function helpModal() {
  showModal({ title: 'How to Rule', art: 'dragon', wide: true, html: HOW_TO_PLAY.map(([t, x]) => `<p><b>${t}.</b> ${x}</p>`).join(''), opts: [{ label: 'Understood', fn: () => {} }] });
}

/* ------------------------------------------------------------ save / load */
const SAVE_KEY = 'wyrmcrown_save_v2'; // v2: the Sundered Lands map (v1 saves used the old single-continent map)
function saveGame() {
  try { writeSave(SAVE_KEY); toast(`Chronicle saved (${dateStr(S.day)}).`, 'good'); return true; }
  catch (e) { toast('Could not save: ' + e.message, 'bad'); return false; }
}
function hasSave() { return savedSlots().length > 0; }
function loadGame(key = SAVE_KEY) {
  let data; try { data = localStorage.getItem(key); } catch (e) { data = null; }
  if (!data) { toast('No saved chronicle found.', 'warn'); return false; }
  S = JSON.parse(data); S.paused = true; S.ended = false;
  // saves from before the ocean was widened: the lands (and every province) are the same, only moved east
  const shift = MAP_PAD - (S.mapPad || 0);
  if (shift) { for (const d of S.dragons) { if (d.x != null) d.x += shift; if (d.px != null) d.px += shift; } S.mapPad = MAP_PAD; }
  for (const d of S.dragons) d._ang = null;
  ownershipChanged();
  migrateControl(); // saves from before the control system
  $('#title-screen').classList.add('hidden'); $('#select-screen').classList.add('hidden');
  enterGame();
  toast(`Chronicle loaded: ${dateStr(S.day)}.`, 'good');
  return true;
}

/* ------------------------------------------------------------ title & select */
function showTitle() {
  UI.screen = 'title';
  $('#title-screen').classList.remove('hidden'); $('#hud').classList.add('hidden');
  const last = savedSlots()[0], cb = $('#btn-continue');
  cb.disabled = !last;
  cb.innerHTML = 'Continue' + (last && last.info.day != null ? `<small>${esc(last.info.realm || '')} · ${dateStr(last.info.day)}</small>` : '');
  const c = $('#title-canvas'); const ctx = c.getContext('2d');
  const drag = [{ key: 'solkaratha' }, { key: 'saryntai' }, { key: 'xochital' }].map((d, i) => ({ colors: DRAGON_DEFS.find(x => x.key === d.key).colors, ph: i * 2.1, sp: 0.06 + i * 0.015, r: 0.3 + i * 0.12, size: 260 - i * 60 }));
  const t0 = performance.now();
  const loop = () => {
    if (UI.screen !== 'title') return;
    const W = c.width = innerWidth, H = c.height = innerHeight; const t = (performance.now() - t0) / 1000;
    const z = Math.max(W / MAP_W, H / MAP_H) * 1.35; const cx = MAP_W * 0.5 + Math.sin(t * 0.03) * 300, cy = MAP_H * 0.5 + Math.cos(t * 0.025) * 140;
    ctx.setTransform(z, 0, 0, z, W / 2 - cx * z, H / 2 - cy * z);
    ctx.drawImage(R.terrain, 0, 0, MAP_W, MAP_H);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 + 0.1 * Math.sin(t); ctx.drawImage(R.sprites.glow, MAW.x - 170, MAW.y - 170, 340, 340); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(8,5,3,0.72)'); g.addColorStop(0.5, 'rgba(8,5,3,0.35)'); g.addColorStop(1, 'rgba(8,5,3,0.85)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const d of drag) {
      const a = t * d.sp + d.ph; const x = W / 2 + Math.cos(a) * W * d.r * 1.2, y = H / 2 + Math.sin(a * 1.3) * H * d.r * 0.7; const ang = Math.atan2(Math.cos(a * 1.3) * 1.3 * H * d.r * 0.7, -Math.sin(a) * W * d.r * 1.2);
      drawDragon(ctx, x + d.size * 0.35, y + d.size * 0.5, ang, d.size, d.colors, 0.55 + 0.45 * Math.cos(t * 3 + d.ph), { shadow: true, phase: t * 2 + d.ph });
      drawDragon(ctx, x, y, ang, d.size, d.colors, 0.55 + 0.45 * Math.cos(t * 3 + d.ph), { phase: t * 2 + d.ph });
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 60; i++) { const sx = (hash2(i, 7) * W + Math.sin(t * 0.5 + i) * 30), sy = H - ((t * (20 + hash2(i, 3) * 40) + hash2(i, 9) * H) % H); ctx.globalAlpha = 0.6 * hash2(i, 5); ctx.drawImage(R.sprites.ember, sx, sy, 7, 7); }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.7)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    requestAnimationFrame(loop);
  };
  loop();
}
function openSelect() {
  $('#title-screen').classList.add('hidden');
  newGame('caldria'); S.player = -1; S.realms.forEach(r => { r.ai = true; });
  UI.screen = 'select'; UI.pick = 0; R.mode = 'political'; R.polDirty = true;
  CAM.x = CAM.tx = MAP_W / 2; CAM.y = CAM.ty = MAP_H / 2; CAM.zoom = CAM.tz = Math.max(R.cw / MAP_W, R.ch / MAP_H) * 0.95;
  $('#select-screen').classList.remove('hidden');
  renderSelect();
  ACT.selRealm(S.realms.findIndex(r => r.key === 'caldria'));
}
function renderSelect() {
  const groups = {};
  for (const r of S.realms) { const d = REALM_DEFS[r.id].difficulty; (groups[d] = groups[d] || []).push(r); }
  const order = ['Easy', 'Medium', 'Hard', 'Very Hard'];
  const list = order.filter(g => groups[g]).map(g => `<div class="sel-group">${g}</div>` + groups[g].map(r => `<div class="sel-item ${UI.pick === r.id ? 'on' : ''}" data-act="selRealm:${r.id}"><img src="${heraldryDataURL(r.her, 52, 60)}"><span class="nm">${esc(r.short)}</span><span class="dg">${realmDragons(r.id).length ? icon('dragon') + realmDragons(r.id).length : ''}</span></div>`).join('')).join('');
  const r = S.realms[UI.pick], rd = REALM_DEFS[UI.pick];
  const ru = charById(r.ruler); const ds = realmDragons(r.id);
  const card = `<div class="scroll"><img class="big-her" src="${heraldryDataURL(r.her, 184, 216)}"><h2>${esc(r.name)}</h2><div class="tagline">${esc(rd.tag)}</div>
    <div class="small dim">${esc(r.gov)} · ${FAITHS[r.faith].name} · ${CULTURES[r.culture].name}</div><div class="small dim">Difficulty: <b>${rd.difficulty}</b></div>
    <div class="desc">${esc(rd.desc)}</div><div class="sep"></div>
    <div class="grid2 small"><div class="kv"><span>Ruler</span><span>${esc(charName(ru))}</span></div><div class="kv"><span>Provinces</span><span>${realmProvs(r.id).length}</span></div>
    <div class="kv"><span>Development</span><span>${realmDev(r.id)}</span></div><div class="kv"><span>Armies</span><span>${fmtK(S.armies.filter(a => a.owner === r.id).reduce((m, a) => m + armyMen(a), 0))}</span></div>
    <div class="kv"><span>Mage circles</span><span>${realmMageCircles(r.id)}</span></div><div class="kv"><span>Treasury</span><span>${r.gold}</span></div>
    <div class="kv"><span>Allies</span><span>${r.allies.map(realmName).join(', ') || '—'}</span></div><div class="kv"><span>Ruler skills</span><span>${ru.adm}/${ru.dip}/${ru.mil}</span></div></div>
    <div class="sep"></div><div class="small gold" style="font-family:var(--fT);letter-spacing:.1em">DRAGONS</div>
    <div class="dragon-strip">${ds.length ? ds.map(d => `<div class="dp"><canvas data-dp="${d.id}" width="172" height="140"></canvas><div><b>${esc(d.name)}</b></div><div class="dim">${d.rider >= 0 ? 'bonded' : 'unbonded'}</div></div>`).join('') : '<span class="muted">None. This realm must rely on walls, wards and mages.</span>'}</div></div>
    <div class="go"><button class="btn" data-act="backToTitle">Back</button><button class="btn primary" data-act="beginGame">Rule ${esc(r.short)}</button></div>`;
  $('#select-screen').innerHTML = `<div class="sel-list frame"><h2>Choose Your Realm</h2><div class="scroll">${list}</div></div><div class="sel-card frame">${card}</div>`;
  $$('#select-screen canvas[data-dp]').forEach(c => drawPortrait(c, dragonById(+c.dataset.dp), false));
}
function beginGame() {
  S.player = UI.pick; S.realms.forEach(r => { r.ai = r.id !== S.player; });
  $('#select-screen').classList.add('hidden');
  enterGame();
  const r = S.realms[S.player];
  showModal({ title: r.name, art: realmDragons(r.id).length ? 'dragon' : 'court', artDragon: (realmDragons(r.id)[0] || {}).key,
    html: `<p>${esc(REALM_DEFS[r.id].desc)}</p><p class="muted">It is ${dateStr(S.day)}. Twenty-six dragons remain in Aurath. Your realm's ambitions are in <b>Missions</b> (the scroll in the left bar, or <b>G</b>). The game is paused — press <b>Space</b> or a speed button when you are ready.</p>`,
    opts: [{ label: 'Take the throne', cls: 'primary', fn: () => {} }] });
}
function enterGame() {
  UI.screen = 'game';
  $('#hud').classList.remove('hidden');
  const c = M.provs[S.realms[S.player].capital];
  CAM.x = CAM.tx = c.x; CAM.y = CAM.ty = c.y; CAM.zoom = CAM.tz = 0.85;
  S._vis = null; updateVision(); R.fogDirty = true;
  R.polDirty = true; R.miniDirty = true; select(null); refreshUI(true);
}
