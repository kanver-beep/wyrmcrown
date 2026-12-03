'use strict';
/* =====================================================================
   WYRMCROWN — missions and the story of the age
   Every great realm has its own tree of ambitions; the lesser realms share
   a general one. Above them runs the storyline of the age: the Waking of
   the Maw, the Second Binding of Oruun and the fate of the last dragons.
   ===================================================================== */

/* ------------------------------------------------------------ lookups */
const rkey = k => S.realms.find(r => r.key === k);
const ridOf = k => { const r = rkey(k); return r ? r.id : -1; };
const capOf = k => M.provs.findIndex(pr => pr.cap === k); // the capital a realm started with
const _lands = {};
function landsOf(k) { // the provinces a realm held when the chronicle opened
  if (!_lands[k]) { const i = REALM_DEFS.findIndex(d => d.key === k); _lands[k] = []; for (let p = 0; p < M.P; p++) if (M.owner0[p] === i && !M.provs[p].waste) _lands[k].push(p); }
  return _lands[k];
}
const shortOf = k => { const r = rkey(k); return r ? r.short : k; };
const wingsOf = r => realmDragons(r.id).filter(d => d.rider >= 0).length;
const dragonByKey = k => S.dragons.find(d => d.key === k);
const dName = k => { const d = dragonByKey(k); return d ? `${d.name} ${d.epithet}` : k; };
const pname = p => (p >= 0 && S.provinces[p] ? S.provinces[p].name : '?');
function devShare(rid) { let tot = 0; for (const P of S.provinces) tot += provDev(P); return realmDev(rid) / Math.max(1, tot); }
function specProv(s) { if (typeof s === 'number') return s; if (s === 'glass') return glassfields(); if (s.startsWith('cap:')) return capOf(s.slice(4)); return -1; }
const lcFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
// "a Market" but "an Eyrie"
const aan = w => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const ucFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
// the second half of "X, or Y" starts in lower case unless it begins with a name
const lcJoin = s => (/^(A|An|Own|Rule|Raise|Win|Slay|Hold|Total|Every|No|The)\b/.test(s) ? lcFirst(s) : s);

/* ------------------------------------------------------------ lasting effects (rmod in state.js reads them) */
const MOD_TXT = { tax: 'taxes', prod: 'production income', aether: 'aether income', mp: 'manpower', morale: 'army morale', dmg: 'damage in battle', might: 'dragon might',
  ward: 'ward strength', bond: 'chance in the Rite of Kindling', tame: 'chance to tame wild dragons', build: 'building costs', dev: 'development costs', advc: 'advance costs' };
const MOD_SHORT = { tax: 'tax', prod: 'production', aether: 'aether', mp: 'manpower', morale: 'morale', dmg: 'damage', might: 'dragon might',
  ward: 'wards', bond: 'Kindling', tame: 'taming', build: 'build cost', dev: 'dev. cost', advc: 'advance cost' };
const PTS_KEY = { crownM: 'Crown', envoyM: 'Envoy', swordM: 'Sword' }; // flat points a month
const COST_KEYS = ['build', 'dev', 'advc']; // a bonus makes these cheaper
function modPart(k, v, short) {
  if (k === 'fl') return `${v > 0 ? '+' : '−'}${Math.abs(v)} force limit`;
  if (k === 'ctrl') return `${v > 0 ? '+' : '−'}${Math.abs(v)} control${short ? '' : ' in every province'}`;
  if (PTS_KEY[k]) return short ? `+${v} ${PTS_KEY[k]}/month` : `+${v} ${PTS_KEY[k]} point${v > 1 ? 's' : ''} a month`;
  const pc = Math.round(Math.abs(v) * 100) + '%', up = COST_KEYS.includes(k) ? v < 0 : v > 0;
  return `${up ? '+' : '−'}${pc} ${(short ? MOD_SHORT : MOD_TXT)[k]}`;
}
function modLine(e, short) { return Object.entries(e).map(([k, v]) => modPart(k, v, short)).join(', '); }
function addMod(r, name, e, months) {
  r.bonuses = (r.bonuses || []).filter(b => b.n !== name);
  r.bonuses.push({ n: name, e, until: months ? S.day + months * 30 : 0 });
}
const activeMods = r => (r.bonuses || []).filter(b => !b.until || b.until > S.day);
function giveEgg(r) {
  let p = realmProvs(r.id).find(q => S.provinces[q].b.eyrie > 0 && S.provinces[q].controller === r.id);
  if (p == null) { p = r.capital; S.provinces[p].b.eyrie = Math.max(1, S.provinces[p].b.eyrie); }
  (S.eggs = S.eggs || []).push({ id: nid(), owner: r.id, prov: p, hatch: S.day + randi(1, 2) * DPY, parent: -1 });
  return p;
}

/* ------------------------------------------------------------ goals */
// { t: text or fn(r), ok: fn(r), p: progress fn(r), lost: fn(r) (it can no longer be done), prov: fn(r) (show on the map) }
const gtext = (g, r) => (typeof g.t === 'function' ? g.t(r) : g.t);
const MG = {
  wings: n => ({ t: n === 1 ? 'A bonded dragon' : `${n} bonded dragons`, ok: r => wingsOf(r) >= n, p: r => `${wingsOf(r)}/${n}` }),
  dragons: n => ({ t: n === 1 ? 'A dragon of your own, ridden or not' : `${n} dragons of your own, ridden or not`, ok: r => realmDragons(r.id).length >= n, p: r => `${realmDragons(r.id).length}/${n}` }),
  dev: n => ({ t: `Total development of ${n}`, ok: r => realmDev(r.id) >= n, p: r => `${realmDev(r.id)}/${n}` }),
  devPlus: n => ({ t: `Raise your development by ${n}`, ok: r => realmDev(r.id) - misState(r).dev0 >= n, p: r => `${Math.max(0, realmDev(r.id) - misState(r).dev0)}/${n}` }),
  provs: n => ({ t: `Rule ${n} provinces`, ok: r => realmProvs(r.id).length >= n, p: r => `${realmProvs(r.id).length}/${n}` }),
  provsPlus: n => ({ t: `Rule ${n} more provinces than you began with`, ok: r => realmProvs(r.id).length - misState(r).p0 >= n, p: r => `${Math.max(0, realmProvs(r.id).length - misState(r).p0)}/${n}` }),
  build: (b, lvl, n) => {
    const B = BUILDINGS[b], nm = B.levels[lvl - 1] + (lvl < B.levels.length ? ' or better' : '');
    const cnt = r => realmProvs(r.id).filter(p => S.provinces[p].b[b] >= lvl).length;
    return { t: n > 1 ? `${n} provinces with ${aan(nm)} ${nm}` : `${ucFirst(aan(nm))} ${nm}`, ok: r => cnt(r) >= n, p: r => `${cnt(r)}/${n}` };
  },
  buildCap: (b, lvl) => { const nm = BUILDINGS[b].levels[lvl - 1]; return { t: r => `${ucFirst(aan(nm))} ${nm} in ${pname(r.capital)}`, ok: r => S.provinces[r.capital].b[b] >= lvl, prov: r => r.capital }; },
  adv: (k, n) => ({ t: `${n} ${TECH_BRANCHES[ADV_BR[k]].name} advances`, ok: r => techCount(r.id, ADV_BR[k]) >= n, p: r => `${techCount(r.id, ADV_BR[k])}/${n}` }),
  advAll: n => ({ t: `${n} advances in Statecraft, Commerce, Warcraft and Arcana`, ok: r => ['crown', 'envoy', 'sword', 'aether'].every(b => techCount(r.id, b) >= n), p: r => `lowest ${Math.min(...['crown', 'envoy', 'sword', 'aether'].map(b => techCount(r.id, b)))}` }),
  stab: n => ({ t: `Stability +${n}`, ok: r => r.stability >= n, p: r => (r.stability > 0 ? '+' : '') + r.stability, stabNeed: n }),
  prestige: n => ({ t: `Prestige ${n}`, ok: r => r.prestige >= n, p: r => `${Math.round(r.prestige)}/${n}` }),
  gold: n => ({ t: `${n} gold in the treasury`, ok: r => r.gold >= n, p: r => `${Math.round(r.gold)}/${n}`, goldNeed: n }),
  aether: n => ({ t: `${n} aether in store`, ok: r => r.aether >= n, p: r => `${Math.round(r.aether)}/${n}` }),
  regs: n => ({ t: `${n} regiments under arms (mages not counted)`, ok: r => realmRegs(r.id) >= n, p: r => `${realmRegs(r.id)}/${n}` }),
  mages: n => ({ t: `${n} mage circles`, ok: r => realmMageCircles(r.id) >= n, p: r => `${realmMageCircles(r.id)}/${n}` }),
  own: s => ({
    t: () => { const p = specProv(s), pn = pname(p); const k = typeof s === 'string' && s.startsWith('cap:') ? s.slice(4) : null; return `Own ${pn}${k && shortOf(k) !== pn ? `, seat of ${shortOf(k)}` : ''}`; },
    ok: r => { const p = specProv(s); return p >= 0 && S.provinces[p].owner === r.id; }, prov: () => specProv(s),
    // a conquest mission hands out its claims the moment it opens, so there is a reason for the war it asks for
    claim: () => (typeof s === 'string' && s.startsWith('cap:') ? landsOf(s.slice(4)) : [specProv(s)].filter(p => p >= 0)),
    claimTxt: () => (typeof s === 'string' && s.startsWith('cap:') ? `the old lands of ${shortOf(s.slice(4))}` : pname(specProv(s))) }),
  lands: (k, f) => {
    const need = () => Math.max(1, Math.ceil(landsOf(k).length * f)), have = r => landsOf(k).filter(p => S.provinces[p].owner === r.id).length;
    return { t: () => (f >= 1 ? `Own all ${landsOf(k).length} of the old provinces of ${shortOf(k)}` : `Own ${need()} of the ${landsOf(k).length} old provinces of ${shortOf(k)}`),
      ok: r => have(r) >= need(), p: r => `${have(r)}/${need()}`, prov: () => capOf(k), claim: () => landsOf(k), claimTxt: () => `the old lands of ${shortOf(k)}` };
  },
  ended: k => ({ t: () => `${dName(k)} is slain or tamed`, ok: () => { const d = dragonByKey(k); return !d || d.state === 'dead' || d.owner !== WILD; },
    prov: r => { const d = dragonByKey(k); return d && d.state !== 'dead' && d.owner === WILD && d.known[r.id] ? (d.lair >= 0 ? d.lair : d.prov) : -1; } }),
  fallen: k => ({ t: () => `${dName(k)} is dead`, ok: () => { const d = dragonByKey(k); return !d || d.state === 'dead'; } }),
  notHeldBy: (k, rk) => ({ t: () => `${dName(k)} no longer flies for ${shortOf(rk)}`, ok: () => { const d = dragonByKey(k); return !d || d.state === 'dead' || d.owner !== ridOf(rk); } }),
  ride: k => ({ t: () => `${dName(k)} carries one of your riders`, ok: r => { const d = dragonByKey(k); return !!d && d.state !== 'dead' && d.owner === r.id && d.rider >= 0; },
    lost: () => { const d = dragonByKey(k); return !d || d.state === 'dead'; },
    prov: r => { const d = dragonByKey(k); return d && d.state !== 'dead' && (d.owner !== WILD || d.known[r.id]) ? (d.lair >= 0 ? d.lair : d.prov) : -1; } }),
  kills: n => ({ t: n === 1 ? 'Slay a dragon' : `Slay ${n} dragons`, ok: r => (r.dKills || 0) >= n, p: r => `${r.dKills || 0}/${n}` }),
  ally: k => ({ t: () => `An alliance with ${shortOf(k)}`, ok: r => isAlly(r.id, ridOf(k)), lost: () => { const x = rkey(k); return !x || !x.alive; } }),
  opinion: (k, n) => ({ t: () => `${shortOf(k)} thinks well of you (opinion ${n})`, ok: r => opinion(ridOf(k), r.id) >= n, p: r => `${opinion(ridOf(k), r.id)}/${n}`, lost: () => { const x = rkey(k); return !x || !x.alive; } }),
  wars: n => ({ t: n === 1 ? 'Win a war' : `Win ${n} wars`, ok: r => (r.warsWon || 0) >= n, p: r => `${r.warsWon || 0}/${n}` }),
  crown: () => ({ t: 'Hold the Wyrmcrown', ok: r => !!r.wyrmcrown, lost: r => S.flags.crownFound != null && S.flags.crownFound !== r.id, prov: () => glassfields() }),
  share: f => ({ t: `${Math.round(f * 100)}% of all the development in Aurath`, ok: r => devShare(r.id) >= f, p: r => `${Math.round(devShare(r.id) * 100)}%` }),
  binding: () => ({ t: 'The Second Binding is complete', ok: () => S.flags.bindingEnded === 'done', lost: () => S.flags.bindingEnded === 'broken', p: () => `${Math.floor(S.flags.binding || 0)}%` }),
  fewDragons: n => ({ t: `No more than ${n} dragons alive in Aurath`, ok: () => livingDragons().length <= n, p: () => `${livingDragons().length} alive` }),
  year: y => ({ t: `The year ${y} AC has come`, ok: () => curYear() >= y, p: () => `${curYear()} AC` }),
  // riders of the realm (riders.js loads later, so nothing here runs before a game starts)
  loyalAll: n => {
    const low = r => { const rs = realmRiders(r.id).filter(c => c.id !== r.ruler); return rs.length ? Math.min(...rs.map(c => Math.round(loyalty(c)))) : null; };
    return { t: `Every rider is loyal to ${n} or more (the ruler not counted)`, ok: r => low(r) != null && low(r) >= n, p: r => (low(r) == null ? 'no riders' : `lowest ${low(r)}`) };
  },
  highborn: n => {
    const cnt = r => realmRiders(r.id).filter(c => charRank(c) !== 'common').length;
    return { t: `${n} riders of royal or noble blood`, ok: r => cnt(r) >= n, p: r => `${cnt(r)}/${n}` };
  },
  noCommon: () => {
    const cnt = r => realmRiders(r.id).filter(c => charRank(c) === 'common').length;
    return { t: 'No rider of common birth flies for you', ok: r => cnt(r) === 0, p: r => `${cnt(r)} common-born` };
  },
  onlyRoyal: () => {
    const cnt = r => realmRiders(r.id).filter(c => charRank(c) !== 'royal').length;
    return { t: 'No rider outside the royal house flies for you', ok: r => cnt(r) === 0, p: r => `${cnt(r)} outside it` };
  },
  royalMight: f => {
    const share = r => { const ds = realmDragons(r.id), all = ds.reduce((m, d) => m + dragonMight(d), 0); return all ? ds.filter(d => d.rider >= 0 && charRank(charById(d.rider)) === 'royal').reduce((m, d) => m + dragonMight(d), 0) / all : 0; };
    return { t: `The royal house's riders hold ${Math.round(f * 100)}% of the might of all your dragons, ridden or not`, ok: r => share(r) >= f, p: r => `${Math.round(share(r) * 100)}%` };
  },
  rulerRides: () => ({ t: 'Your ruler rides a dragon', ok: r => rulerRides(r) }),
  heirRides: () => ({ t: 'Your heir rides a dragon', ok: r => { const c = charById(r.heir); return !!c && c.alive && c.dragon >= 0; } }),
  newRuler: () => ({ t: 'The ruler who began the chronicle no longer reigns', ok: r => r.ruler !== misState(r).ru0 }),
  peace: n => ({ t: `${n} years at peace`, ok: r => peaceYears(r) >= n, p: r => `${Math.floor(peaceYears(r))}/${n}` }),
  allyYears: (k, n) => {
    const yrs = r => { const x = ridOf(k), d = r.allySince && x >= 0 ? r.allySince[x] : null; return d == null ? 0 : (S.day - d) / DPY; };
    return { t: () => `An alliance with ${shortOf(k)} that has held ${n} years`, ok: r => yrs(r) >= n, p: r => `${Math.floor(yrs(r))}/${n}`, lost: () => { const x = rkey(k); return !x || !x.alive; } };
  },
  beat: (k, n = 1) => ({ t: () => `Win ${n === 1 ? 'a war' : n + ' wars'} against ${shortOf(k)} (for land or gold)`, ok: r => ((r.beat || {})[k] || 0) >= n, p: r => `${(r.beat || {})[k] || 0}/${n}` }),
  wildAlive: k => ({ t: () => `${dName(k)} lives, wild`, ok: () => { const d = dragonByKey(k); return !!d && d.state !== 'dead' && d.owner === WILD; }, lost: () => { const d = dragonByKey(k); return !d || d.state === 'dead' || d.owner !== WILD; } }),
  stands: k => ({ t: () => `${shortOf(k)} still stands`, ok: () => { const x = rkey(k); return !!x && x.alive; }, lost: () => { const x = rkey(k); return !x || !x.alive; } }),
  unionReady: k => ({ t: () => `${shortOf(k)} still stands, and is not ruled by a player`, ok: () => { const x = rkey(k); return !!x && x.alive && !isHuman(x.id); }, lost: () => { const x = rkey(k); return !x || !x.alive; } }),
  lostDragons: n => ({ t: n === 1 ? 'Lose a dragon' : `Lose ${n} of your dragons`, ok: r => (r.dLost || 0) >= n, p: r => `${r.dLost || 0}/${n}` }),
  // a realm status not yet lifted: lost once another mission lifts it, so the other way out lets this one pass
  bound: k => ({ t: () => `${STATUSES[k].name} still binds you`, ok: r => statusStage(r.id, k) > 0, lost: r => statusStage(r.id, k) <= 0 }),
  any: (...gs) => ({ t: r => gs.map((g, i) => (i ? lcJoin(gtext(g, r)) : gtext(g, r))).join(', or '), ok: r => gs.some(g => g.ok(r)),
    lost: r => gs.every(g => g.lost && g.lost(r)), prov: r => { for (const g of gs) if (g.prov) { const p = g.prov(r); if (p >= 0) return p; } return -1; } }),
};

/* ------------------------------------------------------------ rewards */
const regsText = regs => Object.entries(regs).map(([t, n]) => `${n} ${UNITS[t].name.toLowerCase()}`).join(' and ');
const regsCount = regs => Object.values(regs).reduce((a, b) => a + b, 0);
// a month of income before upkeep (never less than 15, so a poor realm's reward is still worth having)
const monthIncome = r => Math.max(15, ((r.ledger || calcLedger(r.id)).income) || 0);
// the most developed provinces a realm holds and controls
const bestProvs = (r, k, ok = () => true) => realmProvs(r.id).filter(p => S.provinces[p].controller === r.id && !M.provs[p].waste && ok(S.provinces[p], p))
  .sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a])).slice(0, k);
// development goes to whichever of tax, production and manpower is lowest
function addDev(P, n) { for (let i = 0; i < n; i++) { const k = ['tax', 'prod', 'mp'].sort((a, b) => P.dev[a] - P.dev[b])[0]; P.dev[k]++; } }
// the provinces a pacification covers: every one you hold (no spec), an old realm's lands, or the Glassfields
const pacifySpec = (r, spec) => (spec == null ? realmProvs(r.id) : spec === 'glass' ? [glassfields()].filter(p => p >= 0) : landsOf(spec)).filter(p => S.provinces[p].owner === r.id);
const ADV_BR = { state: 'crown', commerce: 'envoy', war: 'sword', arcana: 'aether' };
const advName = (k, n) => `${n > 1 ? `${n} ${TECH_BRANCHES[ADV_BR[k]].name} advances` : `A ${TECH_BRANCHES[ADV_BR[k]].name} advance`}`;
// each reward: t (full text), s (short label for the mission card), f (what it does), cost (a price, not a gift)
const MR = {
  gold: n => ({ t: `${n} gold`, s: `+${n} gold`, f: r => { r.gold += n; } }),
  pay: n => ({ t: `Costs ${n} gold`, s: `−${n} gold`, cost: true, f: r => { r.gold -= n; } }),
  // EU4-style "years of income": it grows with the realm
  income: m => ({ t: r => `${Math.round(monthIncome(r) * m)} gold (${m >= 12 && m % 12 === 0 ? `${m / 12} year${m > 12 ? 's' : ''}` : `${m} months`} of income)`, s: r => `+${Math.round(monthIncome(r) * m)} gold`,
    f: r => { r.gold += Math.round(monthIncome(r) * m); } }),
  prestige: n => ({ t: `${n} prestige`, s: `+${n} prestige`, f: r => { r.prestige = clamp(r.prestige + n, -100, 100); } }),
  stab: n => ({ t: `${n} stability`, s: `+${n} stability`, f: r => { r.stability = Math.min(3, r.stability + n); } }),
  aether: n => ({ t: `${n} aether`, s: `+${n} aether`, f: r => { r.aether += n; } }),
  crown: n => ({ t: `${n} Crown points`, s: `+${n} Crown`, f: r => { r.crown = Math.min(999, r.crown + n); } }),
  envoy: n => ({ t: `${n} Envoy points`, s: `+${n} Envoy`, f: r => { r.envoy = Math.min(999, r.envoy + n); } }),
  sword: n => ({ t: `${n} Sword points`, s: `+${n} Sword`, f: r => { r.sword = Math.min(999, r.sword + n); } }),
  pts: n => ({ t: `${n} Crown, ${n} Envoy and ${n} Sword points`, s: `+${n} all points`, f: r => { for (const k of ['crown', 'envoy', 'sword']) r[k] = Math.min(999, r[k] + n); } }),
  mp: f => ({ t: `Manpower refilled by ${Math.round(f * 100)}% of its maximum`, s: 'Manpower', f: r => { const mm = maxManpower(r.id); r.manpower = Math.min(mm, r.manpower + mm * f); } }),
  // on a card a lasting effect shows its first part; the tooltip and the side pane show it whole
  mod: (name, e, months) => ({ t: `<b>${name}</b>: ${modLine(e)}${months ? ` for ${Math.round(months / 12)} years` : ', for good'}`,
    s: modPart(...Object.entries(e)[0], true) + (Object.keys(e).length > 1 ? ` +${Object.keys(e).length - 1} more` : ''), mod: 1, f: r => addMod(r, name, e, months) }),
  claims: k => ({ t: () => `Claims on the old lands of ${shortOf(k)}: a reason for war`, s: () => `Claims: ${shortOf(k)}`, f: r => { for (const p of landsOf(k)) if (S.provinces[p].owner !== r.id && !r.claims.includes(p)) r.claims.push(p); } }),
  devCap: n => ({ t: r => `${n} development in ${pname(r.capital)}`, s: `+${n} dev`, f: r => addDev(S.provinces[r.capital], n) }),
  dev: (n, k) => ({ t: `+${n} development in each of your ${k} most developed provinces`, s: `+${n * k} dev`, f: r => { for (const p of bestProvs(r, k)) addDev(S.provinces[p], n); } }),
  devLands: (k, n) => ({ t: () => `+${n} development in every old province of ${shortOf(k)} you hold`, s: () => `+${n} dev in ${shortOf(k)}`,
    f: r => { for (const p of landsOf(k)) if (S.provinces[p].owner === r.id) addDev(S.provinces[p], n); } }),
  // pacification: full control at once, and the people stop longing for their old realm (no more revolts to bring it back)
  pacify: spec => ({ t: () => `${spec == null ? 'Every province you hold' : spec === 'glass' ? pname(glassfields()) : `Every old province of ${shortOf(spec)} you hold`} is pacified: control 100, and its people count themselves yours`,
    s: spec == null ? 'Pacify all' : 'Pacified', f: r => {
      for (const p of pacifySpec(r, spec)) { const P = S.provinces[p]; P.home = r.id; P.ctrl = 100; P.rebels = 0; P.assim = 0; if (P.revolt && P.controller === r.id) P.revolt = null; }
      R.polDirty = true;
    } }),
  build: b => ({ t: r => `A free ${BUILDINGS[b].name} level in ${pname(r.capital)}`, s: `Free ${BUILDINGS[b].name}`, f: r => { const P = S.provinces[r.capital]; if (P.b[b] < BUILDINGS[b].levels.length) P.b[b]++; R.polDirty = true; } }),
  buildN: (b, n) => ({ t: `A free ${BUILDINGS[b].name} level in ${n === 1 ? 'your best province' : `each of your ${n} best provinces`}`, s: `${n}× ${BUILDINGS[b].name}`,
    f: r => {
      const B = BUILDINGS[b];
      for (const p of bestProvs(r, n, (P, q) => P.b[b] < B.levels.length && (b !== 'mine' || M.provs[q].emberglass))) { const P = S.provinces[p]; P.b[b]++; if (b === 'walls') P.garrison = garrisonMax(p); }
      if (b === 'walls' || b === 'wards') R.polDirty = true;
    } }),
  adv: (k, n = 1) => ({ t: `${advName(k, n)}, free`, s: `+${n} ${TECH_BRANCHES[ADV_BR[k]].name}`, f: r => { grantTech(r.id, ADV_BR[k], n); } }),
  // a realm status a stage weaker (riders.js): its next rule, or freedom from it
  status: (k, to) => ({ t: () => (to > 0 ? `<b>${STATUSES[k].name}</b> weakens: ${STATUSES[k].stages[to].rule}` : `<b>${STATUSES[k].name}</b> is lifted for good`),
    s: () => (to > 0 ? `${STATUSES[k].name}: weakened` : `${STATUSES[k].name}: lifted`), mod: 1, f: r => lowerStatus(r.id, k, to) }),
  stabLoss: (n, why) => ({ t: `${why}: −${n} stability`, s: `−${n} stability`, cost: true, f: r => { r.stability = Math.max(-3, r.stability - n); } }),
  // a realm status set to a stage exactly (statuses.js), or eased by one stage
  setStatus: (k, n) => ({ t: () => `<b>${STATUSES[k].name}</b> becomes ${STATUSES[k].stages[n].short}: ${STATUSES[k].stages[n].rule}`, s: () => STATUSES[k].stages[n].short, mod: 1, f: r => setStatus(r.id, k, n) }),
  statusStep: k => ({ t: () => `<b>${STATUSES[k].name}</b> eases by a stage`, s: () => `${STATUSES[k].name} eases`, mod: 1, f: r => lowerStatus(r.id, k) }),
  revolts: (n, why) => ({ t: `${why}: ${n} province${n > 1 ? 's' : ''} revolt`, s: `${n} revolts`, cost: true, f: r => { revoltSome(r, n); } }),
  favorAll: (v, why, months) => ({ t: `${why}: your riders ${v > 0 ? '+' : '−'}${Math.abs(v)} loyalty for ${months >= 24 ? months / 12 + ' years' : months + ' months'}`, s: `riders ${v > 0 ? '+' : '−'}${Math.abs(v)} loyalty`, cost: v < 0, f: r => { for (const c of realmRiders(r.id)) if (c.id !== r.ruler) addFavor(c, why, v, months); } }),
  note: (t, cost = false) => ({ t, s: '', cost, f: () => {} }),
  coRuler: () => ({ t: 'Your heir shares the throne as co-sovereign', s: 'Co-sovereign', f: r => { const c = charById(r.heir); if (c && c.alive) { r.coRuler = c.id; log(`${charName(c)} is crowned co-sovereign of ${r.short}.`, r.id === S.player ? 'good' : 'info', [r.id]); } } }),
  exileHeir: k => ({ t: () => `Your heir and their dragon go into exile in ${shortOf(k)}; a new heir is named`, s: 'Heir exiled', cost: true, f: r => exileHeir(r, k) }),
  union: k => ({ t: () => `${shortOf(k)} joins your realm by union: its lands, dragons and riders`, s: () => `Union with ${shortOf(k)}`, f: r => { const x = rkey(k); if (x) unionRealms(r.id, x.id); } }),
  tribute: k => ({ t: () => `${shortOf(k)} pays you a quarter of its income every month, until it wins a war against you`, s: 'Tribute', mod: 1, f: r => imposeTribute(r, rkey(k)) }),
  fenraPact: () => ({ t: 'Fenra spares your lands and hunts the Coatl League; each year she takes a village (−1 development)', s: `Fenra's pact`, mod: 1, f: r => fenraPact(r) }),
  flag: (key, t) => ({ t, s: '', cost: true, f: r => { r[key] = true; } }),
  prestigeLoss: (n, why) => ({ t: `${why}: −${n} prestige`, s: `−${n} prestige`, cost: true, f: r => { r.prestige = clamp(r.prestige - n, -100, 100); } }),
  // orders the riders to a battle doctrine at once, past any wait (riders.js)
  doctrine: k => ({ t: () => `Your riders are ordered to fight ${DOCTRINES[k].name} (${DOCTRINES[k].short.toLowerCase()}); new orders wait ${DOC_CHANGE_DAYS} days`, s: () => DOCTRINES[k].name,
    f: r => { r.doctrine = k; r.docDay = S.day; log(`${r.short} orders its riders: ${DOCTRINES[k].name} (${DOCTRINES[k].short.toLowerCase()}).`, 'info', [r.id]); } }),
  army: (regs, name) => ({ t: `${name}: ${regsText(regs)} regiments, raised free in your capital`, s: `${regsCount(regs)} regiments`,
    f: r => { const list = []; for (const [t, n] of Object.entries(regs)) for (let i = 0; i < n; i++) list.push({ t, men: UNITS[t].men }); const a = createArmy(r.id, r.capital, list); a.name = name; } }),
  candidate: () => ({ t: 'A gifted would-be rider joins your court (skill 5)', s: 'Rider',
    f: r => { const c = newCandidate(r, riderLaw(r) === 'blood' ? 'royal' : 'noble'); c.skill = 5; c.age = randi(17, 26); } }),
  egg: () => ({ t: 'A dragon egg, warm in your eyrie; it hatches in a year or two (an eyrie is built if you have none)', s: 'Dragon egg', f: r => giveEgg(r) }),
  reveal: k => ({ t: () => `The lair of ${dName(k)} is revealed`, s: 'Lair found', f: r => { const d = dragonByKey(k); if (d) d.known[r.id] = true; } }),
  revealNear: () => ({ t: 'Your scouts find the lair of the nearest hidden dragon', s: 'Lair found', f: r => { const d = nearHiddenDragon(r, 99999, x => !x.known[r.id])[0]; if (d) { d.known[r.id] = true; if (r.id === S.player) log(`Your scouts have found the lair of ${d.name} ${d.epithet} in ${pname(d.lair)}.`, 'good', [r.id]); } } }),
  opinion: (k, n) => ({ t: () => `${shortOf(k)} thinks better of you (+${n} opinion)`, s: '+Opinion', f: r => addOpinion(ridOf(k), r.id, n, 'Honoured our friendship', 0.3) }),
  binding: n => ({ t: `The Second Binding advances by ${n}%`, s: `Binding +${n}%`, f: () => { if (S.flags.bindingEnded) return; if (S.flags.covenant) S.flags.binding = Math.min(99, (S.flags.binding || 0) + n); else S.flags.bindingBonus = (S.flags.bindingBonus || 0) + n; } }),
};
const rtext = (w, r) => (typeof w.t === 'function' ? w.t(r) : w.t);
const rshort = (w, r) => (typeof w.s === 'function' ? w.s(r) : w.s || '');

/* ------------------------------------------------------------ the trees of the great realms */
// each mission: { id, x (column 0–4), y (row), req: [ids], t: title, ic: icon, d: story, g: [goals], w: [rewards], fin: the crowning mission }
// all of a realm's old lands, without the claims a conquest mission would grant
const quietLands = k => ({ ...MG.lands(k, 1), claim: null, claimTxt: null });
const MISSION_TREES = {
  caldria: { name: 'The Ember Throne', intro: `Queen Ysolde rides the oldest bonded dragon alive and dreams of the Concord. Her court remembers the Red Decade; Orreth remembers it better.`, ms: [
    { id: 'wings', x: 0, y: 0, t: 'Wings of the Ember Throne', ic: 'dragon', d: `Three riders fly above Aurenhall. Let every court in Aurath count them.`, g: [MG.wings(3), MG.stab(1)], w: [MR.pts(100), MR.mod('Riders of the Ember Throne', { morale: 0.1, swordM: 1 })] },
    { id: 'grey', x: 0, y: 1, req: ['wings'], t: 'Wake the Old Grey', ic: 'eyrie', d: `Ghaldrun has burned every candidate offered him for a hundred years. Find one he will not burn, or another wing worthy of the Throne.`, g: [MG.wings(4)], w: [MR.candidate(), MR.mod('Kindling Lore', { bond: 0.15, tame: 0.1 }), MR.prestige(20)] },
    { id: 'clutch', x: 0, y: 2, req: ['grey'], t: 'A Clutch in Aurenhall', ic: 'egg', d: `The dragon-keepers swear that a clutch is near, if the Queen gives her dragons room. Build them a second home.`, g: [MG.dragons(5), MG.build('eyrie', 1, 2)], w: [MR.egg(), MR.mod('Dragon-Keepers of Aurenhall', { might: 0.1 }), MR.prestige(20)] },
    { id: 'masters', x: 0, y: 3, req: ['clutch'], t: 'Masters of the Sky', ic: 'dragon', d: `Five riders. No realm since the Concord has flown so many.`, g: [MG.wings(5)], w: [MR.egg(), MR.mod('Concord Wings', { might: 0.2, morale: 0.1 }), MR.prestige(30)] },
    { id: 'peace', x: 3, y: 0, t: `The Queen's Peace`, ic: 'crown', d: `Ysolde's lords are proud and her treasury prouder. Steady the realm before you stir the world.`, g: [MG.stab(2)], w: [MR.pts(80), MR.mod('Ember Court', { tax: 0.15, crownM: 1 })] },
    { id: 'treasury', x: 2, y: 1, req: ['peace'], t: 'The Ember Treasury', ic: 'market', d: `The Concord paid for sixty dragons. The Throne struggles with five. Fill the markets.`, g: [MG.dev(280), MG.build('market', 1, 4)], w: [MR.buildN('market', 4), MR.income(12), MR.mod('Concord Mint', { prod: 0.2 })] },
    { id: 'wards', x: 3, y: 1, req: ['peace'], t: 'Wards against the Collegium', ic: 'wards', d: `Orreth has spent a century learning to kill dragons. Learn to stop its bolts.`, g: [MG.adv('arcana', 3), MG.build('wards', 1, 2)], w: [MR.adv('arcana'), MR.buildN('wards', 3), MR.mod('Spire-Breakers', { ward: 0.25 })] },
    { id: 'glass', x: 3, y: 2, req: ['wards'], t: 'The Glassfields', ic: 'terrain', d: `Where the Concord died, the Wyrmcrown lies under nine feet of glass. Orreth sits on it like a miser.`, g: [MG.own('glass')], w: [MR.pacify('glass'), MR.aether(200), MR.mod('Keepers of the Glassfields', { aether: 0.3 }), MR.prestige(25)] },
    { id: 'wyrmcrown', x: 3, y: 3, req: ['glass'], t: 'The Wyrmcrown', ic: 'crown', d: `Dig. The crown of the Concord belongs on a Caldrian head, and every Caldrian knows it.`, g: [MG.crown()], w: [MR.stab(2), MR.mod('Heir of the Concord', { morale: 0.15, dmg: 0.1, envoyM: 2 }), MR.prestige(50)] },
    { id: 'concord', x: 3, y: 4, req: ['wyrmcrown', 'masters'], fin: 1, t: 'The Concord Reborn', ic: 'crown', d: `Sixty dragons once flew under one banner. Gather enough of Aurath under yours that no one dares to say the Concord is dead.`, g: [MG.share(0.25), MG.wings(4)], w: [MR.mod('The Second Concord', { tax: 0.25, prod: 0.25, dmg: 0.2, might: 0.2, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
    { id: 'brenn', x: 5, y: 0, t: 'The Old Friendship', ic: 'diplomacy', d: `Brennmoor has stood beside the Ember Throne for three hundred years. Keep it there.`, g: [MG.ally('brennmoor'), MG.opinion('brennmoor', 130)], w: [MR.army({ inf: 6, cav: 2 }, 'The Brennish Volunteers'), MR.envoy(150), MR.mod('The Old Friendship', { envoyM: 1, fl: 3 })] },
    { id: 'greenq', x: 4, y: 1, req: ['peace'], t: 'The Greenwood Question', ic: 'war', d: `Sylvaine's woods were Concord land once. The Warden-Queen calls that ancient history. Your lawyers call it a claim.`, g: [MG.regs(24), MG.adv('war', 4)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2, siege: 1 }, 'The Greenwood Expedition'), MR.sword(100)] },
    { id: 'greencrown', x: 4, y: 2, req: ['greenq'], t: 'Crown of the Greenwood', ic: 'political', d: `Take Thornhallow. The rangers say a pale young dragon nests nearby, and that she is frightened of fire.`, g: [MG.own('cap:sylvaine')], w: [MR.pacify('sylvaine'), MR.devLands('sylvaine', 2), MR.reveal('elinthe'), MR.mod('Greenwood Timber', { build: 0.2 })] },
    { id: 'amber', x: 5, y: 1, req: ['brenn'], t: 'Ambervale Remembers', ic: 'flag', d: `The Dukes of Ambervale swore to the Ember Throne and then learned to count. Remind them.`, g: [MG.any(MG.ally('ambervale'), MG.own('cap:ambervale'))], w: [MR.income(12), MR.envoy(100), MR.mod('Saltmarch Tolls', { prod: 0.1, tax: 0.05 })] },
    { id: 'corsairs', x: 5, y: 2, req: ['amber'], t: 'Smoke the Corsairs', ic: 'fire', d: `Maren Blackwake's corsairs raid the Caldrian coast every summer. Every summer, the Throne looks weaker for it.`, g: [MG.wars(2)], w: [MR.income(12), MR.mod('Lords of the Western Sea', { mp: 0.2, fl: 3 }), MR.prestige(25)], uc: 'brinehold' },
    { id: 'spire', x: 4, y: 3, req: ['greencrown', 'glass'], t: 'Break the Spire', ic: 'wards', d: `Orreth Spire has never fallen. It has never faced the Ember Throne with its whole heart.`, g: [MG.own('cap:orreth')], w: [MR.pacify('orreth'), MR.adv('arcana', 2), MR.aether(300), MR.mod('Spoils of the Spire', { aether: 0.3, dmg: 0.1 })] },
    // the Ember Oath: given up at a price (Count the Fallen, then Withdrawal) or fulfilled by conquest; one way out lets the other pass
    { id: 'oathConquer', x: 1, y: 0, t: 'Unsay the Ember Oath: Conquer', ic: 'war', d: `The oath-takers swore to fight until the enemies of the Ember Throne were ash. Make it true. Take every province Orreth, Sylvaine, Hrothmark and even old Brennmoor held when the chronicle opened, with riders who would follow you anywhere, and the oath is fulfilled rather than broken.`, g: [MG.bound('emberOath'), MG.stab(2), MG.loyalAll(80), quietLands('orreth'), quietLands('sylvaine'), quietLands('hrothmark'), quietLands('brennmoor')], w: [MR.status('emberOath', 0), MR.prestige(30)] },
    { id: 'oathCount', x: 1, y: 1, t: 'Count the Fallen', ic: 'skull', d: `The Ember Oath was sworn on the pyres of the Red Decade: no Caldrian rider turns from a fight. The court will not hear a word against it until new pyres are lit, and someone dares to count the dragons the oath has cost.`, g: [MG.year(1110), MG.stab(1), MG.lostDragons(2)], w: [MR.status('emberOath', 1)] },
    { id: 'oathWithdraw', x: 1, y: 2, req: ['oathCount'], t: 'Unsay the Ember Oath: Withdrawal', ic: 'fire', d: `Call the riders home and order them to live. The court will call it cowardice, the old riders worse, and every rival will hear that the Ember Throne has lost its nerve. But the dragons will still be flying.`, g: [MG.bound('emberOath')], ai: r => !inAnyWar(r.id) && r.stability >= 1, w: [MR.status('emberOath', 0), MR.doctrine('cautious'), MR.stabLoss(3, 'The court calls it cowardice'), MR.prestigeLoss(50, 'Every rival hears that the Ember Throne has lost its nerve')] },
    { id: 'oldHouses', x: 1, y: 3, t: 'The Old Houses Return', ic: 'political', d: `The Open Kindling put smiths' sons and shepherds' daughters on dragons. They owe the Throne nothing, and the great houses that once rode want their right back. Fill the saddles with high blood, keep every rider loyal, and the law may begin to narrow.`, g: [MG.year(1110), MG.stab(2), MG.loyalAll(75), MG.gold(300), MG.any(MG.highborn(4), MG.noCommon())], w: [MR.status('openKindling', 1), MR.crown(80)] },
    { id: 'emberBlood', x: 1, y: 4, req: ['oldHouses'], t: 'Blood of the Ember Throne', ic: 'crown', d: `The first riders of the Concord were all of the royal blood. When the dragons of the Ember Throne answer to the royal house again, by birth, by marriage or by the deaths of everyone else, the court will let the Throne close the Rite to all but its own.`, g: [MG.year(1120), MG.stab(2), MG.any(MG.onlyRoyal(), MG.royalMight(0.75))], w: [MR.status('openKindling', 0), MR.prestige(15)] },
  ] },

  orreth: { name: 'The Veiled Collegium', intro: `The archmagisters have no riders, and want none. They have more mage-circles than the rest of Aurath together, and a long memory of what dragons did to the world.`, ms: [
    { id: 'circles', x: 0, y: 0, t: 'The Hundred Circles', ic: 'mage', d: `A circle for every spire, and a spire for every circle. Train more.`, g: [MG.mages(10)], w: [MR.aether(150), MR.sword(100), MR.mod('Collegium Drill', { dmg: 0.1, morale: 0.05 })] },
    { id: 'spires', x: 0, y: 1, req: ['circles'], t: 'Ward the Spires', ic: 'wards', d: `A dragon that cannot burn is only a very large lizard. Raise Greater Spires.`, g: [MG.build('wards', 2, 2)], w: [MR.buildN('wards', 3), MR.mod('Veil of Spires', { ward: 0.25 })] },
    { id: 'sigil', x: 0, y: 2, req: ['spires'], t: 'The Skyfall Sigil', ic: 'mage', d: `In 979 the Collegium burned three dragons out of the sky with a single sigil. The pages describing it were burned in turn. Find them.`, g: [MG.adv('arcana', 7)], w: [MR.adv('war', 2), MR.mod('Skyfall Sigil', { dmg: 0.2 }), MR.prestige(30)] },
    { id: 'bane', x: 0, y: 3, req: ['sigil'], t: 'Dragonbane', ic: 'skull', d: `Theory is for students. Prove it on a living dragon. Two, to be certain.`, g: [MG.kills(2)], w: [MR.income(12), MR.mod('Wyrm-Hunters', { morale: 0.15, dmg: 0.1 }), MR.prestige(50)] },
    { id: 'due', x: 2, y: 0, t: `The Archmagister's Due`, ic: 'arcanum', d: `Archmagister Sevrin wants a fourth college and a treasury of aether to fill it.`, g: [MG.aether(250), MG.build('arcanum', 1, 4)], w: [MR.pts(100), MR.mod('Emberglass Monopoly', { aether: 0.3, advc: 0.1 })] },
    { id: 'lamps', x: 1, y: 1, req: ['due'], t: 'Lamps for Lanthorn', ic: 'diplomacy', d: `Lanthorn's lamp-cutters buy our emberglass at our price and sell their lamps at theirs. Bring the Free City closer.`, g: [MG.any(MG.ally('lanthorn'), MG.own('cap:lanthorn'))], w: [MR.income(12), MR.dev(1, 5), MR.mod('Lamplighters', { prod: 0.2 })] },
    { id: 'chained', x: 2, y: 1, req: ['due'], t: 'The Chained One', ic: 'dragon', d: `Nyxara has hung in chains of light beneath the Spire for forty years. Some magisters say she could be bonded, and that the Collegium has always been too proud to try.`, g: [MG.ride('nyxara')], w: [MR.candidate(), MR.mod('Heresy of the Wing', { might: 0.2, bond: 0.1 }), MR.prestige(40)] },
    { id: 'dig', x: 1, y: 2, req: ['lamps'], t: 'Dig in the Glassfields', ic: 'crown', d: `The Wyrmcrown lies in the Collegium's own soil. Better in a magister's vault than on a dragon-lord's head.`, g: [MG.crown()], w: [MR.stab(2), MR.mod('Vault of the Crown', { crownM: 2, advc: 0.1 }), MR.prestige(50)] },
    { id: 'veiled', x: 2, y: 2, req: ['lamps', 'chained'], t: 'The Veiled Dominion', ic: 'development', d: `Rule by the learned, for the learned. The rest may watch and be grateful.`, g: [MG.share(0.18)], w: [MR.dev(2, 6), MR.mod('Rule of the Learned', { tax: 0.2, dev: 0.2, crownM: 1 })] },
    { id: 'pyrarch', x: 4, y: 0, t: `The Pyrarch's Fire`, ic: 'faith', d: `Sael calls us abominations from every pulpit. Answer with something louder.`, g: [MG.adv('war', 3), MG.mages(9)], w: [MR.adv('war'), MR.army({ inf: 4, mage: 2 }, 'The Pyrarch-Breakers'), MR.sword(100)] },
    { id: 'saelthar', x: 4, y: 1, req: ['pyrarch'], t: 'Saelthar Burns', ic: 'fire', d: `The dragon-church keeps its holiest beasts in Saelthar. Take the city and see how holy they are.`, g: [MG.own('cap:sael')], w: [MR.pacify('sael'), MR.devLands('sael', 2), MR.aether(250), MR.mod('Glass of Saelthar', { aether: 0.2 })] },
    { id: 'ember', x: 3, y: 1, req: ['due'], t: 'Against the Ember Throne', ic: 'war', d: `Caldria has three riders and an old grudge. Every magister knows how the Red Decade began. Make sure it ends differently.`, g: [MG.mages(12), MG.build('wards', 1, 4)], w: [MR.army({ inf: 6, mage: 2 }, 'The Spire Legion'), MR.sword(100), MR.mod('Border Spires', { fl: 5, ward: 0.1 })] },
    { id: 'throne', x: 3, y: 2, req: ['ember'], t: 'The Throne Unmade', ic: 'crown', d: `Aurenhall's great eyrie has never been empty. Empty it.`, g: [MG.own('cap:caldria')], w: [MR.pacify('caldria'), MR.devLands('caldria', 2), MR.mod('Breakers of Thrones', { dmg: 0.15, morale: 0.1 }), MR.prestige(50)] },
    { id: 'age', x: 2, y: 4, req: ['veiled', 'bane', 'throne'], fin: 1, t: 'The Age of the Veil', ic: 'advances', d: `Let the chroniclers write that the age of dragons ended in the year the Collegium decided it should.`, g: [MG.share(0.25)], w: [MR.mod('The Veiled Age', { tax: 0.25, aether: 0.5, dmg: 0.2, ward: 0.25, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.adv('arcana', 3), MR.prestige(100)] },
  ] },

  hrothmark: { name: 'The High Jarldom', intro: `The jarls of Hrothmark elect a High Jarl who must ride a dragon or die trying. Ragna Hvitmane rides Hrimfang. The north is poor, cold and very, very hungry.`, ms: [
    { id: 'trail', x: 0, y: 0, t: 'The Frostspine Trail', ic: 'terrain', d: `Shepherds in the Frostspine speak of something that gnaws whole herds to splinters. Send hunters up the trail.`, g: [MG.wings(1), MG.adv('war', 3)], w: [MR.reveal('kraghul'), MR.sword(100), MR.mod('Frostspine Hunters', { tame: 0.1, morale: 0.05 })] },
    { id: 'boneeater', x: 0, y: 1, req: ['trail'], t: 'The Bone-Eater', ic: 'skull', d: `A High Jarl who brought Kraghul to heel, or to the pyre, would be sung of for a century.`, g: [MG.ended('kraghul')], w: [MR.income(12), MR.mod('Saga of the Bone-Eater', { morale: 0.15, might: 0.1 }), MR.prestige(40)] },
    { id: 'twowings', x: 0, y: 2, req: ['boneeater'], t: 'Two Wings over Kjellhavn', ic: 'dragon', d: `Hrimfang should not fly alone. The jarls want a second rider, and a second saga.`, g: [MG.wings(2)], w: [MR.candidate(), MR.egg(), MR.mod('Rider-Jarls', { bond: 0.15 })] },
    { id: 'saga', x: 0, y: 3, req: ['twowings'], t: 'The Frost Saga', ic: 'dragon', d: `Three dragons and a slain foe. The skalds have been waiting for this all their lives.`, g: [MG.wings(3), MG.kills(1)], w: [MR.egg(), MR.mod('Wyrm-Jarls', { might: 0.2, dmg: 0.1 }), MR.prestige(50)] },
    // the Allthing: embrace it and be chosen by the jarls, or make the high seat hereditary
    { id: 'ragnasaga', x: 3, y: 0, excl: ['allthing'], t: `Ragna's Saga`, ic: 'dragon', d: `A High Jarl who wants the high seat for her children must first be the greatest jarl the north has ever sung of. Ride to a slain dragon and a full hall, and the Allthing may let the heir go first.`, g: [MG.bound('allthing'), MG.rulerRides(), MG.kills(1), MG.prestige(50), MG.stab(2)], w: [MR.status('allthing', 1), MR.stabLoss(1, 'The Allthing grumbles at a Jarl who would be king')] },
    { id: 'sagacrown', x: 3, y: 1, req: ['ragnasaga'], excl: ['allthing'], t: 'The Saga Crown', ic: 'crown', d: `End the Allthing's right to choose. The heir rides, the high seat passes in blood, and the jarls who will not kneel will have to be made to.`, g: [MG.heirRides(), MG.rulerRides(), MG.wars(3), MG.stab(3), MG.loyalAll(65)], w: [MR.status('allthing', 0), MR.mod('Saga Kings', { crownM: 1, tax: 0.1, morale: 0.1 }), MR.stabLoss(2, 'The jarls who will not kneel'), MR.revolts(3, 'Three jarls raise their banners against a crown')] },
    { id: 'allthing', x: 2, y: 0, excl: ['ragnasaga', 'sagacrown'], t: 'Chosen by the Jarls', ic: 'crown', d: `The jarls elected Ragna because she rides Hrimfang, and they mean to go on electing whoever rides best. Swear the High Jarldom to the Allthing for good, and the jarls will fight for a Jarl they chose as for no other.`, g: [MG.bound('allthing'), MG.stab(2), MG.prestige(40), MG.wings(2), MG.loyalAll(60)], w: [MR.setStatus('allthing', 3), MR.pts(100)] },
    { id: 'hearth', x: 1, y: 1, req: ['allthing'], t: 'Hearthfires', ic: 'temple', d: `A cold land needs warm halls and full granaries. Build them, and the jarls need not go south every spring to fill them.`, g: [MG.build('temple', 1, 6), MG.dev(180)], w: [MR.statusStep('hunger'), MR.buildN('temple', 3), MR.dev(2, 5), MR.mod('Hearth and Holding', { tax: 0.25 })] },
    { id: 'narrows', x: 2, y: 1, req: ['allthing'], t: 'Longships of the Narrows', ic: 'war', d: `The Kjell Narrows separate Norrheim from the soft south. Every spring they freeze a little less.`, g: [MG.regs(18)], w: [MR.army({ inf: 6, cav: 2 }, 'The Narrows Fyrd'), MR.adv('war'), MR.mod('Longship Raiders', { fl: 3 })] },
    { id: 'kin', x: 2, y: 2, req: ['narrows'], t: 'Kin of the Clans', ic: 'diplomacy', d: `The clans of Odrin are kin in blood. Dunmarrow claims their oaths. Hrothmark claims their hearts.`, g: [MG.any(MG.ally('odrin'), MG.own('cap:odrin'))], w: [MR.army({ inf: 4 }, 'The Highland Kin'), MR.mod('One Norrheim', { fl: 5, mp: 0.1 }), MR.prestige(25)] },
    { id: 'raid', x: 4, y: 0, t: 'Raid Brennmoor', ic: 'fire', d: `Brennmoor is fat, Caldria is far, and the halls of the north are empty.`, g: [MG.wars(1)], w: [MR.income(18), MR.sword(100), MR.mod('Reavers', { dmg: 0.1, morale: 0.05 })], uc: 'brennmoor' },
    { id: 'brennhal', x: 4, y: 1, req: ['raid'], t: 'Brennhal', ic: 'political', d: `A southern throne for a northern jarl, and southern fields to feed the north. Take the Brennish capital and keep it.`, g: [MG.own('cap:brennmoor')], w: [MR.statusStep('hunger'), MR.pacify('brennmoor'), MR.devLands('brennmoor', 2), MR.mod('Southern Plunder', { prod: 0.2 })] },
    { id: 'lamps', x: 5, y: 1, req: ['raid'], t: 'The Lamps of Lanthorn', ic: 'market', d: `The Free City sits on its rock in the Ashen Sea, lit by lamps that burn for a hundred years. They would light a longhall nicely.`, g: [MG.own('cap:lanthorn')], w: [MR.pacify('lanthorn'), MR.income(24), MR.aether(250)] },
    { id: 'highking', x: 3, y: 3, req: ['kin', 'brennhal'], t: 'The High Kingdom of Norrheim', ic: 'crown', d: `No jarl has ever been king of all the north. No jarl has ever ridden Hrimfang either.`, g: [MG.provs(35)], w: [MR.stab(2), MR.mod('High Kingdom', { tax: 0.2, mp: 0.2, crownM: 1, envoyM: 1 }), MR.prestige(50)] },
    { id: 'winter', x: 2, y: 4, req: ['highking', 'saga'], fin: 1, t: 'Winter Comes South', ic: 'dragon', d: `Let the soft kingdoms of the south learn what the north has always known: winter takes everything, in the end.`, g: [MG.share(0.15)], w: [MR.mod('The Northern Age', { dmg: 0.25, morale: 0.2, might: 0.2, tax: 0.15, swordM: 3 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  azhadi: { name: 'The Sun-Throne', intro: `The Sun-Sovereign rides Asharet the Noon Fire over a dominion of oasis cities and glass roads. The desert is wide, the garrisons thin, and Zirhan's sultans have never forgiven anything.`, ms: [
    { id: 'noon', x: 0, y: 0, t: 'Noon and Dune', ic: 'dragon', d: `Asharet and young Qirra fly together over the Nahr. A third wing would make the whole desert tremble.`, g: [MG.wings(3)], w: [MR.candidate(), MR.pts(80), MR.mod('Sun-Riders', { might: 0.15, morale: 0.05 })] },
    { id: 'eyrie', x: 0, y: 1, req: ['noon'], t: 'The Solar Eyrie', ic: 'eyrie', d: `Raise a Great Eyrie in Sahr-Azhad, open to the sun, where the Sovereign's dragons can lay.`, g: [MG.buildCap('eyrie', 2)], w: [MR.egg(), MR.mod('Solar Eyrie', { bond: 0.15 }), MR.prestige(25)] },
    // the heir and Qirra: share the throne, or send them away
    { id: 'twosuns', x: 1, y: 0, excl: ['exile'], ai: r => { const c = charById(r.heir); return !!c && c.alive && loyalty(c) >= 65; }, t: 'Two Suns', ic: 'crown', d: `The heir rides Qirra Duneglass over the Nahr, and the people already call them the second sun. Crown the heir co-sovereign: twice the light over the desert, and twice the chance that one sun will try to eclipse the other.`, g: [MG.heirRides(), MG.prestige(40), MG.stab(2)], w: [MR.coRuler(), MR.status('livingSun', 1), MR.mod('Two Suns', { morale: 0.1, might: 0.1, crownM: 1 }), MR.note('A co-sovereign is ambitious (−15 loyalty) and may plot like any rider', true)] },
    { id: 'exile', x: 1, y: 1, excl: ['twosuns'], ai: r => { const c = charById(r.heir); return !!c && c.alive && c.dragon >= 0 && loyalty(c) < 40; }, t: 'The Exile of Qirra', ic: 'flag', d: `Two suns cannot share one sky. Send the heir and Qirra into exile with your kin in Kesh, name an heir who walks, and no one will ever wonder which sun to follow.`, g: [MG.heirRides(), MG.stab(1)], w: [MR.exileHeir('kesh'), MR.stab(2), MR.mod('One Sun', { tax: 0.15, crownM: 1 }), MR.prestigeLoss(15, 'The court whispers of a jealous Sovereign')] },
    { id: 'ashtalon', x: 2, y: 0, t: 'Ashtalon', ic: 'skull', d: `Skarn Ashtalon burns the caravans on the Spine of Azh. The Sun-Sovereign has sworn the drake will burn no more.`, g: [MG.ended('skarn')], w: [MR.income(12), MR.mod('Safe Roads', { prod: 0.2 }), MR.prestige(30)] },
    { id: 'roads', x: 3, y: 0, t: 'The Glass Roads', ic: 'market', d: `The glass roads carry silk, spice and salt. Build markets along them and the roads will carry gold.`, g: [MG.build('market', 1, 5), MG.adv('commerce', 4)], w: [MR.adv('commerce'), MR.buildN('market', 4), MR.mod('Glass Roads', { prod: 0.15 })] },
    { id: 'nahr', x: 3, y: 1, req: ['roads'], t: 'Waters of the Nahr', ic: 'development', d: `Every canal dug from the Nahr is a field that was sand.`, g: [MG.dev(200)], w: [MR.dev(2, 6), MR.mod('Gardens of the Nahr', { tax: 0.2, dev: 0.15 })] },
    { id: 'kesh', x: 2, y: 1, req: ['roads'], t: 'Kesh, Our Kin', ic: 'diplomacy', d: `The Emirate of Kesh is client and kin. Keep it close; everyone else wants the caravan road it holds.`, g: [MG.ally('kesh'), MG.opinion('kesh', 150)], w: [MR.army({ cav: 4 }, 'The Keshi Outriders'), MR.envoy(150), MR.mod('The Caravan Road', { prod: 0.1, envoyM: 1 })] },
    { id: 'insolence', x: 4, y: 0, t: `The Sultan's Insolence`, ic: 'war', d: `Zirhan's sultans have three generations of grudges and a very large treasury. Take the second; the first will follow.`, g: [MG.regs(22), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2, siege: 1 }, 'The Sun-Host'), MR.sword(100)] },
    { id: 'zirhan', x: 4, y: 1, req: ['insolence'], excl: ['wedding'], t: 'The Sun over Zirhan', ic: 'crown', d: `Ride Asharet over the glass-and-salt cities and let the sultan watch from his window.`, g: [MG.own('cap:zirhan')], w: [MR.pacify('zirhan'), MR.devLands('zirhan', 2), MR.income(24), MR.mod('Spice Monopoly', { prod: 0.2 })] },
    // Zirhan: by fire, or by marriage
    { id: 'wedding', x: 5, y: 0, excl: ['zirhan'], t: 'A Wedding in Qadun', ic: 'diplomacy', d: `Three generations of grudges could end at a wedding feast, if the Sultan can be made to smile at a Sun-Prince. Keep an alliance with Zirhan for ten years and the Sultanate will join the Sun-Throne by marriage instead of by fire.`, g: [MG.allyYears('zirhan', 10), MG.opinion('zirhan', 150), MG.unionReady('zirhan')], w: [MR.union('zirhan'), MR.mod('Spice Monopoly', { prod: 0.2 }), MR.prestige(30)] },
    { id: 'heresy', x: 5, y: 1, req: ['insolence'], t: 'The Drowned Heresy', ic: 'faith', d: `The Covenant of Oruun preaches that the Sun's own dragons are tyrants. The Sun-Sovereign disagrees.`, g: [MG.lands('oruun', 0.5)], w: [MR.pacify('oruun'), MR.mod('Hammer of Heretics', { morale: 0.15, ward: 0.1 }), MR.prestige(40)] },
    { id: 'below', x: 5, y: 2, req: ['heresy'], t: 'Oruun-Below', ic: 'mage', d: `Take the drowned towers where the Thirteen still chant, and drain them.`, g: [MG.own('cap:oruun')], w: [MR.aether(400), MR.adv('arcana', 2), MR.devLands('oruun', 1), MR.mod('Drowned Lore', { aether: 0.3 })] },
    { id: 'sunpeace', x: 3, y: 2, req: ['nahr', 'zirhan'], t: 'The Sunward Peace', ic: 'stability', d: `From the Nahr to the eastern coast, one sun, one throne, one law. Then the sun will be the empire itself, and no longer one rider who might fall.`, g: [MG.stab(3), MG.provs(30)], w: [MR.status('livingSun', 0), MR.dev(2, 8), MR.mod('Throne of Noon', { tax: 0.2, mp: 0.2, crownM: 1 })] },
    { id: 'empire', x: 2, y: 3, req: ['sunpeace', 'eyrie'], fin: 1, t: 'Empire of the Sun', ic: 'crown', d: `The sun shines on all of Aurath. So should its Sovereign.`, g: [MG.share(0.18), MG.wings(3)], w: [MR.mod('Sunward Empire', { dmg: 0.25, might: 0.2, tax: 0.2, prod: 0.2, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  merrowgate: { name: 'The Saltmarch League', intro: `Merrowgate owns no rider, but it owns Aurum, a golden dragon bought at ruinous price. The Grand Factor believes everything has a price. Including dragons. Including kings.`, ms: [
    { id: 'aurum', x: 0, y: 0, t: 'A Rider for Aurum', ic: 'dragon', d: `Aurum cost the League more than a war. A dragon in a cage earns no interest. Find a rider the League can trust.`, g: [MG.ride('aurum')], w: [MR.mod('Gilded Wing', { might: 0.15, prod: 0.1 }), MR.prestige(40)] },
    { id: 'bonds', x: 0, y: 1, req: ['aurum'], t: 'Dragon Bonds', ic: 'gold', d: `Sell shares in the next dragon. The guilds will pay for the honour, and the League will find the dragon.`, g: [MG.dragons(2)], w: [MR.income(24), MR.mod('Wyrm Futures', { bond: 0.15, tame: 0.1 })] },
    { id: 'gilded', x: 0, y: 2, req: ['bonds'], t: 'The Gilded Eyrie', ic: 'egg', d: `A Great Eyrie over the harbour, gilded like the cage, but with the door left open.`, g: [MG.buildCap('eyrie', 2)], w: [MR.egg(), MR.mod('Gilded Eyrie', { might: 0.1 }), MR.prestige(25)] },
    { id: 'counting', x: 2, y: 0, t: 'The Counting-House', ic: 'market', d: `Every crown in Aurath banks with Merrowgate, or wishes it did. Fill the vaults.`, g: [MG.gold(800)], w: [MR.envoy(150), MR.mod('Saltmarch Banking', { prod: 0.2, envoyM: 1 })] },
    { id: 'companies', x: 2, y: 1, req: ['counting'], t: 'Free Companies', ic: 'inf', d: `The League does not bleed. It pays others to. Keep a standing army of the best money can buy.`, g: [MG.regs(16), MG.mages(4)], w: [MR.army({ inf: 6, cav: 3 }, 'The Saltmarch Free Company'), MR.mod('Paymasters', { fl: 6, morale: 0.1 })] },
    { id: 'jade', x: 1, y: 1, req: ['counting'], t: 'Ships to the Jade Coast', ic: 'market', d: `Silk, jade and spice come from the far side of the world. The League means to own the ships that bring them.`, g: [MG.build('market', 1, 7), MG.adv('commerce', 5)], w: [MR.adv('commerce', 2), MR.income(12), MR.mod('Jade Trade', { prod: 0.25 })] },
    { id: 'corsairs', x: 3, y: 0, t: 'The Corsair Problem', ic: 'war', d: `The corsairs of the Cindersea have taxed Merrow shipping for a hundred years. Their queen rides a sea-dragon. That only makes the bounty higher.`, g: [MG.regs(14), MG.adv('war', 2)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2 }, 'The Bounty Companies'), MR.reveal('ysra'), MR.sword(100)] },
    { id: 'cinder', x: 3, y: 1, req: ['corsairs'], t: 'Brinehold Burns', ic: 'fire', d: `Take the corsairs' harbour-fortress and hang the captains from their own yardarms.`, g: [MG.own('cap:brinehold')], w: [MR.pacify('brinehold'), MR.income(24), MR.mod('Masters of the Cindersea', { prod: 0.15, mp: 0.15 })] },
    { id: 'mistveil', x: 4, y: 1, req: ['corsairs'], t: 'Mistveil', ic: 'dragon', d: `Ysra Mistveil hides in the fumaroles of the Smoking Isles. A tamed sea-dragon would guard the League's convoys better than any fleet.`, g: [MG.ride('ysra')], w: [MR.mod('Mistveil Convoys', { prod: 0.2, might: 0.1 }), MR.prestige(40)] },
    { id: 'amber', x: 4, y: 0, t: `Ambervale's Debts`, ic: 'gold', d: `The Dukes of Ambervale owe the League more than their duchy is worth. Collect, one way or another.`, g: [MG.any(MG.ally('ambervale'), MG.own('cap:ambervale'))], w: [MR.income(18), MR.dev(1, 5), MR.mod('Wine and Wool', { tax: 0.15 })] },
    { id: 'bank', x: 2, y: 2, req: ['companies', 'jade'], t: 'The Bank of Aurath', ic: 'gold', d: `When kings borrow, they borrow from Merrowgate. When they cannot pay, they pay in provinces.`, g: [MG.dev(260), MG.gold(1500)], w: [MR.pts(150), MR.mod('Bank of Aurath', { tax: 0.2, prod: 0.2, build: 0.15, envoyM: 2 })] },
    { id: 'ascendant', x: 2, y: 3, req: ['bank', 'cinder'], fin: 1, t: 'The League Ascendant', ic: 'crown', d: `The Concord ruled with dragons. The League will rule with ledgers, and a dragon or two for the ledgers' protection.`, g: [MG.share(0.15), MG.wings(1)], w: [MR.mod('Merchant Princes', { tax: 0.25, prod: 0.3, dmg: 0.15, build: 0.2, crownM: 2, envoyM: 3, swordM: 1 }), MR.pacify(), MR.income(36), MR.prestige(100)] },
  ] },

  turvhal: { name: 'The Turvhal Horde', intro: `Endless grass, endless horses. The clans of the Eastern Reach follow whoever rides the storm, and Khagan Ordai rides Saryntai Stormsire.`, ms: [
    { id: 'storm', x: 0, y: 0, t: 'The Storm Rides', ic: 'cav', d: `Let the clans see the Khagan on Stormsire at the head of the Horde.`, g: [MG.wings(1), MG.adv('war', 3)], w: [MR.sword(120), MR.army({ cav: 4 }, 'The Storm Tumen'), MR.mod('Storm Riders', { morale: 0.1 })] },
    { id: 'brood', x: 0, y: 1, req: ['storm'], t: `Saryntai's Brood`, ic: 'dragon', d: `Stormsire has no mate and no heir. The shamans say the wind will bring one, if the Khagan goes looking for it.`, g: [MG.dragons(2)], w: [MR.egg(), MR.mod('Sky-Shamans', { bond: 0.15, tame: 0.15 })] },
    { id: 'ruin', x: 0, y: 2, req: ['brood'], t: 'The Ruin', ic: 'skull', d: `Vorthax the Ruin carried a pretender into battle once. A Khagan could ride him better, or bury him.`, g: [MG.ended('vorthax')], w: [MR.income(12), MR.mod('Breaker of the Ruin', { might: 0.2 }), MR.prestige(40)] },
    { id: 'kurultai', x: 2, y: 0, t: 'The Kurultai', ic: 'crown', d: `Call the clans to the great council and let them count the Khagan's horses, and his victories.`, g: [MG.stab(1), MG.prestige(30)], w: [MR.pts(100), MR.mod('Horde Discipline', { morale: 0.1, swordM: 1 })] },
    // who rides the storm: settle the Horde, or ride forever
    { id: 'forever', x: 2, y: 1, req: ['kurultai'], excl: ['felt', 'khancity'], t: 'Ride Forever', ic: 'cav', d: `The grass does not end and neither will the Horde. Swear the clans to the saddle for good: they will fight like no army in Aurath, and turn on any Khagan who lets them sit still.`, g: [MG.bound('stormRider'), MG.regs(25), MG.wars(3), MG.prestige(50)], w: [MR.setStatus('stormRider', 3), MR.army({ cav: 6 }, `The Khagan's Tumen`)] },
    { id: 'felt', x: 1, y: 1, req: ['kurultai'], excl: ['forever'], t: 'Felt and Gold', ic: 'market', d: `The Horde wins more than it keeps. Settle some of the plunder into towns, and let the clans that will not settle grumble.`, g: [MG.bound('stormRider'), MG.dev(300), MG.build('market', 1, 4), MG.stab(1)], w: [MR.status('stormRider', 1), MR.dev(2, 6), MR.stabLoss(1, 'The old clans call it softness')] },
    { id: 'khancity', x: 1, y: 2, req: ['felt'], excl: ['forever'], t: `The Khagan's City`, ic: 'temple', d: `A city of felt and stone where the Khagan sits instead of riding. The clans that will not settle will ride away, and some will ride against you.`, g: [MG.buildCap('market', 2), MG.build('temple', 1, 6), MG.stab(2), MG.peace(5)], w: [MR.status('stormRider', 0), MR.mod('Cities of the Reach', { tax: 0.2, dev: 0.15, build: 0.1 }), MR.stabLoss(2, 'Clans that will not settle ride away'), MR.revolts(2, 'The old clans rise')] },
    { id: 'saryk', x: 3, y: 0, t: 'The Saryk Betrayal', ic: 'war', d: `Two generations ago the Saryk clans broke from the Horde. The Khagan has a long memory and a short temper.`, g: [MG.adv('war', 4)], w: [MR.adv('war'), MR.sword(120), MR.mod('The Old Betrayal', { dmg: 0.1 })] },
    { id: 'karatash', x: 3, y: 1, req: ['saryk'], excl: ['kinship'], t: 'Kara-Tash', ic: 'flag', d: `Take the Khan's city and bring the lost clans home, whether they like it or not.`, g: [MG.own('cap:saryk')], w: [MR.pacify('saryk'), MR.devLands('saryk', 1), MR.reveal('gorrath'), MR.mod('One Horde', { fl: 5, mp: 0.1 })] },
    // the Saryk: by war, or by kinship
    { id: 'kinship', x: 5, y: 0, excl: ['karatash'], t: 'The Lost Clans Return', ic: 'diplomacy', d: `The Saryk hate Khagan Ordai, not the Horde. Under a new Khagan, ten years of alliance could bring the lost clans home without a single arrow loosed.`, g: [MG.newRuler(), MG.allyYears('saryk', 10), MG.opinion('saryk', 150), MG.unionReady('saryk')], w: [MR.union('saryk'), MR.reveal('gorrath'), MR.mod('One Horde', { fl: 5, mp: 0.1 })] },
    { id: 'wall', x: 4, y: 1, req: ['saryk'], t: 'The Wall of Varn', ic: 'walls', d: `Margrave Edric has built a wall of fortresses for a reason. Breach it.`, g: [MG.lands('varn', 0.3)], w: [MR.army({ inf: 4, siege: 2 }, 'The Wall-Breakers'), MR.income(18), MR.mod('Siege Masters', { dmg: 0.1 })] },
    { id: 'varnholt', x: 4, y: 2, req: ['wall'], t: 'Varnholt', ic: 'fire', d: `The gateway of the Eastern Reach. Beyond it, all the soft lands of the west.`, g: [MG.own('cap:varn')], w: [MR.pacify('varn'), MR.devLands('varn', 2), MR.mod('Gate of the West', { prod: 0.2 })] },
    { id: 'khagan', x: 2, y: 2, req: ['forever', 'karatash'], t: 'Khagan of Khagans', ic: 'crown', d: `One Horde. One Khagan. One storm.`, g: [MG.provs(45)], w: [MR.stab(2), MR.mod('Khaganate of the Reach', { tax: 0.2, mp: 0.2, crownM: 1, swordM: 1 }), MR.prestige(50)] },
    { id: 'stormover', x: 2, y: 3, req: ['khagan', 'varnholt', 'ruin'], fin: 1, t: 'The Storm over Aurath', ic: 'dragon', d: `The grass runs out at the Ashen Sea. The Horde does not have to.`, g: [MG.share(0.18)], w: [MR.mod('Storm Conquest', { dmg: 0.3, morale: 0.2, mp: 0.3, might: 0.15, swordM: 3 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  dunmarrow: { name: 'The Mountain Kingdom', intro: `The mountain folk have no dragons and want none. They have something better: walls. But mountains feed few mouths, and something sleeps in the peaks above Granitefall.`, ms: [
    { id: 'dusk', x: 0, y: 0, t: 'The Dusk-Wyrm', ic: 'dragon', d: `Ombrek sleeps in the peaks above Granitefall, perhaps waiting for a Thane bold enough to wake it. Build it somewhere to come home to.`, g: [MG.build('eyrie', 1, 1)], w: [MR.reveal('ombrek'), MR.candidate(), MR.mod('Eyrie-Wrights', { bond: 0.1 })] },
    { id: 'wake', x: 0, y: 1, req: ['dusk'], t: 'Wake the Dusk-Wyrm', ic: 'dragon', d: `Dunmarrow has never wanted a dragon. Dunmarrow has never had one.`, g: [MG.ride('ombrek')], w: [MR.mod('Stone and Wing', { might: 0.2, ward: 0.1 }), MR.prestige(50)] },
    { id: 'emberstone', x: 0, y: 2, req: ['wake'], t: 'Ember in the Stone', ic: 'egg', d: `The deep miners have found warm stone that pulses like a heart. The dragon-keepers think it wants company.`, g: [MG.dragons(2)], w: [MR.egg(), MR.mod('Ember in the Stone', { might: 0.1, bond: 0.1 })] },
    { id: 'halls', x: 2, y: 0, t: 'The Deep Halls', ic: 'crown', d: `Thane-King Borric is old and his thanes are restless. Settle the halls before you dig deeper.`, g: [MG.stab(2)], w: [MR.pts(100), MR.mod('Halls of Hallowdeep', { build: 0.2, crownM: 1 })] },
    { id: 'citadels', x: 2, y: 1, req: ['halls'], t: 'Citadels of the Thane-King', ic: 'walls', d: `Every pass, a citadel. Every citadel, unbreakable.`, g: [MG.build('walls', 4, 3)], w: [MR.buildN('walls', 3), MR.mod('Unbreakable', { fl: 5, ward: 0.15, morale: 0.1 })] },
    { id: 'forges', x: 1, y: 1, req: ['halls'], t: 'Ward-Forges', ic: 'wards', d: `The ward-forges of Dunmarrow burn hot. Let them burn hotter, and raise spires no dragon can pass.`, g: [MG.build('wards', 2, 3)], w: [MR.adv('arcana'), MR.aether(150), MR.mod('Ward-Forges', { ward: 0.3 })] },
    { id: 'oath', x: 3, y: 0, t: 'The Oath of Odrin', ic: 'diplomacy', d: `The clans of Odrin are sworn to Dunmarrow by old oaths. Hrothmark claims them by blood. Keep the oath stronger.`, g: [MG.ally('odrin'), MG.opinion('odrin', 140)], w: [MR.army({ inf: 6 }, 'The Odrin Oathsworn'), MR.envoy(150), MR.mod('Oath of the Clans', { mp: 0.15 })] },
    { id: 'passes', x: 3, y: 1, req: ['oath'], t: 'The Saryk Passes', ic: 'war', d: `Saryk horse-archers raid the lower valleys every autumn. Close the passes, from the other side.`, g: [MG.adv('war', 4), MG.regs(18)], w: [MR.adv('war'), MR.army({ inf: 4, siege: 1 }, 'The Pass-Wardens'), MR.sword(100)] },
    { id: 'karatash', x: 3, y: 2, req: ['passes'], t: 'Kara-Tash Humbled', ic: 'flag', d: `A khan who raids the mountains should not be surprised when the mountains come to him.`, g: [MG.lands('saryk', 0.4)], w: [MR.pacify('saryk'), MR.income(18), MR.reveal('gorrath'), MR.mod('Masters of the Passes', { mp: 0.15 })] },
    { id: 'gorrath', x: 4, y: 1, req: ['oath'], t: 'The Gorrath Bounty', ic: 'skull', d: `Gorrath Hollowmaw haunts the passes on the Saryk border. The Thane-King has posted a bounty in good iron.`, g: [MG.ended('gorrath')], w: [MR.income(12), MR.mod('Wyrmslayers of the Deep', { dmg: 0.15 }), MR.prestige(40)] },
    { id: 'deep', x: 2, y: 2, req: ['citadels', 'forges'], t: 'The Deep Mines', ic: 'mine', d: `Dig deeper than anyone has dug since the Cinderfall. See what the mountains have kept.`, g: [MG.dev(230), MG.adv('state', 6)], w: [MR.adv('state'), MR.dev(2, 6), MR.mod('Riches of the Deep', { tax: 0.2, prod: 0.2 })] },
    { id: 'throne', x: 2, y: 3, req: ['deep', 'karatash'], fin: 1, t: 'The Mountain Throne', ic: 'crown', d: `A kingdom under stone that no army can take and no dragon can burn. Let the world come and try.`, g: [MG.provs(32), MG.stab(3)], w: [MR.mod('Kingdom Under Stone', { fl: 8, morale: 0.2, ward: 0.3, tax: 0.2, prod: 0.2, crownM: 2, swordM: 2 }), MR.pacify(), MR.prestige(100)] },
  ] },

  sylvaine: { name: 'The Greenwood Crown', intro: `The oldest trees in Aurath remember the Cinderfall. The Warden-Queen rides Myrrowen, and her rangers whisper of a frightened young dragon under the canopy. Caldria has always coveted these woods.`, ms: [
    { id: 'pale', x: 0, y: 0, t: 'The Pale Wing', ic: 'dragon', d: `The rangers whisper that a young, pale dragon nests under the canopy near Thornhallow. Find her, gently: she flees from anyone who comes armed.`, g: [MG.wings(1), MG.stab(1)], w: [MR.reveal('elinthe'), MR.envoy(100), MR.mod('Greenwood Wardens', { tame: 0.1, bond: 0.05 })] },
    { id: 'whisper', x: 0, y: 1, req: ['pale'], excl: ['breakpact'], t: 'Whisperwing', ic: 'dragon', d: `Elinthe is frightened, not fierce. She will not come near a realm that has been at war in the last five years or keeps no shrines in three provinces, and never near one that broke the Pact of the Wood. Then send someone patient.`, g: [MG.ride('elinthe')], w: [MR.mod('Song of the Greenwood', { bond: 0.15, might: 0.1 }), MR.prestige(40)] },
    { id: 'wardens', x: 0, y: 2, req: ['whisper'], t: 'The Two Wardens', ic: 'dragon', d: `Mosswing and Whisperwing over the Greenwood. Let Caldria count them and think again.`, g: [MG.wings(2), MG.stab(2)], w: [MR.candidate(), MR.egg(), MR.mod('Wardens of the Wing', { might: 0.2 })] },
    { id: 'groves', x: 2, y: 0, excl: ['breakpact'], t: 'Wardens of the Wood', ic: 'temple', d: `Raise shrines in the oldest groves and swear the Pact again, before the druids and the trees. The wood remembers its friends: it fights for them, and asks only that it is never sold.`, g: [MG.bound('woodPact'), MG.build('temple', 1, 5), MG.peace(5), MG.stab(2)], w: [MR.setStatus('woodPact', 2), MR.buildN('temple', 3), MR.mod('Elder Groves', { tax: 0.2, crownM: 1 })] },
    // the Pact of the Wood: keep it and become its wardens, or break it for the plough
    { id: 'breakpact', x: 1, y: 0, excl: ['groves', 'whisper'], ai: r => (r.pers.build || 0.5) > 0.55, t: 'The Axe and the Plough', ic: 'development', d: `A forest that feeds no one is only a forest. Break the Pact, clear the river valleys and dig for what lies under the roots. The druids will curse it, the riders will remember it, and Elinthe will never come.`, g: [MG.bound('woodPact'), MG.dev(180), MG.stab(1)], w: [MR.status('woodPact', 0), MR.mod('Cleared Lands', { prod: 0.2, dev: 0.15 }), MR.stabLoss(2, 'The druids curse the axe'), MR.favorAll(-15, 'The Pact broken', 60), MR.flag('pactBroken', 'Elinthe will never come to your realm')] },
    { id: 'rangers', x: 2, y: 1, req: ['groves'], t: 'Rangers of the Wood', ic: 'inf', d: `Every tree a watchtower, every path an ambush.`, g: [MG.regs(16), MG.adv('war', 3)], w: [MR.army({ inf: 6 }, `The Warden's Rangers`), MR.mod('Forest Rangers', { dmg: 0.15, morale: 0.1 })] },
    { id: 'roots', x: 1, y: 1, req: ['groves'], t: 'Roots of the World', ic: 'development', d: `Tend the clearings and the river-towns. A forest that feeds no one is only a forest.`, g: [MG.dev(170)], w: [MR.dev(2, 6), MR.mod('Deep Roots', { dev: 0.2, prod: 0.1 })] },
    { id: 'threat', x: 3, y: 0, t: 'The Caldrian Threat', ic: 'walls', d: `Caldria has always coveted these woods. Make the forest a fortress.`, g: [MG.build('walls', 2, 4)], w: [MR.buildN('walls', 2), MR.sword(100), MR.mod('Thornwalls', { fl: 4, ward: 0.1 })] },
    { id: 'brenn', x: 3, y: 1, req: ['threat'], t: `Brennmoor's Choice`, ic: 'diplomacy', d: `Brennmoor stands between the Greenwood and the Ember Throne. Win it over, or take it.`, g: [MG.any(MG.ally('brennmoor'), MG.own('cap:brennmoor'))], w: [MR.army({ inf: 4, cav: 2 }, 'The Moor Riders'), MR.envoy(150), MR.mod('Friends in the Moor', { prod: 0.1, envoyM: 1 })] },
    { id: 'bonehunters', x: 4, y: 1, req: ['threat'], t: `Isvald's Bone-Hunters`, ic: 'skull', d: `The Pale Jarls swear they know how to kill a dragon. Learn what they know, before they come to try it here.`, g: [MG.any(MG.ally('isvald'), MG.lands('isvald', 0.5))], w: [MR.mod('Bone-Hunter Lore', { ward: 0.2, dmg: 0.1 }), MR.prestige(25)] },
    { id: 'rises', x: 3, y: 2, req: ['brenn', 'rangers'], t: 'The Greenwood Rises', ic: 'war', d: `For three hundred years the Greenwood has defended itself. Now it is Caldria's turn to learn how that feels.`, g: [MG.wars(1), MG.regs(20)], w: [MR.adv('war'), MR.army({ inf: 6, cav: 2, siege: 1 }, 'The Greenwood Host'), MR.prestige(30)], uc: 'caldria' },
    { id: 'aurenhall', x: 4, y: 3, req: ['rises'], t: 'Aurenhall', ic: 'fire', d: `Take the Ember Throne's capital and its great eyrie. The forest will grow over the rest.`, g: [MG.own('cap:caldria')], w: [MR.pacify('caldria'), MR.devLands('caldria', 2), MR.mod('Victory of the Wood', { tax: 0.15, mp: 0.15 }), MR.prestige(50)] },
    { id: 'greencrown', x: 2, y: 4, req: ['wardens', 'roots', 'rises'], fin: 1, t: 'The Green Crown', ic: 'crown', d: `The Greenwood was here before the Concord and it will be here after. Let it rule, for once.`, g: [MG.provs(25), MG.dev(250)], w: [MR.mod('The Green Age', { tax: 0.25, prod: 0.2, dmg: 0.2, dev: 0.2, might: 0.15, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  sael: { name: 'The Pyrarchate', intro: `The Pyrarchs teach that dragons are the last living notes of the Elder Song, and that the Collegium of Orreth is an abomination. The drowned sorcerers of Oruun are worse.`, ms: [
    { id: 'pyre', x: 0, y: 0, t: 'The Sacred Pyre', ic: 'faith', d: `Ignarch is four centuries old. Let the faithful see him fly.`, g: [MG.wings(1), MG.stab(1)], w: [MR.pts(80), MR.mod('Pyre-Faithful', { morale: 0.1, crownM: 1 })] },
    { id: 'sanct', x: 0, y: 1, req: ['pyre'], t: 'Sanctuaries of the Flame', ic: 'eyrie', d: `Every dragon should have a sanctuary. Build a second eyrie beyond Saelthar.`, g: [MG.build('eyrie', 1, 2)], w: [MR.aether(100), MR.revealNear(), MR.mod('Dragon Sanctuaries', { bond: 0.15, tame: 0.15 })] },
    { id: 'free', x: 0, y: 2, req: ['sanct'], t: 'The Free Flame', ic: 'dragon', d: `Calyx may never be ridden, so says doctrine. The Flamekeeper is not so sure. Either take the sin upon yourself, or bring more dragons home to keep the Free Flame company.`, g: [MG.any(MG.ride('calyx'), MG.dragons(3))], w: [MR.candidate(), MR.mod('Keepers of the Flame', { might: 0.2 }), MR.prestige(30)] },
    { id: 'kin', x: 0, y: 3, req: ['free'], t: 'Rescue the Kin', ic: 'egg', d: `Every wild dragon is a lost note of the Elder Song. Bring them home.`, g: [MG.dragons(4)], w: [MR.egg(), MR.mod('Home of the Kin', { bond: 0.1, tame: 0.1 }), MR.prestige(40)] },
    { id: 'glass', x: 2, y: 0, t: 'Glass of the Faithful', ic: 'mine', d: `Sael sits on more emberglass than the Collegium. Mine it in the name of the Flame.`, g: [MG.build('mine', 1, 5)], w: [MR.income(12), MR.mod('Emberglass Tithes', { aether: 0.3, tax: 0.1 })] },
    { id: 'temples', x: 2, y: 1, req: ['glass'], t: 'The Temple-Cities', ic: 'temple', d: `Every city a temple, every temple a beacon.`, g: [MG.build('temple', 1, 6), MG.dev(130)], w: [MR.dev(2, 5), MR.mod('Temple-Cities', { tax: 0.2, crownM: 1 })] },
    { id: 'abom', x: 3, y: 0, t: 'Abomination', ic: 'war', d: `The Collegium of Orreth learned how to kill dragons. It must be made to forget.`, g: [MG.regs(16), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2 }, 'The Flame Crusaders'), MR.sword(100)] },
    { id: 'spire', x: 3, y: 1, req: ['abom'], t: 'The Spire Falls', ic: 'fire', d: `Orreth Spire, where the Skyfall Sigil was written. Burn it, and free the dragon they keep in chains.`, g: [MG.own('cap:orreth')], w: [MR.pacify('orreth'), MR.devLands('orreth', 1), MR.mod('Crusade of the Flame', { morale: 0.15, dmg: 0.1 }), MR.prestige(50)] },
    { id: 'redeemed', x: 3, y: 2, req: ['spire'], t: 'The Glassfields Redeemed', ic: 'terrain', d: `The Concord died in the Glassfields. Consecrate them.`, g: [MG.own('glass')], w: [MR.pacify('glass'), MR.aether(250), MR.pts(100), MR.mod('Consecrated Glass', { aether: 0.2 })] },
    { id: 'drowned', x: 4, y: 1, req: ['abom'], t: 'The Drowned Heresy', ic: 'skull', d: `The Covenant of Oruun teaches that the Cinderfall was a liberation. The Pyrarch teaches otherwise, with fire.`, g: [MG.lands('oruun', 0.5)], w: [MR.pacify('oruun'), MR.mod('Hammer of the Thirteen', { dmg: 0.15, ward: 0.1 }), MR.prestige(40)] },
    { id: 'song', x: 2, y: 2, req: ['temples'], t: 'The Elder Song', ic: 'faith', d: `The Pyrarchs say that when enough dragons fly over consecrated ground, the Elder Song will be heard again.`, g: [MG.wings(3), MG.adv('arcana', 4)], w: [MR.egg(), MR.mod('The Elder Song', { might: 0.2, bond: 0.15 }), MR.prestige(40)] },
    { id: 'triumph', x: 2, y: 4, req: ['song', 'kin'], fin: 1, t: 'The Church Triumphant', ic: 'crown', d: `Let every crown in Aurath kneel before the Sacred Pyre, and every dragon find a home.`, g: [MG.share(0.15)], w: [MR.mod('Pyrarchy Triumphant', { tax: 0.25, morale: 0.2, might: 0.25, bond: 0.15, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  brinehold: { name: 'The Cindersea Freeholds', intro: `Corsair-Queen Maren Blackwake rides a sea-dragon over the volcanic Smoking Isles. The Isles are poor in land and rich in smoke, and in lairs. Merrowgate's gold could buy every captain but Maren.`, ms: [
    { id: 'mist', x: 0, y: 0, t: 'Mistveil', ic: 'dragon', d: `A grey dragon hides in the fumaroles of the Smoking Isles. Maren wants it under one of her captains before Merrowgate's gold finds it first.`, g: [MG.wings(1)], w: [MR.reveal('ysra'), MR.sword(100), MR.mod('Smoke-Sailors', { mp: 0.1 })] },
    { id: 'sister', x: 0, y: 1, req: ['mist'], t: `The Sea-Wyrm's Sister`, ic: 'dragon', d: `Thalassor swims as well as he flies. Ysra hides in steam and fog. Together, no fleet in Aurath would be safe.`, g: [MG.ride('ysra')], w: [MR.mod('Twin Serpents', { might: 0.15, dmg: 0.05 }), MR.prestige(40)] },
    { id: 'fleet', x: 0, y: 2, req: ['sister'], t: 'A Fleet of Wings', ic: 'dragon', d: `Three riders, and every coast in Aurath pays the toll.`, g: [MG.wings(3)], w: [MR.candidate(), MR.egg(), MR.mod('Corsair Riders', { dmg: 0.15, might: 0.1 })] },
    { id: 'council', x: 2, y: 0, t: `The Captains' Council`, ic: 'crown', d: `Corsairs follow a queen only as long as she wins. Keep them in line.`, g: [MG.stab(2)], w: [MR.pts(80), MR.mod('Corsair Code', { morale: 0.1, swordM: 1 })] },
    { id: 'salt', x: 2, y: 1, req: ['council'], t: 'Smoke and Salt', ic: 'market', d: `Prize-courts, salt-pans and fences for stolen silk. Even corsairs need a market.`, g: [MG.devPlus(20), MG.gold(400)], w: [MR.dev(2, 4), MR.buildN('market', 2), MR.mod('Prize Courts', { prod: 0.25 })] },
    { id: 'coves', x: 1, y: 1, req: ['council'], t: 'Hidden Coves', ic: 'walls', d: `Batteries in the cliffs, spires on the cones. Make the Isles a fortress.`, g: [MG.build('walls', 2, 4)], w: [MR.buildN('wards', 2), MR.mod('Smokeholm Batteries', { ward: 0.2, fl: 4 })] },
    { id: 'blood', x: 3, y: 0, t: 'Blood in the Water', ic: 'war', d: `Merrowgate has put a price on every corsair head. Collect the bankers' instead.`, g: [MG.regs(10), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2 }, 'The Red Captains'), MR.sword(100)] },
    { id: 'sack', x: 3, y: 1, req: ['blood'], t: 'Sack Merrowgate', ic: 'fire', d: `The richest harbour in Aurath, and a golden dragon in a cage above it.`, g: [MG.own('cap:merrowgate')], w: [MR.pacify('merrowgate'), MR.income(36), MR.devLands('merrowgate', 1), MR.prestige(40)] },
    { id: 'west', x: 4, y: 1, req: ['blood'], t: 'Raiders of the West', ic: 'cav', d: `The mainland coasts are long and badly guarded. Teach them to pay.`, g: [MG.wars(2)], w: [MR.income(24), MR.mod('Raiders of the West', { mp: 0.2, dmg: 0.1 })] },
    { id: 'queen', x: 2, y: 2, req: ['salt', 'sack'], t: 'Queen of the Cindersea', ic: 'crown', d: `From the Isles to the Saltmarch, every ship flies the Freeholder flag, or sinks.`, g: [MG.provs(18)], w: [MR.stab(1), MR.mod('Cindersea Dominion', { tax: 0.2, fl: 5, crownM: 1, envoyM: 1 }), MR.prestige(40)] },
    { id: 'empire', x: 2, y: 3, req: ['queen', 'fleet'], fin: 1, t: 'The Empire of Smoke', ic: 'fire', d: `A corsair queen on a throne of stolen gold. Let the old kingdoms choke on it.`, g: [MG.share(0.1)], w: [MR.mod('Empire of Smoke', { dmg: 0.25, prod: 0.25, tax: 0.15, might: 0.2, morale: 0.15, swordM: 3 }), MR.pacify(), MR.income(36), MR.prestige(100)] },
  ] },

  ixalmor: { name: 'The Serpent Court', intro: `The Serpent-Prince rides Xochital the Jade Coil, oldest of the southern dragons. The delta is fertile beyond measure and dangerous beyond reason.`, ms: [
    { id: 'coil', x: 0, y: 0, t: 'The Jade Coil', ic: 'dragon', d: `Let the river-cities see the Jade Coil and remember who rules the delta.`, g: [MG.wings(1), MG.stab(1)], w: [MR.pts(80), MR.mod('Coil-Court', { tax: 0.1, envoyM: 1 })] },
    // the Coil grows old: ready the court for the day she dies
    { id: 'heircoil', x: 0, y: 1, req: ['coil'], t: 'The Heir of the Coil', ic: 'dragon', d: `The court will not mourn Xochital; it will look for the next rider strong enough to hold it. Make sure it finds one: an heir in the saddle and a second dragon bonded.`, g: [MG.heirRides(), MG.wings(2), MG.stab(2)], w: [MR.status('oldCoil', 1), MR.prestige(15)] },
    // Fenra the Marsh-Queen: pay her tithe, or hunt her
    { id: 'tithe', x: 1, y: 0, excl: ['marsh'], ai: r => realmDragons(r.id).length < 2, t: `The Marsh-Queen's Tithe`, ic: 'gold', d: `Fenra takes her tithe in villages whether the Court pays it or not. Pay it, and she will take it gently, and hunt in the League instead.`, g: [MG.wildAlive('fenra'), MG.stab(1)], w: [MR.fenraPact(), MR.prestigeLoss(10, 'The Court bows to a beast')] },
    { id: 'marsh', x: 2, y: 0, excl: ['tithe'], t: 'The Marsh-Queen', ic: 'skull', d: `Fenra the Marsh-Queen, a wild elder, claims the southern swamps and takes her tithe in villages. The Serpent Court takes tithes too.`, g: [MG.ended('fenra')], w: [MR.egg(), MR.mod('Lord of the Marshes', { tax: 0.1, tame: 0.15 }), MR.prestige(40)] },
    { id: 'brood', x: 0, y: 2, req: ['heircoil'], t: 'Serpent Brood', ic: 'egg', d: `A Great Eyrie on the highest pyramid, and three dragons to fill it. When the Coil dies, the court will find the Serpent Court still has wings.`, g: [MG.dragons(3), MG.buildCap('eyrie', 2)], w: [MR.status('oldCoil', 0), MR.egg(), MR.mod('Serpent Brood', { might: 0.15, bond: 0.1 })] },
    { id: 'pyramids', x: 3, y: 0, t: 'Pyramids of the Delta', ic: 'temple', d: `Raise the stepped temples higher, and the tribute with them.`, g: [MG.build('temple', 1, 5)], w: [MR.buildN('temple', 3), MR.mod('Stepped Temples', { tax: 0.2, crownM: 1 })] },
    { id: 'delta', x: 3, y: 1, req: ['pyramids'], t: 'The Fertile Delta', ic: 'development', d: `Three harvests a year, if the floods are kind and the canals are dug.`, g: [MG.dev(260)], w: [MR.dev(2, 6), MR.mod('Floodplain Harvests', { prod: 0.2, mp: 0.15 })] },
    { id: 'tribute', x: 4, y: 0, t: 'The League Rebels', ic: 'war', d: `The Coatl cities pay tribute when they must and rebel when they can. This year, they rebel. Raise the spears; how the war ends can wait.`, g: [MG.regs(18)], w: [MR.adv('war'), MR.army({ inf: 6, cav: 1 }, 'The Jade Spears'), MR.sword(100)] },
    // the League: make it pay, or make it kneel
    { id: 'yoke', x: 4, y: 1, req: ['tribute'], excl: ['coatlan', 'whole'], t: 'The Tribute of the League', ic: 'gold', d: `Beat the League in the field and leave its cities standing. A quarter of everything the merchant-priests earn will flow to the Serpent Court, and they will rebel the moment you look away.`, g: [MG.beat('coatl', 1), MG.stands('coatl')], w: [MR.tribute('coatl'), MR.prestige(20)] },
    { id: 'coatlan', x: 5, y: 1, req: ['tribute'], excl: ['yoke'], t: 'Coatlan Kneels', ic: 'flag', d: `Take the League's first city and the Speaker's seat with it.`, g: [MG.own('cap:coatl')], w: [MR.pacify('coatl'), MR.devLands('coatl', 1), MR.income(24), MR.mod('Lord of the League', { prod: 0.15 })] },
    { id: 'whole', x: 5, y: 2, req: ['coatlan'], excl: ['yoke'], t: 'The Whole Delta', ic: 'political', d: `No more rebellions. No more League.`, g: [MG.lands('coatl', 1)], w: [MR.pacify('coatl'), MR.devLands('coatl', 2), MR.mod('One Serpent', { fl: 6, tax: 0.1 }), MR.prestige(40)] },
    { id: 'spice', x: 1, y: 1, t: 'The Spice Road', ic: 'market', d: `Zirhan's sultans want the spice road to the Jade continent. Ixalmor already holds the far end of it.`, g: [MG.build('market', 1, 4), MG.adv('commerce', 4)], w: [MR.adv('commerce'), MR.income(12), MR.mod('Spice Road', { prod: 0.2 })] },
    { id: 'ports', x: 1, y: 2, req: ['spice'], t: `The Sultan's Ports`, ic: 'gold', d: `Why pay the sultan's tolls when you could collect them?`, g: [MG.lands('zirhan', 0.4)], w: [MR.pacify('zirhan'), MR.income(24), MR.mod('Lords of the Sunken Gulf', { mp: 0.15, prod: 0.1 })] },
    { id: 'empire', x: 3, y: 2, req: ['delta', 'coatlan'], t: 'The Serpent Empire', ic: 'crown', d: `From the jungle to the sea, one court and one coil.`, g: [MG.provs(40), MG.stab(2)], w: [MR.stab(1), MR.mod('Serpent Empire', { tax: 0.2, dmg: 0.15, crownM: 1, swordM: 1 }), MR.prestige(50)] },
    { id: 'jadeage', x: 3, y: 3, req: ['empire', 'brood'], fin: 1, t: 'The Jade Age', ic: 'dragon', d: `The south was never the edge of Aurath. Let the north learn that it was the centre all along.`, g: [MG.share(0.15)], w: [MR.mod('The Jade Age', { morale: 0.2, might: 0.25, tax: 0.2, prod: 0.2, dmg: 0.15, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  varn: { name: 'The Marches of Varn', intro: `For a hundred years Varn has held the line against the steppe. Margrave Edric rides Brannoch the Iron Wing. His castles are many and his fields are few, and Vorthax the Ruin burns his hills.`, ms: [
    { id: 'iron', x: 0, y: 0, t: 'The Iron Wing', ic: 'dragon', d: `Brannoch over the walls is worth ten thousand men behind them.`, g: [MG.wings(1), MG.adv('war', 3)], w: [MR.sword(120), MR.mod('Iron Wing', { morale: 0.1, ward: 0.05 })] },
    { id: 'ruin', x: 0, y: 1, req: ['iron'], t: 'The Ruin of Falkenhorst', ic: 'skull', d: `Vorthax the Ruin carried a dead pretender against Varn once. He has been burning Falkenhorst ever since.`, g: [MG.ended('vorthax')], w: [MR.dev(2, 3), MR.mod('Ruin-Slayers', { dmg: 0.15, morale: 0.1 }), MR.prestige(40)] },
    { id: 'wings', x: 0, y: 2, req: ['ruin'], t: 'Wings for the Marches', ic: 'dragon', d: `One dragon holds a wall. Two hold a frontier.`, g: [MG.wings(2)], w: [MR.candidate(), MR.egg(), MR.mod(`The Margrave's Riders`, { bond: 0.15, might: 0.1 })] },
    { id: 'line', x: 2, y: 0, t: 'Hold the Line', ic: 'walls', d: `Bastions at every ford. The Horde has broken itself on Varn before.`, g: [MG.build('walls', 3, 4)], w: [MR.pts(100), MR.mod('The Long Wall', { fl: 5, morale: 0.05 })] },
    { id: 'mines', x: 2, y: 1, req: ['line'], t: 'Emberglass of the Marches', ic: 'mine', d: `The marches sit on emberglass. Dig it, and pay for the walls with it.`, g: [MG.build('mine', 1, 4)], w: [MR.adv('arcana'), MR.income(12), MR.mod('March Mines', { aether: 0.3, prod: 0.1 })] },
    { id: 'fields', x: 1, y: 1, req: ['line'], t: 'Fields Behind the Wall', ic: 'development', d: `A wall is only as strong as the farms that feed it.`, g: [MG.dev(200)], w: [MR.dev(2, 5), MR.mod('Settled Marches', { tax: 0.2, dev: 0.15 })] },
    { id: 'steppe', x: 3, y: 0, t: 'The Steppe Must Burn', ic: 'war', d: `For a hundred years Varn has held the line. Now cross it.`, g: [MG.regs(22), MG.adv('war', 4)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 4 }, 'The March Lances'), MR.sword(100)] },
    { id: 'ordu', x: 3, y: 1, req: ['steppe'], t: 'Ordu-Khal', ic: 'fire', d: `The Khagan's tent-city on the endless grass. Burn the tents. Keep the horses.`, g: [MG.own('cap:turvhal')], w: [MR.pacify('turvhal'), MR.income(24), MR.mod('Steppe Horses', { mp: 0.2 }), MR.prestige(40)] },
    { id: 'stormsire', x: 4, y: 1, req: ['steppe'], t: 'Bring Down the Storm', ic: 'skull', d: `Saryntai Stormsire flies for the Khagan. Without him the Horde is only horses.`, g: [MG.notHeldBy('saryntai', 'turvhal')], w: [MR.mod('Dragon-Breakers', { dmg: 0.15, ward: 0.1 }), MR.prestige(40)] },
    { id: 'lamps', x: 4, y: 0, t: 'The Lamps of Lanthorn', ic: 'diplomacy', d: `Lanthorn's lamps light Varnish halls and its merchants buy Varnish emberglass. Keep the Free City friendly, or make it Varnish.`, g: [MG.any(MG.ally('lanthorn'), MG.own('cap:lanthorn'))], w: [MR.aether(150), MR.envoy(100), MR.mod('Lamp Trade', { prod: 0.15 })] },
    { id: 'march', x: 2, y: 2, req: ['mines', 'ordu'], t: 'The Iron March', ic: 'crown', d: `A margraviate no longer. A kingdom of iron and emberglass.`, g: [MG.provs(30)], w: [MR.stab(1), MR.mod('Iron Margraviate', { tax: 0.2, fl: 5, crownM: 1, swordM: 1 }), MR.prestige(40)] },
    { id: 'gate', x: 2, y: 3, req: ['march', 'wings'], fin: 1, t: 'The Eastern Gate', ic: 'walls', d: `Whoever holds the gate of the Eastern Reach holds the east. Varn always has. Now everyone will know it.`, g: [MG.share(0.15)], w: [MR.mod('Gatekeepers of the East', { morale: 0.2, dmg: 0.25, ward: 0.2, tax: 0.15, prod: 0.15, fl: 6, swordM: 3 }), MR.pacify(), MR.prestige(100)] },
  ] },

  isvald: { name: 'The Pale Throne', intro: `Glacier isles at the roof of the world, where the bones of Elder Wyrms lie frozen in the ice. Isvald has never owned a dragon, but its hunters swear they know how to kill one.`, ms: [
    { id: 'halls', x: 0, y: 0, t: 'Halls of Rib and Ivory', ic: 'temple', d: `The Pale Jarls carve their halls from dragon ribs and sell bone and ivory to the south. Sell more.`, g: [MG.stab(1), MG.gold(200)], w: [MR.pts(60), MR.mod('Bone Trade', { prod: 0.25 })] },
    { id: 'egg', x: 0, y: 1, req: ['halls'], t: 'The Frozen Egg', ic: 'egg', d: `The bones of Elder Wyrms lie in the ice. The diggers say not all of them died. Build an eyrie, and dig deeper.`, g: [MG.build('eyrie', 1, 1)], w: [MR.egg(), MR.mod('Ice-Hatchers', { bond: 0.15 }), MR.prestige(20)] },
    { id: 'rider', x: 0, y: 2, req: ['egg'], t: 'The First Pale Rider', ic: 'dragon', d: `A Pale Jarl on a living dragon. The skalds will not know which saga to sing first.`, g: [MG.wings(1)], w: [MR.candidate(), MR.mod('Pale Riders', { might: 0.2 }), MR.prestige(50)] },
    { id: 'hunters', x: 2, y: 0, t: 'The Dragon-Hunters', ic: 'skull', d: `Bone spears, ice-nets and patience. Train the hunters properly.`, g: [MG.regs(9), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 3 }, 'The Ice-Spears'), MR.mod('Bone-Hunter Spears', { dmg: 0.15 })] },
    { id: 'prove', x: 2, y: 1, req: ['hunters'], t: 'Prove the Saga', ic: 'skull', d: `The north fears Isvald for what its hunters say they can do. Do it.`, g: [MG.kills(1)], w: [MR.income(12), MR.mod('Dragonslayers of the Ice', { morale: 0.15, dmg: 0.05 }), MR.prestige(50)] },
    { id: 'kraghul', x: 2, y: 2, req: ['prove'], t: 'The Bone-Eater', ic: 'skull', d: `Kraghul gnaws herds to splinters in the Frostspine. His bones would make a fine hall.`, g: [MG.ended('kraghul')], w: [MR.egg(), MR.mod('Wyrm-Wardens', { ward: 0.25 }), MR.prestige(30)] },
    { id: 'raid', x: 3, y: 0, t: 'Raid the Greenwood', ic: 'war', d: `The Greenwood is soft and the Warden-Queen's eyes are on Caldria.`, g: [MG.wars(1)], w: [MR.income(18), MR.sword(100), MR.mod('Reavers of the Ice', { mp: 0.15 })], uc: 'sylvaine' },
    { id: 'holdings', x: 3, y: 1, req: ['raid'], t: 'Southern Holdings', ic: 'political', d: `Four glacier isles feed no one. Take land where things grow.`, g: [MG.provs(10)], w: [MR.pacify(), MR.mod('Pale Dominion', { tax: 0.2, mp: 0.2, fl: 3 })] },
    { id: 'corsairs', x: 4, y: 0, t: 'The Corsair Alliance', ic: 'diplomacy', d: `The corsairs of the Cindersea sail past Isvald every spring. Make them friends.`, g: [MG.ally('brinehold')], w: [MR.army({ inf: 4, cav: 1 }, 'Corsair Sellswords'), MR.envoy(120), MR.mod('Cindersea Friends', { prod: 0.1 })] },
    { id: 'roof', x: 2, y: 3, req: ['holdings', 'rider'], fin: 1, t: 'Throne of the Roof of the World', ic: 'crown', d: `From the glaciers to the green south, the Pale Throne rules on bone and ice.`, g: [MG.provs(16), MG.wings(1)], w: [MR.mod('Pale Empire', { tax: 0.25, dmg: 0.2, might: 0.2, morale: 0.15, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  oruun: { name: 'The Drowned Covenant', intro: `The sorcerers of sunken Oruun descend from the Thirteen who dragged the World-Coil from the sky. They teach that dragons are tyrants, and they would very much like to finish what their ancestors began.`, ms: [
    { id: 'seats', x: 0, y: 0, t: 'The Thirteen Seats', ic: 'mage', d: `Thirteen sorcerers bound the World-Coil. Fill every seat again.`, g: [MG.mages(6)], w: [MR.aether(150), MR.mod('Covenant Circles', { dmg: 0.1, aether: 0.1 })] },
    { id: 'archives', x: 0, y: 1, req: ['seats'], t: 'The Drowned Archives', ic: 'arcanum', d: `The towers of Oruun go down as far as they go up. Drain the lower libraries.`, g: [MG.build('arcanum', 1, 3), MG.adv('arcana', 6)], w: [MR.adv('arcana'), MR.mod('Drowned Archives', { aether: 0.3, advc: 0.15 })] },
    { id: 'bones', x: 0, y: 2, req: ['archives'], t: 'Bones of the Binding', ic: 'skull', d: `The Thirteen wrote their rite on the bones of their own dead. Recover the bones.`, g: [MG.aether(400)], w: [MR.binding(20), MR.mod('Bones of the Thirteen', { ward: 0.15 }), MR.prestige(20)] },
    { id: 'binding', x: 0, y: 3, req: ['bones'], t: 'The Second Binding', ic: 'mage', d: `Finish the rite. Let every dragon in Aurath feel what the World-Coil felt.`, g: [MG.binding()], w: [MR.mod('Binders of Wyrms', { dmg: 0.25, ward: 0.25, morale: 0.1 }), MR.prestige(100)] },
    { id: 'rise', x: 2, y: 0, t: 'Rise from the Water', ic: 'development', d: `Half of Oruun is under the sea. Raise the towers, drain the streets.`, g: [MG.devPlus(20), MG.stab(1)], w: [MR.dev(2, 5), MR.mod('Raised Towers', { tax: 0.2 })] },
    { id: 'kesh', x: 2, y: 1, req: ['rise'], t: 'Kesh Bends', ic: 'flag', d: `The Emirate of Kesh holds the caravan road. The Covenant needs the caravans.`, g: [MG.own('cap:kesh')], w: [MR.pacify('kesh'), MR.income(18), MR.mod('Caravan Tolls', { prod: 0.2 })] },
    { id: 'sun', x: 3, y: 0, t: `The Sun-Throne's Dragons`, ic: 'war', d: `Azhadi's Sun-Sovereign rides a tyrant of the sky. Prove what the Thirteen proved.`, g: [MG.mages(8), MG.adv('war', 3)], w: [MR.claims('azhadi'), MR.adv('war'), MR.army({ inf: 4, mage: 2 }, 'The Drowned Host')] },
    { id: 'tyrant', x: 3, y: 1, req: ['sun'], t: 'Kill a Tyrant', ic: 'skull', d: `A dragon is not a god. It bleeds like anything else, if you hit it hard enough.`, g: [MG.kills(1)], w: [MR.income(12), MR.mod('Wyrmbane Covenant', { morale: 0.15, dmg: 0.1 }), MR.prestige(50)] },
    { id: 'bankers', x: 4, y: 1, req: ['sun'], t: `The Bankers' Gold`, ic: 'gold', d: `Merrowgate buys dragons. Take its gold before it buys another.`, g: [MG.lands('merrowgate', 0.3)], w: [MR.pacify('merrowgate'), MR.income(24), MR.mod('Saltmarch Plunder', { prod: 0.15 })] },
    { id: 'dominion', x: 2, y: 2, req: ['kesh', 'tyrant'], t: 'The Drowned Dominion', ic: 'crown', d: `The Covenant has hidden in its drowned towers long enough.`, g: [MG.provs(20)], w: [MR.stab(1), MR.mod('Drowned Dominion', { tax: 0.2, mp: 0.2, crownM: 1, swordM: 1 }), MR.prestige(40)] },
    { id: 'age', x: 2, y: 4, req: ['dominion', 'binding'], fin: 1, t: 'The Age Without Dragons', ic: 'skull', d: `Let them all fall. Every last one.`, g: [MG.fewDragons(15)], w: [MR.mod('The Age of Men', { tax: 0.3, prod: 0.2, dmg: 0.25, ward: 0.3, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.prestige(100)] },
  ] },

  saryk: { name: 'The Saryk Khanate', intro: `Horse-archers of the cold steppe who broke from the Turvhal Horde two generations ago. The Saryk have no dragon, and they hate Khagan Ordai for having one.`, ms: [
    { id: 'hollow', x: 0, y: 0, t: 'Hollowmaw', ic: 'skull', d: `Gorrath Hollowmaw haunts the passes and the Khan's own Orda. A Khan who brought it down, or rode it, would have what Ordai has.`, g: [MG.ended('gorrath')], w: [MR.income(12), MR.mod(`Hollowmaw's Bane`, { morale: 0.1, tame: 0.1 }), MR.prestige(40)] },
    { id: 'dragon', x: 0, y: 1, req: ['hollow'], t: 'A Dragon for the Khan', ic: 'dragon', d: `Every Saryk child asks why the Khan has no dragon. Give them a different question.`, g: [MG.wings(1)], w: [MR.candidate(), MR.mod('Sky-Khan', { might: 0.2 }), MR.prestige(50)] },
    { id: 'twostorms', x: 0, y: 2, req: ['dragon'], t: 'Two Storms', ic: 'dragon', d: `Ordai has one dragon. The Khan will have two.`, g: [MG.wings(2)], w: [MR.egg(), MR.mod('Horse and Wing', { dmg: 0.15, might: 0.1 })] },
    { id: 'kurultai', x: 2, y: 0, t: `The Khan's Kurultai`, ic: 'crown', d: `The clans gather on the cold steppe. Let them see a Khan worth following.`, g: [MG.stab(1), MG.adv('war', 3)], w: [MR.sword(120), MR.revealNear(), MR.mod(`The Khan's Word`, { swordM: 1 })] },
    { id: 'archers', x: 2, y: 1, req: ['kurultai'], t: 'Horse-Archers of the Cold Steppe', ic: 'cav', d: `The Saryk bow outranges anything the Horde carries. Field enough of them to prove it.`, g: [MG.regs(18)], w: [MR.army({ cav: 6 }, `The Khan's Arrows`), MR.mod('Cold Steppe Archers', { dmg: 0.15 })] },
    { id: 'felt', x: 1, y: 1, req: ['kurultai'], t: 'Felt and Iron', ic: 'development', d: `A khanate that only rides cannot hold what it takes. Build.`, g: [MG.dev(210)], w: [MR.dev(2, 5), MR.mod('Settled Khanate', { tax: 0.2, dev: 0.15 })] },
    { id: 'forgive', x: 3, y: 1, req: ['kurultai'], t: 'Never Forgive', ic: 'war', d: `The Turvhal Horde. Ordai. Stormsire. Every Saryk child learns those names before their own.`, g: [MG.adv('war', 4), MG.regs(16)], w: [MR.adv('war'), MR.army({ cav: 4, inf: 2 }, 'The Vengeful Clans'), MR.sword(100)] },
    { id: 'ordu', x: 3, y: 2, req: ['forgive'], t: 'Ordu-Khal Burns', ic: 'fire', d: `Burn the Khagan's city and scatter his clans across the grass.`, g: [MG.own('cap:turvhal')], w: [MR.pacify('turvhal'), MR.income(24), MR.mod('The Khanate Avenged', { mp: 0.25 }), MR.prestige(50)] },
    { id: 'storm', x: 3, y: 3, req: ['ordu'], t: 'Break the Stormsire', ic: 'skull', d: `Saryntai Stormsire must fly for the Horde no more.`, g: [MG.notHeldBy('saryntai', 'turvhal')], w: [MR.mod('Storm-Breakers', { morale: 0.15, dmg: 0.1 }), MR.prestige(40)] },
    { id: 'passes', x: 4, y: 0, t: 'The Dunmarrow Passes', ic: 'terrain', d: `The mountain folk sit on silver behind their walls. Walls can be climbed.`, g: [MG.lands('dunmarrow', 0.25)], w: [MR.pacify('dunmarrow'), MR.income(24), MR.mod('Mountain Loot', { prod: 0.15 })] },
    { id: 'great', x: 2, y: 2, req: ['archers', 'felt'], t: 'The Great Khanate', ic: 'crown', d: `No longer the clans who broke away. The clans who rule.`, g: [MG.provs(35)], w: [MR.stab(1), MR.mod('Great Khanate', { fl: 6, tax: 0.15, mp: 0.15, crownM: 1, swordM: 1 }), MR.prestige(40)] },
    { id: 'master', x: 2, y: 4, req: ['great', 'ordu', 'twostorms'], fin: 1, t: 'Master of the Reach', ic: 'dragon', d: `Horse, bow and wing. The whole Eastern Reach under one Khan.`, g: [MG.share(0.15)], w: [MR.mod('Masters of the Reach', { dmg: 0.25, morale: 0.2, might: 0.2, mp: 0.25, tax: 0.15, swordM: 3 }), MR.pacify(), MR.egg(), MR.prestige(100)] },
  ] },

  zirhan: { name: 'The Sultanate of Zirhan', intro: `Rich glass-and-salt cities on the eastern coast of Azhar. Zirhan's sultans have no dragon, three generations of grudges against the Sun-Throne and a very large treasury.`, ms: [
    { id: 'ashtalon', x: 0, y: 0, t: 'Ashtalon over the Caravans', ic: 'skull', d: `Skarn Ashtalon nests in the Spine of Azh above Zirhan's caravans. The Sultan would pay well to see it gone.`, g: [MG.ended('skarn')], w: [MR.income(12), MR.mod('Caravan Guards', { prod: 0.2 }), MR.prestige(30)] },
    { id: 'guilds', x: 0, y: 1, req: ['ashtalon'], t: 'The Mage-Guilds of Qadun', ic: 'arcanum', d: `If Zirhan cannot buy a dragon, it can buy the mages who kill them.`, g: [MG.build('arcanum', 1, 3), MG.mages(4)], w: [MR.adv('arcana'), MR.army({ mage: 2 }, 'The Qadun Circles'), MR.mod('Guild Mages', { dmg: 0.1, ward: 0.2 })] },
    { id: 'treasury', x: 2, y: 0, t: `The Sultan's Treasury`, ic: 'gold', d: `Gold first. Grudges later.`, g: [MG.gold(500)], w: [MR.envoy(100), MR.mod('Glass and Salt', { prod: 0.2, envoyM: 1 })] },
    { id: 'salt', x: 1, y: 1, req: ['treasury'], t: 'The Salt Cities', ic: 'development', d: `Every salt-pan a city, every city a market.`, g: [MG.devPlus(30)], w: [MR.dev(2, 5), MR.mod('Cities of Salt', { tax: 0.2, dev: 0.15 })] },
    { id: 'buy', x: 2, y: 1, req: ['treasury'], t: 'Buy a Dragon', ic: 'egg', d: `Zirhan has no dragon and a very large treasury. Spend the treasury. The egg-brokers of the Maw ask a great deal, and do not haggle.`, g: [MG.gold(1000), MG.build('eyrie', 1, 1)], w: [MR.pay(600), MR.egg(), MR.revealNear(), MR.mod('Egg-Brokers', { bond: 0.15, tame: 0.15 })] },
    { id: 'rides', x: 2, y: 2, req: ['buy'], t: 'A Sultan Who Rides', ic: 'dragon', d: `Let the Sun-Sovereign look up and see a sultan looking down.`, g: [MG.wings(1)], w: [MR.candidate(), MR.mod('Sultan of the Sky', { might: 0.2 }), MR.prestige(50)] },
    { id: 'grudges', x: 3, y: 0, t: 'Three Generations of Grudges', ic: 'war', d: `The Sun-Throne took Zirhan's grandfathers' lands, and their pride. Take both back.`, g: [MG.regs(18), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2 }, `The Sultan's Janissaries`), MR.sword(100)] },
    { id: 'sunsets', x: 3, y: 1, req: ['grudges'], t: 'The Sun Sets', ic: 'fire', d: `Take Sahr-Azhad and the Sun-Throne with it.`, g: [MG.own('cap:azhadi')], w: [MR.pacify('azhadi'), MR.income(24), MR.mod('The Spice Throne', { tax: 0.2 }), MR.prestige(50)] },
    { id: 'spice', x: 4, y: 0, t: 'The Jade Spice Road', ic: 'market', d: `The spice road runs from the Jade continent to Zirhan's harbours. Build the markets to hold it.`, g: [MG.build('market', 1, 5)], w: [MR.buildN('market', 3), MR.income(12), MR.mod('Spice Road', { prod: 0.2 })] },
    { id: 'delta', x: 4, y: 1, req: ['spice'], t: 'Ports of the Delta', ic: 'gold', d: `The Serpent Court holds the far end of the spice road. Hold it instead.`, g: [MG.lands('ixalmor', 0.3)], w: [MR.pacify('ixalmor'), MR.income(24), MR.mod('Delta Ports', { mp: 0.15, prod: 0.1 })] },
    { id: 'gilded', x: 2, y: 3, req: ['rides', 'sunsets'], fin: 1, t: 'The Gilded Sultanate', ic: 'crown', d: `The richest throne in Aurath, and a dragon to guard it.`, g: [MG.share(0.12)], w: [MR.mod('Gilded Sultanate', { tax: 0.3, prod: 0.3, dmg: 0.2, might: 0.15, crownM: 2, envoyM: 3, swordM: 1 }), MR.pacify(), MR.income(36), MR.prestige(100)] },
  ] },

  coatl: { name: 'The Coatl League', intro: `A league of river city-states ruled by merchant-priests, who pay tribute to the Serpent Court when they must and rebel when they can. Fenra the Marsh-Queen takes her tithe in villages.`, ms: [
    { id: 'tithe', x: 0, y: 0, t: `Fenra's Tithe`, ic: 'skull', d: `Fenra the Marsh-Queen takes her tithe in villages. The League will pay no more. They say her lair is full of eggshells.`, g: [MG.ended('fenra')], w: [MR.egg(), MR.mod('Free of the Tithe', { tax: 0.15 }), MR.prestige(40)] },
    { id: 'wing', x: 0, y: 1, req: ['tithe'], t: 'A Wing for the League', ic: 'dragon', d: `The Serpent Court rules because it has a dragon. Find the League one.`, g: [MG.wings(1)], w: [MR.candidate(), MR.mod('League Riders', { might: 0.2 }), MR.prestige(50)] },
    { id: 'council', x: 2, y: 0, t: `The Speaker's Council`, ic: 'crown', d: `Speaker Citlali must hold the cities together before she can lead them anywhere.`, g: [MG.stab(2)], w: [MR.pts(80), MR.revealNear(), MR.mod('Council of Cities', { tax: 0.1, crownM: 1 })] },
    { id: 'markets', x: 2, y: 1, req: ['council'], t: 'River-Markets', ic: 'market', d: `The League's cities trade with everyone. Let them trade more.`, g: [MG.build('market', 1, 5)], w: [MR.adv('commerce'), MR.income(12), MR.mod('River Markets', { prod: 0.25 })] },
    { id: 'priests', x: 1, y: 1, req: ['council'], t: 'Priest-Captains', ic: 'temple', d: `Priests who pray and captains who fight. The League needs both in the same person.`, g: [MG.build('temple', 1, 5), MG.mages(3)], w: [MR.army({ inf: 4, mage: 1 }, 'The Priest-Captains'), MR.mod('Priest-Captains', { morale: 0.15, dmg: 0.05 })] },
    { id: 'rebel', x: 3, y: 0, t: 'Rebel When You Can', ic: 'war', d: `The Serpent Court has taken tribute for long enough.`, g: [MG.regs(16), MG.adv('war', 3)], w: [MR.adv('war'), MR.army({ inf: 4, cav: 2 }, 'The Free Cities Levy'), MR.sword(100)] },
    { id: 'ixal', x: 3, y: 1, req: ['rebel'], t: 'Ixal Falls', ic: 'fire', d: `The Serpent-Prince's pyramid-city. Take it, and the tribute flows the other way.`, g: [MG.own('cap:ixalmor')], w: [MR.pacify('ixalmor'), MR.income(24), MR.mod('Serpent-Breakers', { dmg: 0.15 }), MR.prestige(50)] },
    { id: 'coil', x: 4, y: 1, req: ['rebel'], t: 'The Jade Coil Grounded', ic: 'skull', d: `Xochital the Jade Coil is the Serpent Court's whole power. Take it away.`, g: [MG.notHeldBy('xochital', 'ixalmor')], w: [MR.mod('Coil-Breakers', { ward: 0.2, dmg: 0.05 }), MR.prestige(40)] },
    { id: 'supreme', x: 2, y: 2, req: ['markets', 'ixal'], t: 'The League Supreme', ic: 'crown', d: `The cities of the Jade continent, all speaking with one voice.`, g: [MG.provs(30)], w: [MR.stab(1), MR.mod('League Supreme', { tax: 0.2, fl: 5, crownM: 1, envoyM: 1 }), MR.prestige(40)] },
    { id: 'republic', x: 2, y: 3, req: ['supreme', 'wing'], fin: 1, t: 'The Jade Republic', ic: 'dragon', d: `No prince, no serpent, no tithe. A republic of merchant-priests with a dragon of its own.`, g: [MG.share(0.12)], w: [MR.mod('Jade Republic', { prod: 0.3, tax: 0.2, dmg: 0.2, might: 0.15, crownM: 2, envoyM: 3, swordM: 1 }), MR.pacify(), MR.prestige(100)] },
  ] },
};

/* ------------------------------------------------------------ the general tree of the lesser realms */
const MINOR_REALMS = {
  brennmoor: { name: 'The Brennish Crown', patron: 'caldria', rival: 'hrothmark', intro: `Brennmoor survives between the Greenwood and the Ember Throne by being useful to both. One day it would like to be feared by both instead.` },
  lanthorn: { name: 'The Free City', patron: 'orreth', rival: 'sael', intro: `Lanthorn lives on trade, neutrality and very good walls, within sight of the burning Heart of the Maw. Neutrality is getting harder.` },
  kesh: { name: 'The Caravan Emirate', patron: 'azhadi', rival: 'oruun', intro: `Kesh holds the caravan road between Merrowgate and Azhadi, and everyone wants it. The Emir would like to keep it.` },
  odrin: { name: 'The Highland Clans', patron: 'dunmarrow', rival: 'hrothmark', intro: `Kin to Hrothmark in blood, sworn to Dunmarrow by old oaths, and claimed by both. The clans would like to be asked, for once.` },
  ambervale: { name: 'The Amber Duchy', patron: 'caldria', rival: 'merrowgate', intro: `Sworn to Caldria in name and to its own purse in fact. Ambervale's wine and wool make it rich; its neighbours make it nervous.` },
};
function genericTree(r) {
  const c = MINOR_REALMS[r.key] || { name: `The Ambitions of ${r.short}`, patron: null, rival: null, intro: `A small realm in a dangerous age.` };
  const pat = c.patron, riv = c.rival;
  const ms = [
    { id: 'order', x: 0, y: 0, t: 'Order at Home', ic: 'stability', d: `A small realm cannot afford quarrels at court. Settle them.`, g: [MG.stab(2)], w: [MR.pts(60), MR.mod('Good Governance', { tax: 0.15, crownM: 1 })] },
    { id: 'treasury', x: 0, y: 1, req: ['order'], t: 'A Fuller Treasury', ic: 'gold', d: `Gold buys walls, swords and friends. Small realms need all three.`, g: [MG.gold(300), MG.build('market', 1, 2)], w: [MR.buildN('market', 2), MR.envoy(60), MR.mod('Thriving Markets', { prod: 0.2 })] },
    { id: 'growth', x: 0, y: 2, req: ['treasury'], t: 'Years of Plenty', ic: 'development', d: `Clear the fields, dredge the harbour, pave the market square.`, g: [MG.devPlus(25)], w: [MR.dev(2, 4), MR.mod('Prosperity', { dev: 0.2 })] },
    { id: 'golden', x: 0, y: 3, req: ['growth'], t: 'A Golden Age', ic: 'crown', d: `Chroniclers in bigger realms will one day write about this one.`, g: [MG.stab(3), MG.advAll(3)], w: [MR.mod('Golden Age', { tax: 0.2, prod: 0.15, crownM: 1, envoyM: 1, swordM: 1 }), MR.prestige(40)] },
    { id: 'walls', x: 2, y: 0, t: r2 => `The Walls of ${pname(r2.capital)}`, ic: 'walls', d: `When the great realms march, the small ones survive behind stone.`, g: [MG.buildCap('walls', 3)], w: [MR.buildN('walls', 2), MR.sword(80), MR.mod('Strong Walls', { fl: 3, ward: 0.1 })] },
    { id: 'wards', x: 2, y: 1, req: ['walls'], t: 'Ward the Skies', ic: 'wards', d: `Walls stop armies. Only spires stop dragons.`, g: [MG.build('wards', 1, 2)], w: [MR.aether(100), MR.revealNear(), MR.mod('Warded Realm', { ward: 0.25 })] },
    { id: 'host', x: 1, y: 1, req: ['walls'], t: 'A Standing Host', ic: 'inf', d: `Levies who drill in peacetime do not run in war.`, g: [MG.regs(10)], w: [MR.army({ inf: 4, cav: 2 }, `The ${r.adj} Guard`), MR.mod('Drilled Levies', { morale: 0.15, fl: 2 })] },
    { id: 'wings', x: 2, y: 2, req: ['wards'], t: 'Wings of Our Own', ic: 'dragon', d: `Every great realm has a dragon. Tame one, buy one, hatch one: become a great realm.`, g: [MG.dragons(1)], w: [MR.candidate(), MR.mod('Dragon-Lords at Last', { might: 0.15, bond: 0.1 }), MR.prestige(40)] },
    { id: 'crown', x: 2, y: 4, req: ['golden', 'wings', 'humble'], fin: 1, t: 'A Crown among Crowns', ic: 'crown', d: `No longer a small realm between great ones. A great realm in its own right.`, g: [MG.provsPlus(6)], w: [MR.mod('Rising Power', { tax: 0.25, prod: 0.2, mp: 0.2, dmg: 0.15, crownM: 2, envoyM: 2, swordM: 2 }), MR.pacify(), MR.prestige(80)] },
  ];
  if (pat) ms.push({ id: 'patron', x: 4, y: 0, t: () => `Friendship with ${shortOf(pat)}`, ic: 'diplomacy', d: `A small realm needs a large friend. Choose one, and keep it.`, g: [MG.any(MG.ally(pat), MG.opinion(pat, 150))], w: [MR.income(12), MR.envoy(120), MR.mod('Under a Great Wing', { envoyM: 1, fl: 2 })] });
  if (riv) {
    ms.push({ id: 'grudges', x: 4, y: 1, req: pat ? ['patron'] : [], t: 'Old Grudges', ic: 'war', d: `${shortOf(riv)} has wronged this realm for generations. Every wrong has been written down, and every one of them is a claim.`, g: [MG.adv('war', 3), MG.regs(8)], w: [MR.adv('war'), MR.army({ inf: 3, cav: 1 }, 'The Border Levy'), MR.sword(80)], uc: riv });
    ms.push({ id: 'humble', x: 4, y: 2, req: ['grudges'], t: () => `Humble ${shortOf(riv)}`, ic: 'fire', d: `Small realms are not supposed to win wars against large ones. Win one.`, g: [MG.any(MG.wars(1), MG.lands(riv, 0.15))], w: [MR.pacify(riv), MR.income(12), MR.mod('Proven in War', { dmg: 0.1, morale: 0.1 }), MR.prestige(40)] });
  } else ms.find(m => m.id === 'crown').req = ['golden', 'wings'];
  return { name: c.name, intro: c.intro, ms };
}
const _treeCache = {};
function treeOf(r) {
  if (!_treeCache[r.key]) {
    const tr = MISSION_TREES[r.key] || genericTree(r);
    tr.byId = {}; for (const m of tr.ms) tr.byId[m.id] = m;
    _treeCache[r.key] = tr;
  }
  return _treeCache[r.key];
}
const mtitle = (m, r) => (typeof m.t === 'function' ? m.t(r) : m.t);

/* ------------------------------------------------------------ progress */
function misState(r) {
  if (!r.mis) r.mis = { done: {}, seen: {}, skip: {}, dev0: realmDev(r.id), p0: realmProvs(r.id).length };
  if (r.mis.ru0 == null) r.mis.ru0 = r.ruler; // the ruler the chronicle began with
  return r.mis;
}
function goalOk(g, r) { try { return !!g.ok(r); } catch (e) { return false; } }
function goalLost(g, r) { try { return !!(g.lost && g.lost(r)); } catch (e) { return false; } }
function missionStatus(r, m) {
  const st = misState(r);
  if (st.done[m.id] != null) return 'done';
  if ((m.excl || []).some(q => st.done[q] != null && !st.skip[q])) return 'lost'; // the other road was taken
  if (!(m.req || []).every(q => st.done[q] != null)) return 'locked';
  if (m.g.every(g => goalOk(g, r))) return 'ready';
  if (m.g.some(g => !goalOk(g, r) && goalLost(g, r))) return 'lost';
  return 'open';
}
function claimMission(r, m) {
  if (missionStatus(r, m) !== 'ready') return false;
  for (const w of m.w) { try { w.f(r); } catch (e) { console.error(e); } }
  misState(r).done[m.id] = S.day;
  grantUnlockClaims(r);
  const t = mtitle(m, r);
  if (r.id === S.player) log(`Mission fulfilled: ${t}.`, 'good', [r.id]);
  else if (m.fin) log(`${r.short} has fulfilled its great ambition: ${t}.`, 'world', [r.id]);
  else log(`${r.short} fulfils a mission: ${t}.`, 'info', [r.id]);
  return true;
}
// a conquest mission (or one marked uc: realm key) grants its claims the moment it opens, as in EU4
function claimTargets(m) {
  const s = new Set();
  for (const g of m.g) if (g.claim) { try { for (const p of g.claim()) s.add(p); } catch (e) { /* not ready */ } }
  if (m.uc) for (const p of landsOf(m.uc)) s.add(p);
  return [...s];
}
function claimTargetText(m) {
  const t = []; for (const g of m.g) if (g.claimTxt) t.push(g.claimTxt());
  if (m.uc) t.push(`the old lands of ${shortOf(m.uc)}`);
  return [...new Set(t)].join(' and ');
}
function grantUnlockClaims(r) {
  const st = misState(r); st.cl = st.cl || {};
  for (const m of treeOf(r).ms) {
    if (st.cl[m.id] || st.done[m.id] != null || !(m.req || []).every(q => st.done[q] != null)) continue;
    st.cl[m.id] = 1;
    const ps = claimTargets(m).filter(p => S.provinces[p].owner !== r.id && !r.claims.includes(p));
    for (const p of ps) r.claims.push(p);
    if (ps.length && r.id === S.player) log(`New mission, ${mtitle(m, r)}: you now claim ${claimTargetText(m)} (${ps.length} province${ps.length > 1 ? 's' : ''}).`, 'good', [r.id]);
  }
}
function skipMission(r, m) {
  if (missionStatus(r, m) !== 'lost') return false;
  const st = misState(r); st.done[m.id] = S.day; st.skip[m.id] = 1;
  grantUnlockClaims(r);
  return true;
}
// first of every month: tell the player about missions that are ready; the AI claims its own each season
function monthlyMissions() {
  for (const r of S.realms) if (r.alive) grantUnlockClaims(r);
  const me = S.realms[S.player];
  if (me && me.alive && !S.observer) {
    const st = misState(me);
    for (const m of treeOf(me).ms) {
      if (st.seen[m.id] || missionStatus(me, m) !== 'ready') continue;
      st.seen[m.id] = 1;
      toast(`Mission ready: ${mtitle(m, me)}. Claim the reward in Missions (G).`, 'good', () => missionsModal(m.id));
    }
  }
  if (dayToDate(S.day).m % 3 === 0) for (const r of S.realms) {
    if (!r.alive || isHuman(r.id)) continue;
    misState(r);
    let stabNeed = 0, goldNeed = 0;
    for (const m of treeOf(r).ms) {
      const s = missionStatus(r, m);
      if (s === 'ready') { if (!m.ai || m.ai(r)) claimMission(r, m); } else if (s === 'lost') skipMission(r, m); // m.ai: when the AI is willing to pay for it
      else if (s === 'open') {
        for (const g of m.g) if (g.stabNeed) stabNeed = Math.max(stabNeed, g.stabNeed);
        // only the treasury (and stability, raised above) stands in the way: it saves for it (aiEconomy, aiRecruit hold back)
        if (m.g.every(g => g.goldNeed || g.stabNeed || goalOk(g, r))) for (const g of m.g) if (g.goldNeed) goldNeed = Math.max(goldNeed, g.goldNeed);
      }
    }
    r._misGold = goldNeed;
    // the AI's own upkeep only keeps stability at +1; a mission that asks for more gets its crown points
    if (stabNeed > r.stability && r.stability < 3 && !inAnyWar(r.id) && r.crown >= stabilityCost(r.id) + 20) raiseStability(r.id);
  }
  updateMissionBadge();
}
function readyMissions() { const r = S && S.realms[S.player]; if (!r || S.observer) return 0; return treeOf(r).ms.filter(m => missionStatus(r, m) === 'ready').length; }
function updateMissionBadge() {
  const nb = $('#nb-missions'); if (!nb || !S) return;
  const n = readyMissions(); let b = nb.querySelector('.badge');
  if (!n) { if (b) b.remove(); return; }
  if (!b) { b = el('span', 'badge'); nb.appendChild(b); }
  if (b.textContent !== String(n)) b.textContent = n;
}

/* ------------------------------------------------------------ the Missions screen */
// the window fills the screen and the cards grow to use it, so the whole tree is in view at once;
// big enough cards ("rich") also show what each mission gives
function misLayout(tree) {
  const z = uiZoom(), vw = innerWidth / z - 20, vh = innerHeight / z - 20;
  const dw = vw >= 1500 ? 380 : vw >= 1200 ? 320 : 280;
  const cols = Math.max(...tree.ms.map(m => m.x)) + 1, rows = Math.max(...tree.ms.map(m => m.y)) + 1;
  const availW = vw - 32 - dw - 14 - 34, availH = vh - 215; // padding, gaps and borders, with a little to spare
  const gx = clamp(Math.round(availW * 0.025), 10, 30), gy = clamp(Math.round(availH * 0.05), 24, 44);
  const w = clamp(Math.floor((availW - (cols - 1) * gx) / cols), 104, 240);
  const h = clamp(Math.floor((availH - (rows - 1) * gy) / rows), 66, 132);
  // text size comes first: reward chips only appear once a card has room for them below a full-size title
  return { w, h, gx, gy, dw, narrow: w < 134, rich: w >= 160 && h >= 104, tall: w >= 190 && h >= 118 };
}
const missionsShown = () => UI.modalOpen && $('#modal').classList.contains('missions');
const MS_LABEL = { done: 'Fulfilled', ready: 'Ready to claim', locked: 'Locked', lost: 'Out of reach' };
function missionsModal(focus) {
  if (!S || UI.screen !== 'game') return;
  if (missionsShown()) { if (focus) { UI.misSel = focus; renderMissions(); } return; }
  const r = S.realms[S.player], tree = treeOf(r);
  if (focus) UI.misSel = focus;
  if (!tree.byId[UI.misSel]) {
    const first = tree.ms.find(m => missionStatus(r, m) === 'ready') || tree.ms.find(m => missionStatus(r, m) === 'open') || tree.ms[0];
    UI.misSel = first.id;
  }
  showModal({ title: tree.name, cls: 'missions', html: missionsHtml(), opts: [{ label: 'Close', fn: () => {} }], esc: 0 });
  misFitChips();
}
/* a title too long for its card shrinks a little; then hide the reward chips that would be cut off at the bottom */
function misFitChips() {
  for (const c of document.querySelectorAll('#modal .mcard')) {
    const t = c.querySelector('.mt'), s = c.querySelector('.ms');
    const cut = () => t.scrollHeight > t.clientHeight + 1 || t.offsetTop + t.offsetHeight > s.offsetTop + 1;
    for (let f = 0.94; f > 0.75 && cut(); f -= 0.06) t.style.fontSize = `calc(var(--mt) * ${f.toFixed(2)})`;
  }
  for (const mr of document.querySelectorAll('#modal .mcard .mr')) {
    const lim = mr.offsetTop + mr.clientHeight;
    for (const c of mr.children) c.style.visibility = c.offsetTop + c.offsetHeight > lim + 1 ? 'hidden' : '';
  }
}
function renderMissions() {
  if (!missionsShown()) return;
  const body = $('#modal .mbody'), tr = body.querySelector('.mis-tree'), dt = body.querySelector('.mis-detail');
  const st = tr ? [tr.scrollTop, tr.scrollLeft] : [0, 0], ds = dt ? dt.scrollTop : 0;
  body.innerHTML = missionsHtml();
  const tr2 = body.querySelector('.mis-tree'); if (tr2) { tr2.scrollTop = st[0]; tr2.scrollLeft = st[1]; }
  const dt2 = body.querySelector('.mis-detail'); if (dt2 && UI.misKeepScroll) dt2.scrollTop = ds;
  UI.misKeepScroll = false;
  misFitChips();
}
function missionsHtml() {
  const r = S.realms[S.player], tree = treeOf(r);
  const st = {}; for (const m of tree.ms) st[m.id] = missionStatus(r, m);
  const MC = misLayout(tree);
  const pos = m => [m.x * (MC.w + MC.gx), m.y * (MC.h + MC.gy)];
  const W = (Math.max(...tree.ms.map(m => m.x)) + 1) * (MC.w + MC.gx) - MC.gx, H = (Math.max(...tree.ms.map(m => m.y)) + 1) * (MC.h + MC.gy) - MC.gy;
  let links = '';
  for (const m of tree.ms) for (const q of m.req || []) {
    const pm = tree.byId[q]; if (!pm) continue;
    const [x1, y1] = pos(pm), [x2, y2] = pos(m), ax = x1 + MC.w / 2, ay = y1 + MC.h, bx = x2 + MC.w / 2, by = y2, my = (ay + by) / 2;
    links += `<path class="${st[q] === 'done' ? 'done' : ''}" d="M${ax} ${ay} C${ax} ${my} ${bx} ${my} ${bx} ${by}"/>`;
  }
  const cards = tree.ms.map(m => {
    const [x, y] = pos(m), s = st[m.id];
    let sub = MS_LABEL[s];
    if (s === 'open') sub = m.g.length === 1 ? 'Not yet met' : `${m.g.filter(g => goalOk(g, r)).length} of ${m.g.length} goals met`;
    const claims = s !== 'done' && claimTargets(m).length;
    const gifts = m.w.filter(w => !w.cost).sort((a, b) => (b.mod || 0) - (a.mod || 0)); // lasting effects first
    const chips = MC.rich ? `<div class="mr">${claims ? '<span class="claim">⚔ Claims</span>' : ''}${gifts.map(w => `<span class="${w.mod ? 'perm' : ''}">${esc(rshort(w, r))}</span>`).join('')}</div>` : '';
    const tip = `<h4>Reward</h4>${m.w.map(w => `${w.cost ? '− ' : '+ '}${rtext(w, r)}`).join('<br>')}${claims ? `<br><span class='bad'>⚔ Claims on ${claimTargetText(m)} when it opens</span>` : ''}`;
    return `<div class="mcard ${s}${UI.misSel === m.id ? ' sel' : ''}${m.fin ? ' fin' : ''}" data-act="misSel:${m.id}" data-tip="${tip.replace(/"/g, '&quot;')}" style="left:${x}px;top:${y}px;width:${MC.w}px;height:${MC.h}px"><div class="mt">${icon(m.ic)}${esc(mtitle(m, r))}</div>${chips}<div class="ms">${s === 'done' ? '✓ ' : m.excl && s !== 'lost' ? '⑂ ' : ''}${sub}</div></div>`;
  }).join('');
  const done = tree.ms.filter(m => st[m.id] === 'done').length;
  const mods = activeMods(r);
  const modsRow = mods.length ? `<div class="mis-mods"><span class="dim small">Lasting effects:</span>${mods.map(b => `<span class="chip" data-tip="<h4>${esc(b.n)}</h4>${esc(modLine(b.e))}${b.until ? `<br><span class='dim'>Until ${dateStr(b.until)}</span>` : ''}">${esc(b.n)}</span>`).join('')}</div>` : '';
  const sel = tree.byId[UI.misSel] || tree.ms[0];
  return `<div class="mis-top"><div class="mis-intro">${tree.intro}</div><div class="mis-count">${done} / ${tree.ms.length}<small>fulfilled</small></div></div>
    <div class="mis-wrap"><div class="mis-tree"><div class="mis-grid${MC.narrow ? ' narrow' : ''}${MC.rich ? ' rich' : ''}${MC.tall ? ' tall' : ''}" style="width:${W}px;height:${H}px"><svg class="mis-links" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${links}</svg>${cards}</div></div>
    <div class="mis-detail" style="width:${MC.dw}px">${missionDetail(r, sel, st[sel.id], tree)}</div></div>${modsRow}`;
}
function missionDetail(r, m, s, tree) {
  const st = misState(r);
  let h = `<h3>${icon(m.ic)}<span>${esc(mtitle(m, r))}</span></h3><p class="mis-desc">${m.d}</p>`;
  const ex = (m.excl || []).map(q => tree.byId[q]).filter(Boolean);
  if (ex.length && s !== 'done') h += `<div class="mis-fork">⑂ One road or the other: ${s === 'lost' && ex.some(x => st.done[x.id] != null && !st.skip[x.id]) ? 'another road was taken' : `fulfilling this closes ${ex.map(x => `<span class="clickable" data-act="misSel:${x.id}">${esc(mtitle(x, r))}</span>`).join(' and ')}`}.</div>`;
  if ((m.req || []).length) h += '<div class="mis-h">First fulfil</div>' + m.req.map(q => { const ok = st.done[q] != null; return `<div class="goal ${ok ? 'ok' : 'no'}"><span class="gk">${ok ? '✓' : '○'}</span><span class="clickable" data-act="misSel:${q}">${esc(mtitle(tree.byId[q], r))}</span></div>`; }).join('');
  h += '<div class="mis-h">Goals</div>' + m.g.map(g => {
    const ok = s === 'done' || goalOk(g, r), lost = !ok && goalLost(g, r);
    let p = -1; try { p = g.prov ? g.prov(r) : -1; } catch (e) { p = -1; }
    let prog = ''; if (!ok && g.p) { try { prog = g.p(r); } catch (e) { prog = ''; } }
    return `<div class="goal ${ok ? 'ok' : lost ? 'lost' : 'no'}"><span class="gk">${ok ? '✓' : lost ? '✗' : '○'}</span><span>${gtext(g, r)}${p >= 0 && s !== 'done' ? ` <span class="gmap" data-act="misGo:${p}" data-tip="Show on the map">⌖</span>` : ''}</span>${prog ? `<span class="gp">${prog}</span>` : ''}</div>`;
  }).join('');
  if (s !== 'done' && claimTargets(m).length) h += `<div class="mis-h">Opens with</div><div class="rew claim">⚔ Claims on ${claimTargetText(m)}: a reason for war, ${s === 'locked' ? 'granted as soon as this mission opens' : 'already granted'}</div>`;
  h += '<div class="mis-h">Reward</div>' + m.w.map(w => `<div class="rew${w.cost ? ' cost' : w.mod ? ' perm' : ''}">${w.cost ? '−' : '+'} ${rtext(w, r)}</div>`).join('');
  // what fulfilling it opens next, and which of those come with claims
  const kids = tree.ms.filter(x => (x.req || []).includes(m.id) && st.done[x.id] == null);
  if (kids.length) h += `<div class="rew unlock">Opens ${kids.map(x => `<span class="clickable" data-act="misSel:${x.id}">${esc(mtitle(x, r))}</span>${(x.req || []).length > 1 ? ' (with others)' : ''}${claimTargets(x).length ? ` <span class="bad">⚔ claims on ${claimTargetText(x)}</span>` : ''}`).join(', ')}</div>`;
  if (s === 'done') h += `<div class="mis-note good">${st.skip[m.id] ? 'Let pass' : 'Fulfilled'} on ${dateStr(st.done[m.id])}.</div>`;
  else if (s === 'ready') h += `<button class="btn primary mis-claim" data-act="misClaim:${m.id}">Claim the reward</button>`;
  else if (s === 'lost') h += `<div class="mis-note bad">This can no longer be done.</div><button class="btn mis-claim" data-act="misSkip:${m.id}">Let it pass<small>No reward, but the missions after it open.</small></button>`;
  else if (s === 'locked') h += '<div class="mis-note dim">Fulfil the missions before it first.</div>';
  else h += '<button class="btn mis-claim" disabled>Not all goals are met yet</button>';
  return h;
}
ACT.missions = () => missionsModal();
ACT.misSel = id => { UI.misSel = id; renderMissions(); };
ACT.misClaim = id => {
  const r = S.realms[S.player], m = treeOf(r).byId[id];
  if (m && claimMission(r, m)) { toast(`Mission fulfilled: ${mtitle(m, r)}.`, 'good'); const nx = treeOf(r).ms.find(x => (x.req || []).includes(id) && missionStatus(r, x) !== 'done'); if (nx) UI.misSel = nx.id; }
  renderMissions(); updateMissionBadge();
};
ACT.misSkip = id => { const r = S.realms[S.player], m = treeOf(r).byId[id]; if (m) skipMission(r, m); renderMissions(); updateMissionBadge(); };
ACT.misGo = p => { closeModal(); ACT.goProv(+p); };

/* =====================================================================
   THE STORY OF THE AGE
   1104 the Maw glows · 1105 the emberglass sings · 1106 the riders' dream
   1107 the Covenant of Oruun begins the Second Binding (unless someone takes Oruun-Below)
   1108+ Morghast may wake · the Council at Lanthorn and the Pact of Wings
   the Sleeper falls, or casts a long shadow · 1112 whispers of the Wyrmcrown
   1129, 1154, 1179 the dragon census
   ===================================================================== */
function plotNote(t, s) { (S.flags.plot = S.flags.plot || []).push({ d: S.day, t, s }); }
const storyModal = (title, art, text, opts, artDragon) => showEventModal({ title, art, artDragon, text, opts });
const isKindled = r => r.faith === 'kindled';

function monthlyStory() {
  const F = S.flags, dt = dayToDate(S.day), ym = dt.y * 12 + dt.m, at = (y, m) => ym >= y * 12 + m;
  const mg = dragonByKey('morghast');
  if (mg && mg.state !== 'dead' && mg.wild === 'raider' && F.mawWoke == null) F.mawWoke = S.day; // a save from before the story was written
  if (!F.emberSings && at(1105, 3)) { F.emberSings = 1; storyEmberglass(); }
  if (!F.riderDream && at(1106, 6)) { F.riderDream = 1; storyDream(); }
  if (!F.covenant && at(1107, 2)) { F.covenant = 1; storyCovenant(); }
  if (F.covenant && !F.bindingEnded) bindingTick();
  if (F.mawWoke != null && !F.council && S.day >= F.mawWoke + 150) { F.council = 1; storyCouncil(); }
  if (!F.sleeperFell && mg && mg.state === 'dead') { F.sleeperFell = 1; storySleeperFalls(); }
  if (F.mawWoke != null && !F.longShadow && mg && mg.state !== 'dead' && S.day >= F.mawWoke + 10 * DPY) { F.longShadow = 1; storyLongShadow(); }
  if (F.longShadow && mg && mg.state !== 'dead' && dt.m === 6) ashfall(mg);
  if (!F.crownWhispers && at(1112, 4) && F.crownFound == null) { F.crownWhispers = 1; storyCrownWhispers(); }
  for (const cy of [1129, 1154, 1179]) if (!F['census' + cy] && at(cy, 0)) { F['census' + cy] = 1; storyCensus(cy); }
}

function storyEmberglass() {
  plotNote('The Emberglass Sings', 'Emberglass all over Aurath began to hum. For three years aether flowed as it had not in a century.');
  for (const r of S.realms) if (r.alive && realmProvs(r.id).some(p => M.provs[p].emberglass)) addMod(r, 'The Singing Glass', { aether: 0.25 }, 36);
  const me = S.realms[S.player], n = realmProvs(me.id).filter(p => M.provs[p].emberglass).length;
  storyModal('The Emberglass Sings', 'mage', `In the mines along the rim of the Maw the miners have downed their picks. The emberglass is singing: a low, sweet hum that sets teeth on edge and makes the lamps of Lanthorn burn blue. Aether pours out of it as it has not in a hundred years. The Collegium calls it a resonance. The Pyrarchs call it the Elder Song, stirring.${n ? ` Your ${n} emberglass province${n > 1 ? 's hum' : ' hums'} with it.` : ' You hold no emberglass, and must watch others grow rich.'}`,
    n ? [{ label: 'Dig while it sings', tip: '+60 aether. The singing glass gives +25% aether income for 3 years.', fn: () => { me.aether += 60; } },
      { label: 'Close the shafts until it stops', tip: '+1 stability. You lose the singing bonus.', fn: () => { me.bonuses = (me.bonuses || []).filter(b => b.n !== 'The Singing Glass'); me.stability = Math.min(3, me.stability + 1); } }]
      : [{ label: 'Buy what glass we can', tip: '−50 gold, +40 aether', fn: () => { me.gold -= 50; me.aether += 40; } }, { label: 'Let others dig', fn: () => {} }]);
}

function storyDream() {
  plotNote(`The Riders' Dream`, 'Every dragon-rider in Aurath dreamed the same dream: a black wing under a sea of ash, and a voice counting down.');
  const me = S.realms[S.player], mg = dragonByKey('morghast'), riders = wingsOf(me);
  const reveal = () => { if (mg) mg.known[me.id] = true; };
  storyModal(`The Riders' Dream`, 'maw', riders
    ? `Your riders wake in the same hour, shouting. Each dreamed the same dream: falling through warm ash into the Heart of the Maw, where something vast and black lies coiled around a red light, counting. None of them can say what it counts towards. Their dragons will not eat, and stare towards the Ashen Sea.`
    : `Word comes from every court that keeps dragons: on the same night, every rider in Aurath dreamed the same dream. Falling through ash into the Heart of the Maw, towards something black and vast that lies coiled around a red light, counting. Your court has no riders to dream it. Your court is not sure that is a mercy.`,
    riders ? [{ label: 'Send a rider to look into the Maw', tip: `Reveals the Sleeper's lair. +10 prestige.`, fn: () => { reveal(); me.prestige = clamp(me.prestige + 10, -100, 100); } },
      { label: 'Burn sage and forget it', tip: '+1 stability', fn: () => { me.stability = Math.min(3, me.stability + 1); } }]
      : [{ label: 'Pay a dream-reader (30 gold)', tip: `Reveals the Sleeper's lair.`, fn: () => { me.gold -= 30; reveal(); } }, { label: 'Dreams are for riders', fn: () => {} }]);
}

function storyCovenant() {
  const F = S.flags, o = rkey('oruun'), cap = capOf('oruun');
  if (!o || !o.alive || S.provinces[cap].owner !== o.id) { F.bindingEnded = 'never'; return; }
  F.binding = Math.min(99, F.bindingBonus || 0);
  plotNote('The Covenant Stirs', 'In drowned Oruun the Thirteen began the Second Binding: the rite that once pulled the World-Coil from the sky.');
  log('The Drowned Covenant of Oruun has begun the Second Binding!', 'world', []);
  // the dragon-lords who border Oruun will not wait for the rite to finish
  for (const r of S.realms) if (r.alive && r.ai && r.id !== o.id && (wingsOf(r) > 0 || isKindled(r)) && neighborsOf(r.id).includes(o.id) && !r.claims.includes(cap)) r.claims.push(cap);
  const me = S.realms[S.player];
  if (me.id === o.id) {
    storyModal('The Second Binding Begins', 'mage', `Vaelor, First of the Thirteen, has read the bones. The tide in the Ashen Sea is right; the emberglass sings; the Sleeper in the Maw stirs. It is time. In the drowned towers of Oruun-Below the circles begin the rite their ancestors wrote eleven centuries ago. It will take years. It needs aether, and it needs Oruun-Below to stay in your hands. When it is done, every dragon in Aurath will fall.`,
      [{ label: 'Let the tide rise', tip: 'The rite advances each month while you hold Oruun-Below and have aether to feed it. Follow it in the Chronicle, under This Age.', fn: () => {} }]);
  } else {
    storyModal('The Covenant Stirs', 'mage', `Fishermen off the drowned coast of Oruun say the sea glows violet at night, and that a chant rises from the half-sunken towers. The Covenant makes no secret of it: the Thirteen have begun the Second Binding, the rite that pulled the World-Coil out of the sky. If it is finished, every dragon in Aurath will be struck down. It can be stopped only one way: take ${pname(cap)} from the Covenant.`,
      [{ label: 'It must be stopped', tip: `A claim on ${pname(cap)}: a reason for war against Oruun.`, fn: () => { if (!me.claims.includes(cap)) me.claims.push(cap); } },
        { label: 'Let the sorcerers chant', tip: 'Nothing happens. Yet. Follow the rite in the Chronicle, under This Age.', fn: () => {} }]);
  }
}
function bindingTick() {
  const F = S.flags, o = rkey('oruun'), cap = capOf('oruun'), P = S.provinces[cap];
  if (!o || !o.alive || P.owner !== o.id) return bindingBroken(P.owner);
  if (P.controller !== o.id || o.aether < 5) return; // occupied or starved of aether: the rite falters
  o.aether -= 3;
  const before = F.binding || 0;
  F.binding = Math.min(100, before + 0.6 + techCount(o.id, 'aether') * 0.06 + Math.min(10, realmMageCircles(o.id)) * 0.03);
  if (before < 50 && F.binding >= 50) {
    plotNote('The Ashen Sea Boils', 'Off the coast of Oruun the sea boiled for three days. The Second Binding was half done.');
    log('The Ashen Sea boils off Oruun: the Second Binding is half done.', 'world', []);
  }
  if (before < 85 && F.binding >= 85) storyLastVerses();
  if (F.binding >= 100) secondBinding();
}
function storyLastVerses() {
  plotNote('The Last Verses', 'Every dragon in Aurath fell sick at once. The Thirteen had reached the last verses of the Binding.');
  const me = S.realms[S.player], o = rkey('oruun');
  if (me.id === o.id) return storyModal('The Last Verses', 'mage', `The circles chant the last verses now. Far away, dragons are refusing their riders and screaming in their eyries. A few more months.`, [{ label: 'Finish it', fn: () => {} }]);
  storyModal('The Last Verses', 'mage', `${wingsOf(me) ? 'Your dragons will not fly. They lie in the eyries with their eyes shut, shivering, as if something cold has its hand on their hearts.' : 'From every eyrie in Aurath come the same reports: dragons refusing their riders, shivering, screaming in the night.'} The Covenant has reached the last verses of the Second Binding. If ${pname(capOf('oruun'))} is not taken in the next few months, it will be too late.`,
    [{ label: 'Then we have months', fn: () => {} }]);
}
function secondBinding() {
  const F = S.flags, o = rkey('oruun'); F.bindingEnded = 'done'; F.binding = 100;
  for (const d of livingDragons()) d.hp = Math.max(1, Math.round(dragonMaxHp(d) * 0.2));
  for (const r of S.realms) if (r.alive && r.id !== o.id) addMod(r, `The Binding's Ache`, { might: -0.3, bond: -0.15 }, 60);
  o.prestige = 100; o.aether += 200; addMod(o, 'The Second Binders', { dmg: 0.15, ward: 0.15 });
  for (const r of S.realms) if (r.alive && r.id !== o.id && (isKindled(r) || wingsOf(r) > 0)) addOpinion(r.id, o.id, -80, 'Worked the Second Binding', 0.1);
  plotNote('The Second Binding', 'The Thirteen finished their rite. Every dragon in Aurath fell from the sky, and rose again weaker.');
  log('The Second Binding is complete: every dragon in Aurath is struck down!', 'world', []);
  const me = S.realms[S.player];
  storyModal('The Second Binding', 'maw', me.id === o.id
    ? `At dawn the last verse was spoken. Across Aurath, at the same moment, every dragon fell out of the sky. Most rose again; none rose whole. For years to come they will fly weaker and accept riders less readily. The Covenant has done what the Thirteen did. The world will never forgive you, and it will never forget you either.`
    : `At dawn, every dragon in Aurath fell out of the sky at once. ${wingsOf(me) ? 'Yours came down in the fields, screaming. They live, but barely, and their fire is thin.' : 'From your walls you watched one come down far away, like a shot bird.'} For five years dragons everywhere will fly weaker and accept riders less readily. In Oruun, the Thirteen are singing.`,
    [{ label: me.id === o.id ? 'It is done' : 'The Thirteen will pay', fn: () => {} }]);
}
function bindingBroken(holder) {
  const F = S.flags; F.bindingEnded = 'broken'; F.bindingBy = holder;
  const h = S.realms[holder];
  plotNote('The Binding Broken', h ? `${h.short} took Oruun-Below and scattered the circles. The Second Binding failed at ${Math.floor(F.binding || 0)}%.` : `The Covenant fell, and the Second Binding with it, at ${Math.floor(F.binding || 0)}%.`);
  if (h) { h.prestige = clamp(h.prestige + 30, -100, 100); h.aether += 100; addMod(h, 'Breakers of the Binding', { might: 0.05, morale: 0.05 }); }
  log(h ? `${h.short} has broken the Second Binding!` : 'The Second Binding is broken.', 'world', h ? [h.id] : []);
  const me = S.realms[S.player];
  if (h && h.id === me.id) storyModal('The Binding Broken', 'fire', `Your soldiers stormed the drowned towers of ${pname(capOf('oruun'))} and found the circles still chanting, up to their waists in seawater. They did not stop until the last of them was dragged out. The rite is broken. Every dragon in Aurath breathes easier tonight, and every dragon-lord owes you for it.`, [{ label: 'Let the sea have the towers', tip: '+30 prestige, +100 aether, and Breakers of the Binding: +5% dragon might and army morale, for good.', fn: () => {} }]);
  else if (me.key === 'oruun') storyModal('The Rite Is Broken', 'fire', `${pname(capOf('oruun'))} has fallen. The circles are scattered and the bones of the Thirteen are in enemy hands. The Second Binding cannot be finished now; not in this age.`, [{ label: 'Not in this age', fn: () => {} }]);
  else storyModal('The Binding Broken', 'fire', `${h ? `${esc(h.name)} has taken ${pname(capOf('oruun'))}` : 'The Covenant of Oruun has fallen'} and the circles of the Thirteen are scattered. The Second Binding is broken. In eyries all over Aurath, dragons lift their heads.`, [{ label: 'Good riddance', fn: () => {} }]);
}

function storyCouncil() {
  const F = S.flags;
  const host = ['lanthorn', 'sael'].map(rkey).find(r => r && r.alive) || S.realms.filter(r => r.alive).sort((a, b) => wingsOf(b) - wingsOf(a))[0];
  const pact = S.realms.filter(r => r.alive && wingsOf(r) > 0);
  const place = pname(host.capital);
  for (const a of pact) for (const b of pact) if (a !== b && a.ai && b.ai) addOpinion(a.id, b.id, 20, 'Pact of Wings', 0.05);
  F.pact = pact.filter(r => r.ai).map(r => r.id);
  plotNote(`The Council at ${place}`, `${host.short} called every crown to council against the Sleeper. ${pact.length} realms with riders swore the Pact of Wings.`);
  const me = S.realms[S.player];
  const others = pact.filter(r => r.id !== me.id);
  storyModal(`The Council at ${place}`, 'court', `Morghast has burned for months and no single crown can stop it. ${esc(host.name)} has called every realm in Aurath to council in ${place}. ${others.length} realms that keep dragons have sworn the <b>Pact of Wings</b>: their riders will hunt the Sleeper together, and whoever brings it down will be paid a bounty by the rest. The envoys are waiting for your answer.`,
    [{ label: 'Swear the Pact of Wings', tip: '+30 opinion with every realm of the Pact. +5% damage and morale for 10 years. A 400-gold bounty if your dragons slay Morghast.', fn: () => { F.pact.push(me.id); for (const r of others) addOpinion(r.id, me.id, 30, 'Pact of Wings', 0.05); addMod(me, 'Pact of Wings', { dmg: 0.05, morale: 0.05 }, 120); } },
      { label: 'Send no one', tip: '+1 stability. Every realm of the Pact thinks less of you (−15 opinion).', fn: () => { me.stability = Math.min(3, me.stability + 1); for (const r of others) addOpinion(r.id, me.id, -15, 'Stood apart from the Pact', 0.1); } }]);
}
function storySleeperFalls() {
  const F = S.flags, k = F.morghastSlain, killer = k != null ? S.realms[k] : null;
  plotNote('The Sleeper Falls', killer ? `${killer.short} slew Morghast, the Sleeper in the Maw. The Maw dimmed, and the emberglass with it.` : 'Morghast, the Sleeper in the Maw, is dead. The Maw dimmed, and the emberglass with it.');
  for (const r of S.realms) if (r.alive) addMod(r, 'The Dimming Maw', { aether: -0.1 }, 60);
  let bounty = false;
  if (killer) { addMod(killer, 'Bane of the Sleeper', { morale: 0.1, might: 0.1 }); giveEgg(killer); if ((F.pact || []).includes(killer.id)) { killer.gold += 400; bounty = true; } }
  const me = S.realms[S.player];
  if (killer && killer.id === me.id) storyModal('The Sleeper Falls', 'maw', `Morghast is dead. Your riders brought down the oldest thing in the world, and the Heart of the Maw went dark the moment it fell. When they searched the black glass of its lair they found an egg, the colour of a coal, warm as a hearth: an egg of the Elder blood. It is yours now.${bounty ? ' The realms of the Pact have paid their bounty: 400 gold.' : ''}`,
    [{ label: 'Bring it home', tip: 'An egg of the Elder blood. Bane of the Sleeper: +10% army morale and dragon might, for good. The Maw dims: −10% aether everywhere for 5 years.', fn: () => {} }]);
  else storyModal('The Sleeper Falls', 'maw', `${killer ? `${esc(killer.name)} has done it: Morghast is dead` : 'Morghast is dead'}, and the Heart of the Maw has gone dark for the first time since the Cinderfall. The emberglass everywhere dims a little. Somewhere a chronicler is writing that the age of dragons ended today. Somewhere else a rider is laughing at him.`,
    [{ label: 'The Sleeper sleeps', tip: 'The Maw dims: −10% aether income everywhere for 5 years.', fn: () => {} }]);
}
function storyLongShadow() {
  plotNote('The Long Shadow', 'Ten years after it woke, Morghast still lives. Ash falls every summer on the lands around the Maw.');
  storyModal('The Long Shadow', 'maw', `Ten years have passed since Morghast woke, and it still lives. Its fires have filled the sky above the Ashen Sea with grey ash that falls like snow every summer, on fields and roofs and on the faces of children. Every year it stays alive, the lands around the Maw will burn a little more.`,
    [{ label: 'Someone must kill it', tip: 'Every summer while Morghast lives, ash ruins a few provinces near the Maw.', fn: () => {} }]);
}
function ashfall(mg) {
  const c = M.provs[mg.lair >= 0 ? mg.lair : mg.prov];
  const near = S.provinces.filter(P => P.owner >= 0 && !M.provs[P.id].waste && Math.hypot(M.provs[P.id].x - c.x, M.provs[P.id].y - c.y) < 700);
  for (const P of shuffle(near).slice(0, 4)) {
    P.devastation = Math.min(100, P.devastation + 30);
    if (P.owner === S.player) log(`Ash from the Maw ruins the harvest in ${P.name}.`, 'bad', [S.player]);
  }
}
function storyCrownWhispers() {
  const g = glassfields(); if (g < 0) return;
  const gOwner = S.provinces[g].owner;
  plotNote('Whispers of the Wyrmcrown', 'A dying Concord veteran swore the Wyrmcrown still lies in the Glassfields. The great dragon-lords pressed their claims.');
  // the three strongest dragon-lords press a claim, not every one of them, or the holder would be torn apart
  const claimants = S.realms.filter(r => r.alive && r.ai && r.id !== gOwner && wingsOf(r) > 0).sort((a, b) => wingsOf(b) - wingsOf(a)).slice(0, 3);
  for (const r of claimants) if (!r.claims.includes(g)) r.claims.push(g);
  const me = S.realms[S.player];
  if (me.id === gOwner) storyModal('Whispers of the Wyrmcrown', 'crown', `A dying old man in a Concord cloak has told half of Aurath that he saw the Wyrmcrown fall in the Glassfields with his own eyes, a hundred and thirty years ago. Every dragon-lord now claims the Glassfields, and the Glassfields are yours.`,
    [{ label: 'Fortify them', tip: 'A free level of walls in the Glassfields.', fn: () => { const P = S.provinces[g]; if (P.b.walls < 4) P.b.walls++; R.polDirty = true; } },
      { label: 'Dig faster', tip: '+100 gold for the diggers', fn: () => { me.gold += 100; } }]);
  else storyModal('Whispers of the Wyrmcrown', 'crown', `A dying old man in a Concord cloak swears he saw the Wyrmcrown fall in the Glassfields with his own eyes, a hundred and thirty years ago, on the last day of the Red Decade. ${gOwner >= 0 ? `${esc(S.realms[gOwner].name)} holds the Glassfields now.` : ''} Every dragon-lord in Aurath has sent lawyers to argue that the Glassfields are theirs by right.`,
    [{ label: 'Press our claim', tip: `A claim on the Glassfields: a reason for war${gOwner >= 0 ? ` against ${S.realms[gOwner].short}` : ''}.`, fn: () => { if (!me.claims.includes(g)) me.claims.push(g); } },
      { label: 'Let the dead keep it', fn: () => {} }]);
}
function storyCensus(y) {
  const live = livingDragons().length, eggs = (S.eggs || []).length;
  const by = S.realms.filter(r => r.alive).map(r => [r, realmDragons(r.id).length]).sort((a, b) => b[1] - a[1]);
  const top = by[0] && by[0][1] > 0 ? by[0][0] : null;
  if (top) top.prestige = clamp(top.prestige + 20, -100, 100);
  let extra = '', tip = top ? `${top.short} gains 20 prestige.` : '';
  if (live <= 14) {
    for (const r of S.realms) if (r.alive && realmDragons(r.id).length) addMod(r, 'Last of the Wings', { bond: 0.1, tame: 0.1 }, 120);
    extra = ' So few remain that the dragons themselves seem to know it: they accept riders more readily than any rider can remember.';
    tip += ' Every realm with a dragon: +10% chance to bond and to tame, for 10 years.';
  } else if (live >= 24) {
    for (const r of S.realms) if (r.alive && realmProvs(r.id).some(p => S.provinces[p].b.eyrie >= 2) && realmDragons(r.id).some(d => d.age >= 60) && chance(0.5)) giveEgg(r);
    extra = ' There are more dragons than the census-takers expected, and the eyries are full of the smell of eggs.';
    tip += ' Some realms with a Great Eyrie and a grown dragon find an egg.';
  }
  plotNote(`The Census of ${y}`, `${live} dragons alive in Aurath${top ? `; ${top.short} holds the most, ${by[0][1]}` : ''}.`);
  storyModal(`The Dragon Census of ${y}`, 'dragon', `As they have every twenty-five years since the Red Decade, the scribes of Lanthorn have counted the dragons of Aurath. They count ${live}${eggs ? `, and ${eggs} egg${eggs > 1 ? 's' : ''} waiting to hatch` : ''}. ${top ? `${esc(top.name)} keeps the most: ${by[0][1]}.` : 'No realm keeps any at all.'}${extra}`,
    [{ label: 'Count them again next time', tip: tip.trim() || undefined, fn: () => {} }], top && realmDragons(top.id)[0] ? realmDragons(top.id)[0].key : null);
}

/* ------------------------------------------------------------ the Chronicle: This Age */
function ageHtml() {
  const F = S.flags, mg = dragonByKey('morghast'), g = glassfields();
  const card = (ic, title, txt) => `<div class="card"><div class="row">${icon(ic)}<b>${title}</b></div><div class="small" style="margin-top:4px">${txt}</div></div>`;
  const sleeper = !mg || mg.state === 'dead' ? `Slain${F.morghastSlain != null ? ` by ${esc(realmName(F.morghastSlain))}` : ''}. The Heart of the Maw is dark.`
    : mg.wild === 'raider' ? `Awake${F.mawWoke != null ? ` since ${dateStr(F.mawWoke)}` : ''}, and burning the lands around the Maw.${(F.pact || []).length ? ` ${F.pact.length} realms have sworn the Pact of Wings to hunt it.` : ''}`
    : 'Asleep beneath the Heart of the Maw. For now.';
  const ocap = capOf('oruun');
  const binding = !F.covenant ? 'The Drowned Covenant of Oruun keeps its secrets.'
    : F.bindingEnded === 'done' ? 'Completed. Every dragon in Aurath was struck down.'
    : F.bindingEnded === 'broken' ? `Broken${F.bindingBy != null && S.realms[F.bindingBy] ? ` by ${esc(S.realms[F.bindingBy].short)}` : ''} at ${Math.floor(F.binding || 0)}%.`
    : F.bindingEnded === 'never' ? 'The Covenant fell before the rite could begin.'
    : `The circles of Oruun chant the rite: <b>${Math.floor(F.binding || 0)}%</b>${bar((F.binding || 0) / 100, 'violet')}<span class="dim">When it is done, every dragon in Aurath falls. Taking ${pname(ocap)} from Oruun breaks it.</span>`;
  const crown = F.crownFound != null ? `Found by ${esc(realmName(F.crownFound))}.` : `Lost in the ${g >= 0 ? pname(g) : 'Glassfields'}${g >= 0 && S.provinces[g].owner >= 0 ? `, which ${esc(realmName(S.provinces[g].owner))} holds` : ''}.`;
  const eggs = (S.eggs || []).length;
  let h = sec('The State of the Age', card('skull', 'Morghast, the Sleeper in the Maw', sleeper) + card('mage', 'The Second Binding', binding) + card('crown', 'The Wyrmcrown', crown)
    + card('dragon', 'The Last Dragons', `${livingDragons().length} alive in Aurath${eggs ? `, and ${eggs} egg${eggs > 1 ? 's' : ''} waiting to hatch` : ''}.`));
  const ch = (F.plot || []).slice().reverse();
  h += sec('Chapters', ch.length ? ch.map(c => `<div class="logline"><span class="d">${shortDate(c.d)}</span><b>${esc(c.t)}</b><div class="small">${esc(c.s)}</div></div>`).join('') : '<p class="muted">The story of this age has not yet begun.</p>');
  return h;
}

ACT.misOpen = id => { if (UI.modalOpen) closeModal(); setTimeout(() => missionsModal(id), UI.modalOpen ? 150 : 0); };
