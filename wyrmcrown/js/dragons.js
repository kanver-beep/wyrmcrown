'use strict';
/* =====================================================================
   WYRMCROWN — dragons: flight, orders, wild behaviour, bonding, taming,
   eggs — and the court (riders, rulers, succession)
   ===================================================================== */

const MAX_DRAGONS = 30;
const RITE_COST = 50;
// a refused candidate usually walks out of the fire scarred but alive; a wild dragon is far less forgiving
const KINDLING_DEATH = { calm: 0.05, cunning: 0.07, proud: 0.07, savage: 0.1 };
const TAMING_DEATH = { calm: 0.5, cunning: 0.55, proud: 0.55, savage: 0.6 };
const RITE_REST = 60; // days before a dragon that refused a candidate will sit for another rite

function setDragonPos(d, p) { const pr = M.provs[p]; d.prov = p; d.x = pr.x; d.y = pr.y; }
function detachFromArmy(d) {
  if (d.army >= 0) { const a = armyById(d.army); if (a) a.dragons = a.dragons.filter(x => x !== d.id); d.army = -1; }
}
function canCommand(d, rid) { return d.owner === rid && d.rider >= 0 && d.state !== 'dead' && d.state !== 'battle' && d.state !== 'egg' && dragonClass(d) !== 'hatchling'; }

function orderDragon(d, p, type, target) {
  if (d.state === 'battle' || d.state === 'dead') return false;
  detachFromArmy(d);
  if (type !== 'eyrie') d.training = null; // any other order takes it out of training
  d.order = { type, target: target != null ? target : -1 };
  if (p === d.prov && d.state !== 'flying' && d.state !== 'returning') { dragonArrive(d); return true; }
  d.dest = p; d.state = type === 'eyrie' || type === 'home' ? 'returning' : 'flying';
  return true;
}
function nearestEyrie(d) {
  let best = -1, bd = 1e9;
  for (const p of realmProvs(d.owner)) { const P = S.provinces[p]; if (P.b.eyrie > 0 && P.controller === d.owner) { const q = Math.hypot(M.provs[p].x - d.x, M.provs[p].y - d.y); if (q < bd) { bd = q; best = p; } } }
  return best;
}
function sendHome(d) {
  if (d.owner === WILD) { orderDragon(d, d.lair, 'home'); return; }
  const e = nearestEyrie(d);
  if (e >= 0) orderDragon(d, e, 'eyrie');
  else orderDragon(d, S.realms[d.owner].capital, 'idle');
}
function dragonFlee(d) {
  d.battle = -1; detachFromArmy(d);
  if (d.state === 'battle') d.state = 'idle';
  const who = d.owner === WILD ? `${d.name} ${d.epithet}` : `${S.realms[d.owner].adj} dragon ${d.name}`;
  log(`${who} is wounded and flees!`, d.owner === S.player ? 'bad' : 'info', [d.owner, ...S.battles.flatMap(b => b.sides.flatMap(s => s.realms))]);
  if (d.roused) { d.roused = false; d.state = 'eyrie'; return; }
  if (d.owner === WILD) { d.raidTimer = randi(90, 200); d.avoid = d.prov; d.raidLeft = 0; }
  sendHome(d);
}

function dragonArrive(d) {
  const p = d.dest >= 0 ? d.dest : d.prov; setDragonPos(d, p); d.dest = -1;
  const o = d.order || { type: 'idle' }; const P = S.provinces[p];
  switch (o.type) {
    case 'scorch':
      if (atWar(d.owner, P.controller)) { d.state = 'scorch'; log(`${d.name} descends on ${P.name} in a storm of fire!`, 'war', [d.owner, P.owner]); }
      else { d.state = 'idle'; if (isHuman(d.owner)) log(`${d.name} will not burn ${P.name}: you are not at war with its holder.`, 'warn', [S.player]); }
      break;
    case 'siege': d.state = atWar(d.owner, P.controller) ? 'siege' : 'idle'; break;
    case 'hunt': {
      const w = dragonById(o.target);
      if (w && w.state !== 'dead' && w.prov === p && w.owner === WILD) { if (w.state === 'lair') w.state = 'idle'; d.state = 'hunt'; w.known[d.owner] = true; log(`${d.name} challenges ${w.name} ${w.epithet} at its lair!`, 'war', [d.owner]); }
      else d.state = 'idle';
      break;
    }
    case 'attach': {
      const a = armyById(o.target);
      if (a && a.owner === d.owner) {
        if (a.prov === p && a.battle < 0) { d.state = 'army'; d.army = a.id; if (!a.dragons.includes(d.id)) a.dragons.push(d.id); }
        else if (a.battle >= 0 && a.prov === p) { d.state = 'idle'; }
        else { const tp = a.next >= 0 ? a.next : a.prov; d.dest = tp; d.state = 'flying'; return; }
      } else d.state = 'idle';
      break;
    }
    case 'eyrie': d.state = P.b.eyrie > 0 && P.controller === d.owner ? 'eyrie' : 'idle'; break;
    case 'home': d.state = 'lair'; d.prov = d.lair; break;
    case 'raid': d.state = 'raid'; d.raidLeft = randi(5, 12) + (d.key === 'morghast' ? 6 : 0);
      log(`${d.name} ${d.epithet} falls upon ${P.name}!`, 'war', [P.owner, ...M.provs[p].neighbors.map(q => S.provinces[q].owner)]);
      d.known[P.owner] = true; break;
    case 'loosed': d.state = 'raid'; d.raidLeft = randi(10, 18); d.loosed = true; log(`The unridden ${d.name} is loosed upon ${P.name}!`, 'war', [d.owner, P.owner]); break;
    default: d.state = 'idle';
  }
  if (d.state !== 'flying') d.order = d.state === 'hunt' ? o : null;
}

function dailyDragons() {
  for (const d of S.dragons) {
    if (d.state === 'dead') continue;
    d.px = d.x; d.py = d.y;
    const mh = dragonMaxHp(d);
    switch (d.state) {
      case 'eyrie': d.hp = Math.min(mh, d.hp + mh * 0.009 * (d.training ? 0.5 : 1) * (d.injury ? 0.6 : 1) * (1 + rmod(d.owner, 'heal'))); break;
      case 'lair': d.hp = Math.min(mh, d.hp + mh * 0.005); wildLairTick(d); break;
      case 'idle': {
        const P = S.provinces[d.prov];
        if (d.owner !== WILD && P.controller === d.owner) d.hp = Math.min(mh, d.hp + mh * 0.002);
        if (d.owner === WILD) { d.idleDays = (d.idleDays || 0) + 1; if (d.idleDays > 2 && !hostileAt(d.prov, WILD)) { d.idleDays = 0; if (d.prov === d.lair) d.state = 'lair'; else orderDragon(d, d.lair, 'home'); } }
        break;
      }
      case 'flying': case 'returning': {
        const tp = M.provs[d.dest]; if (!tp) { d.state = 'idle'; break; }
        let sp = dragonSpeed(d) * (d.hp < mh * 0.4 ? 0.7 : 1);
        const dx = tp.x - d.x, dy = tp.y - d.y, l = Math.hypot(dx, dy);
        if (l <= sp) { d.x = tp.x; d.y = tp.y; dragonArrive(d); }
        else { d.x += dx / l * sp; d.y += dy / l * sp; const q = provAt(d.x, d.y); if (q >= 0) d.prov = q; }
        break;
      }
      case 'army': {
        const a = armyById(d.army);
        if (!a) { d.army = -1; d.state = 'idle'; break; }
        d.prov = a.prov; const pr = M.provs[a.prov]; d.x = pr.x; d.y = pr.y;
        if (friendlySide(S.provinces[a.prov].controller, d.owner)) d.hp = Math.min(mh, d.hp + mh * 0.0015);
        break;
      }
      case 'scorch': scorchTick(d, false); break;
      case 'raid': scorchTick(d, true); if (--d.raidLeft <= 0 && d.state === 'raid') endRaid(d); break;
      case 'siege': { const P = S.provinces[d.prov]; if (!atWar(d.owner, P.controller)) d.state = 'idle'; break; }
      case 'hunt': { const w = dragonById(d.order && d.order.target); if (!w || w.state === 'dead' || w.prov !== d.prov) { d.state = 'idle'; d.order = null; } break; }
    }
    if (d.injury && d.state !== 'dead') healInjury(d);
    if (d.hp <= 0 && d.state !== 'dead') dragonDies(d, -1, 'dead of its wounds');
  }
  for (const P of S.provinces) if (P.burning > 0) P.burning--;
  // taming expeditions
  for (const ex of (S.expeditions || []).slice()) { if (--ex.days <= 0) resolveTaming(ex); }
}

function scorchTick(d, wild) {
  const P = S.provinces[d.prov], p = d.prov;
  if (!wild && !atWar(d.owner, P.controller)) { d.state = 'idle'; return; }
  if (M.provs[p].waste) { if (wild) endRaid(d); else d.state = 'idle'; return; }
  const ws = wardStrength(p, P.controller), wl = wardLevelAt(p);
  P.burning = 2;
  P.devastation = Math.min(100, P.devastation + 7 * (1 - ws));
  P.garrison = Math.max(0, P.garrison * (1 - 0.06 * (1 - ws)));
  if (chance(0.07 * (1 - ws))) { const k = ['tax', 'prod', 'mp'].sort((a, b) => P.dev[b] - P.dev[a])[0]; if (P.dev[k] > 1) P.dev[k]--; }
  const vr = S.realms[P.owner]; if (vr) { vr.manpower = Math.max(0, vr.manpower - 60 * (1 - ws)); vr.warExh += 0.05; }
  if (wl > 0) {
    d.hp -= 9 * wl * (1 + rmod(P.controller, 'ward')); if (Math.random() < 0.35) R_bolt(p, d);
    if (d.hp <= 0) { dragonDies(d, P.controller, `brought down by the ward-spires of ${P.name}`); scoreDragonKill(P.controller, d); return; }
    if (d.hp < dragonMaxHp(d) * (doctrineOf(d.owner).flee + 0.05)) { dragonFlee(d); return; }
  }
  if (!wild && P.owner >= 0) { addDread(d.owner, P.owner, 0.5, p); }
  if (P.devastation >= 100 && !wild) { d.state = 'idle'; if (isHuman(d.owner)) log(`${P.name} is ash. ${d.name} circles, waiting.`, 'info', [S.player]); }
}
function endRaid(d) {
  if (d.loosed) {
    d.loosed = false;
    if (chance(0.62) && nearestEyrie(d) >= 0) { log(`${d.name} returns, sated, to its eyrie.`, 'info', [d.owner]); sendHome(d); }
    else goWild(d, 'refuses to return and flies off into the wilds');
    return;
  }
  d.raidTimer = randi(70, 220) * (d.key === 'morghast' ? 0.6 : 1);
  orderDragon(d, d.lair, 'home');
}
function goWild(d, why) {
  const prevOwner = d.owner;
  detachFromArmy(d);
  if (d.rider >= 0) { const c = charById(d.rider); if (c) c.dragon = -1; d.rider = -1; }
  d.owner = WILD; d.wild = chance(0.5) ? 'raider' : 'hidden'; d.raidTimer = randi(60, 160);
  // new lair in nearby high ground
  let best = d.prov, bs = -1;
  for (let p = 0; p < M.P; p++) {
    const pr = M.provs[p]; if (pr.waste) continue;
    const dd = Math.hypot(pr.x - d.x, pr.y - d.y); if (dd > 450) continue;
    const s = (pr.terrain === 'mountains' ? 3 : pr.terrain === 'hills' ? 2 : pr.terrain === 'forest' || pr.terrain === 'taiga' ? 1.4 : 0.5) + Math.random();
    if (s > bs) { bs = s; best = p; }
  }
  d.lair = best; d.known = {}; d.known[prevOwner] = true; d.rumor = {};
  orderDragon(d, best, 'home');
  log(`${d.name} ${why}.`, 'world', [prevOwner]);
}

function wildLairTick(d) {
  if (d.owner !== WILD) { d.state = 'eyrie'; return; }
  // armies that march into the lair may find it; those who come knowingly wake it
  const here = S.armies.filter(a => a.prov === d.prov && !a.retreat && a.arrivedAt === d.prov && a.battle < 0);
  for (const a of here) if (!d.known[a.owner] && chance(0.04)) { d.known[a.owner] = true; log(`Scouts of the ${a.name} find the lair of a dragon in ${S.provinces[d.prov].name}!`, 'warn', [a.owner]); }
  const intr = here.find(a => d.known[a.owner] && armyMen(a) >= 1000);
  if (intr) {
    d.state = 'idle'; d.idleDays = 0; d.known[intr.owner] = true;
    log(`${d.name} ${d.epithet} erupts from its lair in ${S.provinces[d.prov].name}!`, 'war', [intr.owner]);
    return;
  }
  if (d.wild === 'raider' && dragonClass(d) !== 'hatchling') {
    if (--d.raidTimer <= 0 && d.hp > dragonMaxHp(d) * 0.7) {
      const lp = M.provs[d.lair]; let best = -1, bs = 0;
      const range = d.key === 'morghast' ? 720 : d.grudge != null ? 700 : 520;
      for (let p = 0; p < M.P; p++) {
        const pr = M.provs[p]; if (pr.waste || p === d.lair || p === d.avoid) continue;
        const dd = Math.hypot(pr.x - lp.x, pr.y - lp.y); if (dd > range) continue;
        const P = S.provinces[p]; if (d.spare != null && P.owner === d.spare) continue; // a realm that pays it tithe
        const s = (provDev(P) + 3) * (1 - wardStrength(p) * 1.1) * (1 - dd / range * 0.5) * (P.devastation > 50 ? 0.3 : 1) * randf(0.5, 1.5) * (d.grudge != null && P.owner === d.grudge ? 4 : 1);
        if (s > bs) { bs = s; best = p; }
      }
      if (best >= 0) { orderDragon(d, best, 'raid'); const P = S.provinces[best]; d.known[P.owner] = true; for (const q of M.provs[best].neighbors) d.known[S.provinces[q].owner] = true; }
      else d.raidTimer = 60;
    }
  }
}

/* ------------------------------------------------------------ death */
function dragonDies(d, killer, how) {
  if (d.state === 'dead') return;
  const owner = d.owner;
  if (S.realms[owner]) S.realms[owner].dLost = (S.realms[owner].dLost || 0) + 1; // dragons a realm has lost (missions)
  detachFromArmy(d);
  for (const b of S.battles) for (const s of b.sides) s.dragons = s.dragons.filter(x => x !== d.id);
  d.state = 'dead'; d.hp = 0; d.battle = -1; d.diedDay = S.day; d.diedHow = how; d.training = null; d.injury = null;
  const rider = riderOf(d);
  if (rider) { d.rider = -1; rider.dragon = -1; if (chance(0.8)) charDies(rider, `fell with ${d.name}`); }
  const ren = d.renegade != null ? charById(d.renegade) : null;
  if (ren && ren.alive && chance(0.8)) charDies(ren, `fell with ${d.name}`);
  const left = livingDragons().length;
  const who = owner === WILD ? `${d.name} ${d.epithet}` : `${d.name}, dragon of ${S.realms[owner].short},`;
  log(`${who} is ${how}. Only ${left} dragons remain in Aurath.`, 'world', [owner, killer]);
  statusDragonDied(d, owner);
  if (S.realms[killer]) { const k = S.realms[killer]; k.prestige = clamp(k.prestige + (owner === WILD ? 18 : 12), -100, 100); k.gold += 150; k.aether += 40; k.dKills = (k.dKills || 0) + 1; d.killer = killer; }
  if (S.realms[owner]) S.realms[owner].prestige = clamp(S.realms[owner].prestige - 15, -100, 100);
  if (isHuman(owner) && typeof showDragonDeath === 'function') showDragonDeath(d, how);
  if (d.key === 'morghast' && S.realms[killer]) { S.flags.morghastSlain = killer; S.realms[killer].prestige = 100; }
}
function scoreDragonKill(killer, d) {
  if (killer == null || killer < 0 || d.owner === WILD) return;
  const w = warBetween(killer, d.owner) || warBetween(killer, S.dragons.find(x => x.id === d.id).owner);
  if (w) w.dragons += (w.att.includes(killer) ? 1 : -1) * 15;
}
function eyrieFalls(d, p, captor) {
  const owner = d.owner; const P = S.provinces[p];
  const alt = realmProvs(owner).find(q => q !== p && S.provinces[q].b.eyrie > 0 && S.provinces[q].controller === owner);
  if (alt != null) { log(`${d.name} escapes the fall of ${P.name} and flies to ${S.provinces[alt].name}.`, 'warn', [owner, captor]); orderDragon(d, alt, 'eyrie'); return; }
  const capEyrie = realmProvs(captor).some(q => S.provinces[q].b.eyrie > 0);
  if (chance(0.5) && capEyrie) {
    d.owner = captor; d.home = p;
    log(`The eyrie of ${P.name} falls — ${S.realms[captor].short} seizes the dragon ${d.name}!`, 'world', [owner, captor]);
    const e = nearestEyrie(d); if (e >= 0) orderDragon(d, e, 'eyrie');
  } else goWild(d, `breaks free as the eyrie of ${P.name} falls, and flees into the wild`);
}

/* ------------------------------------------------------------ bonding */
function bondChance(d, c) {
  if (!c || dragonClass(d) === 'hatchling') return 0;
  let p = TEMPERS[d.temper].bond;
  const cls = dragonClass(d); p += cls === 'young' ? 0.1 : cls === 'elder' ? -0.1 : cls === 'ancient' ? -0.25 : 0;
  p += (c.skill - 2) * 0.04;
  if (d.key === 'ghaldrun') p -= 0.15;
  if (d.key === 'calyx' && S.realms[d.owner] && S.realms[d.owner].key === 'sael') p -= 0.1;
  p -= (d.refusals || 0) * 0.03;
  p += rmod(d.owner, 'bond') + lawBond(d.owner);
  return clamp(p, 0.04, 0.88);
}
function canBond(rid, d) {
  return d.owner === rid && d.rider < 0 && d.state === 'eyrie' && dragonClass(d) !== 'hatchling' && S.realms[rid].gold >= RITE_COST && (d.riteCd || 0) <= S.day;
}
// who may face this dragon in the rite: the ruler, the heir and whoever the law of the wing allows, if it has not refused them already
function kindlingPeople(rid, d) {
  const r = S.realms[rid];
  return [charById(r.ruler), charById(r.heir), ...r.candidates.map(charById)]
    .filter(c => c && c.alive && c.dragon < 0 && !c.away && !(c.hurtUntil > S.day) && lawAllows(r, c) && !(c.refusedBy || []).includes(d.id));
}
function attemptBond(rid, d, charId) {
  const r = S.realms[rid], c = charById(charId);
  if (!canBond(rid, d) || !c || !c.alive || c.dragon >= 0 || (c.refusedBy || []).includes(d.id)) return null;
  r.gold -= RITE_COST;
  const p = bondChance(d, c);
  if (chance(p)) {
    d.rider = c.id; c.dragon = d.id; if (c.role === 'candidate') { c.role = 'rider'; r.candidates = r.candidates.filter(x => x !== c.id); }
    d.state = 'idle'; r.prestige = clamp(r.prestige + 10, -100, 100); newRider(c);
    if (d.key === 'calyx' && r.key === 'sael') { r.stability = Math.max(-3, r.stability - 1); }
    log(`The Kindling succeeds: ${charName(c)} of ${r.short} now rides ${d.name}!`, 'world', [rid]);
    return true;
  }
  d.refusals = (d.refusals || 0) + 1; d.riteCd = S.day + RITE_REST;
  (c.refusedBy = c.refusedBy || []).push(d.id);
  if (!chance(KINDLING_DEATH[d.temper] || 0.07)) {
    log(`${d.name} refuses ${charName(c)} of ${r.short}, who walks out of the fire scarred but alive.`, rid === S.player ? 'warn' : 'info', [rid]);
    return 'spurned';
  }
  r.candidates = r.candidates.filter(x => x !== c.id);
  charDies(c, `burned in the Rite of Kindling before ${d.name}`);
  if (c.role === 'ruler' || c.role === 'heir') r.stability = Math.max(-3, r.stability - 1);
  log(`${d.name} refuses ${charName(c)} of ${r.short}. The candidate burns.`, 'world', [rid]);
  return false;
}

/* ------------------------------------------------------------ taming */
function tameChance(d, c) {
  if (!c) return 0;
  let p = TEMPERS[d.temper].tame + (1 - d.hp / dragonMaxHp(d)) * 0.45;
  const cls = dragonClass(d); p += cls === 'young' ? 0.15 : cls === 'hatchling' ? 0.25 : cls === 'elder' ? -0.08 : cls === 'ancient' ? -0.2 : 0;
  p += (c.skill - 2) * 0.03 + rmod(c.realm, 'tame') + lawTame(c.realm);
  if (d.renegade != null && (charById(d.renegade) || {}).alive) p *= 0.5; // its renegade rider will not give it up
  if (d.key === 'morghast') p = Math.min(p, 0.08);
  return clamp(p, 0.03, 0.85);
}
function tamingCost() { return 140; }
// some wild dragons will not be approached at all, whatever the gold: a reason, or ''
function tameBlock(rid, d) {
  if (d.key !== 'elinthe') return '';
  const r = S.realms[rid]; if (!r) return '';
  if (r.pactBroken) return 'Elinthe will never come to a realm that broke the Pact of the Wood.';
  const temples = realmProvs(rid).filter(p => S.provinces[p].b.temple > 0).length, py = Math.floor(peaceYears(r));
  if (py < 5 || temples < 3) return `Elinthe flees from anyone who comes armed. Only a realm at peace for five years (now ${py}), with three provinces keeping a shrine (now ${temples}), may approach her.`;
  return '';
}
function canTame(rid, d) {
  if (tameBlock(rid, d)) return false;
  return d.owner === WILD && d.state === 'lair' && d.known[rid] && S.realms[rid].gold >= tamingCost() && !(S.expeditions || []).some(e => e.dragon === d.id);
}
function startTaming(rid, d, charId) {
  const r = S.realms[rid], c = charById(charId);
  if (!canTame(rid, d) || !c || !c.alive || c.dragon >= 0) return false;
  r.gold -= tamingCost();
  const cp = M.provs[r.capital], lp = M.provs[d.lair];
  const days = Math.round(15 + Math.hypot(cp.x - lp.x, cp.y - lp.y) / 14);
  (S.expeditions = S.expeditions || []).push({ rid, dragon: d.id, char: c.id, days, total: days });
  c.away = true;
  log(`${charName(c)} sets out to tame ${d.name} ${d.epithet} (${days} days).`, 'info', [rid]);
  return true;
}
function resolveTaming(ex) {
  S.expeditions = S.expeditions.filter(e => e !== ex);
  const r = S.realms[ex.rid], d = dragonById(ex.dragon), c = charById(ex.char);
  if (!r || !r.alive || !c || !c.alive) return;
  c.away = false;
  if (!d || d.state === 'dead' || d.owner !== WILD) { log(`${charName(c)} returns: the dragon was gone.`, 'info', [ex.rid]); return; }
  if (chance(tameChance(d, c))) {
    const ren = d.renegade != null ? charById(d.renegade) : null;
    if (ren && ren.alive) charDies(ren, `driven from ${d.name} by ${charName(c)}`);
    d.renegade = null; d.grudge = null; d.spare = null;
    d.owner = ex.rid; d.wild = null; d.rider = c.id; c.dragon = d.id; c.role = 'rider'; r.candidates = r.candidates.filter(x => x !== c.id); newRider(c);
    S.realms.forEach((_, k) => { d.known[k] = true; });
    d.state = 'idle'; d.lair = -1; d.home = r.capital;
    r.prestige = clamp(r.prestige + 20, -100, 100);
    log(`Against all odds, ${charName(c)} of ${r.short} has tamed ${d.name} ${d.epithet}!`, 'world', [ex.rid]);
    orderDragon(d, r.capital, 'idle');
  } else {
    if (chance(TAMING_DEATH[d.temper] || 0.55)) {
      r.candidates = r.candidates.filter(x => x !== c.id);
      charDies(c, `killed trying to tame ${d.name}`);
      log(`${d.name} ${d.epithet} kills ${charName(c)} of ${r.short}.`, 'world', [ex.rid]);
    } else log(`${charName(c)} of ${r.short} flees the lair of ${d.name} ${d.epithet}, burned but alive.`, ex.rid === S.player ? 'warn' : 'info', [ex.rid]);
    if (d.wild === 'hidden' && chance(0.5)) { d.wild = 'raider'; d.raidTimer = randi(10, 40); log(`Enraged, ${d.name} begins to raid the countryside.`, 'world', [ex.rid]); }
  }
}

/* ------------------------------------------------------------ unleash */
function canUnleash(rid, d) { return d.owner === rid && d.rider < 0 && d.state === 'eyrie' && dragonClass(d) !== 'hatchling' && enemiesOf(rid).length > 0; }
function unleashDragon(rid, d, target) {
  if (!canUnleash(rid, d)) return false;
  const P = S.provinces[target]; if (!atWar(rid, P.controller)) return false;
  d.loosed = true; orderDragon(d, target, 'loosed');
  return true;
}

/* ------------------------------------------------------------ yearly */
function yearlyDragons() {
  for (const d of S.dragons) if (d.state !== 'dead') d.age++;
  // eggs
  const alive = livingDragons().length + (S.eggs || []).length;
  if (alive < MAX_DRAGONS) {
    for (const d of S.dragons) {
      if (d.state === 'dead' || d.age < 120) continue;
      const own = d.owner !== WILD && realmProvs(d.owner).some(p => S.provinces[p].b.eyrie > 0);
      if (chance(own ? 0.007 : d.owner === WILD ? 0.004 : 0)) {
        const prov = own ? (nearestEyrie(d) >= 0 ? nearestEyrie(d) : S.realms[d.owner].capital) : d.lair;
        (S.eggs = S.eggs || []).push({ id: nid(), owner: own ? d.owner : WILD, prov, hatch: S.day + randi(2, 4) * DPY, parent: d.id });
        if (own) log(`${d.name} has laid an egg in ${S.provinces[prov].name}!`, 'world', [d.owner]);
      }
    }
  }
  for (const e of (S.eggs || []).slice()) if (S.day >= e.hatch) hatchEgg(e);
}
function hatchEgg(e) {
  S.eggs = S.eggs.filter(x => x !== e);
  const par = dragonById(e.parent) || { colors: ['#a06030', '#d09050', '#f0d090', '#ffd060'] };
  const tint = ['#8a2a2a', '#2a5a8a', '#3a7a3a', '#7a5a2a', '#5a3a7a', '#6a6a6a', '#a08020'][randi(0, 6)];
  const P = DRAGON_NAME_PARTS; let name; do { name = pick(P.a) + pick(P.b); } while (S.dragons.some(d => d.name === name));
  const d = { id: nid(), key: 'hatch' + S.nextId, name, epithet: pick(P.ep), colors: par.colors.map((c, i) => i < 3 ? mixHex(c, tint, 0.35) : c), age: 0,
    temper: pick(Object.keys(TEMPERS)), bio: `Hatched in ${dateStr(S.day)}.`, owner: e.owner, rider: -1, state: 'eyrie', prov: e.prov, x: 0, y: 0, px: 0, py: 0, dest: -1, hp: 0,
    army: -1, battle: -1, wild: null, lair: -1, known: {}, rumor: {}, raidTimer: 0, order: null, kills: 0, home: e.prov, born: S.day };
  d.hp = dragonMaxHp(d); setDragonPos(d, e.prov); d.px = d.x; d.py = d.y;
  const P2 = S.provinces[e.prov];
  if (e.owner === WILD || P2.owner !== e.owner || P2.b.eyrie <= 0) { d.owner = WILD; d.wild = 'hidden'; d.state = 'lair'; d.lair = e.prov; }
  else S.realms.forEach((_, k) => { d.known[k] = true; });
  S.dragons.push(d);
  if (d.owner !== WILD) log(`A dragon hatches in ${P2.name}: ${d.name} ${d.epithet}!`, 'world', [d.owner]);
}

/* ------------------------------------------------------------ court */
function charDies(c, how) {
  if (!c || !c.alive) return;
  c.alive = false; c.diedHow = how;
  const r = S.realms[c.realm];
  clearFief(c); if (r && r.marshal === c.id) r.marshal = -1;
  if (c.dragon >= 0) {
    const d = dragonById(c.dragon); c.dragon = -1;
    if (d && d.state !== 'dead') {
      d.rider = -1;
      if (d.state === 'battle') { /* keeps fighting riderless */ }
      else if (chance(0.12)) goWild(d, `grieves for ${charName(c)} and flies into the wild`);
      else { const e = nearestEyrie(d); if (e >= 0) orderDragon(d, e, 'eyrie'); else goWild(d, `has no eyrie to return to and flies into the wild`); }
    }
  }
  if (!r) return;
  if (r.ruler === c.id) succession(r, how);
  else if (r.heir === c.id) { r.heir = newHeir(r).id; log(`${charName(c)}, heir of ${r.short}, has died (${how}).`, 'bad', [r.id]); }
  else if (how) log(`${charName(c)} of ${r.short} has died (${how}).`, 'info', [r.id]);
}
function newHeir(r) {
  const cu = CULTURES[r.culture];
  return newChar(r.id, 'heir', { title: pick(['Prince', 'Princess', 'Heir']), age: randi(4, 24), skill: randi(1, 4), name: pick(cu.first) });
}
function succession(r, how) {
  if (statusSucc(r, how)) return; // e.g. Hrothmark's Allthing elects a rider (statuses.js)
  const old = charById(r.ruler); let h = charById(r.heir);
  if (!h || !h.alive) { h = newHeir(r); r.stability = Math.max(-3, r.stability - 1); }
  h.role = 'ruler'; h.title = rulerTitle(r, h);
  r.ruler = h.id; r.heir = newHeir(r).id;
  log(`${old ? charName(old) : 'The ruler'} of ${r.short} has died (${how}). ${charName(h)} takes the throne.`, r.id === S.player ? 'warn' : 'info', [r.id]);
}
function rulerTitle(r, c) { const def = REALM_DEFS[r.id]; return def ? def.ruler.title : 'Ruler'; }
function yearlyCharacters() {
  for (const c of S.chars) {
    if (!c.alive) continue;
    c.age++;
    const p = Math.max(0, c.age - 50) ** 2 * 0.0004 + (c.age < 5 ? 0.01 : 0);
    if (chance(p)) charDies(c, 'old age');
  }
  for (const r of S.realms) if (r.alive) genCandidates(r.id);
}
