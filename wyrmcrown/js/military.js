'use strict';
/* =====================================================================
   WYRMCROWN — armies: movement, zones of control, battles, sieges
   ===================================================================== */

const MARCH = 7.5; // world units per day

const ORD = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth', 'Eleventh', 'Twelfth'];
function createArmy(owner, prov, regs) {
  const r = S.realms[owner]; const n = r.armyNo++;
  const a = { id: nid(), owner, name: `${ORD[(n - 1) % 12]} ${r.adj} Host`, prov, regs, morale: maxMorale(owner), path: [], next: -1, prog: 0, need: 0,
    battle: -1, retreat: false, dragons: [], ai: null };
  S.armies.push(a); return a;
}
function armySpeed(a) { return a.regs.every(g => g.t === 'cav') ? 1.25 : 1; }
function destroyArmy(a, why) {
  for (const id of a.dragons) { const d = dragonById(id); if (d && d.state !== 'dead') { d.army = -1; d.state = 'idle'; d.prov = a.prov; d.x = d.px = M.provs[a.prov].x; d.y = d.py = M.provs[a.prov].y; } }
  S.armies = S.armies.filter(x => x !== a);
  for (const b of S.battles) for (const s of b.sides) s.armies = s.armies.filter(id => id !== a.id);
  if (why) log(`The ${a.name} of ${S.realms[a.owner].short} has been ${why}.`, a.owner === S.player ? 'bad' : 'info', [a.owner]);
  if (UI.sel && UI.sel.type === 'army' && UI.sel.id === a.id) UI.sel = null;
}

/* ------------------------------------------------------------ access & ZoC */
function canEnter(rid, p) {
  if (M.provs[p].waste) return false;
  const P = S.provinces[p], o = P.owner, c = P.controller;
  if (o === rid || c === rid) return true;
  if (atWar(rid, o) || atWar(rid, c)) return true;
  if (friendlySide(rid, o)) return true;
  if (S.realms[o] && S.realms[o].access.includes(rid)) return true;
  return false;
}
function buildZoc(rid) {
  const zoc = new Map();
  for (let p = 0; p < M.P; p++) {
    const P = S.provinces[p]; if (P.b.walls < 2 || !atWar(rid, P.controller)) continue;
    for (const q of M.provs[p].neighbors) { let s = zoc.get(q); if (!s) { s = new Set(); zoc.set(q, s); } s.add(p); }
  }
  return zoc;
}
function zocBlocked(zoc, p, q, rid) {
  const A = zoc.get(p), B = zoc.get(q); if (!A || !B) return false;
  if (friendlySide(S.provinces[q].controller, rid)) return false;
  for (const f of A) if (B.has(f) && q !== f) return true;
  return false;
}
function edgeDays(e, q, speed) {
  if (e.lane) return Math.max(8, e.d / (MARCH * 1.15) + 6); // embark, sail, land
  return Math.max(3, e.d / (MARCH * speed) * TERRAIN[M.provs[q].terrain].move * (e.river ? 1.15 : 1) * (e.strait ? 1.6 : 1));
}
function edgeBetween(p, q) { return M.provs[p].adj.find(x => x.to === q); }
function findPath(rid, from, to, opts = {}) {
  if (from === to) return [];
  if (M.provs[to].waste) return null;
  if (!opts.ignoreAccess && !canEnter(rid, to)) return null;
  const zoc = opts.ignoreZoc ? null : buildZoc(rid);
  const sp = opts.speed || 1, tx = M.provs[to].x, ty = M.provs[to].y;
  const g = new Map([[from, 0]]), came = new Map(), closed = new Set(), heap = new Heap();
  heap.push(from, 0);
  while (heap.size) {
    const p = heap.pop(); if (closed.has(p)) continue; closed.add(p);
    if (p === to) break;
    const gp = g.get(p);
    for (const e of M.provs[p].adj) {
      const q = e.to; if (closed.has(q) || M.provs[q].waste) continue;
      if (!opts.ignoreAccess && !canEnter(rid, q)) continue;
      if (zoc && zocBlocked(zoc, p, q, rid)) continue;
      const c = gp + edgeDays(e, q, sp);
      if (c < (g.has(q) ? g.get(q) : Infinity)) { g.set(q, c); came.set(q, p); heap.push(q, c + Math.hypot(M.provs[q].x - tx, M.provs[q].y - ty) / (MARCH * 1.4)); }
    }
  }
  if (!came.has(to)) return null;
  const path = []; let c = to; while (c !== from) { path.push(c); c = came.get(c); }
  return path.reverse();
}
function pathDays(rid, from, path, speed = 1) {
  let d = 0, p = from;
  for (const q of path) { const e = M.provs[p].adj.find(x => x.to === q); if (!e) return Infinity; d += edgeDays(e, q, speed); p = q; }
  return d;
}

/* ------------------------------------------------------------ orders */
function orderMove(a, to) {
  if (a.retreat || a.battle >= 0) return false;
  const start = a.next >= 0 ? a.next : a.prov;
  if (to === start) { a.path = []; return true; }
  const path = findPath(a.owner, start, to, { speed: armySpeed(a) });
  if (!path) return false;
  a.path = path;
  if (a.next < 0) startStep(a);
  return true;
}
function startStep(a) {
  if (!a.path.length) { a.next = -1; return; }
  const q = a.path[0]; const e = M.provs[a.prov].adj.find(x => x.to === q);
  if (!e || (!a.retreat && !canEnter(a.owner, q))) { a.path = []; a.next = -1; return; }
  if (!a.retreat && a.path.length) {
    // re-check ZoC for this step (forts may have changed hands)
    const zoc = buildZoc(a.owner);
    if (zocBlocked(zoc, a.prov, q, a.owner)) { a.path = []; a.next = -1; if (isHuman(a.owner)) log(`${a.name} is blocked by an enemy fort's zone of control.`, 'warn', [S.player]); return; }
  }
  a.path.shift();
  a.next = q; a.prog = 0; a.need = edgeDays(e, q, armySpeed(a)) * (a.retreat ? 0.75 : 1);
}
/* stop at once: drop the route and turn back from the step under way (retreats cannot be halted) */
function haltArmy(a) {
  if (!a || a.retreat || a.battle >= 0) return false;
  if (!a.path.length && a.next < 0) return false;
  a.path = []; a.next = -1; a.prog = 0;
  return true;
}
function mergeArmies(list) {
  const base = list[0]; if (!base) return;
  for (const a of list.slice(1)) {
    if (a.owner !== base.owner || a.prov !== base.prov || a.battle >= 0 || a.retreat) continue;
    base.regs.push(...a.regs); base.dragons.push(...a.dragons);
    for (const id of a.dragons) { const d = dragonById(id); if (d) d.army = base.id; }
    base.morale = Math.min(base.morale, a.morale);
    S.armies = S.armies.filter(x => x !== a);
  }
}
function splitArmy(a) {
  if (a.regs.length < 2 || a.battle >= 0) return null;
  const keep = [], give = [];
  const byType = {}; for (const g of a.regs) (byType[g.t] = byType[g.t] || []).push(g);
  for (const t in byType) byType[t].forEach((g, i) => (i % 2 ? give : keep).push(g));
  if (!give.length) { give.push(keep.pop()); }
  a.regs = keep;
  const b = createArmy(a.owner, a.prov, give); b.morale = a.morale;
  return b;
}
function detachRegs(a, type) {
  const give = a.regs.filter(g => g.t === type); if (!give.length || give.length === a.regs.length) return null;
  a.regs = a.regs.filter(g => g.t !== type);
  const b = createArmy(a.owner, a.prov, give); b.morale = a.morale; return b;
}

/* ------------------------------------------------------------ daily */
function dailyMilitary() {
  // movement
  for (const a of S.armies.slice()) {
    if (a.battle >= 0) continue;
    if (a.next < 0) { if (a.path.length) startStep(a); if (a.next < 0) continue; }
    a.prog += 1;
    if (a.prog >= a.need) {
      a.prov = a.next; a.next = -1; a.prog = 0; if (!a.retreat) a.arrivedAt = a.prov;
      if (!a.path.length) { if (a.retreat) { a.retreat = false; } }
      else if (!hostileAt(a.prov, a.owner)) startStep(a);
      else a.path = [];
    }
  }
  detectBattles();
  for (const b of S.battles.slice()) battleTick(b);
  dailySieges();
  // morale recovery
  for (const a of S.armies) {
    if (a.battle >= 0 || a.retreat) continue;
    const mm = maxMorale(a.owner); const own = friendlySide(S.provinces[a.prov].controller, a.owner);
    a.morale = Math.min(mm, a.morale + mm * (a.next >= 0 ? 0.004 : own ? 0.011 : 0.007));
  }
}
function hostileAt(p, rid) {
  for (const a of S.armies) if (a.prov === p && !a.retreat && atWar(a.owner, rid)) return true;
  return false;
}
function dragonsPresentAt(p) {
  return S.dragons.filter(d => d.prov === p && d.battle < 0 && (d.state === 'idle' || d.state === 'scorch' || d.state === 'siege' || d.state === 'raid' || d.state === 'hunt'));
}

/* ------------------------------------------------------------ battles */
function sideOfUnit(b, rid) {
  for (let i = 0; i < 2; i++) { const s = b.sides[i]; if (s.realms.length && s.realms.some(r => friendlySide(r, rid) || r === rid)) return i; }
  for (let i = 0; i < 2; i++) { const s = b.sides[i]; if (s.realms.length && s.realms.every(r => atWar(r, rid))) return 1 - i; }
  return -1;
}
function detectBattles() {
  const byProv = new Map();
  const add = (p, u) => { let l = byProv.get(p); if (!l) { l = []; byProv.set(p, l); } l.push(u); };
  for (const a of S.armies) if (!a.retreat && a.battle < 0) add(a.prov, { a });
  for (const d of S.dragons) if (d.battle < 0 && d.state !== 'dead' && (d.state === 'idle' || d.state === 'scorch' || d.state === 'siege' || d.state === 'raid' || d.state === 'hunt')) add(d.prov, { d });
  for (const [p, units] of byProv) {
    let b = S.battles.find(x => x.prov === p);
    const owner = u => (u.a ? u.a.owner : u.d.owner);
    if (!b) {
      // need at least one army or a hostile pair
      let pair = null;
      for (let i = 0; i < units.length && !pair; i++) for (let j = i + 1; j < units.length && !pair; j++) {
        const oi = owner(units[i]), oj = owner(units[j]);
        if (!atWar(oi, oj)) continue;
        if (!units[i].a && !units[j].a) {
          // dragon vs dragon only when one is hunting / raiding the other
          const di = units[i].d, dj = units[j].d;
          if (!(di.order && di.order.target === dj.id) && !(dj.order && dj.order.target === di.id) && di.state !== 'raid' && dj.state !== 'raid' && di.owner !== WILD && dj.owner !== WILD) continue;
        }
        pair = [units[i], units[j]];
      }
      if (!pair) continue;
      b = { id: nid(), prov: p, day: 0, sides: [{ realms: [owner(pair[0])], armies: [], dragons: [], dice: 5, loss: 0, men0: 0 }, { realms: [owner(pair[1])], armies: [], dragons: [], dice: 5, loss: 0, men0: 0 }], log: [] };
      const ctrl = S.provinces[p].controller;
      b.defender = friendlySide(ctrl, b.sides[0].realms[0]) ? 0 : friendlySide(ctrl, b.sides[1].realms[0]) ? 1 : -1;
      // river crossing: attacker came across a river?
      S.battles.push(b);
      const involved = b.sides.flatMap(s => s.realms);
      if (involved.includes(S.player)) log(`Battle of ${S.provinces[p].name} has begun!`, 'war', [S.player]);
    }
    for (const u of units) {
      const o = owner(u); const si = sideOfUnit(b, o); if (si < 0) continue;
      const side = b.sides[si]; if (!side.realms.includes(o)) side.realms.push(o);
      if (u.a) {
        side.armies.push(u.a.id); u.a.battle = b.id; u.a.next = -1; u.a.path = [];
        side.men0 += armyMen(u.a);
        for (const id of u.a.dragons) { const d = dragonById(id); if (d && !side.dragons.includes(id) && d.state !== 'dead') { side.dragons.push(id); d.battle = b.id; } }
      } else { side.dragons.push(u.d.id); u.d.battle = b.id; u.d.preBattle = u.d.state; u.d.state = 'battle'; }
    }
    // roused eyrie dragons defend their home
    for (const d of dragonsInEyrie(p)) {
      if (dragonClass(d) === 'hatchling' || d.hp < dragonMaxHp(d) * 0.5) continue;
      const si = sideOfUnit(b, d.owner); if (si < 0 || b.sides[si].dragons.includes(d.id)) continue;
      b.sides[si].dragons.push(d.id); d.battle = b.id; d.preBattle = 'eyrie'; d.state = 'battle'; d.roused = true;
      log(`${d.name} rises from the eyrie of ${S.provinces[p].name} to defend it!`, 'war', b.sides.flatMap(s => s.realms));
    }
  }
}

function sideState(b, i) {
  const s = b.sides[i];
  const armies = s.armies.map(armyById).filter(a => a && a.battle === b.id);
  const dragons = s.dragons.map(dragonById).filter(d => d && d.state !== 'dead' && d.battle === b.id);
  let inf = 0, cav = 0, siege = 0, mage = 0;
  for (const a of armies) for (const g of a.regs) { if (g.t === 'inf') inf += g.men; else if (g.t === 'cav') cav += g.men; else if (g.t === 'siege') siege += g.men; else mage += g.men; }
  const lead = S.realms[s.realms[0]];
  const mageP = lead ? rmod(lead.id, 'mage') : 0;
  const circles = mage / 100;
  let ward = Math.min(0.6, 0.045 * circles * (1 + (lead ? tmod(lead.id, 'ward') : 0)));
  const P = S.provinces[b.prov];
  if (lead && friendlySide(P.controller, lead.id)) ward = Math.max(ward, wardStrength(b.prov));
  return { armies, dragons, inf, cav, siege, mage, total: inf + cav + siege + mage, circles, ward, lead, mageP };
}

function battleTick(b) {
  b.day++;
  if ((b.day - 1) % 3 === 0) for (const s of b.sides) s.dice = randi(0, 9);
  const st = [sideState(b, 0), sideState(b, 1)];
  const pr = M.provs[b.prov], terr = TERRAIN[pr.terrain];
  const casualties = [0, 0], moraleHit = [0, 0], mageCas = [0, 0];
  const dragonDmg = new Map();
  const hurt = (d, v) => dragonDmg.set(d.id, (dragonDmg.get(d.id) || 0) + v);
  for (let i = 0; i < 2; i++) {
    const me = st[i], foe = st[1 - i], sd = b.sides[i];
    const lid = me.lead ? me.lead.id : -1;
    const terrMod = b.defender === i || b.defender < 0 ? 1 : 1 / terr.def;
    const mult = (0.55 + sd.dice * 0.1) * terrMod * (1 + (me.lead ? rmod(me.lead.id, 'dmg') : 0));
    const foeDr = foe.dragons.slice();
    // ground combat
    if (me.total > 0 && foe.total > 0) {
      const mageGround = foeDr.length ? 0.5 : 1;
      const power = me.inf * (1 + rmod(lid, 'infAtk')) + me.cav * UNITS.cav.atk * (1 + rmod(lid, 'cavAtk')) + me.siege * UNITS.siege.atk + me.mage * UNITS.mage.atk * (1 + me.mageP) * mageGround;
      casualties[1 - i] += power * 0.021 * mult;
    }
    // dragons
    const myDr = me.dragons.slice();
    const aerial = Math.min(myDr.length, foeDr.length);
    myDr.forEach((d, k) => {
      const might = dragonMight(d) * riderMult(d) * (d.roused ? 0.8 : 1) * doctrineOf(d.owner).dmg;
      if (k < aerial || (foe.total <= 0 && foeDr.length)) {
        const tgt = foeDr[k % foeDr.length];
        hurt(tgt, might * 1.1 * randf(0.7, 1.3));
        b.duel = b.duel || {}; b.duel[d.id] = 1; b.duel[tgt.id] = 1; // dragon against dragon: see duelAftermath (riders.js)
      } else if (foe.total > 0) {
        const kills = might * 11 * randf(0.8, 1.2) * (1 - foe.ward);
        casualties[1 - i] += kills;
        if (foe.mage > 0) mageCas[1 - i] += kills * 0.15;
        moraleHit[1 - i] += might * 0.0035 * (1 - foe.ward * 0.5);
      }
    });
    // mages & troops & spires against enemy dragons
    if (foeDr.length) {
      const magefire = me.circles > 0 ? 5.5 * Math.pow(me.circles, 1.35) * (1 + me.mageP) : 0;
      const troops = (me.inf + me.cav) * 0.0007;
      const bolts = rmod(lid, 'bolt') * (me.siege / UNITS.siege.men) * 2.2; // Dragon-bane Ballistae
      let spire = 0;
      if (me.lead && friendlySide(S.provinces[b.prov].controller, me.lead.id)) { const wl = wardLevelAt(b.prov); spire = wl * 10 * (1 + rmod(me.lead.id, 'ward')); }
      const tot = (magefire + troops + bolts) * (1 + rmod(lid, 'antiDr')) + spire;
      if (tot > 0) {
        foeDr.forEach((d, k) => hurt(d, tot * (k === 0 ? (foeDr.length > 1 ? 0.6 : 1) : 0.4 / (foeDr.length - 1))));
        if (magefire > 0 && Math.random() < 0.5) R_bolt(b.prov, foeDr[0]);
      }
    }
  }
  // apply
  for (let i = 0; i < 2; i++) {
    const s = st[i]; if (s.total <= 0) continue;
    const cas = Math.min(s.total, casualties[i] * (1 - Math.min(0.4, s.lead ? rmod(s.lead.id, 'def') : 0)));
    b.sides[i].loss += cas;
    let mageShare = Math.min(s.mage, mageCas[i]);
    for (const a of s.armies) {
      const am = armyMen(a); if (am <= 0) continue;
      const share = cas * am / s.total;
      const amMage = armyCount(a, 'mage'); const mShare = s.mage > 0 ? mageShare * amMage / s.mage : 0;
      const rest = Math.max(0, share - mShare); const nonMage = am - amMage;
      for (const g of a.regs) {
        if (g.t === 'mage') g.men = Math.max(0, g.men - (amMage > 0 ? mShare * g.men / amMage : 0) - (nonMage > 0 ? 0 : rest * g.men / am));
        else g.men = Math.max(0, g.men - (nonMage > 0 ? rest * g.men / nonMage : 0));
      }
      a.regs = a.regs.filter(g => g.men >= 25);
      a.morale -= 0.07 + 4.2 * share / Math.max(1, am) + moraleHit[i];
    }
  }
  for (const [id, v] of dragonDmg) {
    const d = dragonById(id); if (!d) continue; const mh = dragonMaxHp(d);
    // dragons are hard to kill outright: a healthy one usually tears itself free before the end
    if (d.hp - v <= 0 && d.hp > mh * 0.2 && chance(1 - 0.2 * doctrineOf(d.owner).death)) d.hp = Math.max(1, mh * 0.06); else d.hp -= v;
  }
  // resolve departures
  for (let i = 0; i < 2; i++) {
    for (const a of st[i].armies) {
      if (armyMen(a) < 50) { b.sides[i].armies = b.sides[i].armies.filter(x => x !== a.id); a.battle = -1; destroyArmy(a, 'destroyed'); }
      else if (a.morale <= 0) { b.sides[i].armies = b.sides[i].armies.filter(x => x !== a.id); a.morale = 0; retreatArmy(a); }
    }
    for (const d of st[i].dragons) {
      if (d.hp <= 0) { b.sides[i].dragons = b.sides[i].dragons.filter(x => x !== d.id); const killer = b.sides[1 - i].realms[0]; dragonDies(d, killer, `slain at the Battle of ${S.provinces[b.prov].name}`); scoreDragonKill(killer, d); }
      else if (d.hp < dragonMaxHp(d) * doctrineOf(d.owner).flee) {
        b.sides[i].dragons = b.sides[i].dragons.filter(x => x !== d.id);
        // driven from the sky by another dragon: it may die of it, or carry a wound home
        if (b.duel && b.duel[d.id] && duelAftermath(d, b, true, b.sides[1 - i].realms[0])) continue;
        dragonFlee(d);
      }
    }
  }
  const alive = b.sides.map(s => s.armies.length + s.dragons.length);
  if (alive[0] === 0 || alive[1] === 0 || b.day > 60) {
    let winner = alive[0] > 0 && alive[1] === 0 ? 0 : alive[1] > 0 && alive[0] === 0 ? 1 : -1;
    if (b.day > 60 && winner < 0) {
      // stalemate: weaker morale side withdraws
      const m = b.sides.map((s, i) => st[i].armies.reduce((x, a) => x + a.morale, 0));
      winner = m[0] >= m[1] ? 0 : 1;
      for (const id of b.sides[1 - winner].armies) { const a = armyById(id); if (a) retreatArmy(a); }
      for (const id of b.sides[1 - winner].dragons.slice()) { const d = dragonById(id); if (!d) continue; if (b.duel && b.duel[d.id] && duelAftermath(d, b, true, b.sides[winner].realms[0])) continue; dragonFlee(d); }
    }
    endBattle(b, winner);
  }
}
function R_bolt(p, d) { if (typeof addBolt === 'function' && d) { const pr = M.provs[p]; addBolt(pr.x + randf(-14, 14), pr.y + 10, d.x + randf(-10, 10), d.y + randf(-10, 10)); } }

function endBattle(b, winner) {
  S.battles = S.battles.filter(x => x !== b);
  const P = S.provinces[b.prov];
  for (const s of b.sides) {
    for (const id of s.armies) { const a = armyById(id); if (a) a.battle = -1; }
    for (const id of s.dragons) { const d = dragonById(id); if (d && d.state !== 'dead') { d.battle = -1; if (d.state === 'battle') d.state = d.roused ? 'eyrie' : (d.army >= 0 ? 'army' : (d.preBattle && d.preBattle !== 'battle' ? d.preBattle : 'idle')); d.roused = false; } }
  }
  statusBattle(b, winner); // e.g. Azhadi's Living Sun (statuses.js)
  if (winner < 0) return;
  const W = b.sides[winner], Lz = b.sides[1 - winner];
  // the victors of a fight in the sky do not always come home whole
  if (b.duel) for (const id of W.dragons.slice()) { const d = dragonById(id); if (d && b.duel[id]) duelAftermath(d, b, false, Lz.realms[0]); }
  const wMen = W.armies.reduce((m, id) => { const a = armyById(id); return m + (a ? armyMen(a) : 0); }, 0);
  // pursuit and stack-wipes
  for (const id of Lz.armies.slice()) { const a = armyById(id); if (a) retreatArmy(a); }
  const losers = S.armies.filter(a => a.retreat && Lz.realms.includes(a.owner) && a.prov === b.prov);
  for (const a of losers) {
    const cavW = W.armies.reduce((m, id) => { const x = armyById(id); return m + (x ? armyCount(x, 'cav') : 0); }, 0);
    const drW = W.dragons.reduce((m, id) => { const d = dragonById(id); return m + (d && d.state !== 'dead' ? dragonMight(d) : 0); }, 0);
    let pursuit = cavW * 0.08 + drW * 35;
    for (const g of a.regs) { const k = Math.min(g.men, pursuit * g.men / Math.max(1, armyMen(a))); g.men -= k; Lz.loss += k; }
    a.regs = a.regs.filter(g => g.men >= 25);
    if (armyMen(a) < 50 || armyMen(a) * 8 < wMen) destroyArmy(a, 'annihilated in the rout');
  }
  const lossW = W.loss, lossL = Lz.loss;
  const val = clamp(lossL / 1000 * 1.3 + 2 - lossW / 1500, 1, 15);
  const wr = W.realms[0], lr = Lz.realms[0];
  if (wr !== WILD && lr !== WILD) {
    const war = warBetween(wr, lr);
    if (war) { const sgn = war.att.includes(wr) ? 1 : -1; war.battle = clamp(war.battle + sgn * val, -45, 45); }
    if (S.realms[wr]) S.realms[wr].prestige = clamp(S.realms[wr].prestige + val * 0.6, -100, 100);
    if (S.realms[lr]) S.realms[lr].prestige = clamp(S.realms[lr].prestige - val * 0.4, -100, 100);
  }
  const nm = u => (u === WILD ? 'a wild dragon' : S.realms[u].short);
  const txt = `Battle of ${P.name}: ${nm(wr)} defeats ${nm(lr)} (${fmtK(lossW)} vs ${fmtK(lossL)} lost).`;
  log(txt, W.realms.includes(S.player) ? 'good' : Lz.realms.includes(S.player) ? 'bad' : 'info', [...W.realms, ...Lz.realms]);
  if (wr !== WILD && lr !== WILD) for (const s of b.sides) for (const r of s.realms) if (S.realms[r]) S.realms[r].warExh += 0.4 + s.loss / 5000;
}

function retreatArmy(a) {
  a.battle = -1; a.next = -1; a.path = [];
  // find nearest safe friendly province
  const seen = new Set([a.prov]); let frontier = [a.prov]; let dest = -1;
  for (let depth = 0; depth < 8 && dest < 0; depth++) {
    const nf = [];
    for (const p of frontier) for (const q of M.provs[p].neighbors) {
      if (seen.has(q) || M.provs[q].waste) continue; seen.add(q);
      if (!canEnter(a.owner, q)) continue;
      nf.push(q);
      if (dest < 0 && friendlySide(S.provinces[q].controller, a.owner) && !hostileAt(q, a.owner)) dest = q;
    }
    frontier = nf;
  }
  if (dest < 0) { destroyArmy(a, 'destroyed with nowhere to retreat'); return; }
  const path = findPath(a.owner, a.prov, dest, { ignoreZoc: true });
  if (!path || !path.length) { destroyArmy(a, 'destroyed with nowhere to retreat'); return; }
  a.retreat = true; a.path = path; startStep(a);
}

/* ------------------------------------------------------------ sieges */
function dailySieges() {
  for (let p = 0; p < M.P; p++) {
    if (M.provs[p].waste) continue;
    const P = S.provinces[p], ctrl = P.controller;
    const bes = S.armies.filter(a => a.prov === p && a.battle < 0 && !a.retreat && a.next < 0 && atWar(a.owner, ctrl));
    const drs = S.dragons.filter(d => d.prov === p && d.state === 'siege' && d.battle < 0 && atWar(d.owner, ctrl));
    for (const a of bes) for (const id of a.dragons) { const d = dragonById(id); if (d && d.state === 'army' && !drs.includes(d)) drs.push(d); }
    if ((!bes.length && !drs.length) || S.battles.some(b => b.prov === p)) {
      if (P.siege) { P.siege.progress -= 4; if (P.siege.progress <= 0) P.siege = null; }
      continue;
    }
    const men = bes.reduce((m, a) => m + armyMen(a), 0);
    if (men < 800 && !drs.length) continue;
    const lead = bes.length ? bes.slice().sort((x, y) => armyMen(y) - armyMen(x))[0].owner : drs[0].owner;
    if (!P.siege) { P.siege = { progress: 0, by: lead, armies: [], day: 0 }; if (P.owner === S.player || lead === S.player) log(`Siege of ${P.name} begins.`, 'war', [P.owner, lead]); }
    P.siege.by = lead; P.siege.armies = bes.map(a => a.id); P.siege.day++;
    const L = S.realms[lead]; const walls = P.b.walls;
    let rate = 0;
    if (men >= 800) {
      rate = walls === 0 ? 100 / (6 + provDev(P) * 0.35) : 100 / (25 + 35 * walls);
      let engines = 0, circles = 0; for (const a of bes) for (const g of a.regs) { if (g.t === 'siege') engines++; if (g.t === 'mage') circles++; }
      rate *= (1 + 0.15 * Math.min(6, engines)) * (1 + Math.min(0.5, circles * 0.05)) * (1 + (L ? rmod(lead, 'siege') : 0));
      if (P.b.walls >= 3 && S.realms[ctrl] && S.realms[ctrl].key === 'dunmarrow') rate *= 0.8;
    }
    const ws = wardStrength(p, ctrl), wl = wardLevelAt(p);
    for (const d of drs) {
      rate += dragonMight(d) / 38 * riderMult(d) * doctrineOf(d.owner).dmg * (1 - ws) * (walls === 0 ? 2 : 1);
      if (wl > 0) { d.hp -= 9 * wl * (1 + rmod(ctrl, 'ward')); if (Math.random() < 0.3) R_bolt(p, d); }
      if (d.hp <= 0) { dragonDies(d, ctrl, `struck down by the ward-spires of ${P.name}`); scoreDragonKill(ctrl, d); }
      else if (d.hp < dragonMaxHp(d) * (doctrineOf(d.owner).flee + 0.05)) dragonFlee(d);
    }
    P.siege.progress += rate;
    if (P.siege.day % 15 === 0 && bes.length) {
      const r = Math.random();
      if (r < 0.1) { for (const a of bes) for (const g of a.regs) g.men = Math.round(g.men * 0.97); if (lead === S.player) log(`Disease spreads in the siege camp at ${P.name}.`, 'warn', [S.player]); }
      else if (r < 0.2) { P.siege.progress += 12; if (lead === S.player || P.owner === S.player) log(`The walls of ${P.name} are breached!`, 'war', [lead, P.owner]); }
    }
    P.garrison = Math.round(garrisonMax(p) * (1 - P.siege.progress / 100));
    if (P.siege.progress >= 100) occupyProvince(p, lead);
  }
}
function canStorm(p, rid) { const P = S.provinces[p]; return P.siege && P.b.walls > 0 && P.siege.progress >= 45 && P.siege.armies.some(id => { const a = armyById(id); return a && a.owner === rid; }); }
function stormWalls(p, rid) {
  const P = S.provinces[p]; if (!canStorm(p, rid)) return;
  const armies = P.siege.armies.map(armyById).filter(Boolean);
  const loss = (P.b.walls * 650 + 400) * randf(0.7, 1.3);
  const tot = armies.reduce((m, a) => m + armyMen(a), 0);
  for (const a of armies) { const sh = loss * armyMen(a) / tot; for (const g of a.regs) if (g.t !== 'mage') g.men = Math.max(0, g.men - sh * g.men / armyMen(a)); a.regs = a.regs.filter(g => g.men >= 25); a.morale *= 0.75; }
  const drag = armies.reduce((m, a) => m + a.dragons.length, 0);
  const ch = clamp((P.siege.progress - 35) / 100 + 0.12 * drag + (tot > 15000 ? 0.1 : 0), 0.05, 0.92);
  if (Math.random() < ch) { log(`${P.name} is taken by storm!`, 'war', [rid, P.owner]); occupyProvince(p, rid); }
  else { P.siege.progress = Math.max(0, P.siege.progress - 15); log(`The assault on ${P.name} is thrown back (${fmtK(loss)} lost).`, 'bad', [rid]); }
}
function occupyProvince(p, rid) {
  const P = S.provinces[p];
  const newCtrl = friendlySide(P.owner, rid) ? P.owner : rid;
  const prev = P.controller;
  P.controller = newCtrl; P.siege = null; P.garrison = newCtrl === P.owner ? garrisonMax(p) * 0.3 : 0;
  ownershipChanged();
  log(newCtrl === P.owner ? `${P.name} is liberated by ${S.realms[rid].short}.` : `${S.realms[rid].short} occupies ${P.name}.`, P.owner === S.player ? 'bad' : rid === S.player ? 'good' : 'info', [P.owner, rid, prev]);
  // stored dragons in a fallen eyrie
  if (newCtrl !== P.owner) for (const d of dragonsInEyrie(p)) eyrieFalls(d, p, rid);
}

/* ------------------------------------------------------------ monthly */
function monthlyMilitary() {
  const load = new Map();
  for (const a of S.armies) { const k = a.prov * 64 + (a.owner + 2); load.set(k, (load.get(k) || 0) + armyMen(a)); }
  for (const a of S.armies.slice()) {
    if (a.battle >= 0) continue;
    const P = S.provinces[a.prov], pr = M.provs[a.prov];
    const supply = (provDev(P) * 0.55 + 5) * TERRAIN[pr.terrain].supply * 1000 * (1 - P.devastation / 200);
    const men = load.get(a.prov * 64 + (a.owner + 2)) || 0;
    let attr = 0;
    if (men > supply) attr += Math.min(0.06, 0.01 * men / Math.max(1000, supply));
    if (!friendlySide(P.controller, a.owner)) attr += 0.01;
    if (attr > 0) { for (const g of a.regs) g.men *= 1 - attr; a.regs = a.regs.filter(g => g.men >= 25); if (men > supply) P.devastation = Math.min(100, P.devastation + 3); }
    if (!a.regs.length) { destroyArmy(a, 'lost to attrition'); continue; }
    // reinforce
    if (friendlySide(P.controller, a.owner) && !a.retreat) {
      const r = S.realms[a.owner];
      for (const g of a.regs) {
        const max = UNITS[g.t].men; if (g.men >= max) continue;
        const need = Math.min(max - g.men, max * 0.12, r.manpower);
        if (need <= 0) continue;
        g.men += need; r.manpower -= need;
        if (g.t === 'mage') r.gold -= need / 100 * 6; else r.gold -= need / 1000 * 2;
      }
    }
  }
}

/* ------------------------------------------------------------ strength estimates */
function armyStrength(a, foeCircles = 0) {
  let s = 0;
  for (const g of a.regs) s += g.men * (g.t === 'cav' ? 1.5 : g.t === 'siege' ? 0.3 : g.t === 'mage' ? 5 : 1) / 1000;
  s *= 0.5 + 0.5 * clamp(a.morale / maxMorale(a.owner), 0, 1);
  for (const id of a.dragons) { const d = dragonById(id); if (d && d.state !== 'dead') s += dragonValue(d, foeCircles); }
  return s;
}
function dragonValue(d, foeCircles = 0) {
  const base = dragonMight(d) * riderMult(d) * (d.hp / dragonMaxHp(d)) * 0.32;
  return base * Math.max(0.2, 1 - foeCircles * 0.055);
}
function realmMilitary(rid, foeCircles = 0) {
  let s = 0;
  for (const a of S.armies) if (a.owner === rid) s += armyStrength(a, foeCircles);
  for (const d of S.dragons) if (d.owner === rid && d.army < 0 && d.rider >= 0 && d.state !== 'dead') s += dragonValue(d, foeCircles);
  const r = S.realms[rid]; s += r.manpower / 4000 + Math.max(0, r.gold) / 250;
  return s;
}
