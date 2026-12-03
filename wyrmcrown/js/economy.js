'use strict';
/* =====================================================================
   WYRMCROWN — economy: income, upkeep, buildings, development, advances
   ===================================================================== */

// how much of a province's yield reaches its owner depends on control (ctrlF, control.js)
const devastF = P => 1 - P.devastation / 100 * 0.85;

// Crown, Envoy and Sword points a month: 3, plus the ruler's skill, plus lasting effects of missions
function pointsIncome(rid, k) {
  const r = S.realms[rid], ru = charById(r.ruler);
  return 3 + (ru ? ru[{ crown: 'adm', envoy: 'dip', sword: 'mil' }[k]] : 0) + rmod(rid, k + 'M');
}
function maxManpower(rid) {
  let s = 0;
  for (const p of realmProvs(rid)) { const P = S.provinces[p]; s += P.dev.mp * 520 * (P.b.barracks ? 1.5 : 1) * ctrlF(P); }
  return Math.round((4000 + s) * (1 + rmod(rid, 'mp')));
}
function forceLimit(rid) {
  let fl = 6;
  for (const p of realmProvs(rid)) { const P = S.provinces[p]; fl += provDev(P) * 0.095 * ctrlF(P) + (P.b.barracks ? 1 : 0); }
  return Math.round(fl + rmod(rid, 'fl'));
}
function realmRegs(rid) { let n = 0; for (const a of S.armies) if (a.owner === rid) for (const r of a.regs) if (r.t !== 'mage') n++; return n; }
function realmMageCircles(rid) { let n = 0; for (const a of S.armies) if (a.owner === rid) for (const r of a.regs) if (r.t === 'mage') n++; return n; }
function dragonUpkeep(d) { return { hatchling: 0.5, young: 1.5, adult: 3, elder: 4.5, ancient: 6 }[dragonClass(d)]; }
function eyrieCapacity(rid) { let c = 0; for (const p of realmProvs(rid)) c += S.provinces[p].b.eyrie * 2; return c; }

function calcLedger(rid) {
  const r = S.realms[rid];
  const L = { tax: 0, prod: 0, aeIn: 0.5, mpIn: 0, armyUp: 0, fortUp: 0, dragonUp: 0, trainUp: 0, wardAe: 0, mageAe: 0, interest: 0, overFL: 0 };
  for (const p of realmProvs(rid)) {
    const P = S.provinces[p];
    L.fortUp += P.b.walls * 0.32; L.wardAe += P.b.wards * 0.25;
    if (P.controller !== rid || P.revolt) continue;
    const cf = ctrlF(P) * (P.fief >= 0 ? 0.7 : 1), df = devastF(P); // a rider's fief keeps 30% for its lord
    L.tax += P.dev.tax * 0.28 * (P.b.temple ? 1.4 : 1) * cf * df;
    L.prod += P.dev.prod * GOODS[P.good].v * 0.1 * (P.b.market ? 1.5 : 1) * cf * df;
    if (GOODS[P.good].aether) L.aeIn += 0.5 * cf;
    if (P.b.mine) L.aeIn += 1.2; if (P.b.arcanum) L.aeIn += 0.4;
    L.mpIn += P.dev.mp * 55 * (P.b.barracks ? 1.5 : 1) * cf * df;
  }
  L.tax *= 1 + r.stability * 0.05 + r.adv.state * 0.04;
  L.prod *= 1 + r.adv.commerce * 0.05;
  if (r.key === 'merrowgate') L.prod *= 1.15;
  if (r.key === 'orreth') L.aeIn *= 1.25;
  // lasting effects of missions and the story of the age
  L.tax *= 1 + rmod(rid, 'tax'); L.prod *= 1 + rmod(rid, 'prod'); L.aeIn *= Math.max(0, 1 + rmod(rid, 'aether')); L.mpIn *= 1 + rmod(rid, 'mp');
  const fl = forceLimit(rid), regs = realmRegs(rid);
  const over = regs > fl ? 1 + (regs - fl) / fl * 1.5 : 1; L.overFL = Math.max(0, regs - fl);
  for (const a of S.armies) {
    if (a.owner !== rid) continue;
    for (const g of a.regs) { L.armyUp += UNITS[g.t].upkeep * (g.merc ? 1.8 : 1) * (g.t === 'mage' ? 1 : over) * (0.5 + 0.5 * g.men / UNITS[g.t].men); if (g.t === 'mage') L.mageAe += UNITS.mage.aeUpkeep; }
  }
  for (const d of realmDragons(rid)) { L.dragonUp += dragonUpkeep(d); L.trainUp += trainCost(d); }
  if (r.gold < 0) L.interest = Math.min(10, -r.gold * 0.015);
  L.income = L.tax + L.prod;
  L.expense = L.armyUp + L.fortUp + L.dragonUp + L.trainUp + L.interest;
  L.total = L.income - L.expense;
  L.aeTotal = L.aeIn - L.wardAe - L.mageAe;
  return L;
}

function monthlyEconomy() {
  for (const r of S.realms) {
    if (!r.alive) continue;
    const L = calcLedger(r.id); r.ledger = L;
    r.gold += L.total; r.aether = Math.max(0, r.aether + L.aeTotal);
    const mm = maxManpower(r.id); r.manpower = Math.min(mm, r.manpower + L.mpIn);
    for (const k of ['crown', 'envoy', 'sword']) r[k] = Math.min(999, r[k] + pointsIncome(r.id, k));
    r.prestige *= 0.99;
    r.warExh = Math.max(0, r.warExh - (inAnyWar(r.id) ? 0.1 : 1));
    if (r.gold < -(120 + Math.max(0, L.income) * 5)) {
      // bankruptcy: debts repudiated at a terrible price
      r.gold = 0; r.stability = Math.max(-3, r.stability - 2); r.prestige = clamp(r.prestige - 25, -100, 100);
      for (const a of S.armies.filter(x => x.owner === r.id)) { a.regs = a.regs.filter(g => !g.merc); for (const g of a.regs) g.men = Math.round(g.men * 0.6); a.morale *= 0.5; if (!a.regs.length) destroyArmy(a); }
      for (const P of S.provinces) if (P.owner === r.id && P.build) P.build = null;
      log(`${r.short} is bankrupt! Its creditors are ruined, its soldiers unpaid, and its court in disarray.`, 'world', [r.id]);
    } else if (r.gold < 0 && chance(0.15)) {
      for (const a of S.armies) if (a.owner === r.id) for (const g of a.regs) g.men = Math.round(g.men * 0.95);
      if (r.id === S.player) log(`Your treasury is empty. Unpaid soldiers are deserting.`, 'bad', [r.id]);
    }
    if (r.aether <= 0) { for (const a of S.armies) if (a.owner === r.id) for (const g of a.regs) if (g.t === 'mage') g.men = Math.round(g.men * 0.92); }
  }
  // provinces
  for (const P of S.provinces) {
    if (P.devastation > 0 && !P.burning) P.devastation = Math.max(0, P.devastation - (P.siege ? 0 : 2.5));
    const gm = garrisonMax(P.id);
    if (!P.siege && !P.revolt) P.garrison = Math.min(gm, P.garrison + gm * 0.12);
  }
}

/* ------------------------------------------------------------ buildings */
function buildLevelNext(P, key) { return P.b[key]; } // index of next level
function buildCost(rid, key, lvl) {
  const B = BUILDINGS[key]; const r = S.realms[rid];
  return { gold: Math.round(B.cost[lvl] * (1 - r.adv.state * 0.03) * (1 - rmod(rid, 'build'))), aether: B.aether ? B.aether[lvl] : 0, days: B.days[lvl] };
}
function canBuild(rid, p, key) {
  const P = S.provinces[p], B = BUILDINGS[key], r = S.realms[rid];
  if (P.owner !== rid) return { ok: false, why: 'Not your province' };
  if (P.controller !== rid) return { ok: false, why: 'Province is occupied' };
  if (P.build) return { ok: false, why: 'Already building' };
  const lvl = P.b[key]; if (lvl >= B.levels.length) return { ok: false, why: 'Fully built' };
  if (key === 'mine' && !M.provs[p].emberglass) return { ok: false, why: 'Needs emberglass' };
  if (r.adv[B.reqTrack] < B.req[lvl]) return { ok: false, why: `Needs ${ADVANCES[B.reqTrack].name} ${B.req[lvl]}` };
  const c = buildCost(rid, key, lvl);
  if (r.gold < c.gold) return { ok: false, why: `Needs ${c.gold} gold` };
  if (r.aether < c.aether) return { ok: false, why: `Needs ${c.aether} aether` };
  return { ok: true, cost: c };
}
function startBuild(rid, p, key) {
  const v = canBuild(rid, p, key); if (!v.ok) return false;
  const r = S.realms[rid]; r.gold -= v.cost.gold; r.aether -= v.cost.aether;
  S.provinces[p].build = { b: key, days: v.cost.days, total: v.cost.days };
  return true;
}
function dailyBuilds() {
  for (const P of S.provinces) {
    if (P.build) {
      if (P.controller !== P.owner || P.revolt) continue;
      P.build.days--;
      if (P.build.days <= 0) {
        const k = P.build.b; P.b[k]++; P.build = null;
        if (k === 'walls') P.garrison = garrisonMax(P.id);
        if (k === 'wards' || k === 'walls') R.polDirty = true;
        if (P.owner === S.player) log(`${BUILDINGS[k].levels[P.b[k] - 1]} completed in ${P.name}.`, 'good', [S.player]);
      }
    }
    if (P.recruit.length) {
      // all queued regiments train side by side and muster into one army
      const own = P.recruit[0].owner;
      if (P.controller !== own) continue;
      const sp = P.b.barracks ? 1.25 : 1;
      for (const q of P.recruit) q.days -= sp;
      const done = P.recruit.filter(q => q.days <= 0);
      if (done.length) {
        P.recruit = P.recruit.filter(q => q.days > 0);
        let a = S.armies.find(x => x.owner === own && x.prov === P.id && x.next < 0 && x.battle < 0 && !x.retreat);
        for (const q of done) { const reg = { t: q.t, men: UNITS[q.t].men }; if (a) a.regs.push(reg); else a = createArmy(own, P.id, [reg]); }
        if (own === S.player) log(done.length > 1 ? `${done.length} new regiments ready in ${P.name}.` : `New ${UNITS[done[0].t].name} ready in ${P.name}.`, 'good', [S.player]);
      }
    }
  }
}

/* ------------------------------------------------------------ recruitment */
function recruitCost(rid, t) { const u = UNITS[t]; return { gold: u.cost, aether: u.aether || 0, men: u.men }; }
function canRecruit(rid, p, t) {
  const P = S.provinces[p], r = S.realms[rid];
  if (P.owner !== rid || P.controller !== rid) return { ok: false, why: 'Must be your controlled province' };
  if (P.revolt) return { ok: false, why: 'The province is in revolt' };
  if (P.ctrl < CTRL.recruit) return { ok: false, why: `Control too low to raise troops (${Math.floor(P.ctrl)}/${CTRL.recruit})` };
  if (t === 'mage' && !P.b.arcanum) return { ok: false, why: 'Needs an Arcanum' };
  if (P.recruit.length >= RECRUIT_CAP) return { ok: false, why: 'Recruitment queue full' };
  const c = recruitCost(rid, t);
  if (r.gold < c.gold) return { ok: false, why: `Needs ${c.gold} gold` };
  if (r.aether < c.aether) return { ok: false, why: `Needs ${c.aether} aether` };
  if (r.manpower < c.men) return { ok: false, why: 'Not enough manpower' };
  return { ok: true, cost: c };
}
function recruit(rid, p, t) {
  const v = canRecruit(rid, p, t); if (!v.ok) return false;
  const r = S.realms[rid]; r.gold -= v.cost.gold; r.aether -= v.cost.aether; r.manpower -= v.cost.men;
  S.provinces[p].recruit.push({ t, days: UNITS[t].days, total: UNITS[t].days, owner: rid });
  return true;
}
/* one-click army templates: every regiment trains at the same time */
const RECRUIT_CAP = 12;
const ARMY_TEMPLATES = [
  { key: 'levy', name: 'Levy', regs: { inf: 4 } },
  { key: 'field', name: 'Field Army', regs: { inf: 6, cav: 2 } },
  { key: 'host', name: 'Great Host', regs: { inf: 8, cav: 3, siege: 1 } },
];
function templateCost(tpl) {
  let gold = 0, men = 0, n = 0, days = 0;
  for (const [t, k] of Object.entries(tpl.regs)) { gold += UNITS[t].cost * k; men += UNITS[t].men * k; n += k; days = Math.max(days, UNITS[t].days); }
  return { gold, men, n, days };
}
function canRecruitTemplate(rid, p, tpl) {
  const v = canRecruit(rid, p, 'inf'); const c = templateCost(tpl), r = S.realms[rid];
  if (!v.ok && !/gold|manpower/i.test(v.why)) return v;
  if (S.provinces[p].recruit.length + c.n > RECRUIT_CAP) return { ok: false, why: 'Recruitment queue too full' };
  if (r.gold < c.gold) return { ok: false, why: `Needs ${c.gold} gold` };
  if (r.manpower < c.men) return { ok: false, why: `Needs ${fmtK(c.men)} manpower` };
  return { ok: true, cost: c };
}
function recruitTemplate(rid, p, key) {
  const tpl = ARMY_TEMPLATES.find(x => x.key === key); if (!tpl || !canRecruitTemplate(rid, p, tpl).ok) return false;
  for (const [t, k] of Object.entries(tpl.regs)) for (let i = 0; i < k; i++) recruit(rid, p, t);
  return true;
}
/* best place to raise a new army: the capital, else the most developed province held firmly enough */
function musterProvince(rid) {
  const r = S.realms[rid];
  const ok = p => { const P = S.provinces[p]; return P.owner === rid && P.controller === rid && !P.revolt && P.ctrl >= CTRL.recruit && P.recruit.length < RECRUIT_CAP; };
  if (ok(r.capital)) return r.capital;
  const ps = realmProvs(rid).filter(ok).sort((a, b) => provDev(S.provinces[b]) - provDev(S.provinces[a]));
  return ps.length ? ps[0] : -1;
}
function hireMercenaries(rid) {
  const r = S.realms[rid]; const cost = 140 + Math.round(realmDev(rid) * 0.6);
  if (r.gold < cost) return false;
  r.gold -= cost;
  const regs = []; for (let i = 0; i < 4; i++) regs.push({ t: 'inf', men: 1000, merc: true }); for (let i = 0; i < 2; i++) regs.push({ t: 'cav', men: 1000, merc: true });
  const a = createArmy(rid, r.capital, regs); a.name = pick(['The Saltmarch Free Company', 'The Grey Lances', 'The Ember Blades', 'The Company of the Broken Wing', 'Blackwake\'s Swords', 'The Gilded Spears']);
  return true;
}
function mercCost(rid) { return 140 + Math.round(realmDev(rid) * 0.6); }

/* ------------------------------------------------------------ development & advances */
const DEV_KIND = { tax: 'crown', prod: 'envoy', mp: 'sword' };
function devCost(P, kind) { return Math.round(40 * (1 + provDev(P) * 0.045) * (TERRAIN[M.provs[P.id].terrain].dev < 0.7 ? 1.25 : 1) * (1 - rmod(P.owner, 'dev'))); }
function develop(rid, p, kind) {
  const P = S.provinces[p], r = S.realms[rid]; const c = devCost(P, kind), pt = DEV_KIND[kind];
  if (P.owner !== rid || r[pt] < c) return false;
  r[pt] -= c; P.dev[kind]++; return true;
}
function advCost(rid, track) {
  const lvl = S.realms[rid].adv[track];
  return Math.round((track === 'arcana' ? 35 + 22 * lvl : 160 + 60 * lvl) * (1 - rmod(rid, 'advc')));
}
function buyAdvance(rid, track) {
  const r = S.realms[rid]; if (r.adv[track] >= 10) return false;
  const c = advCost(rid, track), pt = ADVANCES[track].pts;
  if (r[pt] < c) return false;
  r[pt] -= c; r.adv[track]++; return true;
}
function stabilityCost(rid) { return 100 + Math.max(0, S.realms[rid].stability) * 60; }
function raiseStability(rid) {
  const r = S.realms[rid]; const c = stabilityCost(rid);
  if (r.stability >= 3 || r.crown < c) return false;
  r.crown -= c; r.stability++; return true;
}
