'use strict';
/* =====================================================================
   WYRMCROWN — HUD: top bar, selection panel, outliner, modals, tooltips
   ===================================================================== */

const UI = { sel: null, panel: null, modalOpen: false, modalQueue: [], modalFns: [], wasPaused: false, targeting: null, mouseDown: false,
  olCollapsed: false, chronTab: 'age', dipRealm: null, lastSel: 0, lastOl: 0, lastTop: 0, artAnim: null };
const SPEEDS = [0, 1, 2.5, 5, 10, 20];

function herImg(rid, w = 30, h = 35) { const r = S.realms[rid]; if (!r) return ''; return `<img class="her" src="${heraldryDataURL(r.her, w * 2, h * 2)}" width="${w}" height="${h}" alt="">`; }
function realmName(rid) { return rid === WILD ? 'Wild' : S.realms[rid] ? S.realms[rid].short : '—'; }
function realmLink(rid) { return rid === WILD ? '<span class="bad">Wild</span>' : `<span class="clickable gold" data-act="dipRealm:${rid}">${esc(realmName(rid))}</span>`; }
function provLink(p) { return `<span class="clickable gold" data-act="goProv:${p}">${esc(S.provinces[p].name)}</span>`; }
function bar(v, cls = '') { return `<div class="bar ${cls}"><i style="width:${clamp(v * 100, 0, 100).toFixed(1)}%"></i></div>`; }

/* ------------------------------------------------------------ init */
function initUI() {
  const nav = [['court', 'crown', 'Court & Crown'], ['economy', 'gold', 'Treasury'], ['invest', 'development', 'Investments'],['military', 'war', 'Military'], ['riders', 'dragon', 'Dragons & Riders'], ['diplomacy', 'diplomacy', 'Diplomacy'], ['advances', 'advances', 'Advances'], ['missions', 'missions', 'Missions'], ['chronicle', 'chronicle', 'Chronicle'], ['stats', 'chart', 'Statistics'], ['help', 'help', 'How to Rule']];
  $('#leftnav').innerHTML = nav.map(([k, ic, t]) => `<div class="nb" data-act="panel:${k}" data-tip="<div class='tip1'><h4>${t}</h4><kbd>${(panelKey(k) || '').toUpperCase()}</kbd></div>" id="nb-${k}">${icon(ic)}</div>`).join('');
  $('#modes').innerHTML = MAP_MODES.map(m => `<button class="btn icon" data-act="mode:${m.key}" id="mm-${m.key}" data-tip="<div class='tip1'><h4>${m.name}</h4><span class='dim'>map</span></div>">${icon({ political: 'political', terrain: 'terrain', development: 'development', diplomacy: 'diplomacy', wards: 'wards', dragons: 'dragon', faith: 'faith', control: 'flag' }[m.key])}</button>`).join('');
  buildTopbar();
  document.addEventListener('click', onActClick);
  document.addEventListener('mouseover', onTipOver);
  document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('[data-tip],[data-tipf]')) hideTip(); });
  document.addEventListener('mousemove', e => { UI.mx = e.clientX; UI.my = e.clientY; if (!$('#tip').classList.contains('hidden')) placeTip(); });
  document.addEventListener('mousedown', () => { UI.mouseDown = true; });
  document.addEventListener('mouseup', () => { UI.mouseDown = false; });
  $('#minimap').addEventListener('mousedown', e => { const r = e.target.getBoundingClientRect(); const go = ev => { CAM.x = (ev.clientX - r.left) / r.width * MAP_W; CAM.y = (ev.clientY - r.top) / r.height * MAP_H; }; go(e); const mv = ev => go(ev); const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); }; window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up); });
}
function onActClick(e) {
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.classList.contains('dis')) return;
  const [act, ...args] = b.dataset.act.split(':');
  const fn = ACT[act]; if (!fn) { console.warn('no action', act); return; }
  fn(...args, b, e);
  hideTip();
  refreshUI(true);
}

/* ------------------------------------------------------------ top bar */
function buildTopbar() {
  const res = (id, ic, tipf) => `<div class="res" id="r-${id}" data-tipf="${tipf}">${icon(ic)}<span class="v" id="v-${id}"></span><span class="d" id="d-${id}"></span></div>`;
  $('#topbar').innerHTML = `
    <div class="tb-realm" data-act="panel:court"><img id="tb-flag" alt=""><div><div class="tb-name" id="tb-name"></div><div class="tb-ruler" id="tb-ruler"></div></div></div>
    ${res('gold', 'gold', 'gold')}${res('mp', 'manpower', 'mp')}${res('ae', 'aether', 'ae')}${res('pr', 'prestige', 'pr')}${res('st', 'stability', 'st')}
    ${res('cr', 'crown', 'pts:crown')}${res('en', 'envoy', 'pts:envoy')}${res('sw', 'sword', 'pts:sword')}${res('fl', 'fl', 'fl')}${res('dr', 'dragon', 'dr')}
    <div class="res" id="r-war" data-tipf="war">${icon('war')}<span class="v" id="v-war"></span></div>
    <div class="tb-space"></div>
    <div class="tb-date"><div class="dt" id="tb-date"></div>
      <div class="speed"><button class="btn sm pp" data-act="speed:-">−</button><span id="tb-pips"></span><button class="btn sm pp" data-act="speed:+">+</button>
      <button class="btn sm pp" data-act="togglePause" id="tb-pause" style="width:34px">❚❚</button><span class="paused-flag" id="tb-paused">PAUSED</span></div></div>
    <button class="btn" data-act="menu" style="margin-left:6px">MENU</button>`;
}
function updateTopbar() {
  const r = S.realms[S.player]; if (!r) return;
  const L = r.ledger || calcLedger(r.id);
  const fl = $('#tb-flag'); const src = heraldryDataURL(r.her, 76, 88); if (fl.src !== src) fl.src = src;
  $('#tb-name').textContent = r.short; $('#tb-ruler').textContent = charName(charById(r.ruler));
  const set = (id, v, d, dcls) => { $('#v-' + id).textContent = v; const de = $('#d-' + id); if (de) { de.textContent = d || ''; de.className = 'd ' + (dcls || ''); } };
  set('gold', fmtK(r.gold), signed(L.total), L.total >= 0 ? 'good' : 'bad');
  set('mp', fmtK(r.manpower), '/' + fmtK(maxManpower(r.id)), 'dim');
  set('ae', Math.round(r.aether), signed(L.aeTotal), L.aeTotal >= 0 ? 'good' : 'bad');
  set('pr', Math.round(r.prestige)); set('st', (r.stability > 0 ? '+' : '') + r.stability);
  set('cr', Math.floor(r.crown)); set('en', Math.floor(r.envoy)); set('sw', Math.floor(r.sword));
  const regs = realmRegs(r.id), fll = forceLimit(r.id); set('fl', regs + '/' + fll, '', ''); $('#v-fl').className = 'v ' + (regs > fll ? 'bad' : '');
  const bonded = realmDragons(r.id).filter(d => d.rider >= 0).length, all = realmDragons(r.id).length; set('dr', bonded + (all > bonded ? `+${all - bonded}` : ''));
  const wars = warsOf(r.id).length; $('#r-war').style.display = wars ? '' : 'none'; $('#v-war').textContent = wars;
  $('#tb-date').textContent = dateStr(S.day);
  $('#tb-pips').innerHTML = [1, 2, 3, 4, 5].map(i => `<span class="pip ${S.speed >= i ? 'on' : ''}" data-act="setSpeed:${i}"></span>`).join('');
  $('#tb-pause').textContent = S.paused ? '▶' : '❚❚';
  $('#tb-paused').style.visibility = S.paused ? 'visible' : 'hidden';
  for (const m of MAP_MODES) { const b = $('#mm-' + m.key); if (b) b.classList.toggle('on', R.mode === m.key); }
  $$('#leftnav .nb').forEach(n => n.classList.toggle('on', n.id === 'nb-' + UI.panel));
}

/* ------------------------------------------------------------ tooltips */
const TIPS = {
  gold: () => { const r = S.realms[S.player], L = r.ledger || calcLedger(r.id); return `<h4>Treasury: ${Math.round(r.gold)} gold</h4>
    <div class="kv"><span>Taxes</span><span class="good">+${fmt1(L.tax)}</span></div><div class="kv"><span>Production</span><span class="good">+${fmt1(L.prod)}</span></div>
    <div class="kv"><span>Armies</span><span class="bad">−${fmt1(L.armyUp)}</span></div><div class="kv"><span>Fortifications</span><span class="bad">−${fmt1(L.fortUp)}</span></div>
    <div class="kv"><span>Dragons</span><span class="bad">−${fmt1(L.dragonUp)}</span></div>${L.interest ? `<div class="kv"><span>Debt interest</span><span class="bad">−${fmt1(L.interest)}</span></div>` : ''}
    <div class="sep"></div><div class="kv"><span>Monthly</span><span class="${L.total >= 0 ? 'good' : 'bad'}">${signed(L.total)}</span></div>${L.overFL ? `<div class="bad small">Over force limit by ${L.overFL}: army upkeep increased.</div>` : ''}`; },
  mp: () => { const r = S.realms[S.player], L = r.ledger || calcLedger(r.id); return `<h4>Manpower: ${fmtK(r.manpower)} / ${fmtK(maxManpower(r.id))}</h4><div class="kv"><span>Recovery</span><span class="good">+${fmtK(L.mpIn)} a month</span></div><span class="dim">Raises and refills regiments.</span>`; },
  ae: () => { const r = S.realms[S.player], L = r.ledger || calcLedger(r.id); return `<h4>Aether: ${Math.round(r.aether)}</h4><div class="kv"><span>Emberglass & mines</span><span class="good">+${fmt1(L.aeIn)}</span></div>${L.wardAe >= 0.05 ? `<div class="kv"><span>Ward-spires</span><span class="bad">−${fmt1(L.wardAe)}</span></div>` : ''}${L.mageAe >= 0.05 ? `<div class="kv"><span>Mage circles</span><span class="bad">−${fmt1(L.mageAe)}</span></div>` : ''}<div class="sep"></div><span class="dim">At zero, mage circles waste away.</span>`; },
  pr: () => `<h4>Prestige: ${Math.round(S.realms[S.player].prestige)}</h4>From victories, slain dragons and Kindlings. Raises morale and respect; slowly fades.`,
  st: () => `<h4>Stability: ${S.realms[S.player].stability}</h4>Each point: +5% tax, +6 control everywhere. Raise it in the Court with Crown points.`,
  pts: k => { const r = S.realms[S.player], ru = charById(r.ruler); const st = { crown: ru.adm, envoy: ru.dip, sword: ru.mil }[k], ms = rmod(r.id, k + 'M') - tmod(r.id, k + 'M'), ts = tmod(r.id, k + 'M'); return `<h4>${{ crown: 'Crown', envoy: 'Envoy', sword: 'Sword' }[k]} points: ${Math.floor(r[k])}</h4><div class="kv"><span>A month</span><span class="good">+${pointsIncome(r.id, k)}</span></div><div class="kv"><span>Ruler's ${{ crown: 'administration', envoy: 'diplomacy', sword: 'martial' }[k]}</span><span>${st}</span></div>${ms ? `<div class="kv"><span>Missions</span><span>+${ms}</span></div>` : ''}${ts ? `<div class="kv"><span>Advances</span><span>+${fmt1(ts)}</span></div>` : ''}<div class="sep"></div><span class="dim">${{ crown: 'Statecraft and Dragonlore advances, tax, stability, enforcing rule.', envoy: 'Commerce advances, production, relations, claims.', sword: 'Warcraft and Dragonlore advances, manpower, harsh measures.' }[k]}</span>`; },
  fl: () => `<h4>Force limit: ${realmRegs(S.player)} / ${forceLimit(S.player)}</h4>Regiments, not counting mage circles. Going over raises upkeep sharply.`,
  dr: () => { const ds = realmDragons(S.player); return `<h4>Your dragons</h4>${ds.length ? ds.map(d => `${d.name} — ${d.rider >= 0 ? 'ridden by ' + charName(riderOf(d)) : '<span class="dim">unbonded</span>'}`).join('<br>') : 'You have no dragons. Tame a wild one, or find an egg.'}`; },
  war: () => warsOf(S.player).map(w => `<b>${esc(w.name)}</b>: war score ${signed(warScore(w, S.player), 0)}`).join('<br>'),
  build: (p, k) => buildTip(+p, k),
  dev: (p, k) => { const P = S.provinces[+p]; return `<h4>${{ tax: 'Tax', prod: 'Production', mp: 'Manpower' }[k]} development: ${P.dev[k]}</h4>Increase for <b>${devCost(P, k)}</b> ${{ tax: 'Crown', prod: 'Envoy', mp: 'Sword' }[k]} points.`; },
  rec: (p, t) => { const u = UNITS[t], tier = unitTier(S.player, t), rc = recruitCost(S.player, t); const v = canRecruit(S.player, +p, t); return `<h4>${unitName(S.player, t)}</h4>${u.desc}${tier ? `<div class="good small">Better arms from your advances (tier ${tier + 1} of ${UNIT_TIERS[t].length}).</div>` : ''}<div class="sep"></div><div class="kv"><span>Cost</span><span>${rc.gold} gold${u.aether ? `, ${u.aether} aether` : ''}</span></div><div class="kv"><span>Men</span><span>${u.men}</span></div><div class="kv"><span>Upkeep</span><span>${u.upkeep}/month</span></div><div class="kv"><span>Training</span><span>${u.days} days</span></div>${v.ok ? '' : `<div class="bad">${v.why}</div>`}`; },
  ctrl: p => ctrlTip(+p),
  opinion: (a, b) => { const br = opinionBreakdown(+a, +b); return `<h4>${realmName(+a)}'s opinion of ${realmName(+b)}: ${opinion(+a, +b)}</h4>` + br.map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span class="${v >= 0 ? 'good' : 'bad'}">${signed(v, 0)}</span></div>`).join(''); },
};
/* control: where the target comes from, which way it is heading and what it costs you */
function ctrlTip(p) {
  const P = S.provinces[p], r = S.realms[P.owner]; if (!r) return '';
  const tgt = ctrlTarget(p);
  const trend = P.controller !== P.owner ? 'frozen while occupied' : Math.abs(tgt - P.ctrl) < 0.5 ? 'steady' : tgt > P.ctrl ? `rising ${fmt1(Math.min(tgt - P.ctrl, ctrlRise(r, dragonAwe(p, P.owner).v)))} a month` : `falling ${fmt1(Math.min(P.ctrl - tgt, CTRL_FALL))} a month`;
  let h = `<h4>Control: ${Math.floor(P.ctrl)} → ${Math.round(tgt)}</h4><span class="dim">Drifts toward its target, ${trend}.</span><div class="sep"></div>`;
  h += ctrlBreakdown(p).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><span class="${v >= 0 ? 'good' : 'bad'}">${signed(v, 0)}</span></div>`).join('');
  h += `<div class="sep"></div>Yields <b>${Math.round(ctrlF(P) * 100)}%</b> of its taxes, production and men${P.charter ? ' (halved by its charter)' : ''}.`;
  if (P.revolt) h += `<br><span class="bad">In revolt: it yields nothing.</span>`;
  else {
    if (P.ctrl < CTRL.recruit) h += `<br><span class="bad">Too restless to raise troops (needs ${CTRL.recruit}).</span>`;
    if (P.ctrl < CTRL.unrest) h += `<br><span class="bad">Unrest gathers below ${CTRL.unrest}.</span>`;
  }
  if (P.home !== P.owner && S.realms[P.home]) h += `<br><span class="dim">Its people count themselves ${esc(S.realms[P.home].adj)}${P.ctrl >= 60 ? `: held at 60+ control they will be ${esc(r.adj)} in ${Math.ceil((CTRL.assimilate - (P.assim || 0)) / 12)} years` : '. Hold it at 60+ control for fifteen years to change that'}.</span>`;
  return h;
}
/* the control card in the province panel: the bar, unrest, a revolt, and the crown's decrees */
function ctrlCard(p) {
  const P = S.provinces[p], tgt = ctrlTarget(p), own = P.owner === S.player;
  let h = `<div class="card ctrl-card${P.revolt ? ' revolt' : ''}">`;
  if (P.revolt) {
    const v = P.revolt, left = revoltMonthsLeft(P);
    const fighting = S.armies.some(a => a.prov === p && a.next < 0 && a.battle < 0 && !a.retreat && (a.owner === P.owner || isAlly(a.owner, P.owner))) || S.dragons.some(d => d.owner === P.owner && d.prov === p && (d.state === 'idle' || d.state === 'scorch'));
    h += `<div class="row sp"><b class="bad">${icon('flag')} Revolt!</b><span class="bad">${fmtK(v.men)} rebels</span></div>
      <div class="small">${v.home >= 0 ? `They fight to give ${esc(P.name)} back to ${realmLink(v.home)}.` : `They fight against the rule of ${esc(S.realms[P.owner].short)}.`} If they hold out ${left} more month${left === 1 ? '' : 's'}, ${v.home >= 0 ? 'the province is theirs' : 'they force a charter on the crown and stability falls'}.</div>
      ${bar(left / CTRL.revoltMonths, 'hp')}
      ${own ? `<div class="small ${fighting ? 'good' : 'warn'}" style="margin:4px 0 6px">${fighting ? 'Your forces are fighting them.' : 'Station an army here, or send a dragon, to crush them.'}</div>` : '<div style="height:6px"></div>'}`;
  }
  h += `<div class="row sp" data-tipf="ctrl:${p}"><span>Control ${ctrlBadge({ ctrl: P.ctrl })} <span class="dim">→ ${Math.round(tgt)}</span> <span class="small dim">ⓘ</span></span><span class="small dim">yields ${Math.round(ctrlF(P) * 100)}%</span></div>`;
  h += `<div class="cbar" data-tipf="ctrl:${p}"><i style="width:${clamp(P.ctrl, 0, 100)}%;background:${ctrlColor(P.ctrl)}"></i><b style="left:${clamp(tgt, 0, 100)}%"></b><u style="left:${CTRL.unrest}%"></u></div>`;
  if (!P.revolt && P.rebels > 0) h += `<div class="row sp small" style="margin-top:5px"><span class="${P.rebels >= 60 ? 'bad' : 'warn'}">Unrest ${Math.round(P.rebels)}%</span><span class="dim">revolt at 100%</span></div>${bar(P.rebels / 100, 'hp')}`;
  if (own) {
    const e = canEnforce(S.player, p), hm = canHarsh(S.player, p), ch = canCharter(S.player, p);
    const why = v => (v.ok ? '' : `<div class=bad>${esc(v.why)}</div>`);
    h += `<div class="btnrow" style="margin-top:7px">
      <button class="btn sm" data-act="enforce:${p}" ${e.ok ? '' : 'disabled'} data-tip="<h4>Enforce Rule</h4>Royal officers, fresh tax-rolls and a new castellan: +20 control at once and −30 unrest. Once a year.<br>Costs ${enforceCost(P)} Crown points.${why(e)}">${icon('crown')} Enforce ${enforceCost(P)}</button>
      <button class="btn sm" data-act="harsh:${p}" ${hm.ok ? '' : 'disabled'} data-tip="<h4>Harsh Measures</h4>Gallows and quartered soldiers: +20 control target for two years, −40 unrest at once, a quarter of any rebels killed. +15 devastation.<br>Costs ${harshCost(P)} Sword points.${why(hm)}">${icon('sword')} Harsh ${harshCost(P)}</button>
      <button class="btn sm" data-act="charter:${p}" ${ch.ok ? '' : 'disabled'} data-tip="<h4>${P.charter ? 'Revoke the Charter' : 'Grant a Charter'}</h4>${P.charter ? 'Take back the liberties: full yield again, but −15 control at once.' : 'Liberties for the towns and lords: +20 control target, but the province yields only half its taxes and men. Ends a revolt against your rule at once (not one fighting for another realm). Cannot be revoked for two years.'}${why(ch)}">${P.charter ? 'Revoke charter' : 'Grant charter'}</button></div>`;
  }
  return h + '</div>';
}
function buildTip(p, k) {
  const P = S.provinces[p], B = BUILDINGS[k], lvl = P.b[k];
  let h = `<h4>${B.name}${lvl ? ` — ${B.levels[lvl - 1]}` : ''}</h4>${B.desc}`;
  if (lvl < B.levels.length) {
    const c = buildCost(S.player, k, lvl), v = canBuild(S.player, p, k);
    h += `<div class="sep"></div><b>${lvl ? 'Upgrade to' : 'Build'} ${B.levels[lvl]}</b><div class="kv"><span>Cost</span><span>${c.gold} gold${c.aether ? `, ${c.aether} aether` : ''}</span></div><div class="kv"><span>Time</span><span>${c.days} days</span></div>`;
    if (B.tech && B.tech[lvl]) h += `<div class="kv"><span>Requires</span><span class="${hasTech(S.player, B.tech[lvl]) ? 'good' : 'bad'}">${TECH[B.tech[lvl]].name}</span></div>`;
    if (!v.ok && P.owner === S.player) h += `<div class="bad">${v.why}</div>`;
  } else h += '<div class="sep"></div><span class="dim">Fully built.</span>';
  return h;
}
function onTipOver(e) {
  const t = e.target.closest && e.target.closest('[data-tip],[data-tipf]'); if (!t) return;
  let html = t.dataset.tip;
  if (!html && t.dataset.tipf) { const [f, ...a] = t.dataset.tipf.split(':'); try { html = TIPS[f] ? TIPS[f](...a) : ''; } catch (err) { html = ''; } }
  if (!html) return;
  showTip(html);
}
function showTip(html) { const tip = $('#tip'); tip.innerHTML = html; tip.classList.remove('hidden'); placeTip(); }
function placeTip() {
  // the tooltip is scaled with the interface: measure it on screen, position it in its own units
  const tip = $('#tip'), z = uiZoom(), w = tip.offsetWidth * z, h = tip.offsetHeight * z;
  let x = UI.mx + 16, y = UI.my + 18; if (x + w > innerWidth - 6) x = UI.mx - w - 12; if (y + h > innerHeight - 6) y = UI.my - h - 12;
  tip.style.left = Math.max(4, x) / z + 'px'; tip.style.top = Math.max(4, y) / z + 'px';
}
function hideTip() { $('#tip').classList.add('hidden'); }

/* ------------------------------------------------------------ toasts */
function toast(text, kind = 'info', onClick) {
  const box = $('#toasts'); if (!box) return;
  const t = el('div', 'toast ' + kind, esc(text)); box.appendChild(t);
  while (box.children.length > 4) box.removeChild(box.firstChild);
  // a message stays while the pointer rests on it; a click opens the full list of events
  let hold = false, due = false;
  const fade = () => { if (hold) { due = true; return; } t.classList.add('out'); setTimeout(() => t.remove(), 500); };
  t.addEventListener('mouseenter', () => { hold = true; });
  t.addEventListener('mouseleave', () => { hold = false; if (due) setTimeout(fade, 1200); });
  t.addEventListener('click', () => { t.remove(); if (onClick) { onClick(); refreshUI(true); return; } if (UI.screen === 'game' && S) { UI.chronTab = 'log'; if (UI.panel !== 'chronicle') ACT.panel('chronicle'); else renderPanel(); } });
  setTimeout(fade, kind === 'world' ? 8000 : 5500);
}

/* ------------------------------------------------------------ refresh */
function refreshUI(force) {
  if (!S || UI.screen !== 'game') return;
  const now = performance.now();
  if (force || now - UI.lastTop > 200) { UI.lastTop = now; updateTopbar(); updateObsBar(); }
  if ((force || now - UI.lastSel > 300) && !UI.mouseDown) { UI.lastSel = now; renderSel(); }
  if (force || now - UI.lastOl > 600) { UI.lastOl = now; renderOutliner(); updateDipLegend(); }
  if (force || !(now - UI.lastMis < 2000)) { UI.lastMis = now; updateMissionBadge(); }
  if (UI.panel && (force || UI.panelDirty)) { UI.panelDirty = false; renderPanel(); }
}

/* ------------------------------------------------------------ selection panel */
function select(type, id) { UI.sel = type ? { type, id: +id } : null; UI.multi = null; UI.multiD = null; R.previewPath = null; R.previewFor = -1; R.hoverProv = -1; renderSel(); }
/* a group of your armies and dragons (box select / shift-click) */
function selectGroup(aids, dids) {
  aids = aids.map(Number); dids = dids.map(Number);
  if (aids.length + dids.length === 0) return select(null);
  if (aids.length + dids.length === 1) return aids.length ? select('army', aids[0]) : select('dragon', dids[0]);
  UI.sel = aids.length ? { type: 'army', id: aids[0] } : { type: 'dragon', id: dids[0] };
  UI.multi = aids; UI.multiD = dids; R.previewPath = null; R.previewFor = -1; R.hoverProv = -1; renderSel();
}
function selectArmies(ids) { selectGroup(ids, []); }
const groupDragonOk = d => d && d.owner === S.player && d.state !== 'dead';
function selMulti(list, drs) {
  const men = list.reduce((m, a) => m + armyMen(a), 0);
  const provs = new Set(list.map(a => a.prov)).size;
  const parts = [list.length ? `${list.length} arm${list.length > 1 ? 'ies' : 'y'}` : '', drs.length ? `${drs.length} dragon${drs.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ');
  let h = selHead(herImg(S.player, 30, 35), parts, `${fmtK(men)} men · right-click to send them all`) + '<div class="sel-body">';
  for (const a of list) h += `<div class="listrow clickable" data-act="selArmy:${a.id}"><span>${esc(a.name)}</span><span class="small dim" style="margin-left:6px">${armyStatus(a)}</span><span style="margin-left:auto">${fmtK(armyMen(a))}</span></div>`;
  for (const d of drs) h += `<div class="listrow clickable" data-act="selDragon:${d.id}">${icon('dragon')}<span>${esc(d.name)}</span><span class="small dim" style="margin-left:6px">${dragonStateText(d)}</span><div style="margin-left:auto;width:50px">${bar(d.hp / dragonMaxHp(d), 'hp')}</div></div>`;
  h += `<div class="btnrow ibrow">${list.length > 1 ? ibtn('mergeSel', 'merge', '<h4>Merge</h4>Merge the selected armies that stand in the same province.', provs >= list.length) : ''}${list.length ? ibtn('haltSel', 'halt', '<h4>Halt all</h4>Stop every selected army. Hotkey <b>H</b>.', false) : ''}</div>`;
  return h + '</div>';
}
function setDipFocus(rid) {
  if (R.dipFocus === rid) return;
  R.dipFocus = rid; R.polDirty = true; updateDipLegend();
}
function updateDipLegend() {
  let el = $('#dipleg');
  if (!el) { el = document.createElement('div'); el.id = 'dipleg'; el.style.cssText = 'position:fixed;left:66px;top:54px;z-index:6;max-width:min(430px,calc(70vw / var(--uiz, 1)));padding:8px 14px;border-radius:6px;background:rgba(18,13,9,0.93);border:1px solid #7a6038;color:#f0e4c8;font-size:13px;line-height:1.45;box-shadow:0 4px 14px rgba(0,0,0,0.5)'; document.body.appendChild(el); }
  if (!S || UI.screen !== 'game' || R.mode !== 'diplomacy') { el.style.display = 'none'; return; }
  const f = R.dipFocus != null && S.realms[R.dipFocus] ? R.dipFocus : S.player, r = S.realms[f];
  const names = ids => ids.length ? ids.map(i => realmLink(i)).join(', ') : '<span class="dim">none</span>';
  const others = S.realms.filter(o => o.id !== f && o.alive !== false).map(o => o.id);
  const wars = others.filter(o => atWar(f, o)), allies = r.allies.filter(o => S.realms[o] && S.realms[o].alive !== false), truces = others.filter(o => r.truces[o] > S.day);
  const sw = c => `<i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${c};margin:0 4px 0 8px;vertical-align:-1px"></i>`;
  const html = `<div class="row sp"><b style="color:var(--gold-2)">${f === S.player ? 'Your relations' : `Relations of ${esc(r.short)}`}</b>${f !== S.player ? '<button class="btn sm" data-act="dipFocusReset">Back to my realm</button>' : '<span class="small dim">Click another nation to see its relations</span>'}</div>
    <div>${sw('#c0281e')}<b>At war:</b> ${names(wars)}</div><div>${sw('#3d7fd0')}<b>Allies:</b> ${names(allies)}</div>${truces.length ? `<div>${sw('#8c8c8c')}<b>Truce:</b> ${names(truces)}</div>` : ''}
    <div class="small dim">${sw('#3fae4a')}${f === S.player ? 'you' : esc(r.short)}${sw('#8ec4e8')}friendly${sw('#e07830')}hostile opinion</div>`;
  if (el._html !== html) { el.innerHTML = html; el._html = html; }
  el.style.display = 'block';
}
function renderSel() {
  const box = $('#sel');
  if (!UI.sel) { box.classList.add('hidden'); return; }
  if (UI.multi) {
    UI.multi = UI.multi.filter(id => { const a = armyById(id); return a && a.owner === S.player; });
    UI.multiD = (UI.multiD || []).filter(id => groupDragonOk(dragonById(id)));
    if (UI.multi.length + UI.multiD.length < 2) { UI.sel = UI.multi.length ? { type: 'army', id: UI.multi[0] } : UI.multiD.length ? { type: 'dragon', id: UI.multiD[0] } : null; UI.multi = UI.multiD = null; if (!UI.sel) { box.classList.add('hidden'); return; } }
  }
  let html = '';
  try {
    if (UI.multi) html = selMulti(UI.multi.map(armyById), UI.multiD.map(dragonById));
    else if (UI.sel.type === 'prov') html = selProvince(UI.sel.id);
    else if (UI.sel.type === 'army') { const a = armyById(UI.sel.id); if (!a) { UI.sel = null; box.classList.add('hidden'); return; } html = selArmy(a); }
    else if (UI.sel.type === 'dragon') { const d = dragonById(UI.sel.id); if (!d) { UI.sel = null; return; } html = selDragon(d); }
    else if (UI.sel.type === 'battle') { const b = S.battles.find(x => x.id === UI.sel.id); if (!b) { UI.sel = { type: 'prov', id: UI.sel.prov || 0 }; return renderSel(); } UI.sel.prov = b.prov; html = selBattle(b); }
  } catch (e) { console.error(e); html = '<div class="sel-body">…</div>'; }
  if (box._html !== html) {
    const sb = box.querySelector('.sel-body'); const st = sb ? sb.scrollTop : 0;
    box.innerHTML = html; box._html = html; const nb = box.querySelector('.sel-body'); if (nb) nb.scrollTop = st;
  }
  box.classList.remove('hidden');
  const pc = box.querySelector('canvas.portrait');
  if (pc && UI.sel.type === 'dragon') { const d = dragonById(UI.sel.id); if (d) drawPortrait(pc, d, true); }
}
/* compact icon button with a tooltip and an optional corner badge */
function ibtn(act, ic, tip, disabled, cls = '', badge = '') {
  return `<button class="btn ib ${cls}" data-act="${act}" data-tip="${tip.replace(/"/g, '&quot;')}" ${disabled ? 'disabled' : ''}>${icon(ic)}${badge !== '' ? `<span class="bd">${badge}</span>` : ''}</button>`;
}
function selHead(img, title, sub) { return `<div class="sel-head">${img}<div style="flex:1;min-width:0"><h2>${title}</h2><div class="sub">${sub}</div></div><button class="x" data-act="deselect">×</button></div>`; }

function selProvince(p) {
  const P = S.provinces[p], pr = M.provs[p];
  if (pr.waste) return selHead('', esc(P.name), 'The Ashen Maw — impassable wasteland') + `<div class="sel-body"><p class="muted">Glass, ash and fire. No army can cross the Maw; only dragons fly over it.</p>${lairInfo(p)}</div>`;
  const own = P.owner === S.player && !S.observer, r = S.realms[P.owner];
  const sub = `${realmLink(P.owner)} · ${TERRAIN[pr.terrain].name} · <span style="color:${GOODS[P.good].color}">${GOODS[P.good].name}</span>${pr.river ? ' · River' : ''}${pr.coastal ? ' · Coast' : ''}`;
  let h = selHead(herImg(P.owner, 40, 47), esc(P.name) + (r.capital === p ? ' <span class="tag you">Capital</span>' : ''), sub) + '<div class="sel-body">';
  if (P.controller !== P.owner) h += `<div class="card" style="border-color:#a03a2a">Occupied by ${realmLink(P.controller)}.</div>`;
  if (P.siege) h += `<div class="card"><div class="row sp"><span>Under siege by ${realmLink(P.siege.by)}</span><span class="gold">${Math.round(P.siege.progress)}%</span></div>${bar(P.siege.progress / 100, 'gold')}${canStorm(p, S.player) ? '<div class="btnrow"><button class="btn danger sm" data-act="storm:' + p + '">Storm the walls</button></div>' : ''}</div>`;
  h += '<div class="devrow">' + [['tax', 'crown', 'Tax'], ['prod', 'envoy', 'Prod.'], ['mp', 'manpower', 'Men']].map(([k, ic, nm]) =>
    `<div class="devbox" data-tipf="dev:${p}:${k}">${icon(ic)}<span class="small dim">${nm}</span><span class="n">${P.dev[k]}</span>${own ? `<button class="btn sm" data-act="dev:${p}:${k}" ${S.realms[S.player][DEV_KIND[k]] < devCost(P, k) ? 'disabled' : ''}>+</button>` : ''}</div>`).join('') + '</div>';
  const ws = wardLevelAt(p);
  h += `<div class="statline" style="margin-top:7px"><span>Garrison <b>${fmtK(P.garrison)}</b>/${fmtK(garrisonMax(p))}</span><span>Wards <b class="violet">${ws}</b>${ws > P.b.wards ? ' <span class="small">(umbrella)</span>' : ''}</span><span data-tipf="ctrl:${p}">Control ${ctrlBadge(P)}${P.charter ? ' <span class="small">(charter)</span>' : ''}</span>${P.devastation > 0 ? `<span>Devastation <b class="bad">${Math.round(P.devastation)}%</b></span>` : ''}${P.b.walls >= 2 ? '<span class="warn">Zone of Control</span>' : ''}</div>`;
  if (own || P.revolt) h += '<div style="margin-top:9px">' + ctrlCard(p) + '</div>';
  h += '<div class="sec" style="margin-top:10px"><h3>Buildings</h3><div class="bgrid">';
  for (const k of Object.keys(BUILDINGS)) {
    const B = BUILDINGS[k], lvl = P.b[k]; if (k === 'mine' && !pr.emberglass) continue;
    const building = P.build && P.build.b === k;
    const can = own && canBuild(S.player, p, k).ok;
    h += `<div class="bslot ${lvl ? 'has' : ''} ${own && !can && !building ? 'dis' : ''}" ${own && can ? `data-act="build:${p}:${k}"` : ''} data-tipf="build:${p}:${k}">${icon(B.icon)}<div class="bl">${lvl ? B.levels[lvl - 1] : B.name}</div>${lvl ? `<span class="lv">${lvl}</span>` : ''}${building ? `<div class="prog"><i style="width:${(1 - P.build.days / P.build.total) * 100}%"></i></div>` : ''}</div>`;
  }
  h += '</div></div>';
  if (own) {
    h += '<div class="sec"><h3>Recruit</h3><div class="recruit">' + ['inf', 'cav', 'siege', 'mage'].map(t => {
      const v = canRecruit(S.player, p, t); return `<button class="btn" data-act="recruit:${p}:${t}" data-tipf="rec:${p}:${t}" ${v.ok ? '' : 'disabled'}>${icon(t)}${UNITS[t].short}<span class="small dim">${recruitCost(S.player, t).gold}g</span></button>`;
    }).join('') + '</div>';
    h += '<div class="btnrow" style="margin-top:6px">' + ARMY_TEMPLATES.map(tpl => { const v = canRecruitTemplate(S.player, p, tpl), c = templateCost(tpl); return `<button class="btn sm" data-act="rtpl:${p}:${tpl.key}" ${v.ok ? '' : 'disabled'} data-tip="<h4>Raise a ${tpl.name}</h4>${Object.entries(tpl.regs).map(([t, k]) => `${k} ${unitName(S.player, t)}`).join(', ')}<br>${c.gold} gold · ${fmtK(c.men)} men · ready together in ${c.days} days${v.ok ? '' : `<div class=bad>${v.why}</div>`}">${tpl.name} <span class="small dim">${c.gold}g</span></button>`; }).join('') + '</div>';
    if (P.recruit.length) h += '<div class="queue">' + P.recruit.map(q => `<span class="q">${UNITS[q.t].short} ${Math.ceil(q.days)}d</span>`).join('') + '</div>';
    h += '</div>';
  }
  if (pr.special === 'glassfields') h += `<div class="card hl"><b>The Glassfields.</b> <span class="small">Here the Red Decade ended and the Wyrmcrown was lost.</span>${S.flags.crownFound != null ? `<div class="small">The Wyrmcrown was found by ${realmLink(S.flags.crownFound)}.</div>` : canDigCrown(S.player) ? '<div class="btnrow"><button class="btn primary sm" data-act="dig">Dig for the Wyrmcrown (100 gold)</button></div>' : own ? '<div class="small dim">You may dig again later (needs 100 gold).</div>' : ''}</div>`;
  if (!visible(p)) h += '<div class="small dim" style="margin-top:6px"><i>Hidden by the fog of war — you cannot see what armies or dragons are here.</i></div>';
  const armies = S.armies.filter(a => a.prov === p && armyVisible(a));
  const drs = S.dragons.filter(d => d.prov === p && d.state !== 'dead' && dragonVisible(d) && (d.owner !== WILD || d.known[S.player]) && d.state !== 'lair');
  if (armies.length || drs.length) {
    h += '<div class="sec"><h3>Present</h3>';
    for (const a of armies) h += `<div class="listrow clickable" data-act="selArmy:${a.id}">${herImg(a.owner, 20, 24)}<span>${esc(a.name)}</span><span class="r dim" style="margin-left:auto">${fmtK(armyMen(a))}</span></div>`;
    for (const d of drs) h += `<div class="listrow clickable" data-act="selDragon:${d.id}">${icon('dragon')}<span>${esc(d.name)}</span><span class="dim small" style="margin-left:auto">${dragonStateText(d)}</span></div>`;
    h += '</div>';
  }
  h += lairInfo(p);
  return h + '</div>';
}
function lairInfo(p) {
  const ws = S.dragons.filter(d => d.owner === WILD && d.lair === p && d.state !== 'dead' && d.known[S.player]);
  return ws.map(d => `<div class="card" style="border-color:#8a3a1a"><div class="row clickable" data-act="selDragon:${d.id}">${icon('dragon')}<span>Lair of <b>${esc(d.name)} ${esc(d.epithet)}</b></span></div></div>`).join('');
}

function armyStatus(a) {
  if (a.battle >= 0) return '<span class="bad">In battle</span>';
  if (a.retreat) return '<span class="bad">Retreating</span>';
  const P = S.provinces[a.prov];
  if (P.siege && P.siege.armies.includes(a.id)) return `<span class="warn">Besieging ${esc(P.name)} (${Math.round(P.siege.progress)}%)</span>`;
  if (a.next >= 0) { const dest = a.path.length ? a.path[a.path.length - 1] : a.next; return `Marching to ${esc(S.provinces[dest].name)}`; }
  return `Stationed in ${esc(P.name)}`;
}
function selArmy(a) {
  const own = a.owner === S.player && !S.observer;
  let h = selHead(herImg(a.owner, 28, 33), esc(a.name), `${realmLink(a.owner)} · ${armyStatus(a)}`) + '<div class="sel-body">';
  const cnt = t => a.regs.filter(g => g.t === t);
  h += '<div class="regs">' + ['inf', 'cav', 'siege', 'mage'].map(t => { const g = cnt(t); if (!g.length) return ''; const men = Math.round(g.reduce((m, x) => m + x.men, 0)); return `<span class="reg" data-tip="<h4>${unitName(a.owner, t)}</h4>${g.length} regiment${g.length > 1 ? 's' : ''}, ${fmtK(men)} ${t === 'mage' ? 'mages' : 'men'}">${icon(t)}${g.length}<span class="dim small">×</span>${t === 'mage' ? men : fmtK(men)}</span>`; }).join('') + '</div>';
  const mm = maxMorale(a.owner), circles = armyCount(a, 'mage') / 100;
  h += `<div class="statline" style="margin-top:6px"><span>Strength <b>${fmtK(armyMen(a))}</b></span>${circles > 0 ? `<span class="violet" data-tip="Mage circles shield the army from dragonfire and burn dragons that attack it.">Ward <b>${Math.round(Math.min(0.6, 0.045 * circles) * 100)}%</b> · magefire <b>${Math.round(5.5 * Math.pow(circles, 1.35))}</b>/day</span>` : ''}</div>`;
  h += `<div class="selbar"><span>Morale</span>${bar(a.morale / mm, 'morale')}<b>${fmt1(a.morale)}<span class="dim">/${fmt1(mm)}</span></b></div>`;
  if (a.dragons.length) {
    h += '<div class="sec" style="margin-top:5px"><h3>Dragons</h3>';
    for (const id of a.dragons) { const d = dragonById(id); if (!d) continue; h += `<div class="drow">${icon('dragon')}<span class="clickable" data-act="selDragon:${d.id}">${esc(d.name)}</span><div style="flex:1">${bar(d.hp / dragonMaxHp(d), 'hp')}</div>${own ? `<button class="btn sm" data-act="detachDragon:${d.id}">Detach</button>` : ''}</div>`; }
    h += '</div>';
  }
  if (own) {
    const here = S.armies.filter(x => x !== a && x.owner === a.owner && x.prov === a.prov && x.battle < 0 && !x.retreat);
    h += '<div class="btnrow ibrow">';
    h += ibtn(`split:${a.id}`, 'split', '<h4>Split</h4>Divide this army into two halves.', a.regs.length < 2 || a.battle >= 0);
    h += ibtn(`merge:${a.id}`, 'merge', `<h4>Merge</h4>${here.length ? `Gather the ${here.length} other arm${here.length > 1 ? 'ies' : 'y'} here into this one.` : 'No other army of yours is in this province.'}`, !here.length, '', here.length ? here.length : '');
    if (a.regs.some(g => g.t === 'mage') && a.regs.some(g => g.t !== 'mage')) h += ibtn(`detachType:${a.id}:mage`, 'mage', '<h4>Detach mages</h4>Split the mage circles off into their own army.', false, 'violet', '↗');
    if (a.regs.some(g => g.t === 'cav') && a.regs.some(g => g.t !== 'cav')) h += ibtn(`detachType:${a.id}:cav`, 'cav', '<h4>Detach cavalry</h4>Split the cavalry off into their own army.', false, '', '↗');
    h += ibtn(`halt:${a.id}`, 'halt', `<h4>Halt</h4>Stop marching and stay in ${esc(S.provinces[a.prov].name)}. Hotkey <b>H</b>.`, !((a.path.length || a.next >= 0) && !a.retreat));
    if (canStorm(a.prov, S.player)) h += ibtn(`storm:${a.prov}`, 'walls', '<h4>Storm the walls</h4>Assault the fort now instead of waiting out the siege. Costly in lives.', false, 'danger');
    h += ibtn(`disband:${a.id}`, 'disband', '<h4>Disband</h4>Send the soldiers home. They cannot be recalled.', a.battle >= 0, 'danger');
    h += '</div>';
  }
  return h + '</div>';
}
function dragonStateText(d) {
  const P = S.provinces[d.prov];
  switch (d.state) {
    case 'dead': return 'Slain';
    case 'eyrie': return `Resting in the eyrie of ${P ? P.name : '?'}`;
    case 'lair': return d.owner === WILD ? (d.wild === 'raider' ? 'Brooding in its lair' : 'Hidden in its lair') : 'Lair';
    case 'idle': return `Circling over ${P.name}`;
    case 'flying': return `Flying to ${S.provinces[d.dest] ? S.provinces[d.dest].name : '?'}`;
    case 'returning': return `Returning to ${S.provinces[d.dest] ? S.provinces[d.dest].name : '?'}`;
    case 'army': { const a = armyById(d.army); return `Flying with the ${a ? a.name : 'army'}`; }
    case 'scorch': return `Burning ${P.name}`;
    case 'raid': return `Ravaging ${P.name}`;
    case 'siege': return `Assaulting the walls of ${P.name}`;
    case 'battle': return `Fighting at ${P.name}`;
    case 'hunt': return `Hunting over ${P.name}`;
  }
  return d.state;
}
/* a labelled row in the selection panel: name on the left, value on the right */
const srow = (k, v, tip = '', cls = '') => `<div class="kv srow ${cls}"${tip ? ` data-tip="${esc(tip)}"` : ''}><span>${k}</span><span>${v}</span></div>`;
const AWE_TIP = '<h4>A dragon keeps order</h4>Resting in an eyrie, on the ground or with an army, a dragon raises the control target of its realm\'s provinces: where it rests, one province away and two away. Control also rises faster there and unrest falls more slowly. Older dragons cast a longer shadow; an unbonded one counts 60%. Several dragons do not add up: the strongest counts.';
function selDragon(d) {
  const own = d.owner === S.player && !S.observer, wild = d.owner === WILD;
  const head = `<div class="sel-head"><canvas class="portrait" width="168" height="124" style="width:84px;height:62px" data-tip="<i>${esc(d.bio).replace(/"/g, '&quot;')}</i>"></canvas><div style="flex:1;min-width:0"><h2>${esc(d.name)}</h2><div class="sub ep">${esc(d.epithet)}</div><div class="sub">${wild ? '<span class="bad">Wild dragon</span>' : realmLink(d.owner)} · ${dragonClassName(d)}, ${d.age} yrs</div></div><button class="x" data-act="deselect">×</button></div>`;
  let h = head + '<div class="sel-body">';
  if (d.state === 'dead') return h + `<p>Dead — ${esc(d.diedHow || '')}, ${shortDate(d.diedDay || S.day)}.</p><p class="muted"><i>${esc(d.bio)}</i></p></div>`;
  const mh = dragonMaxHp(d);
  h += `<div class="statline"><span>Might <b>${shownMight(d)}</b></span><span>Wings <b>${dragonSpeed(d)}</b>/day</span><span>${TEMPERS[d.temper].name}</span></div>`;
  h += `<div class="selbar"><span>Health</span>${bar(d.hp / mh, 'hp')}<b>${Math.round(d.hp)}<span class="dim">/${mh}</span></b></div>`;
  const rid = riderOf(d);
  const ren = wild && d.renegade != null ? charById(d.renegade) : null;
  h += '<div class="srows">';
  h += srow('Rider', rid ? `<b>${esc(charName(rid))}</b> <span class="dim">· skill ${rid.skill}</span>` : ren && ren.alive ? `<span class="bad">${esc(charName(ren))}, renegade</span>` : wild ? '<span class="dim">none — untamed</span>' : '<span class="warn">none — cannot be commanded</span>');
  if (own && rid && rid.id !== S.realms[S.player].ruler) { const L = loyalty(rid), [lw, lc] = loyaltyWord(L); h += `<div class="kv srow" data-tipf="loyal:${rid.id}"><span>Loyalty</span><span><b class="${lc}">${Math.round(L)}</b> ${lw} <span class="dim">ⓘ</span></span></div>`; }
  h += srow('Now', dragonStateText(d));
  if (d.injury) h += srow('Wound', `<span class="bad">${esc(cap1(d.injury.name))}</span> <span class="dim">· ~${Math.max(1, Math.round(d.injury.left / 30))} mo</span>`, `<h4>${esc(cap1(d.injury.name))}</h4>−${Math.round(d.injury.might * 100)}% might${d.injury.speed ? `, −${Math.round(d.injury.speed * 100)}% speed` : ''}. About ${Math.max(1, Math.round(d.injury.left / 30))} months to heal.`);
  if (!wild && (d.drill > 0 || d.training)) {
    const tb = d.training ? trainBlock(d) : '', sp = d.training && !tb ? sparPartner(d) : null;
    h += srow('Drill', `<b>${Math.round(d.drill || 0)}</b>${d.training ? ` <span class="dim">·</span> <span class="${tb ? 'warn' : 'good'}">${tb ? 'paused' : TRAIN[d.training].name}</span>${sp ? ` <span class="dim">+ ${esc(sp.name)}</span>` : ''}` : ''}`, tb ? `Training paused: ${tb}` : '');
  }
  if (!wild) {
    // the order its shadow keeps in the realm's provinces (control.js)
    const reach = DRAGON_AWE[dragonClass(d)][1];
    const v = [0, 1, 2].filter(k => k <= reach).map(k => '+' + Math.round(dragonAweAt(d, k))).join(' / ');
    h += srow(`${icon('flag')}Order`, `${v}${dragonAtRest(d) ? '' : ' <span class="dim">(at rest)</span>'}`, AWE_TIP);
  }
  if (wild) h += srow('Lair', `${d.lair >= 0 ? (d.known[S.player] ? provLink(d.lair) : '<i class="dim">unknown</i>') : '—'} <span class="dim">·</span> ${d.wild === 'raider' ? '<span class="bad">Raider</span>' : 'Reclusive'}`);
  h += '</div>';
  const sep = '<span class="ibsep"></span>';
  if (own && canCommand(d, S.player)) {
    const P = S.provinces[d.prov]; const atw = atWar(S.player, P.controller) && !M.provs[d.prov].waste;
    const grounded = d.state !== 'flying' && d.state !== 'returning';
    const enemy = atw ? '' : '<div class=bad>Only over an enemy province.</div>';
    h += '<div class="btnrow ibrow">';
    if (grounded) {
      h += ibtn(`dScorch:${d.id}`, 'fire', `<h4>Scorch ${esc(P.name)}</h4>Burn the province below: devastation, lost development and manpower. Wards wound the dragon. Breeds Dread.${enemy}`, !atw, 'danger');
      h += ibtn(`dSiege:${d.id}`, 'walls', `<h4>Assault the walls</h4>Attack the fortifications below. Fast against unwarded walls; ward-spires wound the dragon.${enemy}`, !atw);
      for (const a of S.armies.filter(x => x.owner === S.player && x.prov === d.prov && x.battle < 0 && x.id !== d.army)) h += ibtn(`dAttach:${d.id}:${a.id}`, 'inf', `<h4>Join ${esc(a.name)}</h4>Fly with this army and fight in its battles.`, false, '', '+');
    }
    h += ibtn(`dHome:${d.id}`, 'eyrie', '<h4>Return to the eyrie</h4>Fly back and rest.', d.state === 'eyrie' || d.state === 'returning');
    // training: the active mode is lit; clicking it again stops
    const tb = trainBlock(d);
    h += sep + [['light', 'sword'], ['hard', 'war']].map(([k, ic]) => d.training === k
      ? ibtn(`dTrain:${d.id}:off`, ic, `${trainTip(k)}<div class=good>Training now. Click to stop.</div>`, false, 'on')
      : ibtn(`dTrain:${d.id}:${k}`, ic, `${trainTip(k)}${tb && d.state === 'eyrie' ? `<div class=bad>${esc(tb)}</div>` : ''}`, !!tb && d.state === 'eyrie')).join('');
    const prey = S.dragons.filter(w => w.owner === WILD && w.state !== 'dead' && w.known[S.player] && w.lair >= 0).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y)).slice(0, 2);
    if (prey.length) h += sep + prey.map(w => ibtn(`dHunt:${d.id}:${w.id}`, 'skull', `<h4>Hunt ${esc(w.name)}</h4>Fly to its lair and fight it, dragon against dragon. Might ${Math.round(dragonMight(w))}, health ${Math.round(w.hp)}/${dragonMaxHp(w)}.`, false, 'danger', esc(w.name[0]))).join('');
    h += '</div>';
  }
  if (own && d.rider < 0) {
    if (dragonClass(d) === 'hatchling') h += '<div class="small dim" style="margin-top:6px">Too young to bond or fight until age 15.</div>';
    else h += '<div class="btnrow ibrow">' + ibtn(`bondModal:${d.id}`, 'heart', kindlingTip(d), !canBond(S.player, d), 'primary') + ibtn(`unleash:${d.id}`, 'dread', '<h4>Unleash</h4>Release the dragon, unridden, against an enemy province. It may not come back.', !canUnleash(S.player, d), 'danger') + '</div>';
  }
  if (wild && d.known[S.player]) {
    const busy = (S.expeditions || []).find(e => e.dragon === d.id && e.rid === S.player);
    h += '<div class="btnrow ibrow">' + ibtn(`tameModal:${d.id}`, 'heart', `<h4>${busy ? `Expedition under way: ${busy.days} days` : 'Attempt taming'}</h4>Send a candidate to win the dragon's trust (${tamingCost()} gold). Wounded and young dragons are easier. If it fails, the candidate dies about ${Math.round((TAMING_DEATH[d.temper] || 0.55) * 100)}% of the time.${d.state !== 'lair' ? '<div class=warn>It must be back in its lair first.</div>' : ''}${tameBlock(S.player, d) ? `<div class=warn>${tameBlock(S.player, d)}</div>` : ''}`, !canTame(S.player, d), 'primary', busy ? busy.days + 'd' : '') + (d.state !== 'lair' ? '<span class="small dim">away from its lair</span>' : '') + '</div>';
  }
  return h + '</div>';
}
function selBattle(b) {
  const P = S.provinces[b.prov];
  let h = selHead(icon('war'), `Battle of ${esc(P.name)}`, `Day ${b.day} · ${TERRAIN[M.provs[b.prov].terrain].name}`) + '<div class="sel-body"><div class="row" style="align-items:stretch">';
  b.sides.forEach((s, i) => {
    const st = sideState(b, i); const lead = s.realms[0];
    const mor = st.armies.length ? st.armies.reduce((m, a) => m + a.morale / maxMorale(a.owner), 0) / st.armies.length : 0;
    h += `<div class="side"><div class="row">${lead === WILD ? icon('dragon') : herImg(lead, 22, 26)}<b>${esc(realmName(lead))}</b></div>
      <div class="small">${fmtK(st.total)} men${st.circles ? ` · <span class="violet">${Math.round(st.circles)} circles</span>` : ''}</div>${st.total ? bar(mor, 'morale') : ''}
      <div class="small dim">Lost ${fmtK(s.loss)} · dice ${s.dice}${b.defender === i ? ' · defending' : ''}</div>
      ${st.dragons.map(d => `<div class="drow small">${icon('dragon')}${esc(d.name)}<div style="flex:1">${bar(d.hp / dragonMaxHp(d), 'hp')}</div></div>`).join('')}</div>`;
  });
  return h + '</div></div>';
}

function drawPortrait(c, d, animate) {
  const x = c.getContext('2d'); const w = c.width, h = c.height;
  const g = x.createRadialGradient(w / 2, h / 2, 5, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, shadeHex(d.colors[1], -0.45)); g.addColorStop(1, '#0c0a08');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const t = animate ? performance.now() / 1000 : 0.6;
  const size = Math.min(w, h) * 0.95 * (d.state === 'dead' ? 0.9 : 1);
  if (d.state === 'dead') x.globalAlpha = 0.35;
  drawDragon(x, w / 2 + 10, h / 2 + 4, -Math.PI / 2 - 0.5, size, d.colors, 0.65 + 0.35 * Math.cos(t * 3), { phase: t * 2 });
  x.globalAlpha = 1;
}

/* ------------------------------------------------------------ outliner */
function renderOutliner() {
  const box = $('#ol-body'); if (!box) return;
  $('#outliner').classList.toggle('collapsed', UI.olCollapsed);
  $('#ol-arrow').textContent = UI.olCollapsed ? '▸' : '▾';
  if (UI.olCollapsed) return;
  let h = '';
  const wars = warsOf(S.player);
  if (wars.length) { h += '<div class="ol-sec">Wars</div>'; for (const w of wars) { const ws = warScore(w, S.player); h += `<div class="ol-item" data-act="panel:diplomacy">${icon('war')}<span>${esc(w.name)}</span><span class="r ${ws >= 0 ? 'good' : 'bad'}">${signed(ws, 0)}</span></div>`; } }
  const armies = S.armies.filter(a => a.owner === S.player);
  if (armies.length) {
    h += '<div class="ol-sec">Armies</div>';
    for (const a of armies) { const col = a.battle >= 0 ? '#e04030' : a.retreat ? '#e08040' : a.next >= 0 ? '#e0c060' : '#70b050'; h += `<div class="ol-item" data-act="selArmy:${a.id}:go"><span class="st" style="background:${col}"></span><span>${esc(a.name.replace(/ Host$/, ''))}</span><span class="r">${fmtK(armyMen(a))}</span></div>`; }
  }
  const drs = realmDragons(S.player);
  if (drs.length) { h += '<div class="ol-sec">Dragons</div>'; for (const d of drs) h += `<div class="ol-item" data-act="selDragon:${d.id}:go">${icon('dragon')}<span>${esc(d.name)}</span><span class="r">${Math.round(d.hp / dragonMaxHp(d) * 100)}%</span></div>`; }
  const sieges = S.provinces.filter(P => P.siege && (P.siege.by === S.player || P.owner === S.player || friendlySide(P.siege.by, S.player)));
  if (sieges.length) { h += '<div class="ol-sec">Sieges</div>'; for (const P of sieges) h += `<div class="ol-item" data-act="goProv:${P.id}">${icon('walls')}<span class="${P.owner === S.player ? 'bad' : ''}">${esc(P.name)}</span><span class="r">${Math.round(P.siege.progress)}%</span></div>`; }
  const restless = realmProvs(S.player).map(p => S.provinces[p]).filter(P => P.revolt || P.rebels >= 40).sort((a, b) => (b.revolt ? 1000 : b.rebels) - (a.revolt ? 1000 : a.rebels));
  if (restless.length) { h += '<div class="ol-sec">Revolts &amp; unrest</div>'; for (const P of restless.slice(0, 6)) h += `<div class="ol-item" data-act="goProv:${P.id}">${icon('flag')}<span class="${P.revolt ? 'bad' : 'warn'}">${esc(P.name)}</span><span class="r ${P.revolt ? 'bad' : ''}">${P.revolt ? fmtK(P.revolt.men) + ' · ' + revoltMonthsLeft(P) + 'mo' : Math.round(P.rebels) + '%'}</span></div>`; }
  const raids = S.dragons.filter(d => d.owner === WILD && d.state !== 'dead' && (d.state === 'raid' || d.state === 'flying') && d.wild === 'raider' && dragonVisible(d));
  if (raids.length) { h += '<div class="ol-sec">Wild dragons abroad</div>'; for (const d of raids) h += `<div class="ol-item" data-act="selDragon:${d.id}:go">${icon('fire')}<span class="bad">${esc(d.name)}</span><span class="r">${d.state === 'raid' ? esc(S.provinces[d.prov].name) : 'aloft'}</span></div>`; }
  const exs = (S.expeditions || []).filter(e => e.rid === S.player);
  if (exs.length) { h += '<div class="ol-sec">Expeditions</div>'; for (const e of exs) h += `<div class="ol-item">${icon('dragon')}<span>Taming ${esc(dragonById(e.dragon).name)}</span><span class="r">${e.days}d</span></div>`; }
  if (!h) h = '<div class="muted" style="padding:6px">Nothing to report.</div>';
  if (box._html !== h) { box.innerHTML = h; box._html = h; }
}

/* ------------------------------------------------------------ modals */
function showModal(build) {
  // build: { title, art, html, opts:[{label, sub, fn, cls, disabled}], wide, onOpen, esc }
  // esc: the option Esc picks. Dialogs with a single option close on Esc; real choices need a click.
  if (UI.modalOpen) { UI.modalQueue.push(build); return; }
  UI.modalOpen = true; UI.wasPaused = S ? S.paused : true; if (S) S.paused = true;
  const m = $('#modal'); m.className = 'frame' + (build.wide ? ' wide' : '') + (build.cls ? ' ' + build.cls : '');
  UI.modalFns = (build.opts || []).map(o => o.fn);
  UI.modalEsc = build.esc != null ? build.esc : (build.opts || []).length === 1 ? 0 : -1;
  m.innerHTML = `${build.art ? '<canvas class="art" width="760" height="170"></canvas>' : ''}<h2>${build.title || ''}</h2><div class="mbody">${build.html || ''}</div>
    <div class="opts">${(build.opts || []).map((o, i) => `<button class="btn ${o.cls || ''}" data-act="modalOpt:${i}" ${o.disabled ? 'disabled' : ''}>${o.label}${i === UI.modalEsc ? '<kbd class="esc">Esc</kbd>' : ''}${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>`;
  $('#modal-wrap').classList.remove('hidden');
  if (build.art) startArt(m.querySelector('canvas.art'), build.art, build.artDragon);
  if (build.onOpen) build.onOpen(m);
}
function closeModal() {
  $('#modal-wrap').classList.add('hidden'); UI.modalOpen = false; stopArt();
  if (S) S.paused = UI.wasPaused;
  if (UI.modalQueue.length) { const n = UI.modalQueue.shift(); setTimeout(() => showModal(n), 120); }
}
function showEventModal(ev) {
  // a watcher is not asked: the first answer stands and the headline goes by as a message
  if (S && S.observer && UI.screen === 'game') { const o = (ev.opts || [])[0]; if (o && o.fn) o.fn(); toast(ev.title, 'world'); return; }
  showModal({ title: ev.title, art: ev.art, artDragon: ev.artDragon, html: `<p>${ev.text}</p>`, opts: ev.opts.map(o => ({ label: o.label, sub: o.tip, fn: o.fn })) });
}

/* ---------- event art (animated canvas vignettes) ---------- */
function startArt(c, kind, dragonKey) {
  stopArt();
  const x = c.getContext('2d'); const W = c.width, H = c.height; const t0 = performance.now();
  const rng = mulberry32(kind.length * 977 + 3);
  const mtn = [0, 1, 2].map(l => { const pts = []; for (let i = 0; i <= 24; i++) pts.push(H * (0.55 + l * 0.12) - rng() * H * (0.28 - l * 0.07)); return pts; });
  const embers = Array.from({ length: 40 }, () => [rng() * W, rng() * H, 0.3 + rng(), rng() * TAU]);
  const sky = { dragon: ['#2a1630', '#c8562a'], egg: ['#1a0e08', '#7a3a18'], mage: ['#0e0a24', '#4a2a7a'], harvest: ['#4a3a18', '#e8b860'], plague: ['#141a14', '#4a5a40'],
    court: ['#1a0808', '#5a1a14'], crown: ['#1a1206', '#a07018'], fire: ['#1a0604', '#c03a10'], maw: ['#080404', '#a0300a'] }[kind] || ['#101010', '#404040'];
  const dcol = dragonKey ? (S.dragons.find(d => d.key === dragonKey) || {}).colors : null;
  const draw = () => {
    const t = (performance.now() - t0) / 1000;
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, sky[0]); g.addColorStop(1, sky[1]); x.fillStyle = g; x.fillRect(0, 0, W, H);
    if (kind === 'harvest' || kind === 'crown' || kind === 'dragon') { const sg = x.createRadialGradient(W * 0.72, H * 0.62, 0, W * 0.72, H * 0.62, 120); sg.addColorStop(0, 'rgba(255,230,160,0.9)'); sg.addColorStop(1, 'rgba(255,180,80,0)'); x.fillStyle = sg; x.fillRect(0, 0, W, H); }
    mtn.forEach((pts, l) => { x.beginPath(); x.moveTo(0, H); pts.forEach((y, i) => x.lineTo(i / 24 * W, y)); x.lineTo(W, H); x.closePath(); x.fillStyle = `rgba(${10 + l * 6},${6 + l * 4},${8 + l * 3},${0.55 + l * 0.2})`; x.fill(); });
    if (kind === 'maw' || kind === 'fire' || kind === 'egg') { const mg = x.createRadialGradient(W / 2, H * 1.05, 0, W / 2, H * 1.05, 260); mg.addColorStop(0, `rgba(255,140,40,${0.7 + 0.2 * Math.sin(t * 2)})`); mg.addColorStop(1, 'rgba(255,60,0,0)'); x.fillStyle = mg; x.fillRect(0, 0, W, H); }
    if (kind === 'mage') { x.save(); x.translate(W / 2, H * 0.55); x.rotate(t * 0.3); x.strokeStyle = 'rgba(190,150,255,0.75)'; x.lineWidth = 2; for (let r = 30; r <= 70; r += 20) { x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke(); } for (let i = 0; i < 6; i++) { const a = i * TAU / 6; x.beginPath(); x.moveTo(Math.cos(a) * 70, Math.sin(a) * 70); x.lineTo(Math.cos(a + 2.1) * 70, Math.sin(a + 2.1) * 70); x.stroke(); } x.restore(); }
    if (kind === 'egg') { const ey = H * 0.55; const eg = x.createRadialGradient(W / 2 - 8, ey - 14, 2, W / 2, ey, 46); eg.addColorStop(0, '#ffd8a0'); eg.addColorStop(0.5, '#d0502a'); eg.addColorStop(1, '#4a1408'); x.fillStyle = eg; x.beginPath(); x.ellipse(W / 2, ey, 32, 42, 0, 0, TAU); x.fill(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.4 + 0.2 * Math.sin(t * 3); x.drawImage(R.sprites.glow, W / 2 - 90, ey - 90, 180, 180); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; }
    if (kind === 'crown') { x.save(); x.translate(W / 2, H * 0.55); x.scale(3.2, 3.2); drawCharge(x, 'crown', 0, 0, 14, '#f0c860'); x.restore(); }
    if (kind === 'plague') { for (let i = 0; i < 6; i++) { x.globalAlpha = 0.25; x.drawImage(R.sprites.smoke, ((i * 140 + t * 20) % (W + 200)) - 100, H * 0.4 + Math.sin(i + t) * 10, 200, 120); } x.globalAlpha = 1; }
    if (kind === 'court') { for (let i = 0; i < 5; i++) { const cx = W * (0.25 + i * 0.12), cy = H * 0.7; x.fillStyle = '#e8d8b0'; x.fillRect(cx - 3, cy - 20, 6, 20); x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.6 + 0.3 * Math.sin(t * 9 + i); x.drawImage(R.sprites.fire, cx - 10, cy - 36, 20, 24); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; } }
    if (kind === 'dragon' || kind === 'maw' || kind === 'fire') {
      const cols = dcol || (kind === 'maw' ? ['#2a1414', '#6b1d1d', '#ff5a1f', '#ffcc33'] : ['#6e0f12', '#a0301a', '#ff7b1c', '#ffdd33']);
      const px = W * 0.5 + Math.sin(t * 0.5) * 90, py = H * 0.5 + Math.sin(t * 0.9) * 8;
      const ang = -0.75 + Math.cos(t * 0.5) * 0.2;
      drawDragon(x, px + 30, py + 40, ang, 175, cols, 0.5 + 0.5 * Math.cos(t * 4), { shadow: true, phase: t * 3 });
      drawDragon(x, px, py, ang, 175, cols, 0.5 + 0.5 * Math.cos(t * 4), { phase: t * 3 });
    }
    x.globalCompositeOperation = 'lighter';
    for (const e of embers) { const ey = (e[1] - t * 22 * e[2]) % H; const yy = ey < 0 ? ey + H : ey; x.globalAlpha = 0.5 * e[2]; x.drawImage(kind === 'mage' ? R.sprites.magic : R.sprites.ember, e[0] + Math.sin(t + e[3]) * 8, yy, 6, 6); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
    const vg = x.createLinearGradient(0, H * 0.6, 0, H); vg.addColorStop(0, 'rgba(23,18,13,0)'); vg.addColorStop(1, 'rgba(23,18,13,1)'); x.fillStyle = vg; x.fillRect(0, 0, W, H);
    UI.artAnim = requestAnimationFrame(draw);
  };
  draw();
}
function stopArt() { if (UI.artAnim) cancelAnimationFrame(UI.artAnim); UI.artAnim = null; }

/* ---------- specific modals invoked by systems ---------- */
function askPlayerToJoin(w, friend, side) {
  const enemy = side === 'def' ? w.aLead : w.dLead;
  showModal({ title: 'A Call to Arms', art: 'court', html: `<p>Our ally <b>${esc(S.realms[friend].name)}</b> is at war with <b>${esc(S.realms[enemy].name)}</b> and calls upon us to honour our alliance.</p>`,
    opts: [{ label: 'We stand with our ally', sub: 'Join the war.', fn: () => joinWar(w, S.player, side), cls: 'primary' },
      { label: 'We will not bleed for them', sub: 'The alliance is broken; −15 prestige.', fn: () => { breakAlliance(S.player, friend); S.realms[S.player].prestige -= 15; } }] });
}
function offerAllianceToPlayer(rid) {
  const r = S.realms[rid];
  showModal({ title: 'An Offer of Alliance', art: 'court', html: `<p>Envoys of <b>${esc(r.name)}</b> propose an alliance: each will answer the other's call to arms.</p><p class="muted">Their strength: ${Math.round(realmMilitary(rid))} · Their dragons: ${realmDragons(rid).filter(d => d.rider >= 0).length}</p>`,
    opts: [{ label: 'Accept the alliance', fn: () => { formAlliance(rid, S.player); log(`You are now allied with ${r.short}.`, 'good', [S.player]); }, cls: 'primary' },
      { label: 'Politely decline', fn: () => addOpinion(rid, S.player, -15, 'Refused our alliance', 0.5) }] });
}
function describeTerms(w, terms) {
  if (terms.winner == null) return '<p>A <b>white peace</b>: all occupations are returned and no one gains anything.</p>';
  const lines = terms.provs.map(p => `<li>${esc(S.provinces[p].name)} (${provDev(S.provinces[p])} development) to ${esc(realmName(terms.winner))}</li>`);
  if (terms.gold) lines.push(`<li>${terms.gold} gold to ${esc(realmName(terms.winner))}</li>`);
  return `<ul>${lines.join('')}</ul>`;
}
function offerPeaceToPlayer(w, rid, terms) {
  const r = S.realms[rid]; const weWin = terms.winner === S.player;
  showModal({ title: weWin ? 'They Sue for Peace' : terms.winner == null ? 'An Offer of Peace' : 'Terms Are Demanded', art: 'court',
    html: `<p><b>${esc(r.name)}</b> proposes to end the <b>${esc(w.name)}</b>:</p>${describeTerms(w, terms)}<p class="muted">Current war score: ${signed(warScore(w, S.player), 0)}</p>`,
    opts: [{ label: 'Accept', fn: () => makePeace(w, terms), cls: 'primary' }, { label: 'Refuse — the war goes on', fn: () => {} }] });
}
function showDragonDeath(d, how) {
  showModal({ title: `${d.name} Has Fallen`, art: 'dragon', artDragon: d.key, html: `<p><b>${esc(d.name)} ${esc(d.epithet)}</b> is ${esc(how)}.</p><p class="muted"><i>${esc(d.bio)}</i></p><p>The bells of every eyrie in your realm toll through the night. ${livingDragons().length} dragons remain in Aurath.</p>`,
    opts: [{ label: 'We will remember', fn: () => {} }] });
}
function gameOver(victory, text) {
  if (S.ended) return; S.ended = true;
  const r = S.realms[S.player];
  const title = victory === true ? 'The Concord Reborn' : victory === false ? 'The Chronicle Closes' : 'The Long Ember Ends';
  const body = victory === true ? `<p>Beneath the black-gold circlet of the Wyrmcrown, ${esc(charName(charById(r.ruler)))} proclaims the Concord of Aurath reborn. The bells of a hundred cities ring, and ${realmDragons(r.id).filter(d => d.rider >= 0).length} dragons circle the coronation. A new age of wings begins.</p>`
    : victory === false ? `<p>${esc(text || `${r.name} is no more. Its banners are burned and its name survives only in other realms' chronicles.`)}</p>`
    : `<p>The year 1204 AC dawns, and the chronicle of the Long Ember closes. ${esc(r.name)} endures with ${realmProvs(r.id).length} provinces, ${realmDev(r.id)} development and ${realmDragons(r.id).length} dragons.</p>`;
  showModal({ title, art: victory === true ? 'crown' : 'maw', html: body + `<p class="muted">${livingDragons().length} dragons remain in the world.</p>`,
    opts: [{ label: 'Return to the title screen', fn: () => location.reload(), cls: 'primary' }, { label: 'Keep watching', fn: () => {} }] });
}
