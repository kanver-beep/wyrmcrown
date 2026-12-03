/* ------------------------------------------------------------ realm statuses
   Burdens (and a few blessings) a realm carries, which only its own missions change.
   r.status[key] is the stage (missing: none). A stage may have:
     rule          what it does, a line of text (or a function of the realm)
     docs / laws   the battle doctrines or laws of the wing the realm may choose (riders.js)
     sworn         a forced doctrine costs no loyalty
     mods          modifiers added to the realm's (rmod); loyal goes to its riders' loyalty
     yearly(r)     run on the first day of each year; monthly(r) on the first of each month
     battle(r, won) run when a battle ends with the ruler's dragon in it (co: the co-sovereign's too)
     succ(r, how)  take over the succession; return true when it did
     build(p, key) a reason a building may not be raised there, or nothing
     good          a blessing rather than a burden: shown green, without stage pips
     rides         the ruler is expected to ride a dragon (the AI sends a ruler who walks to the Rite and to the lairs)
     want(r)       how badly the burden wants a war, 0 to 1 and over (the AI grows warlike)
   lift lists the missions that ease it, in order (anyOrder: any order); alt those that lift it all
   at once; keep those that embrace it for good. */
const STATUSES = {
  /* ---------- Caldria */
  emberOath: { name: 'The Ember Oath', icon: 'fire', lift: ['oathCount', 'oathWithdraw'], alt: ['oathConquer'],
    desc: 'On the pyres of the Red Decade the riders of the Ember Throne swore that no Caldrian dragon would ever turn from a fight. The oath binds every rider who has flown since.',
    stages: [null,
      { short: 'Loosened', rule: 'Your riders may fight Bold or To the death, never Cautious.', docs: ['bold', 'reckless'] },
      { short: 'Sworn', rule: 'Your riders must fight To the death. They swore it, so they do not resent it.', docs: ['reckless'], sworn: true }] },
  openKindling: { name: 'The Open Kindling', icon: 'egg', lift: ['oldHouses', 'emberBlood'],
    desc: 'So many riders died in the Red Decade that the crown threw the Rite of Kindling open to every soul who would stand before a dragon. The great houses never forgave it, and the new riders owe the Throne nothing.',
    stages: [null,
      { short: 'Narrowing', rule: 'The law of the wing may be Any Worthy Soul or the Right of the Nobility, not yet Blood of the Crown.', laws: ['open', 'noble'] },
      { short: 'Imposed', rule: 'The law of the wing must stay Any Worthy Soul.', laws: ['open'] }] },

  /* ---------- Hrothmark */
  allthing: { name: `The Allthing's Law`, icon: 'political', lift: ['ragnasaga', 'sagacrown'], keep: ['allthing'],
    desc: 'The jarls of Hrothmark elect their High Jarl at the Allthing, and they elect only one who rides a dragon. A High Jarl who walks is a High Jarl on borrowed time.',
    walk: 'the jarls mutter that the High Jarl walks',
    stages: [null,
      { short: 'Blood before Votes', rides: true, rule: 'When the High Jarl dies, the heir takes the high seat if they ride a dragon; if not, the Allthing elects the best rider of the realm. A High Jarl who does not ride costs 1 stability a year, and in the third year the Allthing deposes them for that rider.', yearly: r => walkingRuler(r, 'allthing', true), succ: (r, how) => allthingElect(r, how, true) },
      { short: 'The Allthing Rules', rides: true, rule: 'When the High Jarl dies, the Allthing elects the best rider of the realm, heir or not. A High Jarl who does not ride costs 1 stability a year, and in the third year the Allthing deposes them.', yearly: r => walkingRuler(r, 'allthing', true), succ: (r, how) => allthingElect(r, how, false) },
      { short: 'Chosen by the Jarls', good: true, rides: true, rule: 'The Allthing elects the best rider when the High Jarl dies, and deposes a High Jarl who has walked for three years. But jarls fight for a Jarl they chose: +20% manpower, +1 Sword a month, riders +10 loyalty.', mods: { mp: 0.2, swordM: 1, loyal: 10 }, yearly: r => walkingRuler(r, 'allthing', true), succ: (r, how) => allthingElect(r, how, false) }] },
  hunger: { name: 'Hunger of the North', icon: 'skull', lift: ['hearth', 'brennhal'], anyOrder: true,
    desc: 'The north is poor, cold and very, very hungry. The jarls keep their halls full with plunder, and a High Jarl who brings none home soon hears about it.',
    stages: [null,
      { short: 'Lean', rule: 'Eight years without a war won for land or gold: −1 stability a year, and the riders lose 5 loyalty.', yearly: r => hungerYear(r, 8), want: r => sinceWin(r) / 8 },
      { short: 'Hungry', rule: 'Five years without a war won for land or gold: −1 stability a year, and the riders lose 5 loyalty.', yearly: r => hungerYear(r, 5), want: r => sinceWin(r) / 5 }] },

  /* ---------- Azhadi */
  livingSun: { name: 'The Living Sun', icon: 'prestige', lift: ['twosuns', 'sunpeace'],
    desc: 'The Sun-Sovereign is the sun made flesh. When the Sovereign wins, the desert sings; when the Sovereign is seen to fall back, every oasis wonders whether the sun is setting.',
    walk: 'a Sovereign without fire dims the sun',
    stages: [null,
      { short: 'Two Suns', co: true, rides: true, rule: `A battle lost with the Sovereign's or the co-sovereign's dragon in it: −1 stability and −8 prestige; won: +5 prestige. A Sovereign who does not ride costs 1 stability a year.`, battle: (r, won) => sunBattle(r, won, 1, 8), yearly: r => walkingRuler(r, 'livingSun') },
      { short: 'Noon', rides: true, rule: `A battle lost with the Sovereign's dragon in it: −2 stability and −15 prestige; won: +5 prestige. A Sovereign who does not ride costs 1 stability a year.`, battle: (r, won) => sunBattle(r, won, 2, 15), yearly: r => walkingRuler(r, 'livingSun') }] },

  /* ---------- Turvhal */
  stormRider: { name: 'Who Rides the Storm', icon: 'cav', lift: ['felt', 'khancity'], keep: ['forever'],
    desc: 'The clans of the Eastern Reach follow whoever rides the storm. A Khagan without a dragon is only a man on a horse, and a horde without a war soon finds one, often with its Khagan.',
    stages: [null,
      { short: 'Half-Settled', rides: true, rule: '+5% morale, +8% manpower. A Khagan who does not ride costs 1 stability a year; so does every year past the eighth without a war.', mods: { morale: 0.05, mp: 0.08 }, yearly: r => hordeYear(r, 8, false), want: r => peaceYears(r) / 8 },
      { short: 'The Horde', rides: true, rule: '+10% morale, +15% manpower. A Khagan who does not ride costs 1 stability a year and a clan may ride off (half the time a province revolts); in the third year a rider of the horde takes the Khagan\'s seat. Every year past the fourth without a war costs 1 stability.', mods: { morale: 0.1, mp: 0.15 }, yearly: r => hordeYear(r, 4, true), want: r => peaceYears(r) / 4 },
      { short: 'The Eternal Horde', good: true, rides: true, rule: '+20% morale, +25% manpower, +10% damage. A Khagan who does not ride costs 1 stability a year and a clan may ride off; in the third year a rider of the horde takes the seat. Every year past the third without a war costs 1 stability.', mods: { morale: 0.2, mp: 0.25, dmg: 0.1 }, yearly: r => hordeYear(r, 3, true), want: r => peaceYears(r) / 3 }] },

  /* ---------- Sylvaine */
  woodPact: { name: 'The Pact of the Wood', icon: 'terrain', alt: ['breakpact'], keep: ['groves'],
    desc: 'When the first Warden-Queen was crowned she promised the Greenwood that no axe of hers would fell it for gold. The druids remember the words exactly, and so, they say, does the wood.',
    stages: [null,
      { short: 'Sworn', rule: 'No mines or markets may be raised in forest or taiga provinces.', build: pactBuild },
      { short: 'Wardens of the Wood', good: true, rule: 'Still no mines or markets in forest or taiga provinces, but the wood fights for its wardens: +15% defence, +4 force limit, +10% wards, buildings 15% cheaper.', build: pactBuild, mods: { def: 0.15, fl: 4, ward: 0.1, build: 0.15 } }] },

  /* ---------- Ixalmor and the Coatl League */
  oldCoil: { name: 'The Coil Grows Old', icon: 'dragon', lift: ['heircoil', 'brood'],
    desc: 'Xochital the Jade Coil has outlived eleven Serpent-Princes. When she dies, and she will, the court will remember that its princes ruled because she let them.',
    stages: [null,
      { short: 'An Heir to the Coil', rule: 'Xochital may die of great age in any year (about one in thirty). If she dies, however she dies: −1 stability, −10 prestige, and a province revolts.', yearly: coilYear, coilDeath: { stab: 1, prestige: 10, revolts: 1 } },
      { short: 'Ancient', rule: 'Xochital may die of great age in any year (about one in thirty). If she dies, however she dies: −3 stability, −25 prestige, and three provinces revolt.', yearly: coilYear, coilDeath: { stab: 3, prestige: 25, revolts: 3 } }] },
  fenraTithe: { name: `The Marsh-Queen's Tithe`, icon: 'skull',
    desc: 'Fenra the Marsh-Queen leaves the villages of the Serpent Court alone and hunts in the League instead. She still takes her tithe.',
    stages: [null, { short: 'Paid', good: true, rule: 'Fenra spares your lands and hunts the Coatl League. Each year she takes a village: −1 development in one of your provinces. It ends when she dies.', yearly: fenraYear }] },
  serpentTribute: { name: 'Tribute to the Serpent Court', icon: 'gold',
    desc: 'The League pays the Serpent Court when it must, and rebels when it can.',
    stages: [null, { short: 'Paying', rule: r => `A quarter of your income goes to ${tributeTaker(r) ? tributeTaker(r).short : 'your overlord'} every month. Win a war against them to end it.`, monthly: tributeMonth, yearly: tributeRebel }] },
  leagueTribute: { name: `The League's Tribute`, icon: 'gold',
    desc: 'The merchant-priests of the League pay their tribute in jade and grain, and count every coin.',
    stages: [null, { short: 'Paid', good: true, rule: 'The Coatl League pays you a quarter of its income every month, until it wins a war against you.', monthly: r => { if (!S.realms.some(x => x.alive && x.tributeTo === r.id && x.status && x.status.serpentTribute)) delete r.status.leagueTribute; } }] },
};
const STATUS_START = {
  caldria: { emberOath: 2, openKindling: 2 },
  hrothmark: { allthing: 2, hunger: 2 },
  azhadi: { livingSun: 2 },
  turvhal: { stormRider: 2 },
  sylvaine: { woodPact: 1 },
  ixalmor: { oldCoil: 2 },
};

/* ------------------------------------------------------------ the basics */
const statusStage = (rid, k) => { const r = S.realms[rid]; return (r && r.status && r.status[k]) || 0; };
const realmStatuses = rid => { const r = S.realms[rid]; return r && r.status ? Object.keys(r.status).filter(k => STATUSES[k] && r.status[k] > 0) : []; };
const stageOf = (rid, k) => STATUSES[k].stages[statusStage(rid, k)] || null;
const statusRule = (rid, k) => { const s = stageOf(rid, k); return !s ? '' : typeof s.rule === 'function' ? s.rule(S.realms[rid]) : s.rule; };
// what the realm's statuses still allow: a list of doctrines ('docs') or laws ('laws'), or null for anything
function statusAllows(rid, kind) {
  let allow = null;
  for (const k of realmStatuses(rid)) { const s = stageOf(rid, k); if (s && s[kind]) allow = allow ? allow.filter(x => s[kind].includes(x)) : s[kind].slice(); }
  return allow;
}
// the status that forbids a doctrine or a law, if one does
function statusBlocking(rid, kind, v) {
  for (const k of realmStatuses(rid)) { const s = stageOf(rid, k); if (s && s[kind] && !s[kind].includes(v)) return { key: k, S: STATUSES[k], stage: s }; }
  return null;
}
// modifiers from the realm's statuses (rmod adds them); loyalty lines for its riders
function statusMod(rid, key) {
  let v = 0; for (const k of realmStatuses(rid)) { const s = stageOf(rid, k); if (s && s.mods && s.mods[key]) v += s.mods[key]; }
  return v;
}
const statusLoyal = rid => realmStatuses(rid).map(k => [STATUSES[k].name, (stageOf(rid, k).mods || {}).loyal || 0]).filter(x => x[1]);
// a reason a status forbids a building in a province, or null
function statusBuildBlock(rid, p, key) {
  for (const k of realmStatuses(rid)) { const s = stageOf(rid, k); const why = s && s.build && s.build(p, key); if (why) return why; }
  return null;
}
function lowerStatus(rid, k, to = null) {
  const r = S.realms[rid]; if (!r || !r.status || !r.status[k]) return false;
  r.status[k] = to == null ? r.status[k] - 1 : Math.min(r.status[k], to); const st = STATUSES[k];
  if (r.status[k] <= 0) { delete r.status[k]; log(`${r.short} is free of ${st.name}.`, rid === S.player ? 'good' : 'world', [rid]); }
  else log(`${st.name} weakens in ${r.short}: ${statusRule(rid, k)}`, rid === S.player ? 'good' : 'info', [rid]);
  return true;
}
// sets a status to a stage exactly (a mission that embraces it, a tribute imposed); 0 removes it
function setStatus(rid, k, n, quiet = false) {
  const r = S.realms[rid]; if (!r) return;
  r.status = r.status || {};
  if (n > 0) r.status[k] = n; else delete r.status[k];
  if (!quiet && n > 0) log(`${r.short}: ${STATUSES[k].name} — ${STATUSES[k].stages[n].short}. ${statusRule(rid, k)}`, rid === S.player ? 'good' : 'info', [rid]);
}
function initStatuses() {
  for (const r of S.realms) {
    r.lastWin = S.day; r.lastWar = S.day;
    const st = STATUS_START[r.key]; if (!st) continue;
    r.status = { ...st };
    const docs = statusAllows(r.id, 'docs'), laws = statusAllows(r.id, 'laws');
    if (docs) r.doctrine = docs[docs.length - 1];
    if (laws && !laws.includes(riderLaw(r))) { r.riderLaw = laws[0]; genCandidates(r.id); }
  }
}

/* ------------------------------------------------------------ hooks into the rest of the game */
// older saves: the five realms whose burdens came later take them up where their missions stand
function migrateStatuses() {
  for (const r of S.realms) {
    if (r.lastWin == null) r.lastWin = S.day;
    if (r.lastWar == null) r.lastWar = S.day;
    const st = STATUS_START[r.key]; if (!st || !r.alive || r.key === 'caldria') continue;
    r.status = r.status || {};
    const done = (r.mis && r.mis.done) || {};
    for (const k in st) {
      if (r.status[k] != null) continue;
      const S2 = STATUSES[k], all = [...(S2.lift || []), ...(S2.alt || []), ...(S2.keep || [])];
      if (all.some(id => done[id] != null)) continue; // a mission that changes it is already behind them
      r.status[k] = st[k];
    }
  }
}
function monthlyStatuses() {
  const m = dayToDate(S.day).m;
  for (const r of S.realms) {
    if (!r.alive) continue;
    if (inAnyWar(r.id)) r.lastWar = S.day;
    // how long each alliance has held (missions that ask for years of friendship)
    r.allySince = r.allySince || {};
    for (const k of Object.keys(r.allySince)) if (!isAlly(r.id, +k)) delete r.allySince[k];
    for (const a of r.allies) if (r.allySince[a] == null) r.allySince[a] = S.day;
    for (const k of realmStatuses(r.id)) {
      const s = stageOf(r.id, k); if (!s) continue;
      try { if (s.monthly) s.monthly(r); if (m === 0 && s.yearly && r.alive) s.yearly(r); } catch (e) { console.error('status', k, e); }
    }
  }
}
// succession (dragons.js): a status may choose the new ruler itself
function statusSucc(r, how) {
  for (const k of realmStatuses(r.id)) { const s = stageOf(r.id, k); if (s && s.succ && s.succ(r, how)) return true; }
  return false;
}
// end of a battle (military.js): realms whose ruler's dragon (or co-sovereign's) fought in it
function statusBattle(b, winner) {
  if (winner < 0) return;
  b.sides.forEach((s, i) => {
    const seen = new Set();
    for (const id of s.dragons) {
      const d = dragonById(id); if (!d || d.rider < 0 || seen.has(d.owner)) continue;
      const r = S.realms[d.owner]; if (!r || !r.status) continue;
      for (const k of realmStatuses(r.id)) {
        const st = stageOf(r.id, k); if (!st || !st.battle) continue;
        if (d.rider === r.ruler || (st.co && r.coRuler != null && d.rider === r.coRuler)) { seen.add(r.id); st.battle(r, i === winner); }
      }
    }
  });
}
// a dragon has died (dragons.js)
function statusDragonDied(d, owner) {
  const r = S.realms[owner]; if (!r || !r.status) return;
  if (d.key === 'xochital' && r.status.oldCoil) {
    const c = stageOf(r.id, 'oldCoil').coilDeath;
    r.stability = Math.max(-3, r.stability - c.stab); r.prestige = clamp(r.prestige - c.prestige, -100, 100);
    const n = revoltSome(r, c.revolts);
    delete r.status.oldCoil;
    log(`Xochital the Jade Coil is dead, and the Serpent Court remembers who truly ruled it. Stability −${c.stab}, prestige −${c.prestige}${n ? `, ${n} province${n > 1 ? 's' : ''} in revolt` : ''}.`, r.id === S.player ? 'bad' : 'world', [r.id]);
  }
  if (d.key === 'fenra') for (const x of S.realms) if (x.status && x.status.fenraTithe) { delete x.status.fenraTithe; log(`Fenra the Marsh-Queen is dead: ${x.short} owes her no more tithe.`, x.id === S.player ? 'good' : 'info', [x.id]); }
}
// peace (diplomacy.js): a tributary that beats its overlord is free
function statusPeace(winner, loser) {
  const w = S.realms[winner]; if (w && w.status && w.status.serpentTribute && w.tributeTo === loser) endTribute(w, `${w.short} wins its freedom: the tribute to ${S.realms[loser].short} is ended.`);
}

/* ------------------------------------------------------------ what the stages do */
// pick some of a realm's provinces (not the capital) and set them in revolt; how many it found
function revoltSome(r, n) {
  const ps = realmProvs(r.id).filter(p => p !== r.capital && S.provinces[p].controller === r.id && !S.provinces[p].revolt);
  let k = 0;
  while (k < n && ps.length) { const P = S.provinces[ps.splice(randi(0, ps.length - 1), 1)[0]]; startRevolt(P); k++; }
  return k;
}
const rulerRides = r => { const c = charById(r.ruler); return !!c && c.alive && c.dragon >= 0; };
const peaceYears = r => (S.day - (r.lastWar != null ? r.lastWar : S.day)) / DPY;
// yearly burdens wear stability down to −1 and no further on their own (lost battles and the Coil's death can go lower)
const BURDEN_FLOOR = -1;
function burden(r, n = 1) { if (r.stability <= BURDEN_FLOOR) return false; r.stability = Math.max(BURDEN_FLOOR, r.stability - n); return true; }
const sinceWin = r => (S.day - (r.lastWin != null ? r.lastWin : S.day)) / DPY;
// a ruler who does not ride: −1 stability a year; with depose, in the third such year the realm's best rider takes the throne
function walkingRuler(r, k, depose) {
  if (rulerRides(r)) { r.walkYrs = 0; return false; }
  r.walkYrs = (r.walkYrs || 0) + 1;
  if (depose && r.walkYrs >= 3 && deposeWalker(r)) return false;
  const hit = burden(r);
  log(`${r.short}: ${STATUSES[k].walk}${hit ? ' (−1 stability)' : ''}.`, r.id === S.player ? 'bad' : 'info', [r.id]);
  return true;
}
// a rider takes the throne (the Allthing's choice, or a challenge in the horde)
function crownRider(r, pick) {
  clearFief(pick); if (r.marshal === pick.id) r.marshal = -1;
  pick.role = 'ruler'; pick.rank = 'royal'; pick.title = rulerTitle(r, pick); pick.favors = []; pick.plot = 0;
  r.ruler = pick.id; r.coRuler = null; r.walkYrs = 0;
  const heir = charById(r.heir); if (!heir || !heir.alive || heir.id === pick.id) r.heir = newHeir(r).id;
}
const bestRider = r => realmRiders(r.id).filter(c => c.id !== r.ruler && !c.away).sort((a, b) => (b.skill + (b.id === r.heir ? 0.5 : 0) + loyalty(b) / 200) - (a.skill + (a.id === r.heir ? 0.5 : 0) + loyalty(a) / 200))[0];
function deposeWalker(r) {
  const pick = bestRider(r), old = charById(r.ruler); if (!pick || !old) return false;
  const horde = r.key === 'turvhal', was = charName(pick);
  old.alive = false; old.diedHow = horde ? `challenged and slain by ${was}` : 'deposed by the Allthing and sent into exile';
  clearFief(old); crownRider(r, pick);
  log(horde ? `The clans of ${r.short} will not follow a Khagan who walks. ${was} challenges ${charName(old)}, kills them and takes the Khagan's seat.`
    : `The Allthing of ${r.short} deposes ${charName(old)}, who has not ridden in three years, and raises ${was} to the high seat.`, r.id === S.player ? 'warn' : 'world', [r.id]);
  return true;
}
// Hrothmark: the Allthing elects the realm's most skilled rider; an heir who rides gets a little extra weight
function allthingElect(r, how, heirFirst) {
  const heir = charById(r.heir), heirRides = heir && heir.alive && heir.dragon >= 0;
  if (heirFirst && heirRides) return false;
  const rs = realmRiders(r.id).filter(c => c.id !== r.ruler);
  if (!rs.length) return false;
  const score = c => c.skill + (c.id === r.heir ? 0.5 : 0) + loyalty(c) / 200;
  const pick = rs.sort((a, b) => score(b) - score(a))[0];
  if (pick.id === r.heir) return false;
  const old = charById(r.ruler), was = charName(pick);
  crownRider(r, pick);
  log(`${old ? charName(old) : 'The High Jarl'} of ${r.short} has died (${how}). The Allthing passes over the heir and elects ${was}, who rides ${dragonById(pick.dragon).name}.`, r.id === S.player ? 'warn' : 'info', [r.id]);
  return true;
}
function hungerYear(r, n) {
  if (r.lastWin == null) r.lastWin = S.day;
  const yrs = (S.day - r.lastWin) / DPY; if (yrs < n) return;
  burden(r);
  for (const c of realmRiders(r.id)) if (c.id !== r.ruler) addFavor(c, 'Empty halls', -5, 12);
  log(`The halls of ${r.short} are empty: ${Math.floor(yrs)} years without plunder. Stability −1, riders −5 loyalty.`, r.id === S.player ? 'bad' : 'info', [r.id]);
}
function sunBattle(r, won, stab, pres) {
  if (won) { r.prestige = clamp(r.prestige + 5, -100, 100); return; }
  r.stability = Math.max(-3, r.stability - stab); r.prestige = clamp(r.prestige - pres, -100, 100);
  log(`The Sun was seen to fall back: ${r.short} loses ${stab} stability and ${pres} prestige.`, r.id === S.player ? 'bad' : 'info', [r.id]);
}
function hordeYear(r, peaceN, revolt) {
  if (rulerRides(r)) r.walkYrs = 0;
  else {
    r.walkYrs = (r.walkYrs || 0) + 1;
    if (!(revolt && r.walkYrs >= 3 && deposeWalker(r))) {
      const hit = burden(r), n = revolt && chance(0.5) ? revoltSome(r, 1) : 0;
      if (hit || n) log(`${r.short}: the clans will not follow a Khagan who does not ride (${[hit && '−1 stability', n && 'a clan rides off and a province revolts'].filter(Boolean).join(', ')}).`, r.id === S.player ? 'bad' : 'info', [r.id]);
    }
  }
  const py = peaceYears(r);
  if (py >= peaceN && burden(r)) log(`The horde of ${r.short} grows restless after ${Math.floor(py)} years without a war (−1 stability).`, r.id === S.player ? 'bad' : 'info', [r.id]);
}
// for the AI (ai.js): does a burden want the ruler on a dragon, or want a war
const statusRides = r => realmStatuses(r.id).some(k => stageOf(r.id, k).rides);
const statusWarWant = r => realmStatuses(r.id).reduce((m, k) => { const s = stageOf(r.id, k); return s.want ? Math.max(m, s.want(r)) : m; }, 0);
function pactBuild(p, key) { return (key === 'mine' || key === 'market') && ['forest', 'taiga'].includes(M.provs[p].terrain) ? 'The Pact of the Wood forbids it in the forest' : null; }
function coilYear(r) {
  const d = dragonByKey('xochital');
  if (d && d.state !== 'dead' && d.owner === r.id && chance(1 / 30)) dragonDies(d, null, 'dead of great age');
}
function fenraYear(r) {
  const f = dragonByKey('fenra');
  if (!f || f.state === 'dead' || f.owner !== WILD || f.spare !== r.id) { delete r.status.fenraTithe; log(`The Marsh-Queen's tithe is over: Fenra hunts for no one now.`, 'info', [r.id]); return; }
  const ps = realmProvs(r.id).filter(p => provDev(S.provinces[p]) > 4); if (!ps.length) return;
  const P = S.provinces[pick(ps)], k = ['tax', 'prod', 'mp'].sort((a, b) => P.dev[b] - P.dev[a])[0];
  P.dev[k] = Math.max(1, P.dev[k] - 1);
  log(`Fenra takes her tithe: a village in ${P.name} is gone (−1 development).`, r.id === S.player ? 'warn' : 'info', [r.id]);
}
const tributeTaker = r => (r.tributeTo != null && S.realms[r.tributeTo] && S.realms[r.tributeTo].alive ? S.realms[r.tributeTo] : null);
function tributeMonth(r) {
  const T = tributeTaker(r);
  if (!T) { endTribute(r, `${r.short} pays tribute to no one any more.`); return; }
  const L = r.ledger || calcLedger(r.id), amt = Math.max(0, L.income * 0.25);
  r.gold -= amt; T.gold += amt;
}
// a tributary AI rebels when its overlord is busy elsewhere and it has an army worth the name
function tributeRebel(r) {
  const T = tributeTaker(r); if (!T || isHuman(r.id) || inAnyWar(r.id)) return;
  if (inAnyWar(T.id) && realmRegs(r.id) > realmRegs(T.id) * 0.35 && chance(0.35)) {
    const w = declareWar(r.id, T.id, 'tribute');
    if (w) { w.name = `${r.adj} War of Freedom`; log(`${r.short} rebels against the tribute to ${T.short}!`, 'world', [r.id, T.id]); }
  }
}
function imposeTribute(r, payer) {
  if (!payer || !payer.alive) return;
  payer.tributeTo = r.id; setStatus(payer.id, 'serpentTribute', 1, true); setStatus(r.id, 'leagueTribute', 1, true);
  addOpinion(payer.id, r.id, -60, 'Tribute imposed', 0.5);
  log(`${payer.short} must pay a quarter of its income to ${r.short}.`, [r.id, payer.id].includes(S.player) ? 'warn' : 'world', [r.id, payer.id]);
}
function endTribute(payer, why) {
  const T = payer.tributeTo != null ? S.realms[payer.tributeTo] : null;
  if (payer.status) delete payer.status.serpentTribute; payer.tributeTo = null;
  if (T && T.status) delete T.status.leagueTribute;
  log(why, [payer.id, T && T.id].includes(S.player) ? 'warn' : 'info', [payer.id, T ? T.id : -1]);
}
// Fenra spares a realm that pays her, and hunts its rival instead (dragons.js reads d.spare and d.grudge)
function fenraPact(r) {
  const d = dragonByKey('fenra'); if (!d || d.state === 'dead' || d.owner !== WILD) return;
  d.spare = r.id; const c = rkey('coatl'); if (c && c.alive && c.id !== r.id) d.grudge = c.id;
  setStatus(r.id, 'fenraTithe', 1, true);
  log(`${r.short} pays the Marsh-Queen her tithe. Fenra will hunt elsewhere.`, r.id === S.player ? 'good' : 'info', [r.id]);
}
// a realm joins another by union: its lands, dragons and riders pass over; its armies disband
function unionRealms(win, lose) {
  const W = S.realms[win], L = S.realms[lose]; if (!W || !L || !L.alive) return;
  for (const p of realmProvs(lose)) {
    const P = S.provinces[p];
    Object.assign(P, { owner: win, controller: win, siege: null, recruit: [], build: null, home: win, revolt: null, rebels: 0 });
    P.ctrl = Math.max(40, Math.round(P.ctrl * 0.7));
  }
  for (const d of S.dragons) if (d.owner === lose && d.state !== 'dead') { detachFromArmy(d); d.owner = win; d.home = W.capital; }
  for (const c of S.chars) if (c.alive && c.realm === lose && c.dragon >= 0) { c.realm = win; c.role = 'rider'; c.favors = []; c.loyalty = 55; if (charRank(c) === 'royal') c.rank = 'noble'; }
  W.claims = W.claims.filter(p => S.provinces[p].owner !== win);
  log(`${L.name} joins ${W.name} by union. Its lands, dragons and riders pass to ${W.short}.`, 'world', [win, lose]);
  eliminateRealm(lose); ownershipChanged();
}
// Azhadi: the heir and their dragon leave for a friendly court, or beyond the edge of the map
function exileHeir(r, toKey) {
  const c = charById(r.heir); if (!c || !c.alive) return;
  const d = c.dragon >= 0 ? dragonById(c.dragon) : null, T = rkey(toKey);
  r.heir = newHeir(r).id; r.coRuler = null;
  if (T && T.alive && T.id !== r.id) {
    c.realm = T.id; c.role = 'rider'; c.favors = []; c.plot = 0; c.cd = {}; c.loyalty = 70;
    if (d) { detachFromArmy(d); d.training = null; d.owner = T.id; d.home = T.capital; const e = nearestEyrie(d); if (e >= 0) orderDragon(d, e, 'eyrie'); else orderDragon(d, T.capital, 'idle'); }
    log(`${charName(c)} goes into exile in ${T.short}${d ? ` with ${d.name}` : ''}. ${r.short} names a new heir.`, r.id === S.player ? 'warn' : 'world', [r.id, T.id]);
  } else {
    c.alive = false; c.diedHow = 'exile';
    if (d) { d.rider = -1; c.dragon = -1; goWild(d, 'flies into exile beyond the edge of the known world'); }
    log(`${charName(c)} leaves ${r.short} for exile beyond the known world. A new heir is named.`, r.id === S.player ? 'warn' : 'world', [r.id]);
  }
}

/* ------------------------------------------------------------ in the interface */
// a few words for tooltips: the status, its stage and how it changes
function statusTip(rid, k) {
  const st = STATUSES[k], n = statusStage(rid, k), s = st.stages[n], r = S.realms[rid], tree = treeOf(r);
  const line = (id, pre) => { const m = tree.byId[id]; if (!m) return ''; const ms = missionStatus(r, m); return `<div class="kv"><span>${pre}${esc(mtitle(m, r))}</span><span class="${ms === 'done' ? 'good' : ms === 'ready' ? 'warn' : 'dim'}">${{ done: '✔ fulfilled', ready: 'ready', locked: 'locked', lost: 'out of reach' }[ms] || 'open'}</span></div>`; };
  const part = (ids, label, num) => ((ids || []).length ? `<div class="small dim" style="margin-top:4px">${label}</div>${ids.map((id, i) => line(id, num ? `${i + 1}. ` : '')).join('')}` : '');
  const how = part(st.lift, st.anyOrder ? 'Eased a stage at a time by missions, in any order:' : 'Eased a stage at a time by missions:', !st.anyOrder) + part(st.alt, (st.lift || []).length ? 'Or lifted all at once by:' : 'Lifted by:') + part(st.keep, 'Or embraced for good by:');
  const stageTxt = s.good ? s.short : `Stage ${n} of ${st.stages.filter(x => x && !x.good).length}: ${s.short}`;
  const floor = s.yearly && k !== 'oldCoil' && k !== 'fenraTithe' && k !== 'serpentTribute' ? `<div class="small dim" style="margin-top:3px">Yearly burdens wear stability down to −1 and no lower on their own.</div>` : '';
  return `<h4>${st.name}</h4><div class="dim small">${stageTxt}</div><p style="margin:4px 0">${st.desc}</p><div class="${s.good ? 'good' : 'warn'}">${statusRule(rid, k)}</div>${floor}${how ? '<div class="sep"></div>' + how : ''}`;
}
// a status as a row (Court panel, Dragonriders window): icon, name, stage pips; a click opens its next mission
function statusRow(rid, k, rule = false) {
  const st = STATUSES[k], n = statusStage(rid, k), r = S.realms[rid], tree = treeOf(r), s = st.stages[n];
  const N = st.stages.filter(x => x && !x.good).length;
  const next = [...(st.lift || []), ...(st.alt || []), ...(st.keep || [])].map(id => tree.byId[id]).find(m => m && !['done', 'lost', 'locked'].includes(missionStatus(r, m)));
  const pips = s.good ? '' : Array.from({ length: N }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  return `<div class="st-row clickable${s.good ? ' good' : ''}" ${rid === S.player && next ? `data-act="misOpen:${next.id}"` : ''} data-tip="${esc(statusTip(rid, k))}">${icon(st.icon)}<span class="nm">${st.name}</span><span class="pips">${pips}</span><span class="sg">${s.short}</span>${rule ? `<div class="rl">${statusRule(rid, k)}</div>` : ''}</div>`;
}
