'use strict';
/* =====================================================================
   WYRMCROWN — computer-controlled realms
   ===================================================================== */

function lairKnown(p, rid) { return S.dragons.some(d => d.owner === WILD && d.lair === p && d.state !== 'dead' && d.known[rid]); }
function aiTick() {
  const dom = dayToDate(S.day).d - 1;
  for (const r of S.realms) {
    if (!r.alive || !r.ai) continue;
    if (r.id % 30 === dom) { try { aiMonthly(r); } catch (e) { console.error('aiMonthly', r.key, e); } }
  }
  for (const a of S.armies.slice()) {
    const r = S.realms[a.owner]; if (!r || !r.ai) continue;
    if ((a.id + S.day) % 4 === 0) { try { aiArmy(a); } catch (e) { console.error('aiArmy', e); } }
  }
  for (const d of S.dragons) {
    const r = S.realms[d.owner]; if (!r || !r.ai) continue;
    if ((d.id + S.day) % 5 === 0) { try { aiDragon(d); } catch (e) { console.error('aiDragon', e); } }
  }
}

function aiMonthly(r) {
  const weak = realmRegs(r.id) < forceLimit(r.id) * 0.5;
  if (weak) { aiRecruit(r); aiEconomy(r); } else { aiEconomy(r); aiRecruit(r); }
  aiCourt(r); aiDiplomacy(r); aiWar(r); aiPeace(r);
}

/* ------------------------------------------------------------ economy */
function threatLevel(rid) {
  let t = 0; const me = realmMilitary(rid) + 1;
  for (const n of neighborsOf(rid)) if (!isAlly(rid, n)) t = Math.max(t, realmMilitary(n) / me);
  return t;
}
function dragonThreat(rid) {
  let n = 0;
  for (const e of neighborsOf(rid).concat(enemiesOf(rid))) n += realmDragons(e).filter(d => d.rider >= 0).length * (atWar(rid, e) ? 2 : 1);
  for (const d of S.dragons) if (d.owner === WILD && d.wild === 'raider' && d.state !== 'dead') {
    const c = M.provs[S.realms[rid].capital], l = M.provs[d.lair]; if (Math.hypot(c.x - l.x, c.y - l.y) < 600) n += 1;
  }
  return n;
}
function aiEconomy(r) {
  const L = r.ledger || calcLedger(r.id);
  if (r.stability < 1 && r.crown >= stabilityCost(r.id)) raiseStability(r.id);
  aiControl(r); // enforce rule, harsh measures and charters where control slips (control.js)
  aiTech(r); // the tree of advances (tech.js)
  for (const [k, pt] of [['tax', 'crown'], ['prod', 'envoy'], ['mp', 'sword']]) {
    if (r[pt] > 420) { const ps = realmProvs(r.id).filter(p => S.provinces[p].ctrl >= 50 && !S.provinces[p].revolt); if (ps.length) { const best = ps.sort((a, b) => devCost(S.provinces[a], k) - devCost(S.provinces[b], k))[0]; develop(r.id, best, k); } }
  }
  const reserve = Math.max(60, L.expense * 4) + (inAnyWar(r.id) ? 120 : 0) + (realmRegs(r.id) < forceLimit(r.id) * 0.5 ? 150 : 0) + aiMisGold(r);
  if (r.gold < reserve + 60) return;
  const thr = threatLevel(r.id), dth = dragonThreat(r.id);
  let best = null, bs = 0;
  const cap = eyrieCapacity(r.id), need = realmDragons(r.id).length + (S.eggs || []).filter(e => e.owner === r.id).length;
  for (const p of realmProvs(r.id)) {
    const P = S.provinces[p]; if (P.build || P.controller !== r.id) continue;
    const border = M.provs[p].neighbors.some(q => S.provinces[q].owner !== r.id && S.provinces[q].owner >= 0);
    const isCap = p === r.capital;
    const cand = [];
    if (border || isCap) cand.push(['walls', (P.b.walls < 2 ? 2.2 : 0.6) * (0.6 + thr) * (provDev(P) / 10) * (r.pers.build + 0.4)]);
    cand.push(['wards', (dth > 0 ? dth * 0.9 : 0.05) * (isCap ? 2 : border ? 1.2 : 0.4) * (P.b.wards ? 0.5 : 1) * (provDev(P) / 12) * (0.5 + r.pers.mage)]);
    cand.push(['market', P.dev.prod * GOODS[P.good].v / 14]);
    cand.push(['temple', P.dev.tax / 5]);
    cand.push(['barracks', P.dev.mp / 6 * (0.4 + r.pers.aggr)]);
    if (!P.b.arcanum) cand.push(['arcanum', (realmProvs(r.id).some(q => S.provinces[q].b.arcanum) ? 0.4 : 3.2) * (0.5 + r.pers.mage) + (dth > 0 ? 0.8 + dth * 0.3 : 0)]);
    if (M.provs[p].emberglass) cand.push(['mine', 2.6]);
    if (need > cap) cand.push(['eyrie', isCap ? 4 : 1]);
    for (const [k, s] of cand) { if (s > bs && canBuild(r.id, p, k).ok) { bs = s; best = [p, k]; } }
  }
  if (best && bs > 0.4) startBuild(r.id, best[0], best[1]);
}
// gold kept back in peacetime for a mission that only lacks a fuller treasury (monthlyMissions sets r._misGold)
const aiMisGold = r => (inAnyWar(r.id) ? 0 : r._misGold || 0);
function aiRecruit(r) {
  const fl = forceLimit(r.id), regs = realmRegs(r.id), war = inAnyWar(r.id);
  const L = r.ledger || calcLedger(r.id);
  const target = Math.round(fl * (war ? 1.1 : 0.75 + r.pers.aggr * 0.15));
  const queued = realmProvs(r.id).reduce((m, p) => m + S.provinces[p].recruit.length, 0);
  const spots = realmProvs(r.id).filter(p => { const P = S.provinces[p]; return P.controller === r.id && P.ctrl >= CTRL.recruit && !P.revolt && !P.siege && !lairKnown(p, r.id); });
  if (!spots.length) return;
  spots.sort((a, b) => (b === r.capital ? 5 : 0) + provDev(S.provinces[b]) - ((a === r.capital ? 5 : 0) + provDev(S.provinces[a])));
  // shed troops when broke
  if (r.gold < 0 && L.total < 0) {
    const mine = S.armies.filter(a => a.owner === r.id && a.battle < 0);
    const merc = mine.find(a => a.regs.some(g => g.merc));
    if (merc) { merc.regs = merc.regs.filter(g => !g.merc); if (!merc.regs.length) destroyArmy(merc); }
    else if (!war && mine.length) { const a = mine.sort((x, y) => armyMen(x) - armyMen(y))[0]; if (a.regs.length > 2) a.regs.splice(0, Math.ceil(a.regs.length / 4)); else destroyArmy(a); }
    return;
  }
  let n = regs + queued, guard = 0;
  const cavShare = r.key === 'turvhal' ? 0.55 : 0.2;
  const floor = regs < fl * 0.5 ? 12 : 30 + aiMisGold(r);
  while (n < target && guard++ < 8 && r.gold > floor + Math.max(0, -L.total * 3) && r.manpower > 1500 && (L.total > -1 || (war && L.total > -L.income * 0.25))) {
    let t = chance(cavShare) ? 'cav' : 'inf';
    if (n > 8 && !S.armies.some(a => a.owner === r.id && a.regs.some(g => g.t === 'siege')) ) t = 'siege';
    if (!recruit(r.id, spots[guard % Math.min(3, spots.length)], t)) break;
    n++;
  }
  // mages against dragons
  const circles = realmMageCircles(r.id) + realmProvs(r.id).reduce((m, p) => m + S.provinces[p].recruit.filter(q => q.t === 'mage').length, 0);
  const want = Math.round(dragonThreat(r.id) * 3 * (0.5 + r.pers.mage) + r.pers.mage * 4);
  const arc = spots.filter(p => S.provinces[p].b.arcanum);
  let g2 = 0;
  while (circles + g2 < want && arc.length && g2 < 3 && r.aether > 14 && r.gold > 70 && L.total > 1.5) { if (!recruit(r.id, arc[g2 % arc.length], 'mage')) break; g2++; }
  if (war && r.gold > mercCost(r.id) * 2.5 && regs < fl * 0.6 && chance(0.4)) hireMercenaries(r.id);
}
function aiCourt(r) {
  genCandidates(r.id);
  // a realm whose burdens want its ruler on a dragon (statuses.js) sends a ruler who walks to the Rite, and to the lairs
  const walker = statusRides(r) && !rulerRides(r) ? charById(r.ruler) : null;
  for (const d of realmDragons(r.id)) {
    if (!canBond(r.id, d)) continue;
    if (d.key === 'calyx' && r.key === 'sael') continue;
    if (walker && kindlingPeople(r.id, d).includes(walker)) { if (chance(0.4)) attemptBond(r.id, d, walker.id); continue; }
    const cands = kindlingPeople(r.id, d).filter(c => c.id !== r.ruler && c.id !== r.heir);
    if (!cands.length || !chance(0.12)) continue;
    const c = cands.sort((a, b) => b.skill - a.skill)[0];
    attemptBond(r.id, d, c.id);
  }
  // unleash when losing
  for (const w of warsOf(r.id)) {
    if (warScore(w, r.id) > -20) continue;
    for (const d of realmDragons(r.id)) if (canUnleash(r.id, d) && chance(0.15)) {
      const foes = w.att.includes(r.id) ? w.def : w.att;
      const tgt = foes.flatMap(f => realmProvs(f)).sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]))[0];
      if (tgt != null) unleashDragon(r.id, d, tgt);
    }
  }
  // taming
  const wk = walker && walker.alive && walker.dragon < 0 && !walker.away && !(walker.hurtUntil > S.day) ? walker : null;
  if (wk ? r.gold > tamingCost() + 60 && chance(0.1) : r.gold > 320 + aiMisGold(r) && chance(0.03)) {
    const wild = S.dragons.filter(d => canTame(r.id, d)).sort((a, b) => tameChance(b, { skill: 3 }) - tameChance(a, { skill: 3 }))[0];
    const c = wk || r.candidates.map(charById).find(x => x && x.alive && x.dragon < 0 && !x.away && lawAllows(r, x));
    if (wild && c && tameChance(wild, c) > 0.2) startTaming(r.id, wild, c.id);
  }
  // in peacetime, riders drill their dragons in the eyrie (hard training for warlike realms)
  if (!inAnyWar(r.id)) for (const d of realmDragons(r.id)) {
    if (d.rider < 0 || d.training || dragonClass(d) === 'hatchling' || d.state === 'battle' || d.hp < dragonMaxHp(d) * 0.6) continue;
    if (d.state === 'eyrie' || d.state === 'idle') setTraining(d, r.pers.aggr > 0.6 && !d.injury ? 'hard' : 'light');
  }
}

/* ------------------------------------------------------------ diplomacy */
function aiWillJoin(al, friend, enemy, defensive) {
  const A = S.realms[al]; if (!A || !A.alive) return false;
  if (A.truces[enemy] > S.day && !defensive) return false;
  const op = opinion(al, friend);
  if (op < (defensive ? -20 : 25)) return false;
  if (warsOf(al).length >= 2) return false;
  return chance(defensive ? 0.88 : 0.55);
}
function aiAcceptAlliance(c, r) {
  const C = S.realms[c]; if (C.allies.length >= 3 || atWar(c, r)) return false;
  const op = opinion(c, r); if (op < 25) return false;
  const commonFoe = neighborsOf(c).some(n => neighborsOf(r).includes(n) && opinion(c, n) < -20 && opinion(r, n) < -20);
  return op > 60 || commonFoe || realmMilitary(r) > realmMilitary(c) * 1.2;
}
function aiAcceptAccess(owner, guest) { return opinion(owner, guest) > -15 && !enemiesOf(guest).some(e => isAlly(owner, e)); }
function aiDiplomacy(r) {
  // break hated alliances
  for (const a of r.allies.slice()) if (opinion(r.id, a) < -40 && !friendlySide(r.id, a)) breakAlliance(r.id, a);
  // seek allies if threatened
  if (r.allies.length < 2 && (threatLevel(r.id) > 1.2 || chance(0.1))) {
    const cands = S.realms.filter(c => c.alive && c.id !== r.id && !isAlly(r.id, c.id) && !atWar(r.id, c.id) && opinion(r.id, c.id) > 25);
    cands.sort((a, b) => opinion(r.id, b.id) - opinion(r.id, a.id));
    const c = cands[0];
    if (c) {
      if (isHuman(c.id)) {
        // envoys to the player come rarely: each realm asks at most once in two years, and no two offers within five months
        const lastAny = S.flags.allyOfferDay != null ? S.flags.allyOfferDay : -1e9, lastThis = r.allyOfferDay != null ? r.allyOfferDay : -1e9;
        if (S.day - lastThis > 720 && S.day - lastAny > 150 && chance(0.25)) { r.allyOfferDay = S.flags.allyOfferDay = S.day; offerAllianceToPlayer(r.id); }
      }
      else if (aiAcceptAlliance(c.id, r.id)) { formAlliance(r.id, c.id); log(`${r.short} and ${c.short} form an alliance.`, 'info', [r.id, c.id]); }
    }
  }
  // claims on weak neighbours
  if (r.envoy > 110 + aiSave(r, 'envoy') * 0.5 && r.pers.aggr > 0.35 && !inAnyWar(r.id)) {
    const n = neighborsOf(r.id).filter(x => !isAlly(r.id, x) && realmMilitary(x) < realmMilitary(r.id) * 0.9 && casusBelli(r.id, x).key === 'none').sort((a, b) => realmMilitary(a) - realmMilitary(b))[0];
    if (n != null) { const p = realmProvs(n).find(q => M.provs[q].neighbors.some(k => S.provinces[k].owner === r.id) && !r.claims.includes(q)); if (p != null) fabricateClaim(r.id, p); }
  }
  // court strong neighbours
  if (r.envoy > 180 + aiSave(r, 'envoy')) {
    const n = neighborsOf(r.id).filter(x => opinion(x, r.id) < 40 && realmMilitary(x) > realmMilitary(r.id)).sort((a, b) => realmMilitary(b) - realmMilitary(a))[0];
    if (n != null) improveRelations(r.id, n);
  }
}
function sideStrength(rid, vs) {
  let s = realmMilitary(rid);
  for (const a of S.realms[rid].allies) if (S.realms[a].alive && a !== vs && opinion(a, rid) > 0) s += realmMilitary(a) * 0.6;
  return s;
}
function aiWar(r) {
  const want = Math.min(1, statusWarWant(r)), hungry = want > 0.6; // a burden that wants a war (Hrothmark's hunger, Turvhal's horde)
  if (inAnyWar(r.id) || r.stability < (hungry ? -2 : 0) || r.warExh > 5 || S.day - START_DAY < 100) return;
  if (S.day - r.lastAttack < (hungry ? 300 : 540)) return;
  let best = null, bs = 0;
  for (const t of neighborsOf(r.id)) {
    const T = S.realms[t];
    if (!T.alive || isAlly(r.id, t) || r.truces[t] > S.day) continue;
    const my = sideStrength(r.id, t), their = sideStrength(t, r.id) + 1;
    const ratio = my / their; const op = opinion(r.id, t);
    if (ratio < 1.55 - r.pers.aggr * 0.45 - want * 0.45 || op > 15 + r.pers.aggr * 35 + want * 40) continue;
    const cb = casusBelli(r.id, t).key;
    if (cb === 'none' && !(r.pers.aggr > 0.6 || hungry || (r.pers.aggr >= 0.45 && ratio > 2.2))) continue;
    const s = ratio * (cb === 'none' ? 0.6 : 1.4) * (1 - op / 200) * (t === S.player ? 1.1 : 1);
    if (s > bs) { bs = s; best = [t, cb]; }
  }
  if (best && chance(0.08 + r.pers.aggr * 0.14 + want * 0.25)) declareWar(r.id, best[0], best[1]);
}
// a winner holds out for land while it can still take more: an army in the field, its own lands free, the war not yet old
function aiHoldsOut(rid, w, terms) {
  const r = S.realms[rid], age = S.day - w.start, ws = warScore(w, rid);
  if (age > 900 || r.warExh >= 8 || ws >= 95) return false;
  const mySide = w.att.includes(rid) ? w.att : w.def;
  if (S.provinces.some(P => mySide.includes(P.owner) && !mySide.includes(P.controller) && P.controller !== WILD && atWar(rid, P.controller))) return false;
  if (!S.armies.some(a => a.owner === rid && !a.retreat && armyMen(a) >= 3000)) return false;
  return !terms.provs.length || peaceTermsCost(w, terms) < Math.min(100, ws) * 0.6;
}
function aiPeace(r) {
  for (const w of S.wars.slice()) {
    if (w.aLead !== r.id && w.dLead !== r.id) continue;
    const age = S.day - w.start; if (age < 150) continue;
    if (w.lastOffer && S.day - w.lastOffer < 90) continue;
    const ws = warScore(w, r.id); const foe = w.aLead === r.id ? w.dLead : w.aLead;
    const mySide = w.att.includes(r.id) ? w.att : w.def, foeSide = mySide === w.att ? w.def : w.att;
    let terms = null;
    if (ws >= 22) {
      const occ = []; for (let p = 0; p < M.P; p++) { const P = S.provinces[p]; if (foeSide.includes(P.owner) && mySide.includes(P.controller)) occ.push(p); }
      occ.sort((a, b) => (M.provs[b].neighbors.some(q => S.provinces[q].owner === r.id) ? 10 : 0) + provDev(S.provinces[b]) - ((M.provs[a].neighbors.some(q => S.provinces[q].owner === r.id) ? 10 : 0) + provDev(S.provinces[a])));
      terms = { winner: r.id, provs: [], gold: 0 };
      for (const p of occ) { const t2 = { ...terms, provs: terms.provs.concat(p) }; if (peaceTermsCost(w, t2) <= ws) terms = t2; }
      if (!terms.provs.length) terms.gold = Math.round(Math.min(S.realms[foe].gold * 0.6, ws * 8));
      if (!terms.provs.length && terms.gold < 30) terms = null;
      if (terms && aiHoldsOut(r.id, w, terms)) terms = null;
    } else if (ws <= -35 && age > 260) {
      const occ = []; for (let p = 0; p < M.P; p++) { const P = S.provinces[p]; if (mySide.includes(P.owner) && foeSide.includes(P.controller)) occ.push(p); }
      terms = { winner: foe, provs: [], gold: 0 };
      for (const p of occ.sort((a, b) => provDev(S.provinces[a]) - provDev(S.provinces[b]))) { const t2 = { ...terms, provs: terms.provs.concat(p) }; if (peaceTermsCost(w, t2) <= -ws) terms = t2; }
      if (!terms.provs.length) terms.gold = Math.round(Math.max(0, r.gold) * 0.5);
    } else if (age > 900 && Math.abs(ws) < 18) terms = { winner: null, provs: [], gold: 0 };
    if (!terms) continue;
    w.lastOffer = S.day;
    if (isHuman(foe)) { offerPeaceToPlayer(w, r.id, terms); continue; }
    if (aiAcceptPeace(foe, w, terms)) makePeace(w, terms);
  }
}
function aiAcceptPeace(rid, w, terms) {
  const r = S.realms[rid]; const age = S.day - w.start;
  if (terms.winner === rid) return !aiHoldsOut(rid, w, terms);
  if (terms.winner == null) return warScore(w, rid) < 12 + r.warExh * 1.5 || age > 1800;
  const cost = peaceTermsCost(w, terms); const wsw = warScore(w, terms.winner);
  return cost <= wsw + (age > 1080 ? 10 : 0) + Math.min(15, r.warExh * 1.5);
}

/* ------------------------------------------------------------ armies */
function aiArmy(a) {
  if (a.battle >= 0 || a.retreat) return;
  const r = S.realms[a.owner];
  // merge idle stacks, into the largest
  const here = S.armies.filter(x => x !== a && x.owner === a.owner && x.prov === a.prov && x.next < 0 && x.battle < 0 && !x.retreat && !x.path.length);
  if (here.length && a.next < 0 && !a.path.length) { mergeArmies([a, ...here].sort((x, y) => armyMen(y) - armyMen(x))); if (!S.armies.includes(a)) return; }
  const enemies = enemiesOf(a.owner);
  if (!enemies.length) return aiPeaceArmy(a, r);
  if (a.ai && a.ai.until > S.day && (a.next >= 0 || a.path.length)) return;
  const P = S.provinces[a.prov];
  const foeCircles = enemies.reduce((m, e) => m + realmMageCircles(e), 0) / Math.max(1, enemies.length);
  const my = armyStrength(a, foeCircles);
  const myCircles = armyCount(a, 'mage') / 100;
  const sieging = !!(P.siege && P.siege.armies.includes(a.id) && atWar(a.owner, P.controller));
  // threats & targets
  let best = null, bs = 0, bestNear = false, danger = null, dangerS = 0;
  const ax = M.provs[a.prov].x, ay = M.provs[a.prov].y;
  for (const e of S.armies) {
    if (!enemies.includes(e.owner) || e.retreat) continue;
    const ep = e.next >= 0 ? e.next : e.prov; const dd = Math.hypot(M.provs[ep].x - ax, M.provs[ep].y - ay);
    if (dd > 650) continue;
    const es = S.armies.filter(x => x.prov === e.prov && friendlySide(x.owner, e.owner) && !x.retreat).reduce((m, x) => m + armyStrength(x, myCircles), 0);
    if (es > my * 1.25 && dd < 260 && es > dangerS) { danger = e; dangerS = es; }
    // worth the chase: a real army, one on our own soil, or one close at hand; not every levy that wanders past
    const onOurs = friendlySide(S.provinces[ep].owner, a.owner), near = dd < 150;
    if (my > es * 1.2 && (es > my * 0.3 || onOurs || near)) { const sc = (es + 1) / (dd / MARCH + 6) * (onOurs ? 1.5 : 1); if (sc > bs) { bs = sc; best = ep; bestNear = near || (onOurs && es > my * 0.3); } }
  }
  // enemy dragons hunting armies without mages
  if (danger && !(P.siege && P.siege.progress > 70)) {
    const friends = S.armies.filter(x => x !== a && x.owner === a.owner && !x.retreat && x.battle < 0);
    let tgt = r.capital;
    if (friends.length) { const f = friends.sort((x, y) => Math.hypot(M.provs[x.prov].x - ax, M.provs[x.prov].y - ay) - Math.hypot(M.provs[y.prov].x - ax, M.provs[y.prov].y - ay))[0]; tgt = f.prov; }
    else { const forts = realmProvs(a.owner).filter(p => S.provinces[p].b.walls >= 2 && S.provinces[p].controller === a.owner); if (forts.length) tgt = forts.sort((x, y) => Math.hypot(M.provs[x].x - ax, M.provs[x].y - ay) - Math.hypot(M.provs[y].x - ax, M.provs[y].y - ay))[0]; }
    if (tgt !== a.prov && orderMove(a, tgt)) { a.ai = { until: S.day + 12 }; return; }
  }
  // a siege under way is only broken off for a fight close at hand
  if (best != null && (!sieging || bestNear) && orderMove(a, best)) { a.ai = { until: S.day + 8 }; return; }
  if (sieging) return;
  // a small stack joins the main army rather than wander alone
  if (armyMen(a) < 2500) {
    const main = S.armies.filter(x => x !== a && x.owner === a.owner && !x.retreat && x.battle < 0 && armyMen(x) >= 2500)
      .sort((x, y) => Math.hypot(M.provs[x.prov].x - ax, M.provs[x.prov].y - ay) - Math.hypot(M.provs[y.prov].x - ax, M.provs[y.prov].y - ay))[0];
    if (main && main.prov !== a.prov && orderMove(a, main.prov)) { a.ai = { until: S.day + 10 }; return; }
    if (!main) { if (a.prov !== r.capital) orderMove(a, r.capital); a.ai = { until: S.day + 20 }; return; }
  }
  // standing in a hostile province: besiege it here
  if (a.next < 0 && atWar(a.owner, P.controller) && P.controller !== WILD && !M.provs[a.prov].waste && armyMen(a) >= 800 && !(lairKnown(a.prov, a.owner) && myCircles < 5)) { a.path = []; a.ai = { until: S.day + 10 }; return; }
  // keep marching on the target already chosen, while it is still worth taking
  const keep = a.ai && a.ai.tgt != null ? a.ai.tgt : -1;
  if (keep >= 0 && (a.next >= 0 || a.path.length) && atWar(a.owner, S.provinces[keep].controller)) { a.ai.until = S.day + 15; return; }
  // pick a siege target
  let tgt = -1, ts = Infinity;
  const own = new Set(realmProvs(a.owner));
  for (let p = 0; p < M.P; p++) {
    const Q = S.provinces[p]; if (M.provs[p].waste) continue;
    const hostile = atWar(a.owner, Q.controller) && Q.controller !== WILD; const ours = own.has(p) && (Q.controller !== a.owner || !!Q.revolt);
    if (!hostile && !ours) continue;
    if (lairKnown(p, a.owner) && myCircles < 5) continue;
    const d = Math.hypot(M.provs[p].x - ax, M.provs[p].y - ay); if (d > 900) continue;
    const besieged = Q.siege && Q.siege.armies.some(id => { const x = armyById(id); return x && x.owner === a.owner && x !== a; });
    const cost = (d / MARCH + 4) * (1 + Q.b.walls * 0.35) * (besieged ? 2.5 : 1) / (provDev(Q) + 6 + (ours ? 12 : 0) + (S.realms[Q.owner] && S.realms[Q.owner].capital === p ? 8 : 0)) * (1 + wardLevelAt(p) * (a.dragons.length ? 0.5 : 0));
    if (cost < ts) { const path = findPath(a.owner, a.prov, p, { speed: armySpeed(a) }); if (path) { ts = cost; tgt = p; } }
  }
  if (tgt >= 0 && tgt !== a.prov) { orderMove(a, tgt); a.ai = { until: S.day + 15, tgt }; }
}
function aiPeaceArmy(a, r) {
  // put down revolts, and stand guard where one is brewing
  if (armyMen(a) >= 2000) {
    const rv = aiRevoltTarget(a);
    if (rv >= 0) { if (a.prov !== rv && !(a.path.length && a.path[a.path.length - 1] === rv) && a.next !== rv) orderMove(a, rv); return; }
  }
  // hunt raiding wild dragons with mage-heavy stacks
  const circles = armyCount(a, 'mage') / 100;
  if (circles >= 5) {
    const raid = S.dragons.find(d => d.owner === WILD && d.state === 'raid' && S.provinces[d.prov].owner === a.owner);
    if (raid && a.prov !== raid.prov) { orderMove(a, raid.prov); return; }
  }
  if (a.next >= 0 || a.path.length) return;
  const P = S.provinces[a.prov];
  if (P.owner !== a.owner || !friendlySide(P.controller, a.owner)) { orderMove(a, r.capital); return; }
  // fresh levies march to join the main army, so the realm goes to war with one host and not a swarm
  if (armyMen(a) < 2500) {
    const main = S.armies.filter(x => x !== a && x.owner === a.owner && !x.retreat && x.next < 0 && !x.path.length && armyMen(x) >= 2500).sort((x, y) => armyMen(y) - armyMen(x))[0];
    if (main && main.prov !== a.prov && S.provinces[main.prov].owner === a.owner) { orderMove(a, main.prov); return; }
  }
  // station the main army on the most threatened border
  if (a.prov === r.capital && chance(0.1)) {
    const foes = neighborsOf(a.owner).filter(n => !isAlly(a.owner, n)).sort((x, y) => realmMilitary(y) - realmMilitary(x));
    if (foes.length) {
      const border = realmProvs(a.owner).filter(p => M.provs[p].neighbors.some(q => S.provinces[q].owner === foes[0]) && !lairKnown(p, a.owner));
      if (border.length) orderMove(a, border.sort((x, y) => S.provinces[y].b.walls - S.provinces[x].b.walls)[0]);
    }
  }
}

/* ------------------------------------------------------------ dragons */
function aiDragon(d) {
  if (d.state === 'dead' || d.rider < 0 || d.state === 'battle' || dragonClass(d) === 'hatchling') return;
  const r = S.realms[d.owner]; const hp = d.hp / dragonMaxHp(d);
  if (hp < 0.5) { if (d.state !== 'eyrie' && d.state !== 'returning') sendHome(d); return; }
  if (d.state === 'eyrie' && (hp < 0.85 || (d.injury && d.injury.might >= 0.2))) return;
  if (d.state === 'flying' || d.state === 'returning') return;
  const enemies = enemiesOf(d.owner);
  if (enemies.length) {
    let best = null, bs = 0;
    for (const e of S.armies) {
      if (!enemies.includes(e.owner) || e.retreat) continue;
      const ep = e.prov; const dd = Math.hypot(M.provs[ep].x - d.x, M.provs[ep].y - d.y); if (dd > 1000) continue;
      const circles = S.armies.filter(x => x.prov === ep && friendlySide(x.owner, e.owner)).reduce((m, x) => m + armyCount(x, 'mage') / 100, 0);
      const ward = wardStrength(ep, e.owner);
      const foeDr = S.dragons.filter(x => x.prov === ep && x.state !== 'dead' && friendlySide(x.owner, e.owner) && x.state !== 'eyrie').length;
      const danger = circles * 0.12 + ward * 1.2 + foeDr * 0.8;
      if (danger > 1.0 * (dragonMight(d) / 60)) continue;
      const sc = (armyMen(e) / 1000 + 2) * (1 - danger) / (dd / 300 + 1);
      if (sc > bs) { bs = sc; best = ep; }
    }
    if (best != null && best !== d.prov) { orderDragon(d, best, 'idle'); return; }
    if (best === d.prov) return;
    // support sieges
    const sieging = S.armies.find(a => a.owner === d.owner && S.provinces[a.prov].siege && S.provinces[a.prov].siege.armies.includes(a.id) && wardLevelAt(a.prov) <= 1);
    if (sieging && d.army !== sieging.id) { orderDragon(d, sieging.prov, 'attach', sieging.id); return; }
    // burn rich unwarded provinces
    if (r.pers.aggr > 0.45 && chance(0.4)) {
      const t = enemies.flatMap(e => realmProvs(e)).filter(p => wardLevelAt(p) === 0 && S.provinces[p].devastation < 60)
        .sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]))[0];
      if (t != null) { orderDragon(d, t, 'scorch'); return; }
    }
    return;
  }
  // peacetime: fight raiders in own lands, otherwise rest
  const raid = S.dragons.find(w => w.owner === WILD && (w.state === 'raid') && S.provinces[w.prov].owner === d.owner);
  if (raid && dragonMight(d) * hp > dragonMight(raid) * (raid.hp / dragonMaxHp(raid)) * 0.85) { orderDragon(d, raid.prov, 'hunt', raid.id); return; }
  if (d.training) return;
  if (d.state === 'idle' && d.prov !== d.home) { const e = nearestEyrie(d); if (e >= 0) orderDragon(d, e, 'eyrie'); }
}
