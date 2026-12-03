'use strict';
/* =====================================================================
   WYRMCROWN — control: how firmly a realm holds each of its provinces.
   Control (0–100) drifts each month toward a target made of distance,
   culture, faith, garrisons, dragons, temples, stability and the crown's
   decrees. Low control costs taxes and manpower, stops recruitment and
   breeds unrest; unrest boils over into revolt. A revolt left alive for a
   year hands the province back to the realm its people still call their
   own, or wrings a charter of liberties out of the crown.
   ===================================================================== */

const CTRL = {
  recruit: 40,      // control needed to raise troops
  unrest: 35,       // below this, unrest gathers
  revoltMonths: 12, // a revolt not crushed by then wins
  assimilate: 180,  // months at 60+ control before conquered people count themselves yours
  enforceDays: 360, // Enforce Rule: once a year per province
  harshDays: 720,   // Harsh Measures last two years
  fearDays: 1800,   // a crushed revolt keeps the province quiet for five years
};

// share of a province's taxes, production and manpower its owner receives:
// a quarter at no control, all of it from 50 up; half again under a charter; nothing in revolt
function ctrlF(P) {
  if (P.revolt) return 0;
  return clamp(0.25 + (P.ctrl == null ? 100 : P.ctrl) * 0.015, 0.25, 1) * (P.charter ? 0.5 : 1);
}
const homeAlive = P => P.home != null && P.home >= 0 && P.home !== P.owner && S.realms[P.home] && S.realms[P.home].alive;
// an army of at least a thousand stationed (not marching through) in the province
const troopsAt = (p, rid) => S.armies.some(a => a.owner === rid && a.prov === p && a.next < 0 && a.battle < 0 && !a.retreat && armyMen(a) >= 1000);
/* a dragon of the realm at rest (in its eyrie, on the ground, or with an army) keeps order where its shadow falls.
   Its age sets the weight and the reach: [control where it sits, rings of provinces around it];
   one province away counts half, two away a quarter; an unbonded dragon, with no rider to direct the fear, 60% */
const DRAGON_AWE = { hatchling: [8, 0], young: [15, 1], adult: [25, 1], elder: [30, 2], ancient: [40, 2] };
const AWE_RING = [1, 0.5, 0.25];
const dragonAtRest = d => d.prov >= 0 && (d.state === 'eyrie' || d.state === 'idle' || d.state === 'army');
const dragonAweAt = (d, k) => DRAGON_AWE[dragonClass(d)][0] * AWE_RING[k] * (d.rider >= 0 ? 1 : 0.6);
function dragonRing(d, p) {
  if (d.prov === p) return 0;
  const reach = DRAGON_AWE[dragonClass(d)][1], nb = M.provs[p].neighbors;
  if (reach >= 1 && nb.includes(d.prov)) return 1;
  if (reach >= 2 && nb.some(q => M.provs[q].neighbors.includes(d.prov))) return 2;
  return -1;
}
// the strongest dragon of the realm whose shadow reaches p (they do not add up)
function dragonAwe(p, rid) {
  let v = 0, d = null, ring = -1;
  for (const x of S.dragons) {
    if (x.owner !== rid || !dragonAtRest(x)) continue;
    const k = dragonRing(x, p); if (k < 0) continue;
    const w = dragonAweAt(x, k); if (w > v) { v = w; d = x; ring = k; }
  }
  return { v, d, ring };
}

/* every part of the target, for the tooltip: [label, points] */
function ctrlBreakdown(p) {
  const P = S.provinces[p], r = S.realms[P.owner]; if (!r) return [];
  const out = [];
  const add = (k, v) => { v = Math.round(v); if (v) out.push([k, v]); };
  add('Base', 55);
  if (r.capital === p) add('Seat of the crown', 50);
  else {
    const c = M.provs[r.capital], d = Math.hypot(M.provs[p].x - c.x, M.provs[p].y - c.y);
    add('Distance from the capital', -Math.min(25, Math.max(0, d - 200) / 20));
  }
  add('Stability', r.stability * 6);
  add('Advances', tmod(r.id, 'ctrl'));
  if (P.culture !== r.culture) add(`${CULTURES[P.culture] ? CULTURES[P.culture].name : 'Foreign'} people`, -10);
  if (P.faith !== r.faith) add(`${FAITHS[P.faith] ? FAITHS[P.faith].name : 'Foreign'} faith`, -15);
  if (homeAlive(P)) add(`Longs for ${S.realms[P.home].short}`, -15);
  else if (P.home != null && P.home >= 0 && P.home !== P.owner && S.realms[P.home]) add(`Remembers ${S.realms[P.home].short}`, -5);
  if (P.b.temple) add(P.b.temple >= 2 ? 'Cathedral' : 'Temple', P.b.temple >= 2 ? 15 : 10);
  if (P.b.walls) add('Walls and garrison', P.b.walls * 4);
  else if (M.provs[p].neighbors.some(q => S.provinces[q].owner === P.owner && S.provinces[q].b.walls >= 2)) add('A fortress nearby', 5);
  if (troopsAt(p, P.owner)) add('Troops stationed here', 15);
  const aw = dragonAwe(p, P.owner);
  if (aw.d) add(aw.ring === 0 ? `${aw.d.name} watches over it` : `${aw.d.name}'s shadow (from ${S.provinces[aw.d.prov].name})`, aw.v);
  if (P.fief >= 0) { const c = charById(P.fief); if (c && c.alive) add(`Fief of the dragonrider ${c.name}`, 10); }
  if (P.charter) add('Charter of liberties', 20);
  if (P.harsh > S.day) add('Harsh measures', 20);
  if (P.fear > S.day) add('A revolt crushed', 10);
  add('War exhaustion', -Math.min(15, r.warExh));
  add('Devastation', -Math.min(20, P.devastation / 5));
  add('Lasting effects', rmod(P.owner, 'ctrl') - tmod(P.owner, 'ctrl'));
  return out;
}
const ctrlTarget = p => clamp(ctrlBreakdown(p).reduce((s, [, v]) => s + v, 0), 0, 100);
// points a month toward a higher target; under a dragon's eye people fall in line faster (a tenth of its awe)
const ctrlRise = (r, awe = 0) => 2 + tmod(r.id, 'ctrlRise') + awe / 10;
const CTRL_FALL = 3;

/* ------------------------------------------------------------ monthly */
function monthlyControl() {
  for (const P of S.provinces) {
    const p = P.id; if (M.provs[p].waste || P.owner < 0) continue;
    const r = S.realms[P.owner]; if (!r || !r.alive) continue;
    if (P.ctrl == null) P.ctrl = 50;
    if (P.controller !== P.owner) { if (P.revolt) { P.revolt = null; R.polDirty = true; } continue; } // the war decides an occupied province
    const tgt = ctrlTarget(p), aw = dragonAwe(p, P.owner);
    P.ctrl = P.ctrl < tgt ? Math.min(tgt, P.ctrl + ctrlRise(r, aw.v)) : Math.max(tgt, P.ctrl - CTRL_FALL);
    if (P.revolt) { monthlyRevolt(P, r); continue; }
    // unrest gathers below 35 control; soldiers on the spot break it up, and so does a dragon's shadow (half its awe)
    const quell = (troopsAt(p, P.owner) ? 15 : 0) + aw.v * 0.5;
    let u = P.rebels || 0;
    if (P.ctrl < CTRL.unrest) u += (CTRL.unrest - P.ctrl) * 0.5 + (homeAlive(P) ? 3 : 0) - quell;
    else u -= 8 + quell;
    P.rebels = clamp(u, 0, 100);
    if (P.rebels >= 100) startRevolt(P);
    else if (isHuman(P.owner) && P.rebels >= 70 && !P.warned) { P.warned = true; log(`Unrest in ${P.name} is close to open revolt. Station an army there or enforce your rule.`, 'warn', [S.player]); }
    if (P.rebels < 50) P.warned = false;
    // a generation under a firm hand makes the conquered your own people
    if (P.home !== P.owner) {
      if (P.ctrl >= 60) P.assim = (P.assim || 0) + 1;
      if (P.assim >= CTRL.assimilate) {
        P.home = P.owner; P.assim = 0;
        if (P.owner === S.player) log(`The people of ${P.name} now count themselves subjects of ${r.short}.`, 'good', [S.player]);
      }
    }
  }
}

/* ------------------------------------------------------------ revolts */
function startRevolt(P) {
  const r = S.realms[P.owner], home = homeAlive(P) ? P.home : -1;
  P.revolt = { men: Math.round(1500 + provDev(P) * 180), day: S.day, home };
  P.rebels = 0; P.warned = false; P.garrison = 0; P.recruit = [];
  const why = home >= 0 ? `to return the province to ${S.realms[home].short}` : `against the rule of ${r.short}`;
  log(`Revolt in ${P.name}! ${fmtK(P.revolt.men)} rebels take up arms ${why}.`, P.owner === S.player ? 'bad' : 'info', [P.owner, home].filter(x => x >= 0));
  R.polDirty = true;
}
function monthlyRevolt(P, r) {
  const v = P.revolt;
  v.men = Math.round(v.men * 1.05 + provDev(P) * 20);
  P.devastation = Math.min(100, P.devastation + 3);
  // the fire spreads: neighbouring provinces of the same realm grow restless
  for (const q of M.provs[P.id].neighbors) { const Q = S.provinces[q]; if (Q.owner === P.owner && !Q.revolt && Q.ctrl != null) Q.ctrl = Math.max(0, Q.ctrl - 2); }
  const left = revoltMonthsLeft(P);
  if (left <= 0) revoltWins(P);
  else if (left === 3 && P.owner === S.player) log(`The rebels of ${P.name} will win in three months unless they are crushed.`, 'bad', [S.player]);
}
const revoltMonthsLeft = P => (P.revolt ? Math.max(0, CTRL.revoltMonths - Math.floor((S.day - P.revolt.day) / 30)) : 0);
function revoltWins(P) {
  const r = S.realms[P.owner], v = P.revolt, old = P.owner;
  const home = v.home >= 0 && S.realms[v.home] && S.realms[v.home].alive && v.home !== old ? v.home : -1;
  P.revolt = null; P.rebels = 0; P.warned = false;
  if (home >= 0) {
    // the province goes back to the realm its people still call their own
    P.owner = home; P.controller = home; P.ctrl = 60; P.charter = false; P.harsh = 0; P.assim = 0;
    P.build = null; P.recruit = []; P.siege = null; P.garrison = garrisonMax(P.id) * 0.5;
    if (!S.realms[old].claims.includes(P.id)) S.realms[old].claims.push(P.id);
    for (const d of dragonsInEyrie(P.id)) eyrieFalls(d, P.id, home);
    ownershipChanged(); cleanupAfterPeace();
    log(`${P.name} throws off the rule of ${r.short} and returns to ${S.realms[home].short}.`, old === S.player ? 'bad' : home === S.player ? 'good' : 'info', [old, home]);
  } else {
    // the rebels win a charter, and the crown loses face
    P.charter = true; P.charterDay = S.day; P.ctrl = Math.max(P.ctrl, 50); P.devastation = Math.min(100, P.devastation + 25);
    r.stability = Math.max(-3, r.stability - 1); r.prestige = clamp(r.prestige - 15, -100, 100);
    log(`The rebels of ${P.name} force a charter of liberties on ${r.short}: the province now keeps half its taxes and men. Stability −1.`, old === S.player ? 'bad' : 'info', [old]);
  }
  R.polDirty = true;
}
function crushRevolt(P) {
  P.revolt = null; P.rebels = 0; P.ctrl = Math.max(P.ctrl, 30); P.fear = S.day + CTRL.fearDays;
  log(`The revolt in ${P.name} is crushed.`, P.owner === S.player ? 'good' : 'info', [P.owner]);
  R.polDirty = true;
}
// every day: armies and dragons of the realm (or its allies) in a rebel province fight the rebels
function dailyRevolts() {
  for (const P of S.provinces) {
    const v = P.revolt; if (!v) continue;
    let dmg = 0;
    for (const a of S.armies) {
      if (a.prov !== P.id || a.battle >= 0 || a.retreat || a.next >= 0 || !(a.owner === P.owner || isAlly(a.owner, P.owner))) continue;
      dmg += armyStrength(a) * 22;
      const loss = Math.min(0.01, v.men / Math.max(1, armyMen(a)) * 0.006); // the rebels fight back
      for (const g of a.regs) if (g.t !== 'mage') g.men = Math.max(25, g.men * (1 - loss));
    }
    for (const d of S.dragons) {
      if (d.owner !== P.owner || d.prov !== P.id || d.battle >= 0 || !(d.state === 'idle' || d.state === 'scorch')) continue;
      dmg += dragonMight(d) * riderMult(d) * 4; P.devastation = Math.min(100, P.devastation + 0.4);
    }
    if (dmg <= 0) continue;
    v.men -= dmg; v.fought = S.day;
    if (v.men <= 0) crushRevolt(P);
  }
}

/* ------------------------------------------------------------ colours for the map and panels */
function ctrlColor(v) {
  return v < 35 ? mixHex('#c8321e', '#e08a2a', clamp(v / 35, 0, 1)) : v < 60 ? mixHex('#e08a2a', '#d8c040', (v - 35) / 25) : mixHex('#d8c040', '#4aa84a', clamp((v - 60) / 40, 0, 1));
}
const ctrlBadge = P => `<b style="color:${P.revolt ? '#ff5a3a' : ctrlColor(P.ctrl)}">${P.revolt ? 'Revolt' : Math.floor(P.ctrl)}</b>`;

/* ------------------------------------------------------------ the crown's decrees */
const enforceCost = P => Math.round(25 + provDev(P) * 2);
const harshCost = P => Math.round(30 + provDev(P) * 2);
function ownCheck(rid, P) {
  if (P.owner !== rid) return 'Not your province';
  if (P.controller !== rid) return 'The province is occupied';
  return '';
}
function canEnforce(rid, p) {
  const P = S.provinces[p], r = S.realms[rid], why = ownCheck(rid, P);
  if (why) return { ok: false, why };
  if (P.revolt) return { ok: false, why: 'Crush the revolt first' };
  if (P.enforced > S.day) return { ok: false, why: `Enforced recently: again on ${dateStr(P.enforced)}` };
  if (P.ctrl >= 100) return { ok: false, why: 'Already firmly held' };
  const c = enforceCost(P); if (r.crown < c) return { ok: false, why: `Needs ${c} Crown points` };
  return { ok: true, cost: c };
}
function enforceRule(rid, p) {
  const v = canEnforce(rid, p); if (!v.ok) return false;
  const P = S.provinces[p]; S.realms[rid].crown -= v.cost;
  P.ctrl = Math.min(100, P.ctrl + 20); P.rebels = Math.max(0, (P.rebels || 0) - 30); P.enforced = S.day + CTRL.enforceDays;
  return true;
}
function canHarsh(rid, p) {
  const P = S.provinces[p], r = S.realms[rid], why = ownCheck(rid, P);
  if (why) return { ok: false, why };
  if (P.harsh > S.day) return { ok: false, why: `In force until ${dateStr(P.harsh)}` };
  const c = harshCost(P); if (r.sword < c) return { ok: false, why: `Needs ${c} Sword points` };
  return { ok: true, cost: c };
}
function harshMeasures(rid, p) {
  const v = canHarsh(rid, p); if (!v.ok) return false;
  const P = S.provinces[p]; S.realms[rid].sword -= v.cost;
  P.harsh = S.day + CTRL.harshDays; P.rebels = Math.max(0, (P.rebels || 0) - 40); P.devastation = Math.min(100, P.devastation + 15);
  if (P.revolt) P.revolt.men = Math.round(P.revolt.men * 0.75);
  return true;
}
function canCharter(rid, p) {
  const P = S.provinces[p], why = ownCheck(rid, P);
  if (why) return { ok: false, why };
  if (S.realms[rid].capital === p && !P.charter) return { ok: false, why: 'Not in your capital' };
  if (P.charter && P.charterDay + DPY * 2 > S.day) return { ok: false, why: `It cannot be revoked before ${dateStr(P.charterDay + DPY * 2)}` };
  return { ok: true };
}
// granting a charter buys peace with half the province's yield; it ends a revolt against your rule at once
function toggleCharter(rid, p) {
  if (!canCharter(rid, p).ok) return false;
  const P = S.provinces[p];
  if (P.charter) { P.charter = false; P.ctrl = Math.max(0, P.ctrl - 15); return true; }
  P.charter = true; P.charterDay = S.day;
  if (P.revolt && P.revolt.home < 0) { P.revolt = null; P.rebels = 0; P.ctrl = Math.max(P.ctrl, 40); R.polDirty = true; log(`The rebels of ${P.name} lay down their arms for a charter of liberties.`, P.owner === S.player ? 'good' : 'info', [P.owner]); }
  return true;
}

/* ------------------------------------------------------------ set-up, conquest, old saves */
function initControl() {
  for (const P of S.provinces) {
    Object.assign(P, { home: P.owner, ctrl: 100, rebels: 0, revolt: null, charter: false, harsh: 0, fear: 0, enforced: 0, assim: 0 });
  }
  for (const P of S.provinces) if (P.owner >= 0 && !M.provs[P.id].waste) P.ctrl = Math.round(ctrlTarget(P.id));
}
// a province changes hands at the peace table
function conquered(P, newOwner) {
  P.ctrl = P.home === newOwner ? 50 : 10;
  Object.assign(P, { rebels: 0, revolt: null, charter: false, harsh: 0, fear: 0, enforced: 0, assim: 0, warned: false });
}
// saves from before control: integrated provinces start well held, the rest barely
function migrateControl() {
  for (const P of S.provinces) {
    if (P.ctrl != null) continue;
    const cores = P.cores || [];
    P.home = cores.includes(P.owner) ? P.owner : cores.length ? cores[0] : P.owner;
    Object.assign(P, { ctrl: cores.includes(P.owner) ? 70 : 20, rebels: 0, revolt: null, charter: false, harsh: 0, fear: 0, enforced: 0, assim: 0 });
    delete P.cores; delete P.unrest;
  }
}

/* ------------------------------------------------------------ the computer's hand */
function aiControl(r) {
  const ps = realmProvs(r.id).map(p => S.provinces[p]).filter(P => P.controller === r.id).sort((a, b) => a.ctrl - b.ctrl);
  for (const P of ps) {
    if (P.revolt) {
      // no army near enough? buy the rebels off, or put the province to the sword
      if (P.revolt.home < 0 && !P.charter && chance(0.25)) toggleCharter(r.id, P.id);
      else if (r.sword >= harshCost(P) + 60) harshMeasures(r.id, P.id);
      continue;
    }
    if (P.ctrl >= 45 && !(P.rebels > 30)) break;
    if (P.rebels > 40 && r.sword >= harshCost(P) + 80) harshMeasures(r.id, P.id);
    if (r.crown >= enforceCost(P) + 40 + (P.ctrl >= 35 ? aiSave(r, 'crown') : 0)) enforceRule(r.id, P.id);
    if (!P.charter && P.rebels > 60 && ctrlTarget(P.id) < CTRL.unrest - 5 && !troopsAt(P.id, r.id)) toggleCharter(r.id, P.id);
  }
}
// the province an idle army should march to: a revolt, or unrest close to one, that no other army is seeing to
function aiRevoltTarget(a) {
  const ax = M.provs[a.prov].x, ay = M.provs[a.prov].y;
  let best = -1, bd = Infinity;
  for (const p of realmProvs(a.owner)) {
    const P = S.provinces[p]; if (!P.revolt && !(P.rebels > (a.prov === p ? 20 : 60))) continue; // once there, stay until it calms down
    if (P.controller !== a.owner) continue;
    const taken = S.armies.some(x => x !== a && x.owner === a.owner && (x.prov === p || (x.path.length && x.path[x.path.length - 1] === p) || x.next === p));
    if (taken && a.prov !== p) continue;
    const d = Math.hypot(M.provs[p].x - ax, M.provs[p].y - ay) / (P.revolt ? 2 : 1);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
