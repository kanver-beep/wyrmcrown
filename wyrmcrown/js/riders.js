'use strict';
/* =====================================================================
   WYRMCROWN — the dragonriders: the law of who may ride, riders' loyalty
   and the favours that keep it, plots and dragon-lord rebellions, training
   of riders and dragons, wounds, and the Dragonriders window
   ===================================================================== */

/* ------------------------------------------------------------ the law of the wing */
const RIDER_LAWS = {
  blood: { name: 'Blood of the Crown', short: 'Royal blood only', ranks: ['royal'], bond: 0, tame: 0, loyal: 10, risk: 0.5, pool: { royal: 2 },
    desc: 'Only the ruler, the heir and the royal kin may stand before a dragon. Few candidates and no choosing among them, but riders who are family seldom turn on the crown.' },
  noble: { name: 'Right of the Nobility', short: 'Nobles and royal kin', ranks: ['royal', 'noble'], bond: 0.06, tame: 0.04, loyal: 0, risk: 1, pool: { royal: 1, noble: 2 },
    desc: 'The lords and ladies of the realm may offer themselves to the dragons. A wider choice of candidates, but nobles on dragons have ambitions of their own.' },
  open: { name: 'Any Worthy Soul', short: 'Anyone', ranks: ['royal', 'noble', 'common'], bond: 0.14, tame: 0.08, loyal: -8, risk: 1.7, pool: { royal: 1, noble: 1, common: 2 },
    desc: 'Soldiers, shepherds and smiths\' daughters may face the dragons too. The dragons find the boldest wherever they were born, but a commoner on a dragon owes the crown very little.' },
};
const LAW_ORDER = ['blood', 'noble', 'open'];
const RANKS = { royal: { name: 'Royal kin', loyal: 25 }, noble: { name: 'Noble', loyal: 5 }, common: { name: 'Commoner', loyal: -10 } };
const REALM_LAW = { caldria: 'blood', isvald: 'blood', azhadi: 'blood', hrothmark: 'open', turvhal: 'open', saryk: 'open', brinehold: 'open', coatl: 'open' };
const LAW_CHANGE_COST = 80;       // Crown points
const LAW_CHANGE_YEARS = 10;
const COMMON_BYNAMES = ['Ashfoot', 'Ironhand', 'the Smith', 'the Shepherd', 'Stablehand', 'the Tanner', 'Longbow', 'the Ferrier', 'Saltcheek', 'Quickfire', 'the Miller', 'Scarbrow', 'Hearthkeeper', 'the Drover'];

const riderLaw = r => (r && (r.riderLaw || REALM_LAW[r.key])) || 'noble';
function charRank(c) {
  if (!c) return 'noble';
  if (c.rank) return c.rank;
  const r = S.realms[c.realm];
  if (r && (r.ruler === c.id || r.heir === c.id) || c.role === 'ruler' || c.role === 'heir') return 'royal';
  if (c.title === 'Prince' || c.title === 'Princess') return 'royal';
  return 'noble';
}
const lawAllows = (r, c) => RIDER_LAWS[riderLaw(r)].ranks.includes(charRank(c));
const lawBond = rid => (S.realms[rid] ? RIDER_LAWS[riderLaw(S.realms[rid])].bond : 0);
const lawTame = rid => (S.realms[rid] ? RIDER_LAWS[riderLaw(S.realms[rid])].tame : 0);

function newCandidate(r, rank) {
  const cu = CULTURES[r.culture];
  const T = { royal: ['Prince', 'Princess', 'Prince', 'Princess', 'Lord', 'Lady'], noble: ['Ser', 'Lady', 'Lord', 'Dame'], common: ['', '', 'Captain', 'Sergeant'] }[rank];
  const c = newChar(r.id, 'candidate', { title: pick(T), age: randi(16, 34), skill: rank === 'common' ? randi(1, 5) : randi(1, 4) });
  c.rank = rank;
  c.name = rank === 'royal' ? pick(cu.first) : rank === 'noble' ? pick(cu.first) + ' ' + pick(cu.last) : pick(cu.first) + ' ' + pick(COMMON_BYNAMES);
  r.candidates.push(c.id);
  return c;
}

function canChangeLaw(rid, k) {
  const r = S.realms[rid], cur = riderLaw(r);
  if (k === cur) return { ok: false, why: 'This is already the law.' };
  if (r.lawChanged != null && r.lawChanged + LAW_CHANGE_YEARS * DPY > S.day) return { ok: false, why: `The law was changed in ${shortDate(r.lawChanged)}. It can change again in ${shortDate(r.lawChanged + LAW_CHANGE_YEARS * DPY)}.` };
  if (r.crown < LAW_CHANGE_COST) return { ok: false, why: `Needs ${LAW_CHANGE_COST} Crown points.` };
  return { ok: true };
}
function changeRiderLaw(rid, k) {
  const r = S.realms[rid]; if (!canChangeLaw(rid, k).ok) return false;
  const old = riderLaw(r); r.riderLaw = k; r.crown -= LAW_CHANGE_COST; r.lawChanged = S.day;
  const wider = LAW_ORDER.indexOf(k) > LAW_ORDER.indexOf(old);
  for (const c of realmRiders(rid)) {
    if (c.id === r.ruler) continue;
    if (wider && charRank(c) !== 'common') addFavor(c, 'Dragons given to lesser blood', -8, 36);
    if (!wider && !lawAllows(r, c)) addFavor(c, 'Their right to ride is questioned', -20, 60);
  }
  if (wider) r.stability = Math.max(-3, r.stability - 1);
  genCandidates(rid);
  log(`${r.short} proclaims a new law of the wing: ${RIDER_LAWS[k].name}.`, rid === S.player ? 'good' : 'info', [rid]);
  return true;
}

/* ------------------------------------------------------------ loyalty */
const realmRiders = rid => S.chars.filter(c => c.alive && c.realm === rid && c.dragon >= 0 && (() => { const d = dragonById(c.dragon); return d && d.owner === rid && d.state !== 'dead'; })());
function addFavor(c, n, v, months) {
  c.favors = (c.favors || []).filter(f => f.n !== n && f.until > S.day);
  c.favors.push({ n, v, until: S.day + months * 30 });
}
const canPlot = (r, c) => c.id !== r.ruler && c.id !== r.heir;
function loyaltyParts(c) {
  const r = S.realms[c.realm]; if (!r) return [];
  if (c.id === r.ruler) return [['The crown itself', 100]];
  const P = [['Base', 40]];
  const rank = charRank(c); P.push([RANKS[rank].name, RANKS[rank].loyal]);
  const law = RIDER_LAWS[riderLaw(r)]; P.push([`Law: ${law.name}`, law.loyal]);
  const ru = charById(r.ruler);
  if (ru) { P.push(["The ruler's diplomacy", (ru.dip - 2) * 3]); if (ru.dragon >= 0) P.push(['The crown rides a dragon too', 8]); }
  P.push(['Prestige', Math.round(clamp(r.prestige, -100, 100) / 10)]);
  P.push(['Stability', r.stability * 4]);
  if (c.ambition) P.push([c.ambition > 0 ? 'Devoted by nature' : 'Ambitious by nature', c.ambition]);
  const d = dragonById(c.dragon);
  if (d && (dragonClass(d) === 'elder' || dragonClass(d) === 'ancient')) P.push(['Rides a great wyrm', -6]);
  if (c.skill >= 5) P.push(['Proud of their skill', -4]);
  if (r.warExh > 2) P.push(['War exhaustion', -Math.round(Math.min(12, r.warExh))]);
  if (r.gold < 0) P.push(['Stipends unpaid (debt)', -12]);
  if (c.fief != null && c.fief >= 0) P.push([`Holds ${S.provinces[c.fief].name} as a fief`, 20]);
  if (r.marshal === c.id) P.push(['Wing-Marshal of the realm', 15]);
  for (const f of c.favors || []) if (f.until > S.day) P.push([f.n, f.v]);
  return P.filter(p => p[1]);
}
const loyaltyTarget = c => clamp(loyaltyParts(c).reduce((s, p) => s + p[1], 0), 0, 100);
function loyalty(c) { if (c.loyalty == null) c.loyalty = loyaltyTarget(c); return c.loyalty; }
function loyaltyWord(v) { return v >= 70 ? ['Devoted', 'good'] : v >= 50 ? ['Loyal', 'good'] : v >= 30 ? ['Wavering', 'warn'] : ['Disloyal', 'bad']; }
function loyaltyColor(v) { return v >= 50 ? '#7ac050' : v >= 30 ? '#e0a030' : '#d04030'; }

// someone who has just bonded a dragon: a temperament of their own, and loyalty to begin with
function newRider(c) {
  if (c.ambition == null) c.ambition = randi(-12, 10);
  c.loyalty = loyaltyTarget(c);
  c.plot = 0;
}

/* ------------------------------------------------------------ favours */
const stipendCost = r => Math.max(40, Math.round(((r.ledger || calcLedger(r.id)).income || 0) * 2.5));
const bribeCost = r => Math.max(60, Math.round(((r.ledger || calcLedger(r.id)).income || 0) * 6));
const FAVORS = {
  stipend: { name: 'Stipend', tip: c => `Pay ${esc(c.name)} a generous stipend: +12 loyalty now and +10 for three years. Once a year.` },
  fief: { name: 'Grant a fief', tip: () => 'Give the rider a province of their own: +10 loyalty now and +20 for as long as they hold it. The fief yields 30% less to the crown, but its control rises by 10 under a dragon-lord. Revoking it later costs 25 loyalty and 15 more for five years.' },
  marshal: { name: 'Wing-Marshal', tip: () => 'Name the rider Wing-Marshal, first among your riders: +15 loyalty while they hold the title, and their dragon fights 10% harder. There is only one; the rider who loses the title takes it badly (−10 for three years). Costs 25 Crown points.' },
  marry: { name: 'Marry into the house', tip: () => 'Marry the rider into the royal family. They become royal kin: +25 loyalty instead of their rank\'s, for good. Costs 75 Envoy points.' },
  hostage: { name: 'Hold kin at court', tip: () => 'Bring the rider\'s family to court as honoured guests, and hostages. −8 loyalty at once, but +20 for five years. Costs 40 Sword points; once every five years.' },
};
function canFavor(rid, c, k) {
  const r = S.realms[rid];
  if (!c || !c.alive || c.realm !== rid || c.dragon < 0) return { ok: false, why: 'Not one of your riders.' };
  if (c.id === r.ruler) return { ok: false, why: 'The ruler needs no favours.' };
  const cd = (c.cd || {})[k] || 0;
  switch (k) {
    case 'stipend': if (cd > S.day) return { ok: false, why: `Paid already; again from ${shortDate(cd)}.` }; if (r.gold < stipendCost(r)) return { ok: false, why: `Needs ${stipendCost(r)} gold.` }; break;
    case 'fief': if (c.fief != null && c.fief >= 0) return { ok: true }; if (!fiefChoices(rid).length) return { ok: false, why: 'No province to spare: it must be yours, held, not the capital and not already a fief.' }; break;
    case 'marshal': if (r.marshal === c.id) return { ok: false, why: 'Already Wing-Marshal.' }; if (r.crown < 25) return { ok: false, why: 'Needs 25 Crown points.' }; break;
    case 'marry': if (charRank(c) === 'royal') return { ok: false, why: 'Already of royal blood.' }; if (r.envoy < 75) return { ok: false, why: 'Needs 75 Envoy points.' }; break;
    case 'hostage': if (cd > S.day) return { ok: false, why: `Their kin are already at court, until ${shortDate(cd)}.` }; if (r.sword < 40) return { ok: false, why: 'Needs 40 Sword points.' }; break;
  }
  return { ok: true };
}
function fiefChoices(rid) {
  const r = S.realms[rid];
  return realmProvs(rid).filter(p => p !== r.capital && S.provinces[p].controller === rid && !S.provinces[p].revolt && !(S.provinces[p].fief >= 0))
    .sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]));
}
function doFavor(rid, c, k, arg) {
  const r = S.realms[rid]; if (!canFavor(rid, c, k).ok) return false;
  c.cd = c.cd || {};
  const bump = v => { c.loyalty = clamp(loyalty(c) + v, 0, 100); };
  switch (k) {
    case 'stipend': r.gold -= stipendCost(r); bump(12); addFavor(c, 'Royal stipend', 10, 36); c.cd.stipend = S.day + DPY; break;
    case 'fief': {
      if (c.fief != null && c.fief >= 0) { revokeFief(c); break; }
      const p = arg != null ? +arg : fiefChoices(rid)[0]; const P = S.provinces[p];
      if (!P || P.owner !== rid || p === r.capital || P.fief >= 0) return false;
      P.fief = c.id; c.fief = p; bump(10);
      log(`${charName(c)} is granted ${P.name} as a fief.`, rid === S.player ? 'good' : 'info', [rid]);
      break;
    }
    case 'marshal': {
      const old = charById(r.marshal);
      if (old && old.alive && old.id !== c.id && old.realm === rid) addFavor(old, 'Passed over as Wing-Marshal', -10, 36);
      r.marshal = c.id; r.crown -= 25; bump(5);
      log(`${charName(c)} is named Wing-Marshal of ${r.short}.`, rid === S.player ? 'good' : 'info', [rid]);
      break;
    }
    case 'marry': r.envoy -= 75; c.rank = 'royal'; bump(10); log(`${charName(c)} marries into the royal house of ${r.short}.`, rid === S.player ? 'good' : 'info', [rid]); break;
    case 'hostage': r.sword -= 40; bump(-8); addFavor(c, 'Kin held at court', 20, 60); c.cd.hostage = S.day + 5 * DPY; break;
  }
  return true;
}
function revokeFief(c) {
  const P = S.provinces[c.fief]; if (P && P.fief === c.id) P.fief = -1;
  c.fief = -1; c.loyalty = clamp(loyalty(c) - 25, 0, 100); addFavor(c, 'Fief revoked', -15, 60);
}
function clearFief(c) { if (c && c.fief != null && c.fief >= 0) { const P = S.provinces[c.fief]; if (P && P.fief === c.id) P.fief = -1; c.fief = -1; } }

/* ------------------------------------------------------------ plots and rebellion */
function monthlyRiders() {
  for (const r of S.realms) if (r.alive) trainRealm(r);
  for (const P of S.provinces) if (P.fief >= 0) { const c = charById(P.fief); if (!c || !c.alive || c.realm !== P.owner || c.dragon < 0) { P.fief = -1; if (c) c.fief = -1; } }
  for (const c of S.chars.slice()) {
    if (!c.alive || c.dragon < 0) continue;
    const r = S.realms[c.realm]; if (!r || !r.alive) continue;
    const d = dragonById(c.dragon); if (!d || d.owner !== r.id) continue;
    if (c.id === r.ruler) { c.loyalty = 100; continue; }
    c.favors = (c.favors || []).filter(f => f.until > S.day);
    const t = loyaltyTarget(c), cur = loyalty(c), dl = t - cur;
    c.loyalty = clamp(cur + Math.sign(dl) * Math.min(Math.abs(dl), Math.abs(dl) > 20 ? 5 : 3), 0, 100);
    if (r.marshal != null && r.marshal >= 0 && !(charById(r.marshal) || {}).alive) r.marshal = -1;
    if (c.loyalty < 30 && canPlot(r, c)) plotCheck(r, c);
    else if (r.ai && c.loyalty < 45 && chance(0.35)) aiFavor(r, c);
  }
}
function plotCheck(r, c) {
  const p = (30 - c.loyalty) / 30 * 0.12 * RIDER_LAWS[riderLaw(r)].risk;
  if (!chance(p)) return;
  const d = dragonById(c.dragon); if (!d || d.battle >= 0) return;
  if (!c.plot || S.day - c.plot > 3 * DPY) {
    c.plot = S.day;
    if (r.id === S.player) plotModal(c);
    else aiPlot(r, c);
  } else riderRebels(r, c);
}
function arrestRider(r, c) {
  const d = dragonById(c.dragon);
  if (chance(0.3)) { log(`${charName(c)} escapes the guards sent to seize them, and takes to the sky on ${d ? d.name : 'their dragon'}!`, 'bad', [r.id]); riderRebels(r, c); return false; }
  if (charRank(c) === 'royal') r.stability = Math.max(-3, r.stability - 1);
  for (const o of realmRiders(r.id)) if (o.id !== c.id && o.id !== r.ruler) addFavor(o, 'A fellow rider was put to death', -8, 36);
  clearFief(c); if (r.marshal === c.id) r.marshal = -1;
  charDies(c, 'put to death for treason');
  return true;
}
function bribeRider(r, c) {
  const cost = bribeCost(r); if (r.gold < cost) return false;
  r.gold -= cost; c.loyalty = clamp(loyalty(c) + 30, 0, 100); addFavor(c, 'Bought off', 10, 36);
  return true;
}
function aiPlot(r, c) {
  if (r.gold > bribeCost(r) * 1.5) bribeRider(r, c);
  else if (chance(0.5)) arrestRider(r, c);
}
function aiFavor(r, c) {
  if (canFavor(r.id, c, 'stipend').ok && r.gold > stipendCost(r) * 3) doFavor(r.id, c, 'stipend');
  else if ((r.marshal == null || r.marshal < 0) && canFavor(r.id, c, 'marshal').ok) doFavor(r.id, c, 'marshal');
  else if (canFavor(r.id, c, 'hostage').ok && r.sword > 120) doFavor(r.id, c, 'hostage');
  else if (!(c.fief >= 0) && realmProvs(r.id).length >= 8 && canFavor(r.id, c, 'fief').ok) doFavor(r.id, c, 'fief');
}
// a dragon-lord turns on the crown: off to a rival crown with the dragon, or into the wilds as a renegade
function riderRebels(r, c) {
  const d = dragonById(c.dragon); if (!d || d.state === 'dead') return;
  if (d.battle >= 0) return; // not in the middle of a battle; the plot keeps
  detachFromArmy(d); d.training = null;
  if (r.marshal === c.id) r.marshal = -1;
  if (c.fief != null && c.fief >= 0) { const P = S.provinces[c.fief]; clearFief(c); if (P.owner === r.id && !P.revolt) startRevolt(P); }
  r.stability = Math.max(-3, r.stability - 1); r.prestige = clamp(r.prestige - 15, -100, 100);
  const hasEyrie = x => realmProvs(x).some(p => S.provinces[p].b.eyrie > 0);
  let foes = enemiesOf(r.id).filter(x => S.realms[x] && S.realms[x].alive && hasEyrie(x));
  if (!foes.length) foes = S.realms.filter(x => x.alive && x.id !== r.id && opinion(x.id, r.id) < -30 && hasEyrie(x.id)).map(x => x.id);
  let text;
  if (foes.length && chance(0.55)) {
    const f = pick(foes), F = S.realms[f];
    d.owner = f; c.realm = f; c.role = 'rider'; c.favors = []; c.plot = 0; c.cd = {}; c.loyalty = 60;
    if (charRank(c) === 'royal') c.rank = 'noble';
    S.realms.forEach((_, k) => { d.known[k] = true; });
    d.home = F.capital;
    const e = nearestEyrie(d); if (e >= 0) orderDragon(d, e, 'eyrie'); else orderDragon(d, F.capital, 'idle');
    F.prestige = clamp(F.prestige + 10, -100, 100);
    text = `Treason! ${charName(c)} flies ${d.name} to ${F.short} and offers rider and dragon to a new crown.`;
    log(text, 'world', [r.id, f]);
  } else {
    c.role = 'renegade';
    goWild(d, `is flown into the wilds by ${charName(c)}, who renounces ${r.short}`);
    c.dragon = -1; c.renegade = d.id; d.renegade = c.id; d.grudge = r.id; d.wild = 'raider'; d.raidTimer = randi(20, 60);
    text = `${charName(c)} renounces ${r.short} and turns renegade. ${d.name} will raid the lands of its old crown.`;
  }
  if (r.id === S.player) showModal({ title: 'A Dragon-Lord Rebels', art: 'fire', artDragon: d.key, html: `<p>${esc(text)}</p><p class="muted">Stability −1, prestige −15. A fief the rider held rises in revolt.</p>`, opts: [{ label: 'Curse their name', fn: () => {} }] });
}
function plotModal(c) {
  const r = S.realms[S.player], d = dragonById(c.dragon); if (!d) return;
  const cost = bribeCost(r);
  showModal({ title: 'Whispers of Treason', art: 'dragon', artDragon: d.key,
    html: `<p>Your spymaster brings word: <b>${esc(charName(c))}</b>, rider of ${esc(d.name)}, has been meeting with men who do not love the crown. Their loyalty stands at <b class="bad">${Math.round(c.loyalty)}</b>.</p><p class="muted">If nothing is done, the next whisper may be the rebellion itself.</p>`,
    opts: [
      { label: `Buy their loyalty back (${cost} gold)`, sub: '+30 loyalty now and +10 for three years.', disabled: r.gold < cost, fn: () => { if (bribeRider(r, c)) toast(`${charName(c)} accepts your gold, and your gratitude.`, 'good'); } },
      { label: 'Arrest them', sub: `They are put to death and ${d.name} loses its rider. Three in ten slip away and rebel at once. Your other riders take it badly (−8 for three years)${charRank(c) === 'royal' ? '; stability −1 for spilling royal blood' : ''}.`, cls: 'danger', fn: () => { const ok = arrestRider(r, c); toast(ok ? `${charName(c)} is seized and put to death.` : `${charName(c)} escapes!`, ok ? 'warn' : 'bad'); } },
      { label: 'Let it be', sub: 'Perhaps it is only talk. If they plot again within three years, they will rise.', fn: () => {} },
    ] });
}

/* ------------------------------------------------------------ training */
const TRAIN = {
  light: { name: 'Light drills', gain: 3, hurt: 0.02, cost: 1.5 },
  hard: { name: 'Hard training', gain: 6, hurt: 0.06, cost: 3 },
};
const SPAR_GAIN = 1.8, SPAR_HURT = 0.015;
const drillNeed = c => 30 + c.skill * 15;     // experience a rider needs for the next point of skill
const MAX_SKILL = 6;
function trainBlock(d) {
  if (d.rider < 0) return 'It has no rider.';
  if (dragonClass(d) === 'hatchling') return 'Too young to train.';
  const c = riderOf(d); if (c && c.hurtUntil > S.day) return `${c.name} is recovering from a fall until ${shortDate(c.hurtUntil)}.`;
  if (d.state !== 'eyrie') return 'Training happens in an eyrie.';
  if (d.hp < dragonMaxHp(d) * 0.5) return 'Too badly hurt to train.';
  if (d.injury && d.injury.might >= 0.2) return 'Its wound must heal first.';
  return '';
}
const trainCost = d => (d.training && TRAIN[d.training] ? TRAIN[d.training].cost : 0);
function sparPartner(d) { return realmDragons(d.owner).find(x => x !== d && x.training && x.prov === d.prov && !trainBlock(x)); }
function setTraining(d, mode) {
  if (!mode || !TRAIN[mode]) { d.training = null; return true; }
  if (d.rider < 0 || dragonClass(d) === 'hatchling') return false;
  if (d.state !== 'eyrie') {
    const e = nearestEyrie(d); if (e < 0) { if (d.owner === S.player) toast('You have no eyrie to train in.', 'warn'); return false; }
    orderDragon(d, e, 'eyrie');
  }
  d.training = mode;
  return true;
}
function trainRealm(r) {
  for (const d of realmDragons(r.id)) {
    if (!d.training) { if (d.drill > 0) d.drill = Math.max(0, d.drill - 0.4); continue; }
    if (trainBlock(d)) continue;
    const T = TRAIN[d.training] || TRAIN.light, partner = sparPartner(d);
    const g = T.gain * (partner ? SPAR_GAIN : 1);
    d.drill = Math.min(100, (d.drill || 0) + g * (1 - (d.drill || 0) / 125));
    const c = riderOf(d);
    if (c && c.skill < MAX_SKILL) {
      c.xp = (c.xp || 0) + g;
      if (c.xp >= drillNeed(c)) { c.xp -= drillNeed(c); c.skill++; log(`${charName(c)} masters a new manoeuvre on ${d.name}: rider skill ${c.skill}.`, r.id === S.player ? 'good' : 'info', [r.id]); }
    }
    if (chance(T.hurt + (partner ? SPAR_HURT : 0))) trainingAccident(r, d, partner);
  }
}
function trainingAccident(r, d, partner) {
  const c = riderOf(d), roll = RNG(), hard = d.training === 'hard';
  const tell = (t, k = 'warn') => log(t, r.id === S.player ? k : 'info', [r.id]);
  if (roll < 0.55 || !c) {
    d.hp = Math.max(1, d.hp - dragonMaxHp(d) * randf(0.12, 0.3));
    if (chance(0.45)) injureDragon(d, false, partner ? `sparring with ${partner.name}` : 'in training');
    else tell(`${d.name} is hurt ${partner ? `sparring with ${partner.name}` : 'in training'}.`);
    if (partner && chance(0.3)) partner.hp = Math.max(1, partner.hp - dragonMaxHp(partner) * randf(0.08, 0.2));
  } else {
    if (hard && chance(0.08)) { charDies(c, `killed in a fall from ${d.name} during training`); return; }
    c.hurtUntil = S.day + randi(30, 90);
    tell(`${charName(c)} falls from ${d.name} in training and is laid up until ${shortDate(c.hurtUntil)}.`);
    if (roll > 0.9) d.hp = Math.max(1, d.hp - dragonMaxHp(d) * randf(0.1, 0.2));
  }
}

/* ------------------------------------------------------------ wounds */
const INJURIES = [
  { name: 'Torn wing', might: 0.08, speed: 0.3 },
  { name: 'Shattered talons', might: 0.15, speed: 0 },
  { name: 'Scorched throat', might: 0.2, speed: 0 },
  { name: 'Pierced flank', might: 0.12, speed: 0.1 },
  { name: 'Clawed eye', might: 0.1, speed: 0 },
  { name: 'Cracked spine-plates', might: 0.1, speed: 0.15 },
];
function injureDragon(d, grievous, where) {
  if (!d || d.state === 'dead') return;
  const I = pick(INJURIES), k = grievous ? 2 : 1, days = grievous ? randi(150, 270) : randi(50, 110);
  const inj = { name: (grievous ? 'Grievous: ' : '') + I.name.toLowerCase(), might: I.might * k, speed: I.speed * k, left: days, total: days };
  if (d.injury && d.injury.might + d.injury.speed >= inj.might + inj.speed) { d.injury.left = Math.max(d.injury.left, days); d.injury.total = Math.max(d.injury.total, d.injury.left); }
  else d.injury = inj;
  if (d.owner >= 0) log(`${d.name} is wounded ${where}: ${d.injury.name} (${Math.round(d.injury.left / 30)} months to heal).`, d.owner === S.player ? 'bad' : 'info', [d.owner]);
}
// called daily: wounds close fastest in an eyrie
function healInjury(d) {
  const I = d.injury; if (!I) return;
  const own = d.owner >= 0 && S.provinces[d.prov] && S.provinces[d.prov].controller === d.owner;
  I.left -= d.state === 'eyrie' ? 1 : d.state === 'lair' ? 0.8 : (d.state === 'idle' || d.state === 'army') && own ? 0.5 : 0.25;
  if (I.left <= 0) { d.injury = null; if (d.owner === S.player) log(`${d.name}'s wound has healed.`, 'good', [S.player]); }
}
// a dragon that fought another dragon: up to half of the beaten die of it (about one in five of all who fight), the rest often carry a wound for months
function duelAftermath(d, b, lost, killer) {
  if (!d || d.state === 'dead') return false;
  const P = S.provinces[b.prov];
  const death = (lost ? 0.45 : 0.05) * (1 - (d.drill || 0) * 0.003) * (dragonClass(d) === 'ancient' ? 0.8 : 1);
  if (chance(death)) {
    dragonDies(d, killer, lost ? `torn from the sky above ${P.name}` : `dead of the wounds it took in the sky above ${P.name}`);
    scoreDragonKill(killer, d);
    return true;
  }
  if (chance(lost ? 0.65 : 0.35)) injureDragon(d, chance(lost ? 0.4 : 0.2), `in the sky above ${P.name}`);
  return false;
}

/* ------------------------------------------------------------ the Dragonriders window */
const ridersShown = () => UI.modalOpen && $('#modal').classList.contains('riders');
function ridersModal() {
  if (!S || UI.screen !== 'game') return;
  if (ridersShown()) return renderRiders();
  UI.ridTab = UI.ridTab || 'mine';
  showModal({ title: 'The Dragonriders', cls: 'riders', html: ridersHtml(), opts: [{ label: 'Close', fn: () => {} }], esc: 0, onOpen: drawModalPortraits });
}
function renderRiders() {
  if (!ridersShown()) return;
  const body = $('#modal .mbody'), sc = body.querySelector('.rd-scroll'), st = sc ? sc.scrollTop : 0;
  body.innerHTML = ridersHtml();
  const sc2 = body.querySelector('.rd-scroll'); if (sc2) sc2.scrollTop = st;
  drawModalPortraits($('#modal'));
}
function drawModalPortraits(m) { $$('canvas[data-dp]', m).forEach(c => { const d = dragonById(+c.dataset.dp); if (d) drawPortrait(c, d, false); }); }

function ridersHtml() {
  const r = S.realms[S.player], law = RIDER_LAWS[riderLaw(r)];
  const mine = realmDragons(r.id), riders = realmRiders(r.id).filter(c => c.id !== r.ruler);
  const avg = riders.length ? Math.round(riders.reduce((s, c) => s + loyalty(c), 0) / riders.length) : null;
  const tabs = [['mine', `Your Dragons & Riders (${mine.length})`], ['world', 'Dragons of Aurath'], ['law', 'The Law of the Wing']];
  let h = `<div class="rd-top"><div class="tabs">${tabs.map(([k, t]) => `<button class="btn sm ${UI.ridTab === k ? 'on' : ''}" data-act="ridTab:${k}">${t}</button>`).join('')}</div>
    <div class="rd-sum"><span>Law: <b class="gold">${law.name}</b></span>${avg != null ? `<span>Average loyalty <b style="color:${loyaltyColor(avg)}">${avg}</b></span>` : ''}<span>${icon('dragon')} ${livingDragons().length} dragons remain in Aurath</span></div></div>`;
  h += '<div class="rd-scroll">' + (UI.ridTab === 'world' ? ridersWorld() : UI.ridTab === 'law' ? ridersLaw() : ridersMine()) + '</div>';
  return h;
}

function ridersMine() {
  const r = S.realms[S.player];
  const mine = realmDragons(r.id).sort((a, b) => (b.rider >= 0) - (a.rider >= 0) || b.age - a.age);
  let h = '';
  if (!mine.length) h += '<p class="muted">You command no dragons. Tame a wild one, seize an eyrie, or find an egg.</p>';
  h += '<div class="rd-grid">' + mine.map(d => riderCard(d)).join('') + '</div>';
  // candidates
  const cands = r.candidates.map(charById).filter(c => c && c.alive);
  const kin = [charById(r.ruler), charById(r.heir)].filter(c => c && c.alive && c.dragon < 0);
  h += `<h3 class="rd-h">Candidates for the Kindling</h3><div class="small dim" style="margin-bottom:6px">Under <b>${RIDER_LAWS[riderLaw(r)].name}</b>, ${RIDER_LAWS[riderLaw(r)].short.toLowerCase()} may face a dragon. New candidates come forward every year. A candidate a dragon has refused once will not be offered to it again.</div>`;
  h += '<div class="rd-cands">' + kin.concat(cands).map(c => `<div class="rd-cand"><b>${esc(charName(c))}</b><span class="tag">${c.id === r.ruler ? 'Ruler' : c.id === r.heir ? 'Heir' : RANKS[charRank(c)].name}</span><span class="small dim">age ${c.age} · skill <b>${c.skill}</b>${c.away ? ' · <i>away taming</i>' : ''}${c.hurtUntil > S.day ? ' · <i>hurt</i>' : ''}${(c.refusedBy || []).length ? ` · refused by ${c.refusedBy.map(id => esc((dragonById(id) || {}).name || '?')).join(', ')}` : ''}</span></div>`).join('') + '</div>';
  return h;
}
function riderCard(d) {
  const r = S.realms[S.player], c = riderOf(d), mh = dragonMaxHp(d);
  let h = `<div class="rd-card"><div class="row"><canvas class="portrait clickable" data-act="ridGo:${d.id}" data-dp="${d.id}" width="144" height="104" style="width:84px;height:61px"></canvas>
    <div style="flex:1;min-width:0"><div class="row sp"><b class="rd-name clickable" data-act="ridGo:${d.id}">${esc(d.name)} <i class="small" style="color:#c8b898">${esc(d.epithet)}</i></b><span class="small dim">${dragonClassName(d)}, ${d.age} yrs · ${TEMPERS[d.temper].name}</span></div>
    <div class="small dim">${dragonStateText(d)} · might <b>${Math.round(dragonMight(d) * (d.rider >= 0 ? riderMult(d) : 1))}</b></div>
    <div class="row" style="gap:6px"><span class="small" style="width:52px">Health</span><div style="flex:1">${bar(d.hp / mh, 'hp')}</div><span class="small num">${Math.round(d.hp / mh * 100)}%</span></div>
    <div class="row" style="gap:6px" data-tip="<h4>Drill</h4>Training makes a dragon fight harder (up to +20% might at 100) and makes it likelier to survive a fight with another dragon (up to 30% less likely to die). It slips away slowly when the dragon does not train."><span class="small" style="width:52px">Drill</span><div style="flex:1">${bar((d.drill || 0) / 100, 'gold')}</div><span class="small num">${Math.round(d.drill || 0)}</span></div></div></div>`;
  if (d.injury) h += `<div class="small bad" style="margin-top:4px">✚ ${esc(cap1(d.injury.name))}: −${Math.round(d.injury.might * 100)}% might${d.injury.speed ? `, −${Math.round(d.injury.speed * 100)}% speed` : ''} · heals in about ${Math.max(1, Math.round(d.injury.left / 30))} months <span class="dim">(fastest in an eyrie)</span></div>`;
  if (d.rider < 0) {
    if (dragonClass(d) === 'hatchling') h += '<div class="small dim" style="margin-top:6px">A hatchling: too young to bond. It grows up at 15.</div>';
    else h += `<div class="btnrow"><span class="small warn">Unbonded.</span><button class="btn sm primary" data-act="ridBond:${d.id}" ${canBond(S.player, d) ? '' : 'disabled'} data-tip="${esc(kindlingTip(d))}">Rite of Kindling (${RITE_COST} gold)…</button></div>`;
    return h + '</div>';
  }
  // training
  const block = trainBlock(d), partner = d.training && sparPartner(d);
  const tmode = (k, label) => `<button class="btn sm ${(d.training || '') === k ? 'on' : ''}" data-act="ridTrain:${d.id}:${k || 'off'}" data-tip="${esc(trainTip(k))}">${label}</button>`;
  h += `<div class="rd-sub"><div class="row sp"><b class="small">Training</b><span class="small dim">${d.training ? (block ? `<span class="warn">paused: ${esc(block)}</span>` : partner ? `sparring with <b>${esc(partner.name)}</b> (×${SPAR_GAIN} progress)` : 'alone: train two dragons in one eyrie for faster progress') : 'resting'}</span></div>
    <div class="tabs" style="margin:4px 0 0">${tmode('', 'Rest')}${tmode('light', `Light drills · ${TRAIN.light.cost}g/mo`)}${tmode('hard', `Hard training · ${TRAIN.hard.cost}g/mo`)}</div></div>`;
  // rider
  const isRuler = c.id === r.ruler, L = loyalty(c), T = loyaltyTarget(c), [lw, lc] = loyaltyWord(L);
  h += `<div class="rd-sub"><div class="row sp"><span><b>${esc(charName(c))}</b> <span class="tag">${isRuler ? 'Ruler' : c.id === r.heir ? 'Heir' : RANKS[charRank(c)].name}</span>${r.marshal === c.id ? ' <span class="tag gold">Wing-Marshal</span>' : ''}${c.fief >= 0 ? ` <span class="tag">Fief: ${esc(S.provinces[c.fief].name)}</span>` : ''}</span><span class="small dim">age ${c.age}${c.hurtUntil > S.day ? ' · <span class="warn">hurt</span>' : ''}</span></div>
    <div class="row" style="gap:6px" data-tip="<h4>Rider skill ${c.skill} of ${MAX_SKILL}</h4>Each point makes the dragon fight 6% harder. Training earns experience toward the next point."><span class="small" style="width:52px">Skill ${c.skill}</span><div style="flex:1">${bar(c.skill >= MAX_SKILL ? 1 : (c.xp || 0) / drillNeed(c), 'violet')}</div><span class="small num">${c.skill >= MAX_SKILL ? 'max' : Math.round(c.xp || 0) + '/' + drillNeed(c)}</span></div>`;
  if (!isRuler) {
    h += `<div class="row" style="gap:6px" data-tipf="loyal:${c.id}"><span class="small" style="width:52px">Loyalty</span><div class="cbar" style="flex:1"><i style="width:${L}%;background:${loyaltyColor(L)}"></i><b style="left:${T}%"></b><u style="left:30%"></u></div><span class="small num ${lc}">${Math.round(L)} ${lw}</span><span class="small dim">ⓘ</span></div>`;
    const fb = k => { const v = canFavor(S.player, c, k); const label = k === 'stipend' ? `Stipend (${stipendCost(r)}g)` : k === 'fief' ? (c.fief >= 0 ? 'Revoke fief' : 'Grant a fief…') : FAVORS[k].name; return `<button class="btn sm ${k === 'fief' && c.fief >= 0 ? 'danger' : ''}" data-act="ridFavor:${c.id}:${k}" ${v.ok ? '' : 'disabled'} data-tip="<h4>${FAVORS[k].name}</h4>${esc(FAVORS[k].tip(c))}${v.ok ? '' : `<div class=bad>${esc(v.why)}</div>`}">${label}</button>`; };
    h += `<div class="btnrow" style="margin-top:4px">${['stipend', 'fief', 'marshal', 'marry', 'hostage'].map(fb).join('')}</div>`;
  } else h += '<div class="small dim">Your ruler rides this dragon. The crown does not plot against itself.</div>';
  return h + '</div></div>';
}
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
function trainTip(k) {
  if (!k) return '<h4>Rest</h4>No training. Drill slips away slowly (−0.4 a month).';
  const T = TRAIN[k];
  return `<h4>${T.name}</h4>+${T.gain} drill a month (×${SPAR_GAIN} with a sparring partner in the same eyrie), and experience for the rider. ${Math.round(T.hurt * 100)}% chance of an accident each month (+${Math.round(SPAR_HURT * 100)}% when sparring): the dragon may be hurt or wounded, or the rider may fall${k === 'hard' ? ', and sometimes die' : ''}. Costs ${T.cost} gold a month. The dragon flies to the nearest eyrie and trains there until it is given another order.`;
}
function kindlingTip(d) {
  return `<h4>The Rite of Kindling</h4>Offer a candidate to ${d.name}. If it accepts, a rider is born. Most refused candidates walk away scarred; about ${Math.round((KINDLING_DEATH[d.temper] || 0.07) * 100)}% burn. After a refusal the dragon will not sit for another rite for ${RITE_REST} days. ${RITE_COST} gold.${(d.riteCd || 0) > S.day ? ` <span class=bad>It will not sit again until ${shortDate(d.riteCd)}.</span>` : ''}`;
}

function ridersWorld() {
  const all = livingDragons().filter(d => d.owner !== WILD || d.known[S.player]);
  const unknown = livingDragons().length - all.length;
  const row = d => {
    const c = riderOf(d), own = d.owner === S.player, mh = dragonMaxHp(d);
    const owner = d.owner === WILD ? `<span class="bad">Wild${d.renegade != null && (charById(d.renegade) || {}).alive ? ' · renegade' : ''}</span>` : `${herImg(d.owner, 18, 21)} ${esc(realmName(d.owner))}`;
    return `<tr class="${own ? 'me' : ''}"><td><span class="clickable" data-act="ridGo:${d.id}"><b>${esc(d.name)}</b> <i class="dim">${esc(d.epithet)}</i></span></td><td>${owner}</td><td>${dragonClassName(d)}, ${d.age}</td><td>${TEMPERS[d.temper].name}</td>
      <td class="num">${Math.round(dragonMight(d) * (d.rider >= 0 ? riderMult(d) : 1))}</td><td style="min-width:80px">${bar(d.hp / mh, 'hp')}</td><td class="small">${d.injury ? `<span class="bad">${esc(cap1(d.injury.name))}</span>` : '—'}</td><td class="num">${Math.round(d.drill || 0)}</td>
      <td>${c ? `${esc(charName(c))} <span class="small dim">(${c.id === S.realms[d.owner].ruler ? 'ruler' : RANKS[charRank(c)].name.toLowerCase()}, skill ${c.skill})</span>` : d.owner === WILD ? '—' : '<span class="warn">unbonded</span>'}</td>
      <td class="num">${own && c && c.id !== S.realms[S.player].ruler ? `<span style="color:${loyaltyColor(loyalty(c))}">${Math.round(loyalty(c))}</span>` : '—'}</td><td class="small dim">${dragonStateText(d)}</td></tr>`;
  };
  const groups = [['Your dragons', all.filter(d => d.owner === S.player)], ['Dragons of other realms', all.filter(d => d.owner >= 0 && d.owner !== S.player).sort((a, b) => a.owner - b.owner || b.age - a.age)], ['Wild dragons', all.filter(d => d.owner === WILD)]];
  let h = '<table class="rd-table"><thead><tr><th>Dragon</th><th>Realm</th><th>Age</th><th>Temper</th><th>Might</th><th>Health</th><th>Wound</th><th>Drill</th><th>Rider</th><th>Loyalty</th><th>Doing</th></tr></thead><tbody>';
  for (const [t, list] of groups) if (list.length) h += `<tr class="grp"><td colspan="11">${t} (${list.length})</td></tr>` + list.map(row).join('');
  h += '</tbody></table>';
  if (unknown) h += `<p class="small dim">${unknown} more dragon${unknown > 1 ? 's' : ''} hide in lairs no one has found.</p>`;
  const eggs = (S.eggs || []).length, dead = S.dragons.filter(d => d.state === 'dead');
  if (eggs) h += `<p class="small">${icon('egg')} ${eggs} egg${eggs > 1 ? 's' : ''} in the warmth.</p>`;
  if (dead.length) h += `<h3 class="rd-h">The Fallen (${dead.length})</h3><div class="rd-cands">${dead.map(d => `<div class="rd-cand">${icon('skull')}<b>${esc(d.name)}</b><span class="small dim">${esc(d.diedHow || 'dead')}, ${shortDate(d.diedDay || S.day)}</span></div>`).join('')}</div>`;
  return h;
}

function ridersLaw() {
  const r = S.realms[S.player], cur = riderLaw(r);
  let h = '<p class="small" style="margin-top:0">Who may stand before a dragon in the Rite of Kindling, or walk into a wild dragon\'s lair? A narrow law gives few candidates but loyal riders; a wide one finds the dragons more willing riders, who owe the crown less. The ruler and the heir may always ride.</p><div class="rd-laws">';
  for (const k of LAW_ORDER) {
    const L = RIDER_LAWS[k], v = canChangeLaw(r.id, k);
    h += `<div class="rd-law ${k === cur ? 'on' : ''}"><h3>${L.name}</h3><div class="small dim">${L.short}</div><p class="small">${L.desc}</p>
      <div class="kv"><span>Candidates each year</span><span>${Object.entries(L.pool).map(([rk, n]) => `${n} ${RANKS[rk].name.toLowerCase()}`).join(', ')}</span></div>
      <div class="kv"><span>Chance in the Kindling</span><span class="${L.bond ? 'good' : ''}">${L.bond ? '+' + Math.round(L.bond * 100) + '%' : '—'}</span></div>
      <div class="kv"><span>Chance to tame</span><span class="${L.tame ? 'good' : ''}">${L.tame ? '+' + Math.round(L.tame * 100) + '%' : '—'}</span></div>
      <div class="kv"><span>Riders' loyalty</span><span class="${L.loyal > 0 ? 'good' : L.loyal < 0 ? 'bad' : ''}">${L.loyal ? signed(L.loyal, 0) : '—'}</span></div>
      <div class="kv"><span>Risk that a disloyal rider rises</span><span class="${L.risk > 1 ? 'bad' : L.risk < 1 ? 'good' : ''}">×${L.risk}</span></div>
      <div class="btnrow">${k === cur ? '<span class="gold">✔ The law of your realm</span>' : `<button class="btn sm primary" data-act="ridLaw:${k}" ${v.ok ? '' : 'disabled'} data-tip="${esc(`<h4>Proclaim ${L.name}</h4>Costs ${LAW_CHANGE_COST} Crown points; the law can then not change for ${LAW_CHANGE_YEARS} years. ${LAW_ORDER.indexOf(k) > LAW_ORDER.indexOf(cur) ? 'Widening the law angers the nobility: stability −1, and royal and noble riders −8 loyalty for three years.' : 'Riders the new law excludes keep their dragons, but take it badly: −20 loyalty for five years.'}`)}${v.ok ? '' : `<div class=bad>${esc(v.why)}</div>`}">Proclaim (${LAW_CHANGE_COST} Crown)</button>`}</div></div>`;
  }
  h += '</div>';
  h += `<h3 class="rd-h">How loyalty works</h3><p class="small">Every rider but the ruler has a loyalty from 0 to 100 that drifts each month toward a target made of their rank, the law, the ruler's diplomacy, prestige, stability, war exhaustion and debt, their own nature, and the favours you grant them (hover a rider's loyalty to see it all). Below 30 a rider may start to plot: you are warned once, and can buy them back, arrest them or let it be. A rider who plots again within three years rebels: they fly their dragon to a rival crown, or turn renegade and raid your lands. Their fief, if they had one, rises in revolt.</p>`;
  return h;
}

/* ------------------------------------------------------------ actions */
ACT.riders = () => ridersModal();
ACT.ridTab = k => { UI.ridTab = k; renderRiders(); };
ACT.ridGo = id => { const d = dragonById(+id); if (!d) return; closeModal(); ACT.selDragon(d.id, 'go'); };
ACT.ridBond = id => { const d = dragonById(+id); if (d) swapModal(() => bondModal(d)); };
ACT.ridTrain = (id, k) => { const d = dragonById(+id); if (!d || d.owner !== S.player) return; setTraining(d, k === 'off' ? null : k); renderRiders(); };
ACT.dTrain = (id, k) => { const d = dragonById(+id); if (!d || d.owner !== S.player) return; if (setTraining(d, k === 'off' ? null : k) && k !== 'off') toast(`${d.name} begins ${TRAIN[k].name.toLowerCase()}.`, 'good'); };
ACT.ridLaw = k => { if (changeRiderLaw(S.player, k)) renderRiders(); };
ACT.ridFavor = (cid, k) => {
  const c = charById(+cid); if (!c) return;
  if (k === 'fief' && !(c.fief >= 0)) {
    const opts = fiefChoices(S.player).slice(0, 8);
    swapModal(() => showModal({ title: `A Fief for ${c.name}`, html: '<p>Which province will the rider hold? It yields 30% less to the crown while it is a fief, and its control rises by 10 under a dragon-lord.</p>',
      opts: opts.map(p => ({ label: `${S.provinces[p].name}`, sub: `Development ${provDev(S.provinces[p])}, control ${Math.round(S.provinces[p].ctrl)}`, fn: () => { doFavor(S.player, c, 'fief', p); setTimeout(ridersModal, 150); } })).concat([{ label: 'Not now', fn: () => setTimeout(ridersModal, 150) }]) }));
    return;
  }
  if (doFavor(S.player, c, k)) renderRiders();
};
TIPS.loyal = cid => {
  const c = charById(+cid); if (!c) return '';
  const parts = loyaltyParts(c), T = loyaltyTarget(c);
  return `<h4>Loyalty of ${esc(charName(c))}: ${Math.round(loyalty(c))}</h4>Drifts each month toward <b>${Math.round(T)}</b>:${parts.map(([n, v]) => `<div class="kv"><span>${esc(n)}</span><span class="${v >= 0 ? 'good' : 'bad'}">${signed(v, 0)}</span></div>`).join('')}<div class="sep"></div><span class="dim">Below 30 a rider may plot; the mark on the bar is the target, the notch is 30.</span>`;
};
