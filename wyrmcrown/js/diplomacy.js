'use strict';
/* =====================================================================
   WYRMCROWN — diplomacy: opinion, dread, alliances, war and peace
   ===================================================================== */

const TRUCE_DAYS = 5 * DPY;

function addOpinion(a, b, v, reason, decay, cap = 200) {
  const r = S.realms[a]; if (!r || a === b) return;
  const list = r.opMods[b] = r.opMods[b] || [];
  const ex = list.find(m => m.reason === reason);
  if (ex) { ex.v = clamp(ex.v + v, -cap, cap); ex.decay = decay; } else list.push({ v: clamp(v, -cap, cap), reason, decay });
}
function opinionBreakdown(a, b) {
  const A = S.realms[a], B = S.realms[b]; const out = [];
  if (!A || !B || a === b) return out;
  for (const m of (A.opMods[b] || [])) if (Math.abs(m.v) >= 1) out.push([m.reason, m.v]);
  if (A.faith === B.faith) out.push(['Same faith', 20]);
  else if (A.faith === 'thirteen' || B.faith === 'thirteen') out.push(['Followers of the Thirteen', -40]);
  else if ((A.faith === 'kindled' && B.faith === 'veiled') || (A.faith === 'veiled' && B.faith === 'kindled')) out.push(['Heretics of the Flame', -30]);
  else out.push(['Different faith', -8]);
  if (isAlly(a, b)) out.push(['Allies', 40]);
  if (atWar(a, b)) out.push(['At war', -120]);
  if (A.truces[b] > S.day) out.push(['Recent war', -20]);
  const dr = A.dread[b] || 0; if (dr >= 1) out.push(['Dread', -Math.round(dr)]);
  if (B.wyrmcrown && A.faith === 'kindled') out.push(['Bears the Wyrmcrown', 15]);
  const wingGap = realmDragons(b).filter(d => d.rider >= 0).length - realmDragons(a).filter(d => d.rider >= 0).length;
  if (wingGap >= 2) out.push(['Fear of their wings', -6 * wingGap]);
  if (_borderCache(a).has(b)) out.push(['Neighbours', -10]);
  return out;
}
let _bc = { day: -1, map: new Map() };
function _borderCache(a) {
  if (_bc.day !== S.day || _bc.ver !== S.ownVer) { _bc = { day: S.day, ver: S.ownVer, map: new Map() }; }
  if (!_bc.map.has(a)) _bc.map.set(a, new Set(neighborsOf(a)));
  return _bc.map.get(a);
}
function opinion(a, b) { let s = 0; for (const [, v] of opinionBreakdown(a, b)) s += v; return clamp(Math.round(s), -200, 200); }

function addDread(actor, victim, amount, p) {
  if (actor === WILD || !S.realms[actor]) return;
  const A = S.realms[actor]; const px = M.provs[p].x, py = M.provs[p].y;
  for (const r of S.realms) {
    if (r.id === actor || !r.alive) continue;
    const c = M.provs[r.capital]; const d = Math.hypot(c.x - px, c.y - py);
    let f = r.id === victim ? 1.5 : clamp(1 - d / 950, 0, 1);
    if (f <= 0) continue;
    if (r.faith === A.faith) f *= 1.2;
    r.dread[actor] = Math.min(200, (r.dread[actor] || 0) + amount * f * (1 - Math.min(0.8, rmod(actor, 'dread'))));
  }
}

/* ------------------------------------------------------------ alliances & actions */
function formAlliance(a, b) { const A = S.realms[a], B = S.realms[b]; if (!A.allies.includes(b)) A.allies.push(b); if (!B.allies.includes(a)) B.allies.push(a); }
function breakAlliance(a, b, silent) {
  const A = S.realms[a], B = S.realms[b];
  A.allies = A.allies.filter(x => x !== b); B.allies = B.allies.filter(x => x !== a);
  addOpinion(b, a, -40, 'Broke our alliance', 1);
  if (!silent) log(`${A.short} breaks its alliance with ${B.short}.`, 'info', [a, b]);
}
const DIP = {
  improve: { name: 'Improve Relations', cost: 25, pts: 'envoy' },
  gift: { name: 'Send Gift' },
  claim: { name: 'Fabricate Claim', cost: 50, pts: 'envoy' },
};
function improveRelations(a, b) {
  const A = S.realms[a]; if (A.envoy < DIP.improve.cost) return false;
  A.envoy -= DIP.improve.cost; addOpinion(b, a, 25 * (1 + rmod(a, 'opin')), 'Improved relations', 1.5, 50); return true;
}
function giftCost(a) { return Math.max(30, Math.round(Math.abs(S.realms[a].ledger ? S.realms[a].ledger.income : 20) * 3)); }
function sendGift(a, b) {
  const A = S.realms[a], amt = giftCost(a); if (A.gold < amt) return false;
  A.gold -= amt; S.realms[b].gold += amt; addOpinion(b, a, 30, 'Received gifts', 1.5, 60); return true;
}
const claimCost = a => Math.round(DIP.claim.cost * (1 - Math.min(0.6, rmod(a, 'claim'))));
function fabricateClaim(a, p) {
  const A = S.realms[a], c = claimCost(a); if (A.envoy < c || A.claims.includes(p)) return false;
  A.envoy -= c; A.claims.push(p); addOpinion(S.provinces[p].owner, a, -20, 'Fabricated claims', 0.5); return true;
}
function grantAccess(owner, guest) { const O = S.realms[owner]; if (!O.access.includes(guest)) O.access.push(guest); }

/* ------------------------------------------------------------ war */
function casusBelli(a, b) {
  const A = S.realms[a], B = S.realms[b];
  if (A.claims.some(p => S.provinces[p].owner === b) || realmProvs(b).some(p => S.provinces[p].home === a)) return { key: 'claim', name: 'Reconquest of Claims' };
  if (A.faith !== B.faith && ((A.faith === 'kindled' && B.faith === 'veiled') || (A.faith === 'veiled' && B.faith === 'kindled') || A.faith === 'thirteen' || B.faith === 'thirteen')) return { key: 'holy', name: 'Holy War' };
  if ((A.dread[b] || 0) > 60) return { key: 'contain', name: 'Containment' };
  return { key: 'none', name: 'No Casus Belli' };
}
function declareWar(att, def, cbKey) {
  if (att === def || atWar(att, def) || !S.realms[def].alive) return null;
  const A = S.realms[att], D = S.realms[def];
  if (A.truces[def] > S.day) { A.stability = Math.max(-3, A.stability - 2); A.prestige -= 20; }
  if (isAlly(att, def)) breakAlliance(att, def, true);
  const cb = cbKey || casusBelli(att, def).key;
  if (cb === 'none') { A.stability = Math.max(-3, A.stability - 1); for (const r of S.realms) if (r.id !== att) r.dread[att] = (r.dread[att] || 0) + 12; }
  const w = { id: nid(), name: `${A.adj}–${D.adj} War`, att: [att], def: [def], aLead: att, dLead: def, cb, start: S.day, battle: 0, dragons: 0 };
  if (cb === 'coalition') w.name = `Coalition War against ${D.short}`;
  S.wars.push(w);
  A.lastAttack = S.day;
  log(`${A.short} declares war on ${D.short}!`, 'world', [att, def]);
  if (isHuman(def) && typeof showModal === 'function') {
    const cbName = { claim: 'Reconquest of Claims', holy: 'Holy War', contain: 'Containment', none: 'No Casus Belli', coalition: 'Coalition' }[cb] || cb;
    const wings = realmDragons(att).filter(d => d.rider >= 0).map(d => d.name);
    showModal({ title: `${A.short} Declares War!`, art: 'fire', artDragon: wings.length ? realmDragons(att).find(d => d.rider >= 0).key : null,
      html: `<p><b>${esc(A.name)}</b> has declared war on you. Casus belli: <b>${cbName}</b>.</p><p class="muted">Their strength: ${Math.round(realmMilitary(att))} (yours ${Math.round(realmMilitary(def))}) · Their dragons: ${wings.length ? esc(wings.join(', ')) : 'none'}</p>`,
      opts: [{ label: 'To arms!', cls: 'primary', fn: () => {} }] });
  }
  // defensive allies
  for (const al of D.allies.slice()) {
    if (al === att || atWar(al, def)) continue;
    if (isHuman(al)) { askPlayerToJoin(w, def, 'def'); continue; }
    if (aiWillJoin(al, def, att, true)) joinWar(w, al, 'def');
    else { breakAlliance(al, def, true); addOpinion(def, al, -60, 'Abandoned us', 0.8); log(`${S.realms[al].short} refuses the call to arms of ${D.short}.`, 'info', [al, def]); }
  }
  for (const al of A.allies.slice()) {
    if (al === def || atWar(al, att) || !S.realms[al].alive) continue;
    if (isHuman(al)) { askPlayerToJoin(w, att, 'att'); continue; }
    if (aiWillJoin(al, att, def, false)) joinWar(w, al, 'att');
  }
  R.polDirty = true;
  return w;
}
function joinWar(w, rid, side) {
  if (w.att.includes(rid) || w.def.includes(rid)) return;
  w[side].push(rid);
  log(`${S.realms[rid].short} joins the ${w.name} on the side of ${S.realms[side === 'att' ? w.aLead : w.dLead].short}.`, 'info', [rid, w.aLead, w.dLead]);
  R.polDirty = true;
}

function sideDev(list) { let s = 0; for (const r of list) s += realmDev(r); return Math.max(1, s); }
function warScore(w, rid) {
  // returns score from rid's side perspective (-100..100)
  let occA = 0, occD = 0;
  for (let p = 0; p < M.P; p++) {
    const P = S.provinces[p]; if (P.controller === P.owner) continue;
    const dv = provDev(P);
    if (w.def.includes(P.owner) && w.att.includes(P.controller)) occA += dv * (realm(P.owner).capital === p ? 1.5 : 1);
    if (w.att.includes(P.owner) && w.def.includes(P.controller)) occD += dv * (realm(P.owner).capital === p ? 1.5 : 1);
  }
  const occ = occA / sideDev(w.def) * 100 - occD / sideDev(w.att) * 100;
  let ws = occ * 0.9 + w.battle + w.dragons;
  ws = clamp(ws, -100, 100);
  return w.att.includes(rid) ? ws : -ws;
}
function provPeaceCost(w, p, loserSide) {
  const P = S.provinces[p]; const base = provDev(P) / sideDev(loserSide) * 100;
  return Math.max(2, base * (S.realms[P.owner].capital === p ? 1.6 : 1) + 1.5);
}
function goldPeaceCost(amount, loser) { const inc = S.realms[loser].ledger ? Math.max(5, S.realms[loser].ledger.income) : 10; return amount / (inc * 12) * 30; }
function peaceTermsCost(w, terms) {
  // terms: { winner: rid, provs: [], gold: n }
  const winSide = w.att.includes(terms.winner) ? w.att : w.def, loseSide = winSide === w.att ? w.def : w.att;
  let c = 0; for (const p of terms.provs) c += provPeaceCost(w, p, loseSide);
  if (terms.gold) c += goldPeaceCost(terms.gold, loseSide === w.att ? w.aLead : w.dLead);
  return Math.round(c);
}
function makePeace(w, terms) {
  // terms: { winner, provs, gold } ; white peace if provs empty and gold 0
  S.wars = S.wars.filter(x => x !== w);
  const winSide = terms.winner != null ? (w.att.includes(terms.winner) ? w.att : w.def) : null;
  const loserLead = winSide ? (winSide === w.att ? w.dLead : w.aLead) : null;
  const all = [...w.att, ...w.def];
  for (const p of terms.provs || []) {
    const P = S.provinces[p]; const old = P.owner;
    let newOwner = winSide.includes(P.controller) ? P.controller : terms.winner;
    P.owner = newOwner; P.controller = newOwner; P.siege = null; P.recruit = []; P.build = null;
    conquered(P, newOwner); // control starts low; the people still look to whoever they call their own (P.home)
    addDread(newOwner, old, provDev(P) * 1.3, p);
    S.realms[newOwner].claims = S.realms[newOwner].claims.filter(x => x !== p);
    for (const d of dragonsInEyrie(p)) eyrieFalls(d, p, newOwner);
  }
  if (terms.gold && loserLead != null) { const g = Math.min(terms.gold, Math.max(0, S.realms[loserLead].gold)); S.realms[loserLead].gold -= g; S.realms[terms.winner].gold += g; }
  // revert occupation between participants
  for (const P of S.provinces) {
    if (P.controller !== P.owner && all.includes(P.owner) && all.includes(P.controller)) { P.controller = P.owner; P.siege = null; }
    if (P.siege && all.includes(P.owner)) P.siege = null;
  }
  for (const a of w.att) for (const d of w.def) { S.realms[a].truces[d] = S.day + TRUCE_DAYS; S.realms[d].truces[a] = S.day + TRUCE_DAYS; }
  if (winSide) {
    const wl = S.realms[terms.winner]; wl.prestige = clamp(wl.prestige + 10 + (terms.provs || []).length * 2, -100, 100);
    if ((terms.provs || []).length || terms.gold) { // a victory the missions count, and plunder for a hungry north
      wl.warsWon = (wl.warsWon || 0) + 1; wl.lastWin = S.day;
      const lk = S.realms[loserLead].key; wl.beat = wl.beat || {}; wl.beat[lk] = (wl.beat[lk] || 0) + 1;
    }
    statusPeace(terms.winner, loserLead);
    S.realms[loserLead].prestige = clamp(S.realms[loserLead].prestige - 10, -100, 100);
  }
  for (const r of all) S.realms[r].warExh = Math.max(0, S.realms[r].warExh - 3);
  ownershipChanged();
  cleanupAfterPeace();
  const pn = (terms.provs || []).length;
  const txt = !winSide || (!pn && !terms.gold) ? `White peace ends the ${w.name}.` : `${S.realms[terms.winner].short} wins the ${w.name}` + (pn ? `, taking ${pn} province${pn > 1 ? 's' : ''}` : '') + (terms.gold ? `${pn ? ' and' : ','} ${terms.gold} gold` : '') + '.';
  log(txt, 'world', all);
}
function cleanupAfterPeace() {
  for (const r of S.realms) {
    if (!r.alive) continue;
    if (realmProvs(r.id).length === 0) eliminateRealm(r.id);
    else if (S.provinces[r.capital].owner !== r.id) {
      const ps = realmProvs(r.id).sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a])); r.capital = ps[0];
    }
  }
  for (const a of S.armies.slice()) {
    if (a.battle >= 0) continue;
    const need = a.next >= 0 ? a.next : a.prov;
    if (!canEnter(a.owner, a.prov) || (a.next >= 0 && !canEnter(a.owner, a.next))) {
      const r = S.realms[a.owner]; if (!r.alive) { destroyArmy(a); continue; }
      a.prov = r.capital; a.next = -1; a.path = []; a.retreat = false;
    }
  }
  for (const d of S.dragons) {
    if (d.state === 'dead' || d.owner === WILD) continue;
    if (d.state === 'scorch' || d.state === 'siege') d.state = 'idle';
  }
}
function eliminateRealm(rid) {
  const r = S.realms[rid]; r.alive = false;
  for (const a of S.armies.filter(x => x.owner === rid)) destroyArmy(a);
  for (const d of realmDragons(rid)) goWild(d, `loses its masters as ${r.short} falls, and flies into the wild`);
  for (const o of S.realms) { o.allies = o.allies.filter(x => x !== rid); }
  for (const w of S.wars.slice()) {
    w.att = w.att.filter(x => x !== rid); w.def = w.def.filter(x => x !== rid);
    if (!w.att.length || !w.def.length) S.wars = S.wars.filter(x => x !== w);
    else { if (w.aLead === rid) w.aLead = w.att[0]; if (w.dLead === rid) w.dLead = w.def[0]; }
  }
  log(`${r.name} has fallen and passes from the chronicle.`, 'world', [rid]);
  if (rid === S.player && S.observer && typeof observerLostRealm === 'function') observerLostRealm(r);
  else if (rid === S.player && typeof gameOver === 'function') gameOver(false);
}

/* ------------------------------------------------------------ monthly */
function monthlyDiplomacy() {
  for (const r of S.realms) {
    if (!r.alive) continue;
    for (const b in r.opMods) {
      r.opMods[b] = r.opMods[b].filter(m => {
        if (m.decay > 0) { if (m.v > 0) m.v = Math.max(0, m.v - m.decay); else m.v = Math.min(0, m.v + m.decay); }
        return m.decay === 0 || Math.abs(m.v) >= 1;
      });
    }
    for (const b in r.dread) { r.dread[b] = Math.max(0, r.dread[b] * 0.985 - 0.25); if (r.dread[b] <= 0) delete r.dread[b]; }
    for (const b in r.truces) if (r.truces[b] <= S.day) delete r.truces[b];
    r.access = r.access.filter(g => !atWar(r.id, g) && S.realms[g].alive);
  }
  // coalitions
  for (const X of S.realms) {
    if (!X.alive) continue;
    const members = S.realms.filter(r => r.alive && r.id !== X.id && (r.dread[X.id] || 0) > 55 && opinion(r.id, X.id) < 0 && !isAlly(r.id, X.id) && !(r.truces[X.id] > S.day) && !isHuman(r.id));
    if (members.length < 3 || atWar(members[0].id, X.id)) continue;
    const pow = members.reduce((m, r) => m + realmMilitary(r.id), 0);
    if (pow < realmMilitary(X.id) * 1.15 || !chance(0.25)) continue;
    const lead = members.slice().sort((a, b) => realmMilitary(b.id) - realmMilitary(a.id))[0];
    const w = declareWar(lead.id, X.id, 'coalition');
    if (w) { for (const m of members) if (m !== lead && !atWar(m.id, X.id)) joinWar(w, m.id, 'att'); for (const m of members) m.dread[X.id] *= 0.6; }
  }
}
